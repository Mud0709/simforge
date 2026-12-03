"""Seam 3: collisions on a line over HTTP (roadmap 4.1, slice 2; plan D5-D8, R1-R3).

Expected numbers are independent of the code under test: closed forms worked from the inputs
(the 1 : 1 and default pair collisions, the cradle's pass-along, the R1 two-body outcome with
its energy loss -1/2 mu (1 - e^2) c^2, the wall impulse (1 + e_w) m |v|), Galperin's count
ceil(pi / atan(sqrt(m1/m2))) - 1 computed here in ``decimal`` at 60 digits (pi by Machin's
formula, atan by its Taylor series), and invariants read off the response (kinetic energy of
an elastic run, momentum bookkeeping, sample grid, no overlap). Replay rules are plan D8's,
bounded here from the stored inputs.

Interface under test (routes under ``/api/v1/physics/collisions/line``):

* ``POST .../simulate`` takes ``LineRequest`` and returns ``LineResponse``;
* ``GET .../info`` returns ``MODEL_INFO`` (id ``physics.collisions.line``, version ``1.0.0``);
* ``GET .../presets`` lists ``{id, note, request}`` for the 8 preset ids;
* the registry entry: stored inputs are the request without ``save_experiment``; ``rebuild``;
  ``tolerances`` with exactly one rule per flattened summary field (D8): the counts,
  ``stopped_reason`` and ``collapse_flag`` exact, every value relative 1e-9 with an absolute
  floor of 1e-9 times the run's scale.
"""

from __future__ import annotations

import fnmatch
import json
import math
from decimal import Decimal, localcontext
from itertools import pairwise
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.physics.collisions.schemas import LineRequest
from tests.api.test_replay import flat, replay_url, store_variant

BASE = "/api/v1/physics/collisions/line"
URL = f"{BASE}/simulate"
MODEL_ID = "physics.collisions.line"
EPS = 2.0**-52  # machine epsilon of float64 (the plan's epsilon)
U = 2.0**-53  # unit roundoff
PRESET_IDS = {
    "equal_masses",
    "newtons_cradle",
    "pi_billiard_1",
    "pi_billiard_100",
    "pi_billiard_10000",
    "pi_billiard_1000000",
    "inelastic_pair",
    "three_body_collapse",
}
INPUT_FIELDS = {
    "blocks",
    "left_wall",
    "right_wall",
    "restitution",
    "wall_restitution",
    "duration",
    "max_events",
    "n_samples",
}
SUMMARY_FIELDS = {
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
EXACT_FIELDS = {
    "events_total",
    "wall_events",
    "simultaneous_events",
    "stopped_reason",
    "collapse_flag",
}


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def block(mass: float, width: float, x0: float, v0: float) -> dict[str, float]:
    return {"mass": mass, "width": width, "x0": x0, "v0": v0}


def all_checks_pass(out: Any) -> None:
    assert {c["id"] for c in out["checks"]} == {"CL-C1", "CL-C2", "CL-C3", "CL-C4"}
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []


# --- independent reference: Galperin's count (R3) -------------------------------------------


def _atan_taylor(x: Decimal) -> Decimal:
    """atan(x) for |x| <= 0.5 by its Taylor series; the tail is below the first omitted term."""
    total, term, k = Decimal(0), x, 0
    x2 = x * x
    while abs(term) > Decimal(10) ** -58:
        total += term / (2 * k + 1)
        term = -term * x2
        k += 1
    return total


def _atan(x: Decimal) -> Decimal:
    """atan by halving the argument (atan x = 2 atan(x / (1 + sqrt(1 + x^2)))) until <= 0.5."""
    halvings = 0
    while x > Decimal("0.5"):
        x = x / (1 + (1 + x * x).sqrt())
        halvings += 1
    return _atan_taylor(x) * 2**halvings


def galperin_count(mass_ratio: int) -> int:
    """ceil(pi / atan(sqrt(m1/m2))) - 1 with m2 = mass_ratio m1, in 60-digit decimal.

    pi = 16 atan(1/5) - 4 atan(1/239) (Machin). The error is far below 1e-50, so the only
    care is an exact integer quotient (1 : 1, where pi / theta is exactly 4): a quotient within
    1e-40 of an integer is taken to be that integer.
    """
    with localcontext() as ctx:
        ctx.prec = 60
        pi = 16 * _atan_taylor(Decimal(1) / 5) - 4 * _atan_taylor(Decimal(1) / 239)
        theta = _atan((Decimal(1) / Decimal(mass_ratio)).sqrt())
        q = pi / theta
        nearest = q.to_integral_value()
        ceil = (
            nearest
            if abs(q - nearest) < Decimal(10) ** -40
            else q.to_integral_value("ROUND_CEILING")
        )
        return int(ceil) - 1


def test_the_reference_gives_the_known_counts() -> None:
    # Plan R3's checks, and the digits of pi: 1 : 100^n gives floor(pi 10^n).
    assert [galperin_count(100**n) for n in range(4)] == [3, 31, 314, 3141]


def billiard(n: int, **extra: Any) -> dict[str, Any]:
    return {
        "blocks": [block(1.0, 1.0, 2.0, 0.0), block(float(100**n), 1.0, 4.0, -1.0)],
        "left_wall": 0.0,
        "duration": 20.0,
        "max_events": 5000,
        **extra,
    }


# --- the default run -------------------------------------------------------------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    out = post(client, {"save_experiment": False})
    assert out["model"]["id"] == MODEL_ID
    assert out["model"]["version"] == "1.0.0"
    # Echoed inputs are the schema defaults (the interface document).
    assert out["blocks"] == [block(1.0, 1.0, 0.0, 1.0), block(3.0, 1.0, 3.0, -1.0)]
    assert (out["left_wall"], out["right_wall"]) == (None, None)
    assert (out["restitution"], out["wall_restitution"]) == (1.0, 1.0)
    assert (out["duration"], out["max_events"], out["n_samples"]) == (10.0, 1000, 401)
    all_checks_pass(out)
    assert out["assumptions"]
    assert out["units"]["mass"] == "kg"
    assert out["units"]["energy"] == "J"
    assert out["metadata"]["run_id"]
    # The only event is at t = 1 = 10 * 40 / 400 (exact), a grid point: no extra sample.
    assert len(out["samples"]["t"]) == 401
    assert out["frames_skip_collisions"] is False


def test_default_run_against_the_closed_form(client: TestClient) -> None:
    # m = 1 and 3, widths 1, left edges 0 and 3, v = +1 and -1, e = 1. The gap is 3 - 1 = 2 m,
    # the closing speed 2 m/s: contact at t = 1 s, A at x = 1, B at x = 2 (A's right edge).
    # R1 (elastic): v_A' = ((1 - 3)(1) + 2 (3)(-1)) / 4 = -2,
    # v_B' = ((3 - 1)(-1) + 2 (1)(1)) / 4 = 0.
    # Then A recedes and B rests: nothing is approaching, so the run ends by "no more events".
    out = post(client, {"save_experiment": False})
    assert out["events_total"] == 1
    assert out["wall_events"] == 0
    assert out["simultaneous_events"] == 0
    assert out["stopped_reason"] == "no_more_events"
    assert out["t_end"] == 10.0  # uniform motion continues to the duration (interface)
    assert out["collapse_flag"] is False
    ev = out["events"][0]
    tol = 8 * EPS  # one event on numbers of order 1: a few roundings
    assert ev["kind"] == "pair"
    assert ev["i"] == 0
    assert abs(ev["t"] - 1.0) <= tol
    assert [abs(a - b) <= tol for a, b in zip(ev["v_after"], [-2.0, 0.0], strict=True)] == [
        True
    ] * 2
    # Impulse on A: J = (1 + e) mu c = 2 (3/4)(2) = 3, pushing A left (A: 1 -> -2 = -3 / 1).
    assert abs(ev["impulse"] - (-3.0)) <= tol
    # Momentum 1 - 3 = -2 is kept, kinetic energy 1/2 + 3/2 = 2 J is kept (e = 1).
    assert abs(out["p0"] - (-2.0)) <= tol
    assert abs(out["p_end"] - (-2.0)) <= tol
    assert abs(out["ke0"] - 2.0) <= tol
    assert abs(out["ke_end"] - 2.0) <= tol
    assert abs(out["dke_total"]) <= tol
    assert abs(out["wall_impulse_total"]) == 0.0
    # Samples: x_A = t then 1 - 2 (t - 1); x_B = 3 - t then 2.
    s = out["samples"]
    assert s["t"][0] == 0.0
    assert abs(s["t"][-1] - 10.0) <= 4 * EPS * 10.0
    for t, xa, xb in zip(s["t"], s["x"][0], s["x"][1], strict=True):
        ref_a = t if t <= 1.0 else 1.0 - 2.0 * (t - 1.0)
        ref_b = 3.0 - t if t <= 1.0 else 2.0
        scale = 16 * EPS * (5.0 + abs(ref_a) + 2.0 * t)  # a few roundings on terms of this size
        assert abs(xa - ref_a) <= scale, (t, xa, ref_a)
        assert abs(xb - ref_b) <= scale, (t, xb, ref_b)


# --- R1 and R2: the two-body outcome, from the inputs ---------------------------------------


def two_body(m1: float, m2: float, v1: float, v2: float, e: float) -> tuple[float, float, float]:
    """R1, the first form of D2: (v1', v2', dKE) with dKE = -1/2 mu (1 - e^2) c^2."""
    v1p = ((m1 - e * m2) * v1 + (1 + e) * m2 * v2) / (m1 + m2)
    v2p = ((m2 - e * m1) * v2 + (1 + e) * m1 * v1) / (m1 + m2)
    mu = m1 * m2 / (m1 + m2)
    return v1p, v2p, -0.5 * mu * (1 - e * e) * (v1 - v2) ** 2


@pytest.mark.parametrize("e", [0.0, 0.3, 0.5, 1.0])
def test_a_pair_follows_r1_and_loses_exactly_half_mu_one_minus_e_squared_c_squared(
    client: TestClient, e: float
) -> None:
    m1, m2, v1, v2 = 2.0, 1.0, 3.0, -1.0
    out = post(
        client,
        {
            "blocks": [block(m1, 1.0, 0.0, v1), block(m2, 0.5, 4.0, v2)],
            "restitution": e,
            "duration": 4.0,
            "save_experiment": False,
        },
    )
    v1p, v2p, dke = two_body(m1, m2, v1, v2, e)
    # Gap 4 - 1 = 3 m at closing speed 4 m/s: t = 0.75 s. Afterwards the closing speed is
    # -e c <= 0, so no second collision: exactly one event.
    assert out["events_total"] == 1
    ev = out["events"][0]
    # A few roundings on numbers of order 10 for one event: 16 eps relative to the largest term.
    tol = 16 * EPS * 10.0
    assert abs(ev["t"] - 0.75) <= tol
    assert ev["v_after"] == pytest.approx([v1p, v2p], rel=0, abs=tol)
    assert abs(ev["dke"] - dke) <= tol
    assert abs(out["dke_total"] - dke) <= tol
    assert abs(out["ke_end"] - out["ke0"] - dke) <= tol
    assert abs(out["ke0"] - (0.5 * m1 * v1**2 + 0.5 * m2 * v2**2)) <= tol
    assert abs(out["p_end"] - (m1 * v1 + m2 * v2)) <= tol  # momentum 5 kg m/s kept
    assert out["wall_events"] == 0
    assert out["wall_impulse_total"] == 0.0
    assert out["stopped_reason"] == "no_more_events"
    # Impulse on block 0: m1 (v1' - v1) = -(1 + e) mu c, negative: it is pushed left.
    assert abs(ev["impulse"] - m1 * (v1p - v1)) <= tol
    assert ev["impulse"] < 0
    # e = 0: both blocks take the common velocity (m1 v1 + m2 v2) / (m1 + m2) = 5/3.
    if e == 0.0:
        assert ev["v_after"][0] == pytest.approx(5 / 3, rel=0, abs=tol)
        assert ev["v_after"][1] == pytest.approx(5 / 3, rel=0, abs=tol)
    all_checks_pass(out)


def test_equal_masses_elastic_exchange_their_velocities(client: TestClient) -> None:
    # R2 with different widths and both blocks moving. Gap = 4 - 0.5 = 3.5 m, c = 3 - (-1) = 4,
    # t = 0.875 s (exact in binary).
    out = post(
        client,
        {
            "blocks": [block(2.0, 0.5, 0.0, 3.0), block(2.0, 1.5, 4.0, -1.0)],
            "duration": 5.0,
            "save_experiment": False,
        },
    )
    assert out["events_total"] == 1
    ev = out["events"][0]
    tol = 16 * EPS * 5.0
    assert abs(ev["t"] - 0.875) <= tol
    assert ev["v_after"] == pytest.approx([-1.0, 3.0], rel=0, abs=tol)
    assert abs(ev["dke"]) <= tol  # elastic: nothing lost
    assert abs(out["ke_end"] - out["ke0"]) <= tol * 10  # KE = 1/2 2 (9 + 1) = 10


def test_the_equal_masses_scene_in_the_samples(client: TestClient) -> None:
    # A (m = 1, w = 1) at x = 0 with v = 2 hits B at rest at x = 3: contact when 1 + 2t = 3,
    # t = 1. Then A rests at x = 2 and B moves at 2 from x = 3.
    out = post(
        client,
        {
            "blocks": [block(1.0, 1.0, 0.0, 2.0), block(1.0, 1.0, 3.0, 0.0)],
            "duration": 4.0,
            "save_experiment": False,
        },
    )
    s = out["samples"]
    assert out["events"][0]["t"] == 1.0
    assert 1.0 in s["t"]  # the event time is a sample (<= 2000 events)
    for k, t in enumerate(s["t"]):
        ref_a = 2.0 * t if t <= 1.0 else 2.0
        ref_b = 3.0 if t <= 1.0 else 3.0 + 2.0 * (t - 1.0)
        tol = 16 * EPS * (5.0 + abs(ref_b))  # a few roundings on terms of this size
        assert abs(s["x"][0][k] - ref_a) <= tol, (t, s["x"][0][k], ref_a)
        assert abs(s["x"][1][k] - ref_b) <= tol, (t, s["x"][1][k], ref_b)
        if abs(t - 1.0) > 1e-9:  # velocities are "just after" an event, so skip the event itself
            va, vb = (2.0, 0.0) if t < 1.0 else (0.0, 2.0)
            assert (s["v"][0][k], s["v"][1][k]) == (va, vb), t
    k1 = s["t"].index(1.0)
    assert (s["v"][0][k1], s["v"][1][k1]) == (0.0, 2.0)  # just after the exchange


def test_newtons_cradle_passes_the_velocity_along_the_line(client: TestClient) -> None:
    # R2 for four equal blocks with gaps 1, 0.1 and 0.1 (edges: 0..1, 2..3, 3.1..4.1, 4.2..).
    # A (v = 1) hits B at t = 1, B hits C 0.1 s later, C hits D 0.1 s after that; each hit
    # exchanges the velocities, so D leaves at v = 1 and the others rest.
    xs = [0.0, 2.0, 3.1, 4.2]
    out = post(
        client,
        {
            "blocks": [
                block(1.0, 1.0, x, v) for x, v in zip(xs, [1.0, 0.0, 0.0, 0.0], strict=True)
            ],
            "duration": 6.0,
            "save_experiment": False,
        },
    )
    assert out["events_total"] == 3
    assert out["simultaneous_events"] == 0
    assert [(e["kind"], e["i"]) for e in out["events"]] == [("pair", 0), ("pair", 1), ("pair", 2)]
    t, expected = 0.0, []
    for i in range(3):
        t += (xs[i + 1] - (xs[i] + 1.0)) / 1.0  # the gap, at closing speed 1
        expected.append(t)
    # Gaps like 3.1 - 3.0 carry an absolute error about eps |x| ~ 1e-15; three events chain it.
    tol = 8 * EPS * 5.0 * 3
    for ev, ref in zip(out["events"], expected, strict=True):
        assert abs(ev["t"] - ref) <= tol, (ev["t"], ref)
    assert out["events"][-1]["v_after"] == pytest.approx([0.0, 0.0, 0.0, 1.0], rel=0, abs=tol)
    assert abs(out["ke_end"] - 0.5) <= tol
    all_checks_pass(out)


@pytest.mark.parametrize(
    ("wall", "x0", "v0", "t_hit", "sign"),
    [
        # Left wall at 0: block edge 2 moving at -2: gap 2, t = 1; the impulse pushes right (+).
        ("left_wall", 2.0, -2.0, 1.0, 1.0),
        # Right wall at 10: right edge 3 moving at +2: gap 7, t = 3.5; the impulse pushes left (-).
        ("right_wall", 2.0, 2.0, 3.5, -1.0),
    ],
)
def test_a_wall_gives_a_signed_impulse_and_loses_the_right_energy(
    client: TestClient, wall: str, x0: float, v0: float, t_hit: float, sign: float
) -> None:
    m, e_w = 1.0, 0.5
    out = post(
        client,
        {
            "blocks": [block(m, 1.0, x0, v0)],
            wall: 0.0 if wall == "left_wall" else 10.0,
            "wall_restitution": e_w,
            "duration": 6.0,
            "save_experiment": False,
        },
    )
    assert out["events_total"] == 1
    assert out["wall_events"] == 1
    ev = out["events"][0]
    assert ev["kind"] == wall
    assert ev["i"] == 0
    tol = 16 * EPS * 10.0
    assert abs(ev["t"] - t_hit) <= tol
    # v' = -e_w v; J = (1 + e_w) m |v| with the sign of the push; dKE = 1/2 m (e_w^2 - 1) v^2.
    assert abs(ev["v_after"][0] - (-e_w * v0)) <= tol
    assert abs(ev["impulse"] - sign * (1 + e_w) * m * abs(v0)) <= tol
    assert abs(ev["dke"] - 0.5 * m * (e_w**2 - 1) * v0**2) <= tol
    # Momentum bookkeeping: P_end - P_0 = the wall impulse.
    assert abs(out["wall_impulse_total"] - ev["impulse"]) <= tol
    assert abs(out["p_end"] - out["p0"] - out["wall_impulse_total"]) <= tol
    all_checks_pass(out)


# --- R3: Galperin's billiard, through the API -------------------------------------------------


@pytest.mark.parametrize("n", [0, 1, 2, 3])
def test_the_billiard_counts_equal_galperins_closed_form(client: TestClient, n: int) -> None:
    out = post(client, {**billiard(n), "save_experiment": False})
    count = galperin_count(100**n)
    assert out["events_total"] == count
    assert out["stopped_reason"] != "event_cap"  # it ended on its own, so the count is complete
    # With one wall and two blocks the events strictly alternate pair, wall, pair, ... (after a
    # pair collision the blocks separate, so the next is the wall, and conversely).
    kinds = [e["kind"] for e in out["events"]]
    assert kinds == ["pair" if i % 2 == 0 else "left_wall" for i in range(len(kinds))]
    assert out["wall_events"] == count // 2
    for ev in out["events"]:
        if ev["kind"] == "left_wall":
            assert ev["impulse"] > 0  # the left wall pushes right
    # Elastic with a wall: kinetic energy 1/2 m2 (1)^2 is kept, to the plan's D9 form
    # 8 eps (events + 1) on its scale.
    ke = 0.5 * 100**n
    assert abs(out["ke0"] - ke) <= 4 * EPS * ke
    assert abs(out["ke_end"] - ke) <= 8 * EPS * (count + 1) * ke
    # P_end - P_0 = the wall impulses (the sum of signed impulses).
    p_scale = math.sqrt(2.0 * ke * (1.0 + 100**n))  # >= every sum of |m v| (Cauchy-Schwarz)
    assert abs(out["p_end"] - out["p0"] - out["wall_impulse_total"]) <= (
        8 * EPS * (count + 1) * p_scale
    )
    all_checks_pass(out)


def test_one_to_one_ends_with_the_closed_form_velocities(client: TestClient) -> None:
    # 1 : 1, elastic: B hits A (B stops, A moves left), A bounces off the wall, A hits B again
    # (A stops, B moves right at the original speed): v_end = (0, +1), three events.
    out = post(client, {**billiard(0), "save_experiment": False})
    assert out["events_total"] == 3
    assert out["events"][-1]["v_after"] == pytest.approx([0.0, 1.0], rel=0, abs=16 * EPS)
    assert out["wall_events"] == 1
    # The wall gave A the impulse 2 m |v| = 2, and P goes from -1 to +1.
    assert abs(out["wall_impulse_total"] - 2.0) <= 16 * EPS
    assert abs(out["p0"] - (-1.0)) <= 4 * EPS
    assert abs(out["p_end"] - 1.0) <= 16 * EPS


# --- D5: output size and samples --------------------------------------------------------------


def grid(t_end: float, n: int) -> list[float]:
    return [t_end * k / (n - 1) for k in range(n)]


def test_samples_hold_the_grid_and_every_event_time_when_events_are_few(
    client: TestClient,
) -> None:
    n = 51
    out = post(client, {**billiard(1), "n_samples": n, "save_experiment": False})
    assert out["events_total"] == 31  # < 2000
    assert out["frames_skip_collisions"] is False
    assert len(out["events"]) == 31
    s = out["samples"]
    times = s["t"]
    assert all(a < b for a, b in pairwise(times))  # sorted, no duplicates
    assert len(times) == len(s["x"][0]) == len(s["x"][1]) == len(s["v"][0]) == len(s["v"][1])
    event_times = {e["t"] for e in out["events"]}
    assert event_times <= set(times)  # every collision instant is a frame
    t_end = out["t_end"]
    g = grid(t_end, n)
    near = 4 * EPS * t_end  # the grid is t_end k / (n - 1): a division and a product, 2 roundings
    # Every grid point is there (or merged with an event time within rounding)...
    assert all(any(abs(t - gk) <= near for t in times) for gk in g)
    # ... and nothing else but event times.
    assert all(t in event_times or any(abs(t - gk) <= near for gk in g) for t in times)
    assert n <= len(times) <= n + 31
    assert times[0] == 0.0
    assert abs(times[-1] - t_end) <= near
    # Invariants at every sample: kinetic energy is conserved (elastic), and nothing overlaps.
    ke0 = 0.5 * 100.0  # 1/2 (100)(1)^2
    v_max = math.sqrt(2 * ke0 / 1.0)  # no block can exceed sqrt(2 KE / m_min)
    delta = 8 * EPS * (4.0 + 1.0 + v_max * t_end)  # D3's rounding bound with |x| <= 4
    for k in range(len(times)):
        ke = 0.5 * 1.0 * s["v"][0][k] ** 2 + 0.5 * 100.0 * s["v"][1][k] ** 2
        assert abs(ke - ke0) <= 8 * EPS * 32 * ke0, (times[k], ke)
        assert s["x"][0][k] - 0.0 >= -delta  # left wall at 0
        assert s["x"][1][k] - (s["x"][0][k] + 1.0) >= -delta  # B right of A


def test_samples_are_the_grid_only_above_2000_events(client: TestClient) -> None:
    # 1 : 10^6 has 3141 events (Galperin), above the 2000 frame cap (D5).
    assert galperin_count(10**6) == 3141 > 2000
    out = post(client, {**billiard(3), "n_samples": 401, "save_experiment": False})
    assert out["events_total"] == 3141
    assert out["frames_skip_collisions"] is True
    assert len(out["events"]) == 2000  # the first 2000 rows
    s = out["samples"]
    assert len(s["t"]) == 401  # the grid only: n_samples
    assert all(len(col) == 401 for col in s["x"] + s["v"])
    g = grid(out["t_end"], 401)
    assert s["t"] == pytest.approx(g, rel=4 * EPS, abs=0)  # two roundings on each grid point
    assert any("frame" in n.lower() or "grid" in n.lower() for n in out["notes"]), out["notes"]
    all_checks_pass(out)


def test_exactly_2000_events_still_get_every_event_time(client: TestClient) -> None:
    # The cap is "at most 2000": cap the run at 2000 events with max_events and the 1:10^6 run.
    out = post(client, {**billiard(3), "max_events": 2000, "save_experiment": False})
    assert out["events_total"] == 2000
    assert out["stopped_reason"] == "event_cap"
    assert out["frames_skip_collisions"] is False
    assert {e["t"] for e in out["events"]} <= set(out["samples"]["t"])
    assert out["t_end"] == out["events"][-1]["t"]  # after event_cap the run ends at the last event


# --- presets ------------------------------------------------------------------------------------


def test_presets_endpoint_lists_the_eight_ids(client: TestClient) -> None:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    presets = strict(r.text)
    assert len(presets) == 8
    assert {p["id"] for p in presets} == PRESET_IDS
    for p in presets:
        assert set(p) >= {"id", "note", "request"}
        assert p["note"].strip()
        LineRequest.model_validate({**p["request"], "save_experiment": False})  # a valid request


def test_every_preset_runs_with_all_checks_passing_and_the_expected_counts(
    client: TestClient,
) -> None:
    presets = {p["id"]: p for p in client.get(f"{BASE}/presets").json()}
    counts = {  # R3 for the billiards (computed above), R2 / R1 by hand for the others
        "pi_billiard_1": galperin_count(1),
        "pi_billiard_100": galperin_count(100),
        "pi_billiard_10000": galperin_count(10**4),
        "pi_billiard_1000000": galperin_count(10**6),
        "equal_masses": 1,
        "newtons_cradle": 3,
        "inelastic_pair": 1,
    }
    for pid, p in presets.items():
        out = post(client, {**p["request"], "save_experiment": False})
        all_checks_pass(out)
        if pid in counts:
            assert out["events_total"] == counts[pid], pid
    skip = post(client, {**presets["pi_billiard_1000000"]["request"], "save_experiment": False})
    assert skip["frames_skip_collisions"] is True
    assert "grid" in presets["pi_billiard_1000000"]["note"].lower()
    assert "suggest" in presets["three_body_collapse"]["note"].lower()


def test_the_three_body_preset_below_the_threshold_ends_with_the_collapse_label(
    client: TestClient,
) -> None:
    # R4 (cited from McNamara and Young 1992): e = 0.05 < 7 - 4 sqrt(3) = 0.0718. The label is
    # a heuristic (D4), so this is a check of the label, not a proof of collapse.
    assert 7 - 4 * math.sqrt(3) > 0.05
    presets = {p["id"]: p for p in client.get(f"{BASE}/presets").json()}
    out = post(client, {**presets["three_body_collapse"]["request"], "save_experiment": False})
    assert out["collapse_flag"] is True
    assert any("collapse" in n.lower() for n in out["notes"]), out["notes"]


# --- stored runs, replay and the registry (D8) -------------------------------------------------


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, {})
    b = post(client, {"save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["events"] == b["events"]  # deterministic: bit-identical floats
    assert a["samples"] == b["samples"]
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    assert client.get(f"/api/v1/experiments/{a['metadata']['run_id']}").status_code == 200
    c = post(client, {"restitution": 0.5, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, billiard(1))
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert set(record["inputs"]) == INPUT_FIELDS
    assert set(flat(record["summary"])) == SUMMARY_FIELDS
    assert record["summary"]["events_total"] == 31
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["events"] == run["events"]
    assert outputs["response"]["samples"] == run["samples"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "blocks": [
            block(2.0, 0.5, 0.0, 1.5),
            block(1.0, 1.0, 3.0, -0.5),
            block(4.0, 2.0, 6.0, 0.0),
        ],
        "left_wall": -2.0,
        "right_wall": 12.0,
        "restitution": 0.8,
        "wall_restitution": 0.6,
        "duration": 7.0,
        "max_events": 77,
        "n_samples": 33,
    }
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults: one pair event, no more events
    billiard(1),  # 31 events, one wall
    billiard(3),  # 3141 events, grid-only samples
    {  # e = 0.3, a pair then more
        "blocks": [block(2.0, 1.0, 0.0, 3.0), block(1.0, 0.5, 4.0, -1.0)],
        "restitution": 0.3,
    },
    {  # inelastic walls and blocks between two walls, ending on the event cap
        "blocks": [block(1.0, 0.5, 1.0, 1.0), block(2.0, 0.5, 3.0, -1.0)],
        "left_wall": 0.0,
        "right_wall": 6.0,
        "restitution": 0.9,
        "wall_restitution": 0.9,
        "max_events": 40,
    },
    {  # three bodies below the collapse threshold
        "blocks": [
            block(1.0, 1.0, 0.0, 1.0),
            block(1.0, 1.0, 2.0, 0.0),
            block(1.0, 1.0, 4.86, 0.125),
        ],
        "restitution": 0.05,
        "duration": 20.0,
    },
]


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


def scale_bounds(inputs: dict[str, Any]) -> dict[str, tuple[float, float]]:
    """(lowest, highest) acceptable run scale per field, from the inputs alone.

    D8's floor is 1e-9 times the largest |p| or KE of the run. Kinetic energy never increases
    (e, e_w <= 1), so every KE is at most KE_0, and by Cauchy-Schwarz every sum of |m v| is at
    most sqrt(2 KE_0 sum m) <= sum(m) max|v_0|. The lowest scale is a quantity that is part of the
    run (the initial KE, the initial |P|, the largest |v_0|).
    """
    b = inputs["blocks"]
    m = [x["mass"] for x in b]
    v = [x["v0"] for x in b]
    ke0 = 0.5 * sum(a * c * c for a, c in zip(m, v, strict=True))
    v_max0 = max(abs(c) for c in v)
    p_hi = sum(m) * v_max0
    ke_hi = 0.5 * sum(m) * v_max0**2
    v_hi = math.sqrt(2 * ke0 / min(m))  # no block is faster than sqrt(2 KE_0 / m_min)
    return {
        "t_end": (0.0, inputs["duration"]),
        "v_end": (v_max0, v_hi),
        "p_end": (abs(sum(a * c for a, c in zip(m, v, strict=True))), p_hi),
        "wall_impulse_total": (0.0, 2 * p_hi),  # |P_end - P_0| <= 2 max|P|
        "ke_end": (ke0, ke_hi),
        "dke_total": (ke0, ke_hi),
    }


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_exactly_one_d8_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    inputs = record["inputs"]
    fields = flat(record["summary"])
    assert set(fields) == SUMMARY_FIELDS
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for field in EXACT_FIELDS:
        assert (rule(rules, field).relative, rule(rules, field).absolute) == (0.0, 0.0), field
    bounds = scale_bounds(inputs)
    for field, (low, high) in bounds.items():
        r = rule(rules, field)
        assert r.relative == 1e-9, field
        # The floor is 1e-9 times a scale of the run; the scale lies between the part of the run
        # we can name and the bound above it (4 u: a product of a few terms in float).
        assert r.absolute > 0.0, field
        assert 1e-9 * low * (1 - 4 * U) <= r.absolute <= 1e-9 * high * (1 + 8 * U), (
            field,
            r.absolute,
            low,
            high,
        )
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


def _set(summary: dict[str, Any], path: str, value: Any) -> dict[str, Any]:
    out = json.loads(json.dumps(summary))
    node = out
    *head, last = path.split(".")
    for k in head:
        node = node[k]
    node[last] = value
    return out


def test_a_tiny_change_in_a_value_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, billiard(1))
    s = record["summary"]
    # 1e-12 relative is far below the plan's 1e-9 relative rule.
    changed = _set(s, "ke_end", s["ke_end"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "ke_end"


@pytest.mark.parametrize(
    "change",
    [
        lambda s: _set(s, "events_total", s["events_total"] + 1),
        lambda s: _set(s, "wall_events", s["wall_events"] + 1),
        lambda s: _set(s, "simultaneous_events", s["simultaneous_events"] + 1),
        lambda s: _set(s, "stopped_reason", "event_cap"),
        lambda s: _set(s, "collapse_flag", not s["collapse_flag"]),
        lambda s: _set(s, "t_end", s["t_end"] + 1e-3),
        lambda s: _set(s, "v_end", [s["v_end"][0] + 1e-3, *s["v_end"][1:]]),
        lambda s: _set(s, "p_end", s["p_end"] + 1e-3),
        lambda s: _set(s, "ke_end", s["ke_end"] * (1 + 1e-6)),
        lambda s: _set(s, "dke_total", s["dke_total"] + 1e-3),
        lambda s: _set(s, "wall_impulse_total", s["wall_impulse_total"] + 1e-3),
        lambda s: _set(s, "ke_end", None),
        lambda s: {k: v for k, v in s.items() if k != "v_end"},
        lambda s: {},
    ],
    ids=[
        "events_total",
        "wall_events",
        "simultaneous",
        "stopped_reason",
        "collapse_flag",
        "t_end",
        "v_end",
        "p_end",
        "ke_end_1e-6",
        "dke_total",
        "wall_impulse",
        "null",
        "missing",
        "empty",
    ],
)
def test_changes_outside_d8_are_differs_never_a_500(client: TestClient, change: Any) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(
        client, record, summary=change(record["summary"]), output_digest="0" * 64
    )
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "differs"


@pytest.mark.parametrize(
    "inputs_change",
    [
        {"blocks": [block(1.0, 1.0, 0.0, 1.0), block(3.0, 1.0, 1.0, -1.0)]},  # touching now
        {"restitution": 1.5},
        {"max_events": 0},
        {"left_wall": 5.0},  # not around the blocks
    ],
)
def test_stored_inputs_that_no_longer_validate_are_422(
    client: TestClient, inputs_change: dict[str, Any]
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = post(client, {})
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    headline = entry.headline(record["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    assert r.json()["id"] == MODEL_ID
    assert r.json()["version"] == "1.0.0"
