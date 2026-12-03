"""1-D event-driven collisions (roadmap 4.1, slice 1): engine, model and budget.

Every expected value here comes from an independent reference, never from the code under
test (plan ``docs/plans/ROADMAP_4_1_PLAN.md``, References R1-R6):

* R1/R2 closed forms of the two-body rule, evaluated in exact ``Fraction`` arithmetic from
  the float inputs (``Fraction(x)`` is the exact value of a float);
* R3 Galperin's count ceil(pi / theta) - 1, computed in ``decimal`` at 60 digits with pi from
  Machin's formula and arctan from its Taylor series (truncation bounds stated below);
* R4 the three-body round map, derived here from R1 and checked against the plan's M;
* R5 the centre of mass, x_cm(t) = x_cm(0) + (P / M) t with no walls;
* R6 ``exact_replay``: a separate, small event-driven implementation in exact rationals. It
  uses R1's first form (the engine uses the stable form), no snapping and no tolerances, so
  it checks rounding only, not shared logic. N <= 4 and <= 40 events (denominators grow).

Tolerances (plan "Tolerances"; first-order engineering bounds with a stated margin, not
proofs). ``Scale`` collects the run's sizes:

* V = max_i sqrt(2 KE_0 / m_i) bounds every speed in the run, because no event adds kinetic
  energy (e, e_w <= 1);
* the pair map is v -> (I - P) v - e P v with P the mass-orthogonal projection onto the pair's
  relative direction, and a wall map multiplies one component by -e_w: both have norm <= 1 in
  the mass norm ||v||_m = sqrt(sum m v^2), so errors from earlier events do not grow;
* one event changes <= 2 components by a few float operations on terms <= 4V (J/m_i =
  (1 + e) mu c / m_i <= 2c <= 4V), so its rounding is <= 16 eps V per component, <= 16 eps V
  sqrt(M) in the mass norm. After n events |dv_k| <= n 16 eps V sqrt(M / m_min); we allow
  twice that (``dv``);
* positions: <= 8 eps L of rounding per event (L = X + W + V T, the largest coordinate), plus
  dv T of drift; event times: (2 dx + 8 eps L) / c_min + 8 eps T, c_min the smallest closing
  (or wall) speed of the exact run (``dt``); positions compared at a sample also move by
  <= 2 V dt when an event time moves.

Interface (``docs/plans/ROADMAP_4_1_INTERFACE.md``): ``engine.simulate``, ``Event``,
``EngineResult`` (``positions``, ``velocities``, ``anchors``), ``engine.SNAP``,
``model.run``, ``model.WORK_LIMIT``, ``model.work_cost``, ``schemas.LineRequest``.
"""

from __future__ import annotations

import itertools
import math
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal, localcontext
from fractions import Fraction
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.core.errors import ModelDomainError
from simforge.numerics.sweep import WorkBudgetExceededError
from simforge.physics.collisions import engine, model
from simforge.physics.collisions.schemas import LineRequest

EPS = float(np.finfo(np.float64).eps)


# ---------------------------------------------------------------------------------------
# R6: exact rational replay (independent of the engine; R1's first form, no snapping)
# ---------------------------------------------------------------------------------------
@dataclass(frozen=True)
class ExactEvent:
    t: Fraction
    kind: str
    i: int
    impulse: Fraction  # m_i (v_i' - v_i), the signed impulse on block i
    dke: Fraction
    v_after: tuple[Fraction, ...]
    momentum: Fraction
    speed: Fraction  # closing speed (pair) or |v| (wall) just before the event
    margin: Fraction | None  # gap in time to the next other candidate (None if none)


@dataclass(frozen=True)
class ExactRun:
    events: list[ExactEvent]
    stopped_reason: str
    history: list[tuple[Fraction, tuple[Fraction, ...], tuple[Fraction, ...]]]

    def positions(self, t: float) -> list[Fraction]:
        tq = Fraction(t)
        t_k, x_k, v_k = next(h for h in reversed(self.history) if h[0] <= tq)
        return [x + v * (tq - t_k) for x, v in zip(x_k, v_k, strict=True)]


def exact_replay(
    masses: Sequence[float],
    widths: Sequence[float],
    x0: Sequence[float],
    v0: Sequence[float],
    *,
    left_wall: float | None = None,
    right_wall: float | None = None,
    e: float = 1.0,
    e_wall: float = 1.0,
    duration: float = 10.0,
    max_events: int = 40,
) -> ExactRun:
    """The plan's algorithm (D1, D2, D4) in exact rationals. Exact ties go left to right
    (left wall, then pairs by i, then right wall), the plan's stated modelling rule."""
    m = [Fraction(a) for a in masses]
    w = [Fraction(a) for a in widths]
    x = [Fraction(a) for a in x0]
    v = [Fraction(a) for a in v0]
    lw = None if left_wall is None else Fraction(left_wall)
    rw = None if right_wall is None else Fraction(right_wall)
    ee, ew, big_t = Fraction(e), Fraction(e_wall), Fraction(duration)
    n, t = len(m), Fraction(0)
    events: list[ExactEvent] = []
    history = [(t, tuple(x), tuple(v))]
    while True:
        cands: list[tuple[Fraction, int, str, int, Fraction]] = []
        if lw is not None and v[0] < 0:
            cands.append((t + (x[0] - lw) / -v[0], -1, "left_wall", 0, -v[0]))
        for i in range(n - 1):
            c = v[i] - v[i + 1]
            if c > 0:
                cands.append((t + (x[i + 1] - (x[i] + w[i])) / c, i, "pair", i, c))
        if rw is not None and v[-1] > 0:
            cands.append((t + (rw - (x[-1] + w[-1])) / v[-1], n, "right_wall", n - 1, v[-1]))
        if not cands:
            return ExactRun(events, "no_more_events", history)
        cands.sort(key=lambda cand: (cand[0], cand[1]))
        tm, _, kind, i, speed = cands[0]
        if tm > big_t:
            return ExactRun(events, "duration", history)
        if len(events) == max_events:
            return ExactRun(events, "event_cap", history)
        x = [xk + vk * (tm - t) for xk, vk in zip(x, v, strict=True)]
        t = tm
        vb = list(v)
        if kind == "pair":
            a, b = m[i], m[i + 1]
            v[i] = ((a - ee * b) * vb[i] + (1 + ee) * b * vb[i + 1]) / (a + b)
            v[i + 1] = ((b - ee * a) * vb[i + 1] + (1 + ee) * a * vb[i]) / (a + b)
        else:
            v[i] = -ew * vb[i]
        ke = sum((mk * vk * vk for mk, vk in zip(m, v, strict=True)), Fraction(0)) / 2
        ke_b = sum((mk * vk * vk for mk, vk in zip(m, vb, strict=True)), Fraction(0)) / 2
        events.append(
            ExactEvent(
                t=t,
                kind=kind,
                i=i,
                impulse=m[i] * (v[i] - vb[i]),
                dke=ke - ke_b,
                v_after=tuple(v),
                momentum=sum((mk * vk for mk, vk in zip(m, v, strict=True)), Fraction(0)),
                speed=speed,
                margin=cands[1][0] - tm if len(cands) > 1 else None,
            )
        )
        history.append((t, tuple(x), tuple(v)))


# ---------------------------------------------------------------------------------------
# Tolerances (see the module docstring for the derivation)
# ---------------------------------------------------------------------------------------
@dataclass(frozen=True)
class Scale:
    n: int  # events compared
    V: float  # speed bound sqrt(2 KE0 / m_min)
    M: float
    m_min: float
    L: float  # largest coordinate magnitude
    T: float
    ke0: float
    c_min: float  # smallest exact closing / wall speed

    @property
    def dv(self) -> float:
        return 2 * max(self.n, 1) * 16 * EPS * self.V * math.sqrt(self.M / self.m_min)

    @property
    def dx(self) -> float:
        return 16 * EPS * max(self.n, 1) * self.L + self.dv * self.T

    @property
    def dt(self) -> float:
        return (2 * self.dx + 8 * EPS * self.L) / self.c_min + 8 * EPS * self.T

    @property
    def dx_sample(self) -> float:
        return self.dx + 2 * self.V * self.dt


def scale_of(case: dict[str, Any], ref: ExactRun) -> Scale:
    m, w, x0, v0 = case["masses"], case["widths"], case["x0"], case["v0"]
    ke0 = 0.5 * sum(mi * vi * vi for mi, vi in zip(m, v0, strict=True))
    big_v = max(math.sqrt(2 * ke0 / mi) for mi in m)
    walls = [abs(case[k]) for k in ("left_wall", "right_wall") if case.get(k) is not None]
    big_t = float(case["duration"])
    big_l = max([*map(abs, x0), *walls]) + max(w) + big_v * big_t
    speeds = [float(ev.speed) for ev in ref.events]
    return Scale(
        n=len(ref.events),
        V=big_v,
        M=sum(m),
        m_min=min(m),
        L=big_l,
        T=big_t,
        ke0=ke0,
        c_min=min(speeds) if speeds else 1.0,
    )


ENGINE_DEFAULTS: dict[str, Any] = {
    "left_wall": None,
    "right_wall": None,
    "e": 1.0,
    "e_wall": 1.0,
    "duration": 10.0,
    "max_events": 1000,
}


def simulate(case: dict[str, Any], **overrides: Any) -> engine.EngineResult:
    kw = {**ENGINE_DEFAULTS, **{k: v for k, v in case.items() if k in ENGINE_DEFAULTS}}
    kw.update(overrides)
    return engine.simulate(case["masses"], case["widths"], case["x0"], case["v0"], **kw)


def replay(case: dict[str, Any], **overrides: Any) -> ExactRun:
    kw = {k: v for k, v in case.items() if k in ENGINE_DEFAULTS and k != "max_events"}
    kw.update(overrides)
    return exact_replay(case["masses"], case["widths"], case["x0"], case["v0"], **kw)


def request_of(case: dict[str, Any], **extra: Any) -> LineRequest:
    blocks = [
        {"mass": m, "width": w, "x0": x, "v0": v}
        for m, w, x, v in zip(case["masses"], case["widths"], case["x0"], case["v0"], strict=True)
    ]
    body: dict[str, Any] = {
        "blocks": blocks,
        "left_wall": case.get("left_wall"),
        "right_wall": case.get("right_wall"),
        "restitution": case.get("e", 1.0),
        "wall_restitution": case.get("e_wall", 1.0),
        "duration": case["duration"],
        "save_experiment": False,
    }
    body.update(extra)
    return LineRequest.model_validate(body)


def assert_matches_replay(res: engine.EngineResult, ref: ExactRun, sc: Scale) -> None:
    """Same event sequence (exactly) and times, velocities, impulses within ``sc``."""
    assert [(ev.kind, ev.i) for ev in res.events] == [(ev.kind, ev.i) for ev in ref.events]
    for got, want in zip(res.events, ref.events, strict=True):
        assert abs(got.t - float(want.t)) <= sc.dt
        for vg, vw in zip(got.v_after, want.v_after, strict=True):
            assert abs(vg - float(vw)) <= sc.dv
        # impulse on block i is m_i dv_i: error <= m_i (2 dv + 32 eps V) (two velocities and
        # the product's rounding); the per-event ``dke`` moves by <= mu c |dc| <= 2 M V 2 dv
        # plus 32 eps KE0 of rounding; the momentum by <= M dv plus 16 eps M V of the sum.
        m_i = sc.M  # an upper bound for any single mass is enough here
        assert abs(got.impulse - float(want.impulse)) <= m_i * (2 * sc.dv + 32 * EPS * sc.V)
        assert abs(got.dke - float(want.dke)) <= 4 * sc.M * sc.V * sc.dv + 32 * EPS * sc.ke0
        assert abs(got.momentum - float(want.momentum)) <= sc.M * (sc.dv + 16 * EPS * sc.V)


# ---------------------------------------------------------------------------------------
# Cases (asymmetric masses and widths; binary-friendly but not special values)
# ---------------------------------------------------------------------------------------
TWO: dict[str, Any] = {
    "masses": [0.7, 2.3],
    "widths": [0.5, 1.25],
    "x0": [0.0, 2.0],
    "v0": [3.0, -1.0],
    "duration": 10.0,
}
BOTH_WALLS: dict[str, Any] = {
    "masses": [0.7, 2.3, 1.1],
    "widths": [0.5, 1.25, 0.8],
    "x0": [1.0, 3.0, 6.5],
    "v0": [1.5, -0.75, 0.5],
    "left_wall": 0.0,
    "right_wall": 9.0,
}
# Each R6 case was checked to stay within 40 exact events and to have no exact ties (the
# test asserts the second condition, so the float engine's order is determined).
R6_CASES: dict[str, dict[str, Any]] = {
    "both_walls_e1_ew1": {**BOTH_WALLS, "e": 1.0, "e_wall": 1.0, "duration": 15.0},
    "both_walls_e03_ew1": {**BOTH_WALLS, "e": 0.3, "e_wall": 1.0, "duration": 40.0},
    "both_walls_e1_ew03": {**BOTH_WALLS, "e": 1.0, "e_wall": 0.3, "duration": 40.0},
    "both_walls_e03_ew03": {**BOTH_WALLS, "e": 0.3, "e_wall": 0.3, "duration": 40.0},
    "left_wall_two_e1_ew03": {
        "masses": [0.4, 3.1],
        "widths": [0.25, 0.6],
        "x0": [0.5, 2.0],
        "v0": [-0.5, -1.25],
        "left_wall": 0.0,
        "e": 1.0,
        "e_wall": 0.3,
        "duration": 50.0,
    },
    "free_three_e1": {
        "masses": [0.7, 2.3, 1.1],
        "widths": [0.5, 1.25, 0.8],
        "x0": [0.0, 2.0, 5.0],
        "v0": [3.0, -1.0, -0.5],
        "e": 1.0,
        "duration": 50.0,
    },
    "free_three_e03": {
        "masses": [0.7, 2.3, 1.1],
        "widths": [0.5, 1.25, 0.8],
        "x0": [0.0, 2.0, 5.0],
        "v0": [3.0, -1.0, -0.5],
        "e": 0.3,
        "duration": 50.0,
    },
    "left_wall_e0_ew03": {
        "masses": [0.9, 1.7, 0.6],
        "widths": [0.4, 1.1, 0.3],
        "x0": [0.5, 2.0, 4.0],
        "v0": [-1.0, 0.0, 0.5],
        "left_wall": 0.0,
        "e": 0.0,
        "e_wall": 0.3,
        "duration": 50.0,
    },
    "right_wall_e1_ew0": {
        "masses": [0.9, 0.6, 1.7],
        "widths": [0.4, 0.3, 1.1],
        "x0": [0.0, 1.0, 3.0],
        "v0": [-0.25, 0.75, 1.0],
        "right_wall": 5.0,
        "e": 1.0,
        "e_wall": 0.0,
        "duration": 50.0,
    },
}


# ---------------------------------------------------------------------------------------
# R1, R2: the two-body rule
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("e", [0.0, 0.3, 1.0])
def test_r1_two_body_outcome_matches_the_closed_form(e: float) -> None:
    # R1: v1' = ((m1 - e m2) v1 + (1 + e) m2 v2) / (m1 + m2) and symmetrically, evaluated
    # exactly. The asymmetric masses kill the "m_i and m_{i+1} swapped" mutant, and e = 0.3
    # kills "(1 + e) -> (1 + e^2)" (it moves v' by 0.21 mu c / m_i ~ 0.3 m/s here).
    res = simulate(TWO, e=e)
    m1, m2 = map(Fraction, TWO["masses"])
    v1, v2 = map(Fraction, TWO["v0"])
    ee = Fraction(e)
    c = v1 - v2
    mu = m1 * m2 / (m1 + m2)
    v1p = ((m1 - ee * m2) * v1 + (1 + ee) * m2 * v2) / (m1 + m2)
    v2p = ((m2 - ee * m1) * v2 + (1 + ee) * m1 * v1) / (m1 + m2)
    t_hit = (Fraction(TWO["x0"][1]) - Fraction(TWO["x0"][0]) - Fraction(TWO["widths"][0])) / c
    # One event, a handful of operations on terms <= 4 max|v| = 12 m/s: 32 eps max|v| has a
    # factor-2 margin over the 16 eps V bound (docstring); KE terms are <= KE0, so 32 eps KE0.
    vmax, ke0 = 3.0, 0.5 * (0.7 * 9.0 + 2.3 * 1.0)
    (ev,) = res.events
    assert (ev.kind, ev.i) == ("pair", 0)
    # time: gap 1.5 m (2 roundings of size |x| + w <= 2.5 m) over c = 4 m/s, plus 4 eps t.
    assert abs(ev.t - float(t_hit)) <= 8 * EPS * 2.5 / 4.0 + 8 * EPS * float(t_hit)
    assert abs(ev.v_after[0] - float(v1p)) <= 32 * EPS * vmax
    assert abs(ev.v_after[1] - float(v2p)) <= 32 * EPS * vmax
    # the relative velocity reverses with factor e (Newton's experimental law)
    assert abs((ev.v_after[1] - ev.v_after[0]) - float(ee * c)) <= 64 * EPS * vmax
    # signed impulse on the left block, J = -(1 + e) mu c (it is pushed left)
    assert abs(ev.impulse - float(-(1 + ee) * mu * c)) <= 32 * EPS * float(m1) * vmax
    assert ev.impulse < 0
    # Delta KE = -1/2 mu (1 - e^2) c^2 (R1), never positive beyond rounding
    assert abs(ev.dke - float(-mu * (1 - ee * ee) * c * c / 2)) <= 32 * EPS * ke0
    assert ev.dke <= 32 * EPS * ke0
    # momentum conserved: P = m1 v1 + m2 v2 = -0.2 kg m/s; sum of 2 products, terms <= 2.3*3
    assert abs(ev.momentum - float(m1 * v1 + m2 * v2)) <= 16 * EPS * 2.3 * vmax * 2
    assert res.stopped_reason == "no_more_events"
    assert res.t_end == TWO["duration"]  # motion continues uniformly to the end (interface)
    assert res.collapse_flag is False


def test_r1_e0_pair_takes_one_common_velocity_exactly() -> None:
    # D2: with e = 0 both blocks take the same float, so the closing speed is exactly 0.
    (ev,) = simulate(TWO, e=0.0).events
    assert ev.v_after[0] == ev.v_after[1]


def test_r2_equal_masses_exchange_velocities() -> None:
    case: dict[str, Any] = {
        "masses": [1.5, 1.5],
        "widths": [0.3, 0.9],
        "x0": [0.0, 1.0],
        "v0": [2.0, -0.5],
        "duration": 10.0,
    }
    (ev,) = simulate(case).events
    # exchange: (2, -0.5) -> (-0.5, 2); 32 eps max|v| per component (one event)
    assert abs(ev.v_after[0] - (-0.5)) <= 32 * EPS * 2.0
    assert abs(ev.v_after[1] - 2.0) <= 32 * EPS * 2.0


@pytest.mark.parametrize("n_blocks", [3, 4])
def test_r2_newtons_cradle_with_gaps_passes_the_velocity_along(n_blocks: int) -> None:
    widths = [0.5, 0.25, 0.75, 0.4][:n_blocks]
    x0 = [0.0]
    for w in widths[:-1]:
        x0.append(x0[-1] + w + 1.0)  # gaps of exactly 1 m
    case: dict[str, Any] = {
        "masses": [0.8] * n_blocks,
        "widths": widths,
        "x0": x0,
        "v0": [1.0] + [0.0] * (n_blocks - 1),
        "duration": 10.0,
    }
    res = simulate(case)
    # Exact: the pair (k, k+1) meets at t = k + 1 s and the velocity moves one block along.
    assert [(ev.kind, ev.i) for ev in res.events] == [("pair", k) for k in range(n_blocks - 1)]
    for k, ev in enumerate(res.events):
        # times: gaps 1 m, |x| + w <= 5 m, c = 1 m/s, k + 1 events chained: 16 eps (k+1)(5+t)
        assert abs(ev.t - (k + 1)) <= 16 * EPS * (k + 1) * (5.0 + ev.t)
        assert ev.simultaneous is False
    final = res.events[-1].v_after
    expected = [0.0] * (n_blocks - 1) + [1.0]
    for got, want in zip(final, expected, strict=True):
        assert abs(got - want) <= 32 * EPS * (n_blocks - 1)  # V = 1 m/s, n - 1 events


# ---------------------------------------------------------------------------------------
# R5: centre of mass
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("e", [0.0, 0.3, 1.0])
def test_r5_centre_of_mass_moves_uniformly_without_walls(e: float) -> None:
    case: dict[str, Any] = {
        "masses": [0.7, 2.3, 1.1],
        "widths": [0.5, 1.25, 0.8],
        "x0": [0.0, 2.0, 5.0],
        "v0": [3.0, -1.0, 0.5],
        "e": e,
        "duration": 20.0,
    }
    res = simulate(case)
    m, w = case["masses"], case["widths"]
    big_m = sum(m)
    p0 = sum(mi * vi for mi, vi in zip(m, case["v0"], strict=True))
    xcm0 = sum(mi * (xi + wi / 2) for mi, xi, wi in zip(m, case["x0"], w, strict=True)) / big_m
    ke0 = 0.5 * sum(mi * vi * vi for mi, vi in zip(m, case["v0"], strict=True))
    big_v = max(math.sqrt(2 * ke0 / mi) for mi in m)
    n = len(res.events)
    for t in np.linspace(0.0, case["duration"], 81):
        xs = res.positions(float(t))
        xcm = sum(mi * (xi + wi / 2) for mi, xi, wi in zip(m, xs, w, strict=True)) / big_m
        # A momentum-conserving event does not move x_cm whenever it happens; only a snap
        # (<= delta_g = 8 eps (|x| + w + |v| t)) and anchor rounding can. Per event <= 16 eps
        # (X + W + V t), X <= 5 m, W <= 1.25 m; n + 1 anchors.
        tol = (n + 1) * 16 * EPS * (5.0 + 1.25 + big_v * float(t))
        assert abs(xcm - (xcm0 + p0 / big_m * float(t))) <= tol


# ---------------------------------------------------------------------------------------
# R6: exact replay, walls, signed impulses and bookkeeping
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("name", sorted(R6_CASES))
def test_r6_engine_matches_the_exact_rational_replay(name: str) -> None:
    case = R6_CASES[name]
    ref = replay(case)
    assert ref.stopped_reason != "event_cap"  # the case fits the 40-event replay limit
    # No exact tie, and the runner-up candidate is > 1e-3 s away: the float order is
    # determined (time errors here are ~1e-13 s).
    assert all(ev.margin is None or ev.margin > Fraction(1, 1000) for ev in ref.events)
    res = simulate(case)
    assert res.stopped_reason == ref.stopped_reason
    assert_matches_replay(res, ref, scale_of(case, ref))


@pytest.mark.parametrize("name", sorted(R6_CASES))
def test_wall_impulses_are_signed_and_match_the_wall_rule(name: str) -> None:
    case = R6_CASES[name]
    res = simulate(case)
    ref = replay(case)
    sc = scale_of(case, ref)
    v_before = list(case["v0"])
    for ev in res.events:
        if ev.kind != "pair":
            m = case["masses"][ev.i]
            # D2: v' = -e_w v; J = (1 + e_w) m |v| at the left wall, -(1 + e_w) m |v| at the right
            expected = (1 + case["e_wall"]) * m * abs(v_before[ev.i])
            sign = 1.0 if ev.kind == "left_wall" else -1.0
            assert math.copysign(1.0, ev.impulse) == sign or expected == 0.0
            assert abs(ev.impulse - sign * expected) <= m * (2 * sc.dv + 32 * EPS * sc.V)
            assert abs(ev.v_after[ev.i] + case["e_wall"] * v_before[ev.i]) <= 2 * sc.dv
        v_before = list(ev.v_after)


def test_both_walls_bookkeeping_and_cl_c1_pass() -> None:
    # Both walls are hit (left at least once and right at least once, from the exact replay),
    # so a dropped wall impulse or a dropped sign would unbalance the momentum by >= one
    # wall impulse; CL-C1's bound must be smaller than that to see it. The check's own
    # value/threshold may be normalised (the interface does not fix its units), so the bound
    # is recomputed from plan D9: 8 eps (events + 1) sum_i m_i max|v_i|, with max|v_i| <=
    # sqrt(2 KE0 / m_i) (no event adds energy) giving an upper bound on it.
    case = R6_CASES["both_walls_e03_ew03"]
    ref = replay(case)
    kinds = {ev.kind for ev in ref.events}
    assert {"left_wall", "right_wall"} <= kinds
    sc = scale_of(case, ref)
    comp = model.run(request_of(case))
    want_wall = sum((ev.impulse for ev in ref.events if ev.kind != "pair"), Fraction(0))
    n_wall = sum(ev.kind != "pair" for ev in ref.events)
    jtol = n_wall * sc.M * (2 * sc.dv + 32 * EPS * sc.V)
    assert abs(comp.wall_impulse_total - float(want_wall)) <= jtol
    assert comp.wall_events == n_wall
    # the identity P_end - P_0 = sum of wall impulses (block-block events conserve P)
    assert abs((comp.p_end - comp.p0) - comp.wall_impulse_total) <= 2 * jtol
    checks = {c.id: c for c in comp.checks}
    assert set(checks) == {"CL-C1", "CL-C2", "CL-C3", "CL-C4"}
    assert all(c.passed is True for c in checks.values())
    smallest_wall_j = min(abs(float(ev.impulse)) for ev in ref.events if ev.kind != "pair")
    d9_bound = (
        8
        * EPS
        * (comp.events_total + 1)
        * sum(m * math.sqrt(2 * sc.ke0 / m) for m in case["masses"])
    )
    assert d9_bound < smallest_wall_j  # a dropped (or unsigned) wall impulse would fail
    # and the momentum identity itself holds within that bound (D9)
    assert abs((comp.p_end - comp.p0) - comp.wall_impulse_total) <= d9_bound


def test_model_run_matches_the_replay_and_samples_are_exact() -> None:
    case = R6_CASES["both_walls_e03_ew1"]
    ref = replay(case)
    sc = scale_of(case, ref)
    n_samples = 101
    comp = model.run(request_of(case, n_samples=n_samples))
    assert model.MODEL_INFO.id == "physics.collisions.line"
    assert model.MODEL_INFO.version == "1.0.0"
    assert comp.events_total == len(ref.events)
    assert comp.stopped_reason == ref.stopped_reason == "duration"
    assert comp.t_end == case["duration"]
    assert comp.frames_skip_collisions is False
    assert comp.collapse_flag is False
    # samples: the grid on [0, T] joined with every event time, sorted, no duplicates (D5)
    ts = comp.samples_t
    assert ts[0] == 0.0
    assert ts[-1] == case["duration"]
    assert all(a < b for a, b in itertools.pairwise(ts))
    assert {ev.t for ev in comp.events} <= set(ts)
    for j in range(n_samples):  # each grid point present to within 4 eps T of rounding
        g = case["duration"] * j / (n_samples - 1)
        assert min(abs(s - g) for s in ts) <= 4 * EPS * case["duration"]
    # positions at every sample equal the exact trajectory (motion is straight between events)
    for k, t in enumerate(ts):
        exact = ref.positions(t)
        for b in range(len(case["masses"])):
            assert abs(comp.samples_x[b][k] - float(exact[b])) <= sc.dx_sample
    # energy bookkeeping (CL-C2's identity) against the exact sum of Delta KE
    want_dke = sum((ev.dke for ev in ref.events), Fraction(0))
    dke_tol = len(ref.events) * (4 * sc.M * sc.V * sc.dv + 32 * EPS * sc.ke0)
    assert abs(comp.dke_total - float(want_dke)) <= dke_tol
    assert abs((comp.ke_end - comp.ke0) - comp.dke_total) <= 2 * dke_tol
    assert set(comp.summary) == {
        "events_total",
        "wall_events",
        "simultaneous_events",
        "stopped_reason",
        "t_end",
        "v_end",
        "p_end",
        "ke_end",
        "wall_impulse_total",
        "dke_total",
        "collapse_flag",
    }


def test_velocities_read_just_after_each_event() -> None:
    case = R6_CASES["both_walls_e1_ew1"]
    res = simulate(case)
    for ev in res.events:  # no two events of this case share a time (replay margin > 1e-3 s)
        assert tuple(res.velocities(ev.t)) == tuple(ev.v_after)


# ---------------------------------------------------------------------------------------
# R3: Galperin's count, reference in decimal
# ---------------------------------------------------------------------------------------
DIGITS = 60


def _arctan_series(x: Decimal) -> Decimal:
    """Taylor series of arctan for 0 <= x <= 1/2. The terms alternate and decrease, so the
    truncation error is below the first omitted term, which the loop makes < 10^-DIGITS."""
    assert Decimal(0) <= x <= Decimal("0.5")
    total, power, k = Decimal(0), x, 0
    while True:
        term = power / (2 * k + 1)
        if term < Decimal(10) ** -DIGITS:  # first omitted term: the error bound
            return total
        total += term if k % 2 == 0 else -term
        power *= x * x
        k += 1


def _arctan(x: Decimal) -> Decimal:
    # arctan x = 2 arctan(x / (1 + sqrt(1 + x^2))), used to bring x <= 1 below 1/2.
    if x > Decimal("0.5"):
        return 2 * _arctan(x / (1 + (1 + x * x).sqrt()))
    return _arctan_series(x)


def galperin_count(n: int) -> int:
    """R3: ceil(pi / theta) - 1 with theta = arctan sqrt(m1 / m2), m2 = 100^n m1."""
    with localcontext() as ctx:
        ctx.prec = DIGITS + 20
        # Machin: pi = 16 arctan(1/5) - 4 arctan(1/239); error <= 20 * 10^-DIGITS
        pi = 16 * _arctan_series(Decimal(1) / 5) - 4 * _arctan_series(Decimal(1) / 239)
        assert abs(pi - Decimal("3.14159265358979323846264338327950288")) < Decimal("1e-34")
        theta = _arctan((Decimal(1) / Decimal(100) ** n).sqrt())
        q = pi / theta
        k = int(q.to_integral_value())
        # q's error is ~10^-(DIGITS-10) at most (theta >= 1e-3); stay far from an integer
        # unless q is an integer in exact arithmetic (n = 0: theta = pi/4, q = 4 exactly).
        if n == 0:
            assert abs(q - 4) < Decimal("1e-40")
            return 4 - 1
        assert abs(q - k) > Decimal("1e-30")
        return math.ceil(q) - 1


def test_r3_reference_values() -> None:
    # the plan's stated checks: equal masses give 3, 1 : 100 gives 31
    assert galperin_count(0) == 3
    assert galperin_count(1) == 31


@pytest.mark.parametrize("n", [0, 1, 2, 3])
def test_r3_galperin_counts_are_exact(n: int) -> None:
    # light block (1 kg, at rest) between the left wall and a heavy block moving towards it
    case: dict[str, Any] = {
        "masses": [1.0, 100.0**n],
        "widths": [0.5, 2.0],
        "x0": [1.0, 3.0],
        "v0": [0.0, -1.0],
        "left_wall": 0.0,
        "duration": 1000.0,
    }
    res = simulate(case, max_events=50_000)
    assert res.stopped_reason == "no_more_events"
    assert len(res.events) == galperin_count(n)  # exact: a miss is a finding (plan)
    assert res.collapse_flag is False  # elastic: no dissipation, no collapse label
    v_light, v_heavy = res.events[-1].v_after
    assert 0.0 <= v_light <= v_heavy  # no further event is possible (both move away)


def test_pi_billiard_at_one_to_a_million_gets_grid_only_frames() -> None:
    # 3,141 events > FRAME_EVENTS = 2,000: the samples are the grid only and the table is cut
    case: dict[str, Any] = {
        "masses": [1.0, 1.0e6],
        "widths": [0.5, 2.0],
        "x0": [1.0, 3.0],
        "v0": [0.0, -1.0],
        "left_wall": 0.0,
        "duration": 100.0,
    }
    comp = model.run(request_of(case, n_samples=401, max_events=50_000))
    assert comp.events_total == galperin_count(3)
    assert comp.frames_skip_collisions is True
    assert len(comp.samples_t) == 401
    assert len(comp.events) == model.EVENT_ROWS == 2000
    assert all(c.passed is True for c in comp.checks)


# ---------------------------------------------------------------------------------------
# R4: three-body collapse threshold
# ---------------------------------------------------------------------------------------
def _equal_mass_pair(va: Fraction, vb: Fraction, e: Fraction) -> tuple[Fraction, Fraction]:
    # R1 with m_a = m_b
    return ((1 - e) * va + (1 + e) * vb) / 2, ((1 + e) * va + (1 - e) * vb) / 2


def round_matrix(e: Fraction) -> list[list[Fraction]]:
    """The (u, w) map of one (1,2), (2,3) round, derived from R1 by applying it to two
    velocity triples (the map is linear and Galilean-invariant, so it acts on (u, w))."""
    cols = []
    for v in ((Fraction(1), Fraction(0), Fraction(0)), (Fraction(0), Fraction(0), Fraction(-1))):
        v1, v2 = _equal_mass_pair(v[0], v[1], e)
        v2, v3 = _equal_mass_pair(v2, v[2], e)
        cols.append((v1 - v2, v2 - v3))
    return [[cols[0][0], cols[1][0]], [cols[0][1], cols[1][1]]]


@pytest.mark.parametrize("e", [Fraction(0), Fraction(1, 20), Fraction(1, 10), Fraction(3, 10)])
def test_r4_round_map_matches_the_plan(e: Fraction) -> None:
    k = (1 + e) / 2
    big_m = round_matrix(e)
    assert big_m == [[k * k - e, k], [-e * k, -e]]
    assert big_m[0][0] + big_m[1][1] == k * k - 2 * e
    assert big_m[0][0] * big_m[1][1] - big_m[0][1] * big_m[1][0] == e * e


def test_r4_eigenvalues_turn_complex_at_7_minus_4_sqrt3() -> None:
    def discriminant(e: Fraction) -> Fraction:
        big_m = round_matrix(e)
        tr = big_m[0][0] + big_m[1][1]
        det = big_m[0][0] * big_m[1][1] - big_m[0][1] * big_m[1][0]
        return tr * tr - 4 * det

    # 7 - 4 sqrt 3 = 0.0717967697...: in (0.0717, 0.0718) since (7 - e)^2 vs 48 brackets it
    lo, hi = Fraction(717, 10_000), Fraction(718, 10_000)
    assert (7 - lo) ** 2 > 48 > (7 - hi) ** 2
    assert discriminant(lo) > 0  # real eigenvalues below the threshold
    assert discriminant(hi) < 0  # complex above it
    for e in (Fraction(1, 20), Fraction(1, 10), lo, hi):
        k = (1 + e) / 2
        assert discriminant(e) == k * k * (k * k - 4 * e)
        assert 4 * (k * k - 4 * e) == e * e - 14 * e + 1
    with localcontext() as ctx:  # the root itself: e^2 - 14 e + 1 = 0 to 50 digits
        ctx.prec = 60
        root = 7 - 4 * Decimal(3).sqrt()
        assert abs(root * root - 14 * root + 1) < Decimal("1e-50")


# Initial conditions (stated, plan R4): equal masses 1 kg, widths 1 m, x0 = (0, 2, 4.86) m,
# v0 = (1, 0, 0.125) m/s, so (u, w) = (1, -0.125) (near M's dominant eigenvector at
# e = 0.05). Block 1 meets block 2 first (gap 1 m, c = 1 m/s, while block 3 recedes), then
# block 2 meets block 3, then the sequence alternates; the exact replay confirms this.
COLLAPSE: dict[str, Any] = {
    "masses": [1.0, 1.0, 1.0],
    "widths": [1.0, 1.0, 1.0],
    "x0": [0.0, 2.0, 4.86],
    "v0": [1.0, 0.0, 0.125],
    "duration": 1000.0,
}


@pytest.mark.parametrize("e", [0.05, 0.1])
def test_r4_engine_round_equals_m_times_u_w(e: float) -> None:
    res = simulate(COLLAPSE, e=e)
    assert [(ev.kind, ev.i) for ev in res.events[:2]] == [("pair", 0), ("pair", 1)]
    big_m = round_matrix(Fraction(e))
    u0, w0 = Fraction(1), Fraction(-1, 8)
    want_u = big_m[0][0] * u0 + big_m[0][1] * w0
    want_w = big_m[1][0] * u0 + big_m[1][1] * w0
    v = res.events[1].v_after
    # two events, V = sqrt(2 KE0 / m) = sqrt(1 + 1/64) m/s, equal masses (sqrt(M / m_min) =
    # sqrt 3): the docstring's dv = 2 * 2 * 16 eps V sqrt 3, doubled for a difference.
    tol = 2 * 2 * 2 * 16 * EPS * math.sqrt(1 + 1 / 64) * math.sqrt(3)
    assert abs((v[0] - v[1]) - float(want_u)) <= tol
    assert abs((v[1] - v[2]) - float(want_w)) <= tol


def test_r4_below_threshold_the_run_is_labelled_collapse() -> None:
    # Exact model at e = 0.05, below 7 - 4*sqrt(3): collapse is possible for suitable starts
    # (cited, McNamara and Young 1992); the replay shows its first 20 events alternate with
    # intervals and closing speeds each shrinking by a factor < 0.9 (independent evidence for
    # the flag's rule).
    ref = replay(COLLAPSE, e=0.05, max_events=20)
    assert ref.stopped_reason == "event_cap"
    assert [ev.i for ev in ref.events] == [k % 2 for k in range(20)]
    gaps = [float(b.t - a.t) for a, b in zip(ref.events, ref.events[1:], strict=False)]
    assert all(0 < b < 0.9 * a for a, b in itertools.pairwise(gaps))
    speeds = [float(ev.speed) for ev in ref.events]
    assert all(b < 0.9 * a for a, b in itertools.pairwise(speeds))
    # With a cap of 20 the exact model reaches the cap, and the float run must too.
    capped = simulate(COLLAPSE, e=0.05, max_events=20)
    assert capped.stopped_reason == "event_cap"
    assert capped.t_end == capped.events[-1].t
    assert capped.collapse_flag is True
    assert [ev.i for ev in capped.events[:12]] == [k % 2 for k in range(12)]
    # The default cap: floats resolve only ~40 events before the closing speeds drop below
    # c_min, so the float run may end with "no_more_events" (a float limit, which the page
    # states); either way the latched label must be set and the stop is not the duration.
    full = simulate(COLLAPSE, e=0.05, max_events=1000)
    assert full.collapse_flag is True
    assert full.stopped_reason in ("event_cap", "no_more_events")


def test_r4_above_threshold_the_run_ends_with_a_finite_count() -> None:
    ref = replay(COLLAPSE, e=0.1, max_events=40)
    assert ref.stopped_reason == "no_more_events"  # exact: finitely many events (5)
    res = simulate(COLLAPSE, e=0.1)
    assert res.stopped_reason == "no_more_events"
    assert len(res.events) == len(ref.events)
    assert res.collapse_flag is False
    assert_matches_replay(res, ref, scale_of({**COLLAPSE, "duration": 1000.0}, ref))


# ---------------------------------------------------------------------------------------
# D3: simultaneous events, touching chains, contact snapping, overlap
# ---------------------------------------------------------------------------------------
def test_simultaneous_events_resolve_left_to_right_and_are_counted() -> None:
    # Gaps 1 m, closing speeds 1 m/s: both pairs meet at exactly t = 1 s.
    case: dict[str, Any] = {
        "masses": [1.0, 2.0, 0.5],
        "widths": [0.5, 0.25, 0.75],
        "x0": [0.0, 1.5, 2.75],
        "v0": [1.0, 0.0, -1.0],
        "duration": 10.0,
    }
    ref = replay(case)  # exact ties resolved left to right
    res = simulate(case)
    assert [(ev.kind, ev.i) for ev in res.events] == [("pair", 0), ("pair", 1)]
    assert [(ev.kind, ev.i) for ev in ref.events] == [("pair", 0), ("pair", 1)]
    for got, want in zip(res.events, ref.events, strict=True):
        assert abs(got.t - 1.0) <= 16 * EPS * 4.0  # |x| + w <= 3.5 m, c = 1 m/s
        for vg, vw in zip(got.v_after, want.v_after, strict=True):
            assert abs(vg - float(vw)) <= 2 * 2 * 16 * EPS * 2.0 * math.sqrt(3.5 / 0.5)
    assert [ev.simultaneous for ev in res.events] == [False, True]
    assert res.simultaneous_events == sum(ev.simultaneous for ev in res.events) == 1


def _touching_chain_cases() -> dict[str, dict[str, Any]]:
    # (a) every gap closes at t = 1 s exactly (gaps 1 m, closing speeds 1 m/s), masses rising
    #     left to right; (b) a heavy block pushes a chain whose gaps are one ulp (touching to
    #     within rounding, but a valid start), with a light block between heavy ones.
    x2 = math.nextafter(1.5 + 0.25, math.inf)
    x3 = math.nextafter(x2 + 1.0, math.inf)
    return {
        "all_meet_rising_masses": {
            "masses": [1e-2, 1.0, 1e4, 1e6],
            "widths": [0.5, 0.25, 1.0, 0.75],
            "x0": [0.0, 1.5, 2.75, 4.75],
            "v0": [3.0, 2.0, 1.0, 0.0],
            "e": 0.0,
            "duration": 10.0,
        },
        "push_into_ulp_chain": {
            "masses": [1e6, 1e-2, 1e4, 1.0],
            "widths": [0.5, 0.25, 1.0, 0.75],
            "x0": [0.0, 1.5, x2, x3],
            "v0": [1.0, 0.0, 0.0, 0.0],
            "e": 0.0,
            "duration": 10.0,
        },
    }


@pytest.mark.parametrize("name", sorted(_touching_chain_cases()))
def test_touching_chain_with_e0_resolves_within_n_squared_events(name: str) -> None:
    case = _touching_chain_cases()[name]
    res = simulate(case)
    n = len(case["masses"])
    assert res.stopped_reason == "no_more_events"
    assert len(res.events) <= n * n  # plan acceptance 3
    # All at the instant t = 1 s: gaps of <= 1 ulp (2.2e-16 m) and gap rounding 8 eps (|x| + w)
    # <= 8 eps * 6 m over the slowest closing speed P/M ~ 1e-2 m/s give < 1e-12 s.
    assert all(abs(ev.t - 1.0) <= 1e-12 for ev in res.events)
    # The exact limit of perfectly inelastic contacts in a pushing chain is one common
    # velocity P / M (velocities stay ordered and nothing may still close). Rounding: a few
    # operations on terms up to max|v0| = 3 m/s, 32 eps max|v0| per event.
    m = [Fraction(a) for a in case["masses"]]
    p = sum((mi * Fraction(vi) for mi, vi in zip(m, case["v0"], strict=True)), Fraction(0))
    v_cm = float(p / sum(m))
    tol = 32 * EPS * max(map(abs, case["v0"])) * max(len(res.events), 1)
    assert all(abs(v - v_cm) <= tol for v in res.events[-1].v_after)
    assert res.max_overlap <= 8 * EPS * (6.0 + 1.0 + 3.0 * 10.0)  # delta_g at t <= 10 s


def test_contact_snap_places_the_right_block_exactly() -> None:
    # D3: after the move to a pair event, the right block is set to x_i + w_i. With one
    # event and no walls the final anchors are those contact positions, so the float
    # identity x_{i+1} == x_i + w_i must hold bit for bit.
    for case in SNAP_CASES:
        res = simulate(case)
        assert len(res.events) == 1
        (xa, ta, _), (xb, tb, _) = res.anchors
        assert ta == tb == res.events[0].t
        assert xb == xa + case["widths"][0]


def test_snap_mutant_is_caught(monkeypatch: pytest.MonkeyPatch) -> None:
    # Mutant: contact snapping removed. Each block's position at the event is then its own
    # x0 + v t, and x0_b + v_b t differs from (x0_a + v_a t) + w_a by rounding for most of
    # these inputs (checked by hand for the plain formula), so the identity above fails.
    # An unsnapped contact error is at the rounding level, inside delta_g by construction,
    # so CL-C3 alone cannot see this mutant; the exact-contact identity can.
    monkeypatch.setattr(engine, "SNAP", False)
    broken = 0
    for case in SNAP_CASES:
        res = simulate(case)
        (xa, _, _), (xb, _, _) = res.anchors
        broken += xb != xa + case["widths"][0]
    assert broken > 0


SNAP_CASES: list[dict[str, Any]] = [
    {"masses": m, "widths": w, "x0": x, "v0": v, "e": 0.3, "duration": 100.0}
    for m, w, x, v in [
        ([0.1, 0.37], [0.3, 0.7], [0.1, 1.3], [2.9, -1.1]),
        ([1.7, 0.23], [0.11, 0.29], [-3.3, 0.7], [0.9, -2.3]),
        ([5.0, 0.07], [1.3, 0.17], [123.4, 130.1], [4.1, -0.3]),
        ([0.7, 2.3], [0.5, 1.25], [0.1, 2.3], [3.1, -0.7]),
        ([2.2, 0.9], [0.77, 0.13], [0.33, 7.1], [1.7, 0.21]),
    ]
]


@pytest.mark.parametrize("name", ["both_walls_e1_ew1", "both_walls_e03_ew03", "right_wall_e1_ew0"])
def test_no_sample_overlaps_beyond_delta_g(name: str) -> None:
    case = R6_CASES[name]
    comp = model.run(request_of(case, n_samples=2001))
    ref = replay(case)
    sc = scale_of(case, ref)
    w = case["widths"]
    for k, t in enumerate(comp.samples_t):
        xs = [comp.samples_x[b][k] for b in range(len(w))]
        delta_g = 8 * EPS * (max(map(abs, xs)) + max(w) + sc.V * t)  # D3's rounding bound
        for i in range(len(w) - 1):
            assert xs[i + 1] - (xs[i] + w[i]) >= -delta_g
        if case.get("left_wall") is not None:
            assert xs[0] - case["left_wall"] >= -delta_g
        if case.get("right_wall") is not None:
            assert case["right_wall"] - (xs[-1] + w[-1]) >= -delta_g


def test_a_touching_start_is_refused() -> None:
    case: dict[str, Any] = {
        "masses": [1.0, 2.0],
        "widths": [0.5, 1.0],
        "x0": [0.0, 0.5],  # gap exactly 0
        "v0": [1.0, 0.0],
        "duration": 1.0,
    }
    with pytest.raises(ValidationError):
        request_of(case)


# ---------------------------------------------------------------------------------------
# D6: the work budget refuses before any work
# ---------------------------------------------------------------------------------------
def _no_engine(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    calls: list[int] = []

    def stub(*args: Any, **kwargs: Any) -> Any:
        calls.append(1)
        raise AssertionError("the engine ran")

    for target in (engine, model):
        if hasattr(target, "simulate"):
            monkeypatch.setattr(target, "simulate", stub)
    return calls


def test_budget_refuses_before_any_work(monkeypatch: pytest.MonkeyPatch) -> None:
    case = {**TWO}
    request = request_of(case, max_events=11)  # cost 11 * 2 = 22
    assert model.work_cost(request) == 22
    monkeypatch.setattr(model, "WORK_LIMIT", 21)
    calls = _no_engine(monkeypatch)
    with pytest.raises(ModelDomainError) as info:
        model.run(request)
    assert isinstance(info.value.__cause__, WorkBudgetExceededError)
    assert calls == []


def test_budget_admits_a_request_at_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    # Positive control for the stub above: at cost == limit the run reaches the engine.
    request = request_of({**TWO}, max_events=11)
    monkeypatch.setattr(model, "WORK_LIMIT", 22)
    calls = _no_engine(monkeypatch)
    with pytest.raises(AssertionError, match="the engine ran"):
        model.run(request)
    assert calls == [1]


def test_default_budget_admits_the_schema_maximum() -> None:
    # D6: max_events x N <= 50,000 x 4 = 2e5 from the schema bounds
    assert model.WORK_LIMIT == 200_000
    biggest = request_of(
        {
            "masses": [1.0] * 4,
            "widths": [1.0] * 4,
            "x0": [0.0, 2.0, 4.0, 6.0],
            "v0": [0.0] * 4,
            "duration": 1.0,
        },
        max_events=50_000,
    )
    assert model.work_cost(biggest) == 200_000 <= model.WORK_LIMIT
