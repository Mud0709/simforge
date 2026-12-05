"""IB module P1: kinematics and motion graphs (core, model, schema).

References are independent of the code: hand-worked values, the suvat equations evaluated in
exact ``fractions.Fraction`` arithmetic, the quadratic formula in 50-digit ``decimal``, and
the known properties of projectiles (45° maximises the level-ground range; complementary
angles give equal ranges; a horizontal launch lands after √(2h/g) whatever the speed).
"""

# ruff: noqa: RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
import math
from decimal import Decimal, localcontext
from fractions import Fraction

import pytest
from pydantic import ValidationError

from simforge.foundations.physics.kinematics import core, model
from simforge.foundations.physics.kinematics.schemas import (
    PRESETS,
    FoundationsKinematicsRequest,
    LineMotion,
    ProjectileMotion,
)
from tests.approx import rel_approx

F = Fraction


def _req(setup: LineMotion | ProjectileMotion) -> FoundationsKinematicsRequest:
    return FoundationsKinematicsRequest(setup=setup, save_experiment=False)


def test_hand_worked_line() -> None:
    # u = 4 m/s, a = −2 m/s², T = 5 s: v = 4 − 10 = −6 m/s; s = 20 − 25 = −5 m. It stops at
    # t = 2 s after 4 m, then goes back 9 m: distance 13 m.
    r = model.run(_req(LineMotion()))
    assert r.line is not None
    assert r.line["v_end"] == -6.0
    assert r.line["s_end"] == -5.0
    assert r.line["turnaround_time"] == 2.0
    assert r.line["distance"] == 13.0
    assert r.line["area_under_vt"] == pytest.approx(-5.0, abs=1e-12)
    assert r.line["gradient_mid"] == pytest.approx(-1.0, abs=1e-12)  # v(2.5) = 4 − 5
    # Thrown up at 15 m/s for 3 s: v = 15 − 29.43 = −14.43 m/s, s = 45 − 44.145 = 0.855 m.
    t = model.run(_req(LineMotion(u=15.0, a=-9.81, duration=3.0))).line
    assert t is not None
    assert t["v_end"] == pytest.approx(-14.43, abs=1e-12)
    assert t["s_end"] == pytest.approx(0.855, abs=1e-12)


@pytest.mark.parametrize(
    ("u", "a", "dur"),
    list(
        itertools.product(
            [-100.0, -3.5, 0.0, 4.0, 100.0], [-50.0, -2.0, 0.0, 9.81, 50.0], [0.1, 5.0, 100.0]
        )
    ),
)
def test_suvat_against_fractions(u: float, a: float, dur: float) -> None:
    fu, fa = F(u), F(a)
    for t in (0.0, dur / 3, dur):
        ft = F(t)
        v_ref = fu + fa * ft
        s_ref = fu * ft + fa * ft * ft / 2
        assert v_ref * v_ref == fu * fu + 2 * fa * s_ref  # the identity itself, exactly
        scale = abs(u) + abs(a) * dur
        assert abs(core.velocity(u, a, t) - float(v_ref)) <= 4 * 2**-52 * scale
        assert abs(core.displacement(u, a, t) - float(s_ref)) <= 8 * 2**-52 * scale * dur


def test_distance_against_hand_cases() -> None:
    assert core.distance_travelled(4.0, -2.0, 1.0) == 3.0  # before the turn: |s|
    assert core.distance_travelled(4.0, -2.0, 2.0) == 4.0  # exactly at the turn
    assert core.distance_travelled(0.0, 3.0, 4.0) == 24.0  # from rest, no turn
    assert core.turnaround_time(4.0, 2.0) is None  # same signs: never stops
    assert core.turnaround_time(0.0, 2.0) is None


def test_hand_worked_projectile() -> None:
    # 20 m/s at 45°: u_y = 14.1421 m/s, T = 2u_y/g = 2.88321 s, R = 40.7747 m, H = 10.1937 m.
    p = model.run(_req(ProjectileMotion())).projectile
    assert p is not None
    assert p["time_of_flight"] == pytest.approx(2.88321, abs=5e-6)
    assert p["range"] == pytest.approx(40.7747, abs=5e-5)
    assert p["max_height"] == pytest.approx(10.1937, abs=5e-5)
    assert p["impact_speed"] == pytest.approx(20.0, rel=1e-13)  # level ground: same speed back
    assert p["impact_angle_deg"] == pytest.approx(45.0, rel=1e-12)
    # Horizontally off a 45 m cliff at 20 m/s: t = √(90/9.81) = 3.02891 s, R = 60.578 m.
    c = model.run(_req(ProjectileMotion(angle_deg=0.0, height=45.0))).projectile
    assert c is not None
    assert c["time_of_flight"] == pytest.approx(3.02891, abs=5e-6)
    assert c["range"] == pytest.approx(60.578, abs=5e-4)


@pytest.mark.parametrize("uy", [-150.0, -1.0, 0.0, 1e-3, 30.0, 200.0])
@pytest.mark.parametrize("h", [0.0, 0.5, 1000.0])
def test_flight_time_against_decimal(uy: float, h: float) -> None:
    if h == 0.0 and uy <= 0.0:
        return
    g = 9.81
    with localcontext() as ctx:
        ctx.prec = 50
        d = (Decimal(uy) ** 2 + 2 * Decimal(g) * Decimal(h)).sqrt()
        t_ref = (Decimal(uy) + d) / Decimal(g)
    assert core.flight_time(uy, g, h) == rel_approx(float(t_ref), 1e-15)


def test_range_properties() -> None:
    def rng(angle: float) -> float:
        p = model.run(_req(ProjectileMotion(angle_deg=angle))).projectile
        assert p is not None
        return float(p["range"])

    assert rng(30.0) == rel_approx(rng(60.0), 1e-14)  # complementary angles
    assert rng(45.0) > max(rng(44.0), rng(46.0))
    # Horizontal launch: the time does not depend on the speed.
    t = [
        model.run(_req(ProjectileMotion(speed=v, angle_deg=0.0, height=20.0))).projectile[
            "time_of_flight"
        ]
        for v in (1.0, 50.0)
    ]
    assert t[0] == t[1]


def test_drag_comparison_is_shorter_and_only_when_asked() -> None:
    r = model.run(_req(ProjectileMotion(drag_coefficient=0.05)))
    p = r.projectile
    assert p is not None
    assert p["drag_range"] is not None
    assert 0 < p["drag_range"] < p["range"]
    assert p["drag_max_height"] < p["max_height"]
    assert r.projectile_curves is not None
    assert len(r.projectile_curves["drag_x"]) == 121
    # The highest point is at the apex, even when no sample lands on it (k = 1000 1/s, a flight
    # of about 10⁶ s): y(apex) = h + (vy0 − v_t ln(1 + vy0/v_t))/k with v_t = g/k = 0.001 m/s.
    steep = model.run(
        _req(
            ProjectileMotion(
                speed=200.0, angle_deg=90.0, height=1000.0, g=1.0, mass=0.01, drag_coefficient=10.0
            )
        )
    ).projectile
    assert steep is not None
    k, vt = 1000.0, 0.001
    assert steep["drag_max_height"] == pytest.approx(
        1000.0 + (200.0 - vt * math.log1p(200.0 / vt)) / k, rel=1e-12
    )
    plain = model.run(_req(ProjectileMotion())).projectile
    assert plain is not None
    assert plain["drag_range"] is None


@pytest.mark.parametrize("name", list(PRESETS))
def test_presets_pass_every_check(name: str) -> None:
    r = model.run(
        FoundationsKinematicsRequest.model_validate({**PRESETS[name], "save_experiment": False})
    )
    assert all(c.passed for c in r.checks), [(c.id, c.value) for c in r.checks]


def test_check_ratios_on_a_grid_are_small() -> None:
    """Observed, for SCIENTIFIC_VALIDATION.md: the largest check ratio on a corner grid."""
    worst: dict[str, float] = {}
    for u, a, dur in itertools.product(
        [-100.0, 0.0, 3.3, 100.0], [-50.0, 0.0, 7.1, 50.0], [0.1, 7.0, 100.0]
    ):
        for c in model.run(_req(LineMotion(u=u, a=a, duration=dur))).checks:
            worst[c.id] = max(worst.get(c.id, 0.0), c.value)
    for v, ang, h, g in itertools.product(
        [0.1, 20.0, 200.0], [0.0, 1.0, 45.0, 89.0, 90.0], [0.0, 1000.0], [1.0, 30.0]
    ):
        if h == 0.0 and ang == 0.0:
            continue
        for c in model.run(_req(ProjectileMotion(speed=v, angle_deg=ang, height=h, g=g))).checks:
            worst[c.id] = max(worst.get(c.id, 0.0), c.value)
    assert max(worst.values()) <= 0.5, worst  # observed 2026-12-05 well below; margin of 2


def test_vertical_launch_has_no_range() -> None:
    p = model.run(_req(ProjectileMotion(angle_deg=90.0))).projectile
    assert p is not None
    assert p["ux"] == 0.0
    assert p["range"] == 0.0
    assert p["max_height"] == pytest.approx(400 / (2 * 9.81), rel=1e-14)


@pytest.mark.parametrize(
    ("setup", "fragment"),
    [
        ({"kind": "line", "u": float("nan")}, "u"),
        ({"kind": "line", "duration": 0.0}, "duration"),
        ({"kind": "line", "a": 51.0}, "a"),
        ({"kind": "projectile", "angle_deg": 91.0}, "angle_deg"),
        ({"kind": "projectile", "angle_deg": 0.0, "height": 0.0}, "never leaves"),
        ({"kind": "projectile", "speed": float("inf")}, "speed"),
    ],
)
def test_schema_refusals(setup: dict[str, object], fragment: str) -> None:
    with pytest.raises(ValidationError, match=fragment):
        FoundationsKinematicsRequest.model_validate({"setup": setup})
