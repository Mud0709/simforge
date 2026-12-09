"""IB module P9: gravitational fields and circular orbits (core, model, schema).

References are independent of the code: the same formulas evaluated in 50-digit ``decimal``
arithmetic, hand-worked values (the Earth's surface field, the geostationary period, the
Earth-Moon null point), and closed forms derived here from vis-viva for the 4.3 engine.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
import math
from decimal import Decimal, getcontext

import pytest
from pydantic import ValidationError

from simforge.foundations.physics.gravity import core, model
from simforge.foundations.physics.gravity.schemas import (
    PRESETS,
    CircularOrbit,
    FieldOnLine,
    FoundationsGravityRequest,
)
from tests.approx import rel_approx

getcontext().prec = 50
G_D = Decimal("6.67430e-11")  # CODATA 2018, written out here
PI_D = Decimal("3.14159265358979323846264338327950288419716939937510")
EPS = 2.0**-52


def _req(setup: CircularOrbit | FieldOnLine) -> FoundationsGravityRequest:
    return FoundationsGravityRequest(setup=setup, save_experiment=False)


# A handful of roundings and one square root: 1e-14 relative is about 45 ε, generous.
REL = 1e-14
MASSES = [1e15, 7.346e22, 5.972e24, 1.989e30, 1e32]
RADII = [1.0e3, 6.771e6, 4.2164e7, 1.496e11, 1e13]


@pytest.mark.parametrize(("big_m", "r"), list(itertools.product(MASSES, RADII)))
def test_formulas_against_decimal(big_m: float, r: float) -> None:
    gm = G_D * Decimal(big_m)
    rd = Decimal(r)
    assert core.field_strength(big_m, r) == rel_approx(float(gm / rd**2), REL)
    assert core.orbital_speed(big_m, r) == rel_approx(float((gm / rd).sqrt()), REL)
    assert core.period(big_m, r) == rel_approx(float(2 * PI_D * (rd**3 / gm).sqrt()), REL)
    assert core.potential(big_m, r) == rel_approx(float(-gm / rd), REL)
    assert core.escape_speed(big_m, r) == rel_approx(float((2 * gm / rd).sqrt()), REL)
    m = 1234.5
    md = Decimal(m)
    assert core.force(big_m, m, r) == rel_approx(float(gm * md / rd**2), REL)
    assert core.potential_energy(big_m, m, r) == rel_approx(float(-gm * md / rd), REL)
    assert core.orbital_kinetic_energy(big_m, m, r) == rel_approx(float(gm * md / (2 * rd)), REL)
    assert core.orbital_total_energy(big_m, m, r) == rel_approx(float(-gm * md / (2 * rd)), REL)


def test_hand_worked_values() -> None:
    # The Earth: GM = 6.6743e-11 × 5.972e24 = 3.986e14 m³/s²; g = GM/R² with R = 6.371e6 m.
    assert core.field_strength(5.972e24, 6.371e6) == pytest.approx(9.82, abs=0.005)
    # Escape speed from the surface: √(2GM/R) ≈ 11.19 km/s.
    assert core.escape_speed(5.972e24, 6.371e6) == pytest.approx(11186, abs=5)
    # Geostationary: r = 42 164 km gives one sidereal day, 86 164.1 s, to 0.01 %.
    assert core.period(5.972e24, 4.2164e7) == pytest.approx(86164.1, rel=1e-4)
    # Earth-Moon null point: √(7.346e22/5.972e24) = 0.110908, so x₀ = 3.844e8/1.110908.
    assert core.null_point(5.972e24, 7.346e22, 3.844e8) == pytest.approx(3.46023e8, rel=1e-5)


def test_line_null_point_cancels_in_decimal() -> None:
    m1, m2, d = 5.972e24, 7.346e22, 3.844e8
    x0 = Decimal(core.null_point(m1, m2, d))
    g = G_D * Decimal(m2) / (Decimal(d) - x0) ** 2 - G_D * Decimal(m1) / x0**2
    scale = G_D * Decimal(m1) / x0**2
    assert abs(g / scale) < Decimal("1e-14")
    # The line formulas themselves, at a few points.
    for x in (1e7, 2e8, 3.7e8):
        xd = Decimal(x)
        dd = Decimal(d)
        g_ref = G_D * Decimal(m2) / (dd - xd) ** 2 - G_D * Decimal(m1) / xd**2
        v_ref = -G_D * Decimal(m1) / xd - G_D * Decimal(m2) / (dd - xd)
        assert core.field_on_line(m1, m2, d, x) == rel_approx(float(g_ref), 1e-13)
        assert core.potential_on_line(m1, m2, d, x) == rel_approx(float(v_ref), REL)


@pytest.mark.parametrize("ratio", [1e-21, 1e-6, 1e-3, 0.0122, 0.5, 1.0])
def test_engine_matches_vis_viva_closed_forms(ratio: float) -> None:
    """Started at √(GM/r) with μ = G(M + m), vis-viva gives a = r(M + m)/(M + 2m) and the start
    is the apoapsis, so e = r/a − 1 = m/(M + m), worked here in Decimal."""
    big_m, r = 5.972e24, 1e8
    m = ratio * big_m
    r_ = model.run(_req(CircularOrbit(m=m, r=r, r_new=2e8)))
    o = r_.orbit
    assert o is not None
    md, bmd, rd = Decimal(m), Decimal(big_m), Decimal(r)
    e_ref = md / (bmd + md)
    a_ref = rd * (bmd + md) / (bmd + 2 * md)
    t_ref = 2 * PI_D * (a_ref**3 / (G_D * (bmd + md))).sqrt()
    assert abs(o["engine_e"] - float(e_ref)) <= 64 * EPS
    assert o["engine_period"] == rel_approx(float(t_ref), 1e-13)
    assert all(c.passed for c in r_.checks)
    # The IB period ignores the motion of the central body; the difference grows with m/M.
    if ratio < 1e-9:
        assert o["engine_period"] == rel_approx(o["period"], 1e-13)
    else:
        assert o["engine_period"] < o["period"]


def test_orbit_energies_and_changes() -> None:
    big_m, m, big_r, r, r2 = 5.972e24, 1000.0, 6.371e6, 7e6, 4.2164e7
    o = model.run(_req(CircularOrbit(big_m=big_m, radius=big_r, m=m, r=r, r_new=r2))).orbit
    assert o is not None
    gmm = G_D * Decimal(big_m) * Decimal(m)
    # Launch from rest on a non-rotating surface: E_orbit − Ep(R) = −GMm/(2r) + GMm/R.
    launch = -gmm / (2 * Decimal(r)) + gmm / Decimal(big_r)
    assert o["launch_energy"] == rel_approx(float(launch), 1e-13)
    change = gmm / 2 * (1 / Decimal(r) - 1 / Decimal(r2))
    assert o["change_energy"] == rel_approx(float(change), 1e-13)
    assert o["change_energy"] > 0  # a higher orbit needs energy, although it is slower
    assert o["speed_new"] < o["speed"]
    assert o["total_energy"] == rel_approx(-o["kinetic"], 1e-15)


@pytest.mark.parametrize("name", list(PRESETS))
def test_presets_pass_every_check(name: str) -> None:
    r = model.run(
        FoundationsGravityRequest.model_validate({**PRESETS[name], "save_experiment": False})
    )
    assert all(c.passed for c in r.checks), [(c.id, c.value) for c in r.checks]


def test_check_ratios_on_a_grid_are_small() -> None:
    """Observed, for SCIENTIFIC_VALIDATION.md: the largest check ratio on a grid."""
    worst = 0.0
    for big_m, r in itertools.product(MASSES, [7e6, 4.2e7, 1.5e11, 1e13]):
        for radius in (1.0, min(r / 2, 1e10)):
            for m in (1e-3, 1.0, big_m * 1e-3, big_m):
                setup = CircularOrbit(big_m=big_m, radius=radius, m=m, r=r, r_new=min(2 * r, 1e13))
                worst = max(worst, *(c.value for c in model.run(_req(setup)).checks))
    # Line case: equal and very unequal masses and radii, bodies far apart and nearly touching.
    radii = [(1e6, 1e6), (1e10, 1.0), (1.0, 1e10), (5e6, 2e3)]
    for m1, m2 in itertools.product([1e15, 1e20, 6e24, 2e30, 1e32], repeat=2):
        for r1, r2 in radii:
            for gap in (1e-6, 1e-3, 1.0, 100.0):
                d = (r1 + r2) * (1 + gap)
                out = model.run(_req(FieldOnLine(m1=m1, m2=m2, r1=r1, r2=r2, d=min(d, 1e13))))
                worst = max(worst, *(c.value for c in out.checks))
    assert worst <= 0.5  # observed 2026-12-05 well below 1; a margin of 2 is kept


def test_null_point_inside_a_body_is_noted() -> None:
    # Equal masses: x₀ = d/2, inside body 1 when R₁ = 0.6d.
    r = model.run(_req(FieldOnLine(m1=1e24, m2=1e24, r1=6e8, r2=1e8, d=1e9)))
    assert r.line is not None
    assert r.line["null_point"] == 5e8
    assert r.line["null_between_surfaces"] is False
    assert any("inside one of the bodies" in n for n in r.notes)


def test_curves_and_samples() -> None:
    r = model.run(_req(CircularOrbit()))
    assert r.orbit_curves is not None
    assert r.samples is not None
    rs = r.orbit_curves["r"]
    assert rs[0] == 6.371e6
    assert rs[-1] == 1.5 * 4.2164e7
    assert all(a < b for a, b in itertools.pairwise(rs))
    # The orbit closes after one engine period, and the radius stays r (m ≪ M).
    s = r.samples
    for k in (0, len(s["t"]) // 3, -1):
        rad = math.hypot(s["x2"][k] - s["x1"][k], s["y2"][k] - s["y1"][k])
        assert rad == rel_approx(6.791e6, 1e-12)


@pytest.mark.parametrize(
    ("setup", "fragment"),
    [
        ({"kind": "circular_orbit", "r": 6e6}, "larger than the body's radius"),
        ({"kind": "circular_orbit", "r_new": 1e6}, "r_new"),
        ({"kind": "circular_orbit", "m": 1e25}, "must not exceed the central mass"),
        ({"kind": "circular_orbit", "big_m": 1e14}, "big_m"),
        ({"kind": "field_on_line", "d": 7e6}, "overlap"),
    ],
)
def test_schema_refusals(setup: dict[str, object], fragment: str) -> None:
    with pytest.raises(ValidationError, match=fragment):
        FoundationsGravityRequest.model_validate({"setup": setup})


def test_relativistic_inputs_are_noted() -> None:
    # M = 1e32 kg inside R = 1e3 m: √(2GM/R) = √(2·6.6743e-11·1e32/1e3) ≈ 1.16e8 m/s ≈ 0.39c.
    r = model.run(_req(CircularOrbit(big_m=1e32, radius=1e3, m=1.0, r=2e3, r_new=4e3)))
    assert any("general relativity" in n for n in r.notes)
    # The Earth is far from it: √(2GM/R) ≈ 11.2 km/s.
    assert not any("general relativity" in n for n in model.run(_req(CircularOrbit())).notes)
