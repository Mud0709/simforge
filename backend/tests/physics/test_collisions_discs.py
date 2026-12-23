"""Discs in a box: the event-driven engine and the model's checks (roadmap 4.2, slice 1).

Plan ``docs/plans/ROADMAP_4_2_PLAN.md`` (D1-D10, R1-R8). Every reference is independent of
the code under test:

- R1-R3, R5: closed forms (the pair rule's invariants, the 90° rule, the centre-of-mass
  deflection angle, a single disc's geometric series of wall times);
- R6: contact times against a 50-digit ``decimal`` root, with the naive root and the
  ``b² - ac`` discriminant computed here to show that each case separates them;
- R4: 4.1's validated line engine (``engine.simulate``) with the plan's mapping;
- R7: the same algorithm written separately here in 50-digit ``decimal``;
- R8: Galilean invariance (a second run) and elastic time reversal (back to the start);
- invariants: momentum, angular momentum about the box centre, overlap depth against δ_g.

ε = 2**-52 throughout; every tolerance is a stated multiple of ε with its reason.
"""

from __future__ import annotations

import itertools
import math
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal, localcontext
from fractions import Fraction
from typing import Any

import pytest

from simforge.core.errors import ModelDomainError
from simforge.physics.collisions import discs_model, engine, engine_discs
from simforge.physics.collisions.discs_schemas import PRESETS, DiscsRequest
from tests.approx import rel_approx

EPS = 2.0**-52
Vec = tuple[float, float]
WALLS = {"left": (0, 1.0), "right": (0, -1.0), "bottom": (1, 1.0), "top": (1, -1.0)}


def sim(
    m: Sequence[float], r: Sequence[float], p: Sequence[Vec], v: Sequence[Vec], **kw: Any
) -> Any:
    kw.setdefault("e", 1.0)
    kw.setdefault("e_wall", 1.0)
    kw.setdefault("max_events", 200)
    return engine_discs.simulate(m, r, p, v, **kw)


def dot(a: Vec, b: Vec) -> float:
    return a[0] * b[0] + a[1] * b[1]


def cross(a: Vec, b: Vec) -> float:
    return a[0] * b[1] - a[1] * b[0]


def sub(a: Vec, b: Vec) -> Vec:
    return (a[0] - b[0], a[1] - b[1])


def ke(m: Sequence[float], v: Sequence[Vec]) -> float:
    return math.fsum(0.5 * mi * dot(vi, vi) for mi, vi in zip(m, v, strict=True))


def momentum(m: Sequence[float], v: Sequence[Vec]) -> Vec:
    return (
        math.fsum(mi * vi[0] for mi, vi in zip(m, v, strict=True)),
        math.fsum(mi * vi[1] for mi, vi in zip(m, v, strict=True)),
    )


def ang_mom(m: Sequence[float], p: Sequence[Vec], v: Sequence[Vec], o: Vec) -> float:
    return math.fsum(mi * cross(sub(pi, o), vi) for mi, pi, vi in zip(m, p, v, strict=True))


def v_before(res: Any, v0: Sequence[Vec], k: int) -> list[Vec]:
    return list(v0) if k == 0 else list(res.events[k - 1].v_after)


def close(got: Sequence[float], want: Sequence[float], tol: float) -> bool:
    return all(abs(g - w) <= tol for g, w in zip(got, want, strict=True))


def delta_g(m: Sequence[float], r: Sequence[float], v: Sequence[Vec], box: Vec, t: float) -> float:
    # D5: 8ε(L + R_max + V t), V = sqrt(2 KE0 / m_min) bounds every speed (KE never grows)
    big_v = math.sqrt(2.0 * ke(m, v) / min(m))
    return 8 * EPS * (max(box) + max(r) + big_v * t)


def deepest_overlap(res: Any, r: Sequence[float], box: Vec) -> float:
    """Pair and wall overlap after every event, measured here from ``positions``."""
    worst = 0.0
    for ev in res.events:
        q = res.positions(ev.t)
        for a, (x, y) in enumerate(q):
            worst = max(worst, r[a] - x, r[a] - y, x + r[a] - box[0], y + r[a] - box[1])
            for b in range(a + 1, len(q)):
                worst = max(worst, r[a] + r[b] - math.dist(q[a], q[b]))
    return worst


def engine_args(req: DiscsRequest) -> dict[str, Any]:
    d = req.discs
    return {
        "m": [x.mass for x in d],
        "r": [x.radius for x in d],
        "p": [(x.x0, x.y0) for x in d],
        "v": [(x.vx0, x.vy0) for x in d],
        "box": (req.box_width, req.box_height),
        "e": req.restitution,
        "e_wall": req.wall_restitution,
        "duration": req.duration,
        "max_events": req.max_events,
    }


def run_args(a: dict[str, Any]) -> Any:
    kw = {k: a[k] for k in ("box", "e", "e_wall", "duration", "max_events")}
    return sim(a["m"], a["r"], a["p"], a["v"], **kw)


# ---------------------------------------------------------------------------------------
# R6 / D2: the contact time against a 50-digit decimal root
# ---------------------------------------------------------------------------------------
def dec_root(dr: Vec, dv: Vec, sigma: float) -> Decimal:
    """Earlier root of a t² + 2b t + c = 0 from the exact float inputs, 50 digits."""
    with localcontext() as ctx:
        ctx.prec = 50
        dx, dy, vx, vy, s = (Decimal(z) for z in (*dr, *dv, sigma))
        b, a = dx * vx + dy * vy, vx * vx + vy * vy
        c = dx * dx + dy * dy - s * s
        return (-b - (b * b - a * c).sqrt()) / a


def rel_err(got: float, want: Decimal) -> float:
    with localcontext() as ctx:
        ctx.prec = 50
        return float(abs((Decimal(got) - want) / want))


# Dyadic oblique cases: b, c and d = a sigma² - (Δr x Δv)² are exact in float (checked below with
# Fraction), so only √, one addition and one division round: ≤ 1.5ε, 4ε allowed.
DYADIC = [
    ((2.0, 0.5), (-1.0, -0.25), 0.75),
    ((1.5, -1.25), (-0.5, 0.75), 1.0),
    ((-3.0, 0.75), (2.0, 0.125), 1.5),
]


@pytest.mark.parametrize(("dr", "dv", "sigma"), DYADIC)
def test_r6a_exact_input_roots_are_within_a_few_eps(dr: Vec, dv: Vec, sigma: float) -> None:
    fr = [Fraction(z) for z in (*dr, *dv, sigma)]
    d_exact = (fr[2] ** 2 + fr[3] ** 2) * fr[4] ** 2 - (fr[0] * fr[3] - fr[1] * fr[2]) ** 2
    d_float = dot(dv, dv) * sigma * sigma - cross(dr, dv) ** 2
    assert Fraction(d_float) == d_exact > 0  # precondition: exact inputs, a real contact
    t = engine_discs.contact_time(dr, dv, sigma, math.hypot(*dv), 0.0)
    assert t is not None
    assert rel_err(t, dec_root(dr, dv, sigma)) <= 4 * EPS


def test_r6a_the_naive_root_cancels_where_the_stable_root_does_not() -> None:
    # |Δr| = 5 exactly, sigma = 5 - 2^-20 (sigma² exact): c = 10·2^-20 - 2^-40 is exact but
    # tiny next to b² = 49, so √d ≈ -b and (-b - √d)/a cancels about 23 bits (shown here).
    dr, dv, sigma = (3.0, 4.0), (-1.0, -1.0), 5.0 - 2.0**-20
    want = dec_root(dr, dv, sigma)
    b, a, c = dot(dr, dv), dot(dv, dv), dot(dr, dr) - sigma * sigma
    d = a * sigma * sigma - cross(dr, dv) ** 2
    assert rel_err((-b - math.sqrt(d)) / a, want) > 1e4 * EPS  # the naive form fails
    assert rel_err(c / (-b + math.sqrt(d)), want) <= 4 * EPS  # the stable form does not
    t = engine_discs.contact_time(dr, dv, sigma, math.sqrt(2.0), 0.0)
    assert t is not None
    assert rel_err(t, want) <= 4 * EPS  # exact b, c, d: ≤ 1.5ε as above


def test_r6b_nearly_touching_pairs_meet_the_stated_conditioning() -> None:
    # c ≈ 1e-12 sigma²: c itself cancels, so the bound is ε(|Δr|² + sigma²)/|c| (D2) plus the root's
    # own 4ε; the rounding of c is at most ½ε per term of |Δr|² + sigma², so this is not tight.
    sigma = 0.5
    for dr, dv in [((0.3, 0.4000000000003), (-0.2, -0.1)), ((-0.35, 0.3570714214273), (0.3, -0.4))]:
        with localcontext() as ctx:
            ctx.prec = 50
            c = sum(Decimal(z) ** 2 for z in dr) - Decimal(sigma) ** 2
        assert 0 < c < Decimal("1e-11") * Decimal(sigma) ** 2  # precondition: nearly touching
        t = engine_discs.contact_time(dr, dv, sigma, math.hypot(*dv), 0.0)
        assert t is not None
        bound = EPS * (dot(dr, dr) + sigma**2) / float(c) + 4 * EPS
        assert rel_err(t, dec_root(dr, dv, sigma)) <= bound


def test_r6c_a_graze_keeps_its_digits_with_the_cross_product_discriminant() -> None:
    # |Δr| = 1000 m, impact parameter 0.99995sigma: d ≈ 1e-4 a sigma² while b² ≈ 5e5. b² - ac loses
    # ~ε b² to rounding, which √d turns into ~ε|b|/√d ≈ 1e4 ε in t; a sigma² - (Δr x Δv)² loses
    # only ~ε a sigma². Both forms are computed here so the case is shown to separate them.
    dr, dv, sigma = (1000.1, 0.99995), (-0.7, 0.0), 1.0
    want = dec_root(dr, dv, sigma)
    b, a, c = dot(dr, dv), dot(dv, dv), dot(dr, dr) - sigma * sigma
    with localcontext() as ctx:
        ctx.prec = 50
        _dx, dy, vx = Decimal(dr[0]), Decimal(dr[1]), Decimal(dv[0])
        d_dec = vx * vx * (1 - dy * dy)  # a sigma² - (Δy·Δvx)², exact inputs
    d_cross = a * sigma * sigma - cross(dr, dv) ** 2
    d_bac = b * b - a * c
    # a sigma² - (Δr x Δv)² keeps ~ε a sigma² absolute (relative ~ε a sigma²/d, harmless in t
    # since √d ≪ |b|);
    # b² - ac loses ~ε b², about 1e6 times more here.
    assert rel_err(d_bac, d_dec) > 1e4 * rel_err(d_cross, d_dec)
    assert rel_err(c / (-b + math.sqrt(d_bac)), want) > 1e3 * EPS  # b² - ac fails the bound
    t = engine_discs.contact_time(dr, dv, sigma, 0.7, 0.0)
    assert t is not None
    assert rel_err(t, want) <= 8 * EPS  # c rounds (ε), √d, +, / each ½ε; 8ε allowed


def test_contact_time_cases_of_d2() -> None:
    ct = engine_discs.contact_time
    assert ct((3.0, 0.0), (1.0, 0.0), 1.0, 0.0, 1.0) is None  # receding
    assert ct((3.0, 1.0 + 2.0**-26), (-1.0, 0.0), 1.0, 1.0, 0.0) is None  # misses: d < 0
    inside = 1.0 - 2.0**-40  # a hair inside contact
    assert ct((inside, 0.0), (-1.0, 0.0), 1.0, 1.0, 0.0) == 0.0  # approaching: t = 0 exactly
    assert ct((inside, 0.0), (1.0, 0.0), 1.0, 0.0, 1.0) is None  # separating: no repeat
    # The approach floor is b_min = 4ε|Δr|(|v_i| + |v_j|), not 4ε|Δr||Δv|: two discs moving
    # together at 1 m/s with Δv = 4ε m/s have b = -8ε against b_min = 16ε, so no contact.
    assert ct((2.0, 0.0), (-4 * EPS, 0.0), 1.0, 1.0, 1.0) is None
    t = ct((2.0, 0.0), (-16 * EPS, 0.0), 1.0, 1.0, 1.0)  # b = -32ε: approaching
    assert t == rel_approx(1.0 / (16 * EPS), 4 * EPS)


# ---------------------------------------------------------------------------------------
# R1 / D3: the pair rule on unequal masses and radii
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("e", [0.01, 0.3, 1.0])
def test_r1_pair_rule_invariants(e: float) -> None:
    m, r, box = (1.0, 3.0), (0.3, 0.7), (6.0, 4.0)
    p, v = [(1.0, 1.5), (3.0, 2.2)], [(1.0, 0.25), (-0.5, 0.0)]
    res = sim(m, r, p, v, box=box, e=e, duration=5.0, max_events=1)
    ev = res.events[0]
    assert (ev.kind, ev.i, ev.j) == ("pair", 0, 1)
    q, w = res.positions(ev.t), list(ev.v_after)
    dr = sub(q[1], q[0])
    s = math.hypot(*dr)
    # Positions ≤ 4 m with ≤ 4ε relative contact time: |Δr| = sigma to 16ε·4 m.
    assert abs(s - 1.0) <= 64 * EPS
    n = (dr[0] / s, dr[1] / s)
    tg = (-n[1], n[0])
    mu = m[0] * m[1] / (m[0] + m[1])
    u = -dot(sub(v[1], v[0]), n)
    assert u > 0
    # Scale: |v| ≤ 1.1 m/s; n̂ here and in the engine come from the same positions to ~8ε, and
    # each velocity update rounds a few times: 32ε x the speed scale, a 4x margin.
    tol_v = 32 * EPS * 1.5
    assert close(momentum(m, w), momentum(m, v), tol_v * sum(m))
    assert abs(-dot(sub(w[1], w[0]), n) - (-e * u)) <= tol_v  # normal speed reversed by e
    for k in (0, 1):
        assert abs(dot(w[k], tg) - dot(v[k], tg)) <= tol_v  # tangential unchanged
    big_j = (1 + e) * mu * u
    assert close(ev.impulse, (-big_j * n[0], -big_j * n[1]), tol_v * m[1])
    assert close(ev.impulse, (m[0] * (w[0][0] - v[0][0]), m[0] * (w[0][1] - v[0][1])), tol_v * m[1])
    ke0 = ke(m, v)
    formula = -0.5 * mu * (1 - e * e) * u * u
    assert abs(ev.dke - formula) <= 32 * EPS * ke0  # u² rounding chain, 32ε of KE0
    assert abs((ke(m, w) - ke0) - formula) <= 32 * EPS * ke0  # the rule matches its ΔKE
    centre = (box[0] / 2, box[1] / 2)
    lever = sum(mi * math.hypot(*sub(qi, centre)) * 1.5 for mi, qi in zip(m, q, strict=True))
    assert abs(ang_mom(m, q, w, centre) - ang_mom(m, q, v, centre)) <= 32 * EPS * lever


@pytest.mark.parametrize("ratio", [0.2, 0.5, 0.9])
def test_r2_ninety_degree_rule(ratio: float) -> None:
    # Equal masses, e = 1, target at rest, sigma = 1 m, β = ratio·sigma: v1'·v2' = 0, target
    # along n̂ at φ = asin(β/sigma) with speed v cos φ, projectile at speed v sin φ (plan R2).
    beta, v = ratio, 1.0
    res = sim(
        (1.0, 1.0),
        (0.5, 0.5),
        [(0.75, 2.0), (2.75, 2.0 + beta)],
        [(v, 0.0), (0.0, 0.0)],
        box=(4.0, 4.0),
        duration=3.0,
        max_events=1,
    )
    ev = res.events[0]
    assert (ev.kind, ev.i, ev.j) == ("pair", 0, 1)
    v1, v2 = ev.v_after
    sin_phi, cos_phi = beta, math.sqrt(1.0 - beta * beta)
    # Positions ≤ 3.4 m, sigma = 1 m: n̂ carries ≲ 8ε, doubled by J = m(v·n̂)n̂; 32ε of v allowed.
    tol = 32 * EPS * v
    assert abs(dot(v1, v2)) <= tol * v
    assert close(v2, (v * cos_phi * cos_phi, v * cos_phi * sin_phi), tol)
    assert close(v1, (v * sin_phi * sin_phi, -v * sin_phi * cos_phi), tol)


@pytest.mark.parametrize("ratio", [0.3, 0.8])
def test_r3_centre_of_mass_deflection_for_unequal_masses(ratio: float) -> None:
    # Elastic, m = (1, 4) kg, R = (0.3, 0.7) m: the relative velocity turns by
    # θ = π - 2 asin(β/sigma), so cos θ = 2(β/sigma)² - 1 and |sin θ| = 2(β/sigma)√(1 - (β/sigma)²).
    res = sim(
        (1.0, 4.0),
        (0.3, 0.7),
        [(0.5, 2.0), (2.5, 2.0 + ratio)],
        [(1.25, 0.0), (0.0, 0.0)],
        box=(4.0, 4.0),
        duration=3.0,
        max_events=1,
    )
    ev = res.events[0]
    dv0 = (-1.25, 0.0)
    dv1 = sub(ev.v_after[1], ev.v_after[0])
    norm2 = dot(dv0, dv0)
    tol = 32 * EPS  # as R2: n̂ to ~8ε, the update doubles it; relative to |Δv|²
    assert abs(dot(dv1, dv1) / norm2 - 1.0) <= tol
    assert abs(dot(dv0, dv1) / norm2 - (2 * ratio * ratio - 1)) <= tol
    assert abs(abs(cross(dv0, dv1)) / norm2 - 2 * ratio * math.sqrt(1 - ratio * ratio)) <= tol


# ---------------------------------------------------------------------------------------
# R5 / D3: one disc and the walls; corners; signed wall impulses
# ---------------------------------------------------------------------------------------
def wall_series(
    x0: float, vx: float, size: float, rad: float, ew: float, t_max: float, kinds: tuple[str, str]
) -> list[tuple[Decimal, str, Decimal]]:
    """Closed-form hits (time, kind, normal velocity after) on one axis, 50 digits."""
    out: list[tuple[Decimal, str, Decimal]] = []
    with localcontext() as ctx:
        ctx.prec = 50
        x, v, size_d, r_d, e_d = (Decimal(z) for z in (x0, vx, size, rad, ew))
        t = (size_d - r_d - x) / v if v > 0 else (x - r_d) / -v
        k = 0
        while v != 0 and t <= Decimal(t_max):
            v = -e_d * v
            out.append((t, kinds[k % 2] if vx > 0 else kinds[(k + 1) % 2], v))
            k += 1
            if v != 0:
                t += (size_d - 2 * r_d) / abs(v)
    return out


@pytest.mark.parametrize("ew", [0.0, 0.3, 1.0])
def test_r5_single_disc_wall_times_and_reflection(ew: float) -> None:
    m, rad, box, x0, v0, dur = 2.0, 0.25, (4.0, 3.0), (1.0, 1.0), (1.5, 0.5), 20.0
    want = sorted(
        [
            (t, k, (vn, 0))
            for t, k, vn in wall_series(x0[0], v0[0], box[0], rad, ew, dur, ("right", "left"))
        ]
        + [
            (t, k, (vn, 1))
            for t, k, vn in wall_series(x0[1], v0[1], box[1], rad, ew, dur, ("top", "bottom"))
        ]
    )
    res = sim([m], [rad], [x0], [v0], box=box, e_wall=ew, duration=dur)
    assert [ev.kind for ev in res.events] == [k for _, k, _ in want]
    if ew == 0.0:
        assert res.stopped_reason == "no_more_events"
    for k, (ev, (t, _, (vn, ax))) in enumerate(zip(res.events, want, strict=True)):
        vb = v_before(res, [v0], k)[0]
        va = ev.v_after[0]
        # Each event re-derives t from a position ≤ 4 m (½ulp) and a division: 8ε per event,
        # chained, in units of t + L/|v_n| (the position error over the normal speed).
        assert abs(ev.t - float(t)) <= 8 * EPS * (k + 1) * (float(t) + 4.0 / abs(vb[ax]))
        assert abs(va[ax] - float(vn)) <= EPS * (k + 1) * 1.5  # one rounding per bounce
        assert va[1 - ax] == vb[1 - ax]  # the tangential component is untouched
        side, sign = WALLS[ev.kind]
        assert side == ax
        assert ev.j is None
        assert ev.impulse[1 - ax] == 0.0
        assert sign * ev.impulse[ax] > 0
        assert ev.impulse[ax] == rel_approx(m * (va[ax] - vb[ax]), 4 * EPS)
        assert abs(ev.dke + 0.5 * m * (1 - ew * ew) * vb[ax] ** 2) <= 8 * EPS * ke([m], [v0])


@pytest.mark.parametrize("ew", [0.3, 1.0])
@pytest.mark.parametrize(
    ("start", "vel", "kinds"),
    [
        ((2.0, 1.5), (1.0, 2.0), ["right", "top"]),
        ((2.0, 3.5), (-1.0, -2.0), ["left", "bottom"]),
    ],
)
def test_corner_hit_is_two_events_with_an_order_free_outcome(
    ew: float, start: Vec, vel: Vec, kinds: list[str]
) -> None:
    # Box 4 x 5, R = 0.5: both walls are reached at t = 1.5 s exactly (dyadic arithmetic).
    res = sim([1.0], [0.5], [start], [vel], box=(4.0, 5.0), e_wall=ew, duration=2.0)
    assert [ev.kind for ev in res.events] == kinds  # x before y (D6)
    assert [ev.t for ev in res.events] == [1.5, 1.5]
    assert [ev.simultaneous for ev in res.events] == [False, True]
    assert res.simultaneous_events == 1
    # The two components are independent, so either order gives v' = -e_w v (exact here).
    assert res.events[1].v_after[0] == (-ew * vel[0], -ew * vel[1])
    assert res.events[0].impulse == (-(1 + ew) * vel[0], 0.0)
    assert res.events[1].impulse == (0.0, -(1 + ew) * vel[1])


def test_simultaneous_events_resolve_pairs_first_then_walls_and_are_counted() -> None:
    # Two pairs and one wall hit all at t = 0.5 s exactly; disc 0 (the wall) has the lowest
    # index but pairs come first (D6), pairs by (i, j).
    p = [(1.0, 5.0), (1.0, 1.0), (3.0, 1.0), (1.0, 3.0), (3.0, 3.0)]
    v = [(-1.0, 0.0), (1.0, 0.0), (-1.0, 0.0), (1.0, 0.0), (-1.0, 0.0)]
    res = sim([1.0] * 5, [0.5] * 5, p, v, box=(4.0, 6.0), duration=0.75)
    assert [(ev.kind, ev.i, ev.j) for ev in res.events] == [
        ("pair", 1, 2),
        ("pair", 3, 4),
        ("left", 0, None),
    ]
    assert [ev.t for ev in res.events] == [0.5] * 3
    assert [ev.simultaneous for ev in res.events] == [False, True, True]
    assert res.simultaneous_events == 2
    # Head-on, equal masses, exact contact: the velocities exchange exactly.
    assert res.events[-1].v_after == ((1.0, 0.0), (-1.0, 0.0), (1.0, 0.0), (-1.0, 0.0), (1.0, 0.0))


# ---------------------------------------------------------------------------------------
# Presets: the 90° preset, signed wall impulses, momentum and energy books, overlap
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("name", sorted(PRESETS))
def test_presets_keep_their_books_and_stay_within_delta_g(name: str) -> None:
    a = engine_args(DiscsRequest(**PRESETS[name]))
    res = run_args(a)
    m, n_ev = a["m"], len(res.events)
    p0 = momentum(m, a["v"])
    walls = [ev for ev in res.events if ev.kind != "pair"]
    for k, ev in enumerate(res.events):
        if ev.kind == "pair":
            continue
        ax, sign = WALLS[ev.kind]
        vb, va = v_before(res, a["v"], k)[ev.i], ev.v_after[ev.i]
        assert ev.impulse[1 - ax] == 0.0
        assert sign * ev.impulse[ax] >= 0
        assert abs(ev.impulse[ax] - m[ev.i] * (va[ax] - vb[ax])) <= 4 * EPS * m[ev.i] * abs(vb[ax])
    v_end = res.velocities(res.t_end)
    scale_p = math.fsum(mi * math.hypot(*vi) for mi, vi in zip(m, a["v"], strict=True))
    # CD-C1 / CD-C2 recomputed here: 8ε per event of the momentum or energy scale (D10).
    tol_p = 8 * EPS * (n_ev + 1) * scale_p
    for ax in (0, 1):
        wall_sum = math.fsum(ev.impulse[ax] for ev in walls)
        assert abs(momentum(m, v_end)[ax] - p0[ax] - wall_sum) <= tol_p
    dke = math.fsum(ev.dke for ev in res.events)
    assert abs(ke(m, v_end) - ke(m, a["v"]) - dke) <= 8 * EPS * (n_ev + 1) * ke(m, a["v"])
    bound = delta_g(m, a["r"], a["v"], a["box"], res.t_end)
    assert 0.0 <= res.max_overlap <= bound
    assert deepest_overlap(res, a["r"], a["box"]) <= bound
    if a["e"] == 1.0 and a["e_wall"] == 1.0:
        assert not res.collapse_flag


def test_ninety_degrees_preset_leaves_at_a_right_angle() -> None:
    a = engine_args(DiscsRequest(**PRESETS["ninety_degrees"]))
    first = run_args(a).events[0]
    assert first.kind == "pair"
    speed = max(math.hypot(*vi) for vi in a["v"])
    w1, w2 = first.v_after[first.i], first.v_after[first.j]
    assert abs(dot(w1, w2)) <= 64 * EPS * speed**2  # R2; positions ≤ L, n̂ to ~16ε, x2 margin


@pytest.mark.parametrize("name", sorted(PRESETS))
def test_model_checks_pass_on_every_preset(name: str) -> None:
    comp = discs_model.run(DiscsRequest(**PRESETS[name]))
    assert sorted(c.id for c in comp.checks) == ["CD-C1", "CD-C2", "CD-C3", "CD-C4", "CD-C5"]
    assert all(c.passed for c in comp.checks), [(c.id, c.value) for c in comp.checks]


def test_model_summary_matches_its_own_parts() -> None:
    req = DiscsRequest(**PRESETS["wall_bounce"])
    comp = discs_model.run(req)
    s = comp.summary
    keys = {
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
    assert keys <= set(s)
    m = [d.mass for d in req.discs]
    v_end = [tuple(x) for x in s["v_end"]]
    assert s["events_total"] == comp.events_total == len(comp.events)  # ≤ 2,000 rows here
    assert s["stopped_reason"] == comp.stopped_reason
    assert s["collapse_flag"] == comp.collapse_flag
    assert close(s["p_end"], momentum(m, v_end), 4 * EPS * sum(m) * 1e4)
    assert s["ke_end"] == rel_approx(ke(m, v_end), 4 * EPS)
    # One disc: the wall impulse total is the momentum change (CD-C1 by hand, 8ε per event).
    p0 = momentum(m, [(d.vx0, d.vy0) for d in req.discs])
    tol = 8 * EPS * (s["events_total"] + 1) * sum(m) * 1e4
    assert close(s["wall_impulse_total"], sub(tuple(s["p_end"]), p0), tol)


# ---------------------------------------------------------------------------------------
# Mutant guards (Acceptance 5) as regression tests
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("rel", "ratio"), list(itertools.product([1e-11, 2e-11, 3e-11, 5e-11, 1e-10], [0.3, 0.6, 0.9]))
)
def test_fast_pair_moving_together_never_repeats_at_the_same_instant(
    rel: float, ratio: float
) -> None:
    # Two discs at 1e4 m/s, closing at rel m/s, off-centre by ratio·sigma, e = 0.01, far from walls.
    # After a hit two free discs separate for good: at most one pair event. Rounding in Δv is
    # ~ε·1e4 m/s, comparable to rel; a |Δv|-based approach floor repeated at t + 0 (D2).
    g = rel * 0.5
    p = [(1000.0, 5000.0), (1000.0 + math.sqrt(1 - ratio * ratio) + g, 5000.0 + ratio)]
    res = sim(
        [1.0, 2.0],
        [0.5, 0.5],
        p,
        [(1e4, 0.0), (1e4 - rel, 0.0)],
        box=(1e6, 1e4),
        e=0.01,
        duration=1.0,
        max_events=50,
    )
    assert res.stopped_reason == "duration"
    assert sum(ev.kind == "pair" for ev in res.events) <= 1
    assert res.max_overlap <= delta_g([1.0, 2.0], [0.5, 0.5], [(1e4, 0.0)] * 2, (1e6, 1e4), 1.0)


# ---------------------------------------------------------------------------------------
# R4: head-on reduces to 4.1 (closed form; consistency with the line engine)
# ---------------------------------------------------------------------------------------
@pytest.mark.parametrize("e", [0.3, 0.8, 1.0])
def test_r4_head_on_pair_equals_the_1d_closed_form(e: float) -> None:
    m, v = (1.0, 3.0), (2.0, -0.5)
    res = sim(
        m,
        (0.25, 0.5),
        [(1.0, 1.0), (3.0, 1.0)],
        [(v[0], 0.0), (v[1], 0.0)],
        box=(8.0, 2.0),
        e=e,
        duration=1.0,
        max_events=1,
    )
    fm, fv, fe = [Fraction(z) for z in m], [Fraction(z) for z in v], Fraction(e)
    total = fm[0] + fm[1]
    w0 = (fm[0] * fv[0] + fm[1] * fv[1] - fm[1] * fe * (fv[0] - fv[1])) / total
    w1 = (fm[0] * fv[0] + fm[1] * fv[1] + fm[0] * fe * (fv[0] - fv[1])) / total
    got = res.events[0].v_after
    assert got[0][1] == got[1][1] == 0.0  # n̂ = (1, 0) exactly: no y motion appears
    assert close((got[0][0], got[1][0]), (float(w0), float(w1)), 8 * EPS * 2.0)  # few roundings


@pytest.mark.parametrize(("e", "ew"), [(0.8, 1.0), (1.0, 1.0), (0.8, 0.3)])
def test_r4_a_run_on_one_line_matches_the_line_engine(e: float, ew: float) -> None:
    m, r = [1.0, 2.0, 0.5], [0.25, 0.5, 0.3]
    cx, vx, box, dur = [1.0, 4.0, 7.0], [2.0, -0.5, 1.0], (10.0, 3.0), 12.0
    res = sim(
        m,
        r,
        [(x, 1.5) for x in cx],
        [(u, 0.0) for u in vx],
        box=box,
        e=e,
        e_wall=ew,
        duration=dur,
        max_events=12,
    )
    ref = engine.simulate(
        m,
        [2 * x for x in r],
        [x - w for x, w in zip(cx, r, strict=True)],
        vx,
        left_wall=0.0,
        right_wall=box[0],
        e=e,
        e_wall=ew,
        duration=dur,
        max_events=12,
    )
    kind = {"pair": "pair", "left_wall": "left", "right_wall": "right"}
    assert [(ev.kind, ev.i) for ev in res.events] == [(kind[ev.kind], ev.i) for ev in ref.events]
    for k, (got, want) in enumerate(zip(res.events, ref.events, strict=True)):
        vb = vx if k == 0 else ref.events[k - 1].v_after
        u = abs(vb[want.i] - vb[want.i + 1]) if want.kind == "pair" else abs(vb[want.i])
        # 4.1 snaps contacts and uses gaps x_j - x_i - w_i, 4.2 uses √c without snapping: each
        # rounds positions ≤ L = 10 m to ½ulp per event, so a time moves by ~ε L/u (u the
        # closing speed, from 4.1's run). Velocities do not depend on positions in 1-D (n̂ = ±1
        # exactly): only the rule's few roundings per event differ. 16ε per event for both.
        assert abs(got.t - want.t) <= 16 * EPS * (k + 1) * (want.t + box[0] / u)
        assert close([w[0] for w in got.v_after], want.v_after, 16 * EPS * (k + 1) * 2.0)
        assert all(w[1] == 0.0 for w in got.v_after)


# ---------------------------------------------------------------------------------------
# R7: a separate 50-digit decimal replay of the algorithm
# ---------------------------------------------------------------------------------------
@dataclass
class DecEvent:
    t: Decimal
    kind: str
    i: int
    j: int | None
    v_after: list[tuple[Decimal, Decimal]]
    gain: float  # 1 + 2l/(sigma cos φ) for a pair (R8 estimate), 1 for a wall
    cos_phi: float
    margin: Decimal  # time to the next-earliest candidate (separation precondition)
    u: float  # normal closing speed before the event


def dec_replay(
    m: Sequence[float],
    r: Sequence[float],
    p: Sequence[Vec],
    v: Sequence[Vec],
    box: Vec,
    e: float,
    ew: float,
    n_events: int,
) -> list[DecEvent]:
    with localcontext() as ctx:
        ctx.prec = 50
        n = len(m)
        md, rd = [Decimal(z) for z in m], [Decimal(z) for z in r]
        pd = [[Decimal(a), Decimal(b)] for a, b in p]
        vd = [[Decimal(a), Decimal(b)] for a, b in v]
        size, e_d, ew_d = [Decimal(z) for z in box], Decimal(e), Decimal(ew)
        t, last, out = Decimal(0), [Decimal(0)] * n, []
        for _ in range(n_events):
            cands: list[tuple[Decimal, int, int, int | None, str]] = []
            for i, j in itertools.combinations(range(n), 2):
                dx, dy = pd[j][0] - pd[i][0], pd[j][1] - pd[i][1]
                ux, uy = vd[j][0] - vd[i][0], vd[j][1] - vd[i][1]
                b, a = dx * ux + dy * uy, ux * ux + uy * uy
                c = dx * dx + dy * dy - (rd[i] + rd[j]) ** 2
                if b < 0 and b * b - a * c >= 0:
                    cands.append((c / (-b + (b * b - a * c).sqrt()), 0, i, j, "pair"))
            for i in range(n):
                for ax, (lo, hi) in enumerate([("left", "right"), ("bottom", "top")]):
                    u = vd[i][ax]
                    if u < 0:
                        cands.append(((pd[i][ax] - rd[i]) / -u, 1, i, None, lo))
                    elif u > 0:
                        cands.append(((size[ax] - rd[i] - pd[i][ax]) / u, 1, i, None, hi))
            if not cands:
                break
            cands.sort(key=lambda c: c[0])
            dt, _, i, jj, kind = cands[0]
            margin = cands[1][0] - dt if len(cands) > 1 else Decimal(1)
            t += dt
            for k in range(n):
                pd[k] = [pd[k][0] + vd[k][0] * dt, pd[k][1] + vd[k][1] * dt]
            gain, cos_phi = 1.0, 1.0
            if jj is None:
                ax = 0 if kind in ("left", "right") else 1
                speed_n = float(abs(vd[i][ax]))
                vd[i][ax] = -ew_d * vd[i][ax]
            else:
                s = rd[i] + rd[jj]
                nx, ny = (pd[jj][0] - pd[i][0]) / s, (pd[jj][1] - pd[i][1]) / s
                ux, uy = vd[jj][0] - vd[i][0], vd[jj][1] - vd[i][1]
                u = -(ux * nx + uy * ny)
                speed_n = float(u)
                big_j = (1 + e_d) * md[i] * md[jj] / (md[i] + md[jj]) * u
                vd[i] = [vd[i][0] - big_j / md[i] * nx, vd[i][1] - big_j / md[i] * ny]
                vd[jj] = [vd[jj][0] + big_j / md[jj] * nx, vd[jj][1] + big_j / md[jj] * ny]
                cos_phi = float(u / (ux * ux + uy * uy).sqrt())
                flight = float((ux * ux + uy * uy).sqrt() * (t - max(last[i], last[jj])))
                gain = 1.0 + 2.0 * flight / (float(s) * cos_phi)
                last[jj] = t
            last[i] = t
            out.append(
                DecEvent(t, kind, i, jj, [(x, y) for x, y in vd], gain, cos_phi, margin, speed_n)
            )
        return out


R7_CASE: dict[str, Any] = {
    "m": (1.0, 2.5, 0.7),
    "r": (0.3, 0.45, 0.25),
    "p": [(0.8, 0.9), (2.2, 1.6), (3.1, 0.6)],
    "v": [(1.1, 0.35), (-0.4, -0.6), (-0.9, 0.8)],
    "box": (4.0, 3.0),
}


@pytest.mark.parametrize(("e", "ew"), [(1.0, 1.0), (0.3, 0.3), (0.01, 1.0)])
def test_r7_float_run_follows_the_decimal_replay(e: float, ew: float) -> None:
    c, n = R7_CASE, 12
    ref = dec_replay(c["m"], c["r"], c["p"], c["v"], c["box"], e, ew, n)
    assert min(ev.margin for ev in ref) > Decimal("1e-3")  # precondition: well separated
    res = sim(
        c["m"],
        c["r"],
        c["p"],
        c["v"],
        box=c["box"],
        e=e,
        e_wall=ew,
        duration=float(ref[-1].t) + 1e-6,
        max_events=n,
    )
    assert [(ev.kind, ev.i, ev.j) for ev in res.events] == [(ev.kind, ev.i, ev.j) for ev in ref]
    speed = math.sqrt(2 * ke(c["m"], c["v"]) / min(c["m"]))
    growth = 1.0
    for k, (got, want) in enumerate(zip(res.events, ref, strict=True)):
        growth *= want.gain
        # Event-scaled bound (R7): 8ε per event, amplified by the pair geometry (R8's factor),
        # as a position error in units of L + V t; a time moves by that over the event's
        # closing speed u, a velocity by 2V over the smallest sigma = 0.55 m (n̂'s error).
        scale = 8 * EPS * (k + 1) * growth * (4.0 + speed * float(want.t))
        assert abs(got.t - float(want.t)) <= scale / want.u
        flat = [float(z) for w in want.v_after for z in w]
        assert close([z for w in got.v_after for z in w], flat, scale * 2 * speed / 0.55)


# ---------------------------------------------------------------------------------------
# R8: Galilean invariance and time reversal
# ---------------------------------------------------------------------------------------
GAL: dict[str, Any] = {
    "m": (1.0, 2.0, 1.5),
    "r": (0.5, 0.75, 0.6),
    "p": [(48.0, 50.0), (51.0, 50.4), (50.2, 47.5)],
    "v": [(1.0, 0.0), (-0.5, 0.1), (0.1, 0.9)],
    "box": (100.0, 100.0),
}


@pytest.mark.parametrize("e", [1.0, 0.5])
def test_r8a_galilean_boost_shifts_velocities_and_keeps_event_times(e: float) -> None:
    c, big_u, dur = GAL, (0.75, -0.5), 8.0  # no wall within 8 s: |v| + |U| < 3 m/s, gap > 40 m
    base = sim(c["m"], c["r"], c["p"], c["v"], box=c["box"], e=e, duration=dur)
    boosted_v = [(a + big_u[0], b + big_u[1]) for a, b in c["v"]]
    boosted = sim(c["m"], c["r"], c["p"], boosted_v, box=c["box"], e=e, duration=dur)
    assert all(ev.kind == "pair" for ev in base.events)
    assert len(base.events) >= 2
    assert [(ev.i, ev.j) for ev in boosted.events] == [(ev.i, ev.j) for ev in base.events]
    ref = dec_replay(c["m"], c["r"], c["p"], c["v"], c["box"], e, 1.0, len(base.events))
    growth = 1.0
    for k, (a, b) in enumerate(zip(base.events, boosted.events, strict=True)):
        growth *= ref[k].gain
        # Δv and positions round differently in the two frames: 8ε per event, amplified as in
        # R7, positions ≤ 60 m, speeds ≤ 3 m/s, sigma ≥ 1.1 m, closing speeds ≥ 0.3 m/s.
        scale = 8 * EPS * (k + 1) * growth * 60.0
        assert abs(a.t - b.t) <= scale / 0.3
        shifted = [(x - big_u[0], y - big_u[1]) for x, y in b.v_after]
        assert close(
            [z for w in a.v_after for z in w], [z for w in shifted for z in w], scale * 3.0
        )


def test_r8b_elastic_time_reversal_returns_to_the_start() -> None:
    c, n_max, dur = R7_CASE, 10, 2.5
    res = sim(c["m"], c["r"], c["p"], c["v"], box=c["box"], duration=dur, max_events=n_max + 1)
    n = len(res.events)
    ref = dec_replay(c["m"], c["r"], c["p"], c["v"], c["box"], 1.0, 1.0, n)
    # Preconditions (R8b): ≤ 10 events, none simultaneous, cos φ ≥ 0.3 at every collision.
    assert 0 < n <= n_max
    assert res.simultaneous_events == 0
    assert min(ev.cos_phi for ev in ref) >= 0.3
    back_v = [(-a, -b) for a, b in res.velocities(dur)]
    back = sim(
        c["m"], c["r"], res.positions(dur), back_v, box=c["box"], duration=dur, max_events=n_max + 1
    )
    assert len(back.events) == n
    # Estimate, not a bound (near a graze the factor is unbounded): 8ε x Π(1 + 2l/(sigma cos φ))
    # in units of the length scale L + V T.
    speed = math.sqrt(2 * ke(c["m"], c["v"]) / min(c["m"]))
    estimate = 8 * EPS * math.prod(ev.gain for ev in ref) * (4.0 + speed * dur)
    for got, want in zip(back.positions(dur), c["p"], strict=True):
        assert math.dist(got, want) <= estimate
    for got, want in zip(back.velocities(dur), c["v"], strict=True):
        assert math.dist(got, (-want[0], -want[1])) <= estimate * speed / 0.25


# ---------------------------------------------------------------------------------------
# D7: the work budget refuses before any work
# ---------------------------------------------------------------------------------------
def _no_engine(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    calls: list[int] = []

    def stub(*args: Any, **kwargs: Any) -> Any:
        calls.append(1)
        raise AssertionError("the engine ran")

    for target in (engine_discs, discs_model):
        if hasattr(target, "simulate"):
            monkeypatch.setattr(target, "simulate", stub)
    return calls


def test_work_cost_follows_d7() -> None:
    req = DiscsRequest(**{**PRESETS["box_of_eight"], "max_events": 100})
    assert discs_model.work_cost(req) == 100 * (8 * 7 // 2 + 2 * 8)  # 100 x 44


def test_budget_refuses_before_any_work(monkeypatch: pytest.MonkeyPatch) -> None:
    req = DiscsRequest(**{**PRESETS["head_on"], "max_events": 10})
    cost = discs_model.work_cost(req)
    assert cost == 10 * (1 + 4)
    monkeypatch.setattr(discs_model, "WORK_LIMIT_DISCS", cost - 1)
    calls = _no_engine(monkeypatch)
    with pytest.raises(ModelDomainError):
        discs_model.run(req)
    assert calls == []


def test_budget_admits_a_request_at_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    # Positive control for the stub: at cost == limit the run reaches the engine.
    req = DiscsRequest(**{**PRESETS["head_on"], "max_events": 10})
    monkeypatch.setattr(discs_model, "WORK_LIMIT_DISCS", discs_model.work_cost(req))
    calls = _no_engine(monkeypatch)
    with pytest.raises(AssertionError, match="the engine ran"):
        discs_model.run(req)
    assert calls == [1]
