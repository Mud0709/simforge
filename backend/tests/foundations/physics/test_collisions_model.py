"""IB module P3 model: per-run checks on a corner grid, a planted mutant, pulse, frames (plan S4).

References: the expected outcomes are worked out here in exact ``Fraction`` arithmetic from the
defining laws (momentum conservation and Newton's restitution law), not taken from the core.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
import math
from fractions import Fraction

import pytest

from simforge.core.errors import ModelDomainError
from simforge.foundations.physics.collisions import core, model
from simforge.foundations.physics.collisions.schemas import (
    Collision1D,
    Collision2D,
    Explosion1D,
    FoundationsCollisionsRequest,
)
from tests.approx import rel_approx

EPS = 2.0**-52
MASSES = [0.01, 1.0, 1000.0]  # mass ratios up to 10⁵ both ways (the D15 limit)
VELS = [-100.0, -3.7, 0.0, 2.5, 100.0]
ES = [0.0, 0.3, 1.0]


def _req(
    setup: Collision1D | Explosion1D | Collision2D, dt: float = 0.1
) -> FoundationsCollisionsRequest:
    return FoundationsCollisionsRequest(setup=setup, contact_time=dt, save_experiment=False)


def _exact_1d(m1: float, m2: float, u1: float, u2: float, e: float) -> tuple[float, float]:
    """Solve m1v1 + m2v2 = m1u1 + m2u2 and v2 − v1 = e(u1 − u2) by elimination, exactly."""
    q = [Fraction(x) for x in (m1, m2, u1, u2, e)]
    m1_, m2_, u1_, u2_, e_ = q
    p = m1_ * u1_ + m2_ * u2_
    sep = e_ * (u1_ - u2_)
    v1 = (p - m2_ * sep) / (m1_ + m2_)
    return float(v1), float(v1 + sep)


CORNERS_1D = [
    (m1, m2, u1, u2, e)
    for m1, m2 in itertools.product(MASSES, repeat=2)
    for u1, u2 in itertools.product(VELS, repeat=2)
    if u1 > u2
    for e in ES
]


@pytest.mark.parametrize("case", CORNERS_1D)
def test_corner_grid_1d(case: tuple[float, float, float, float, float]) -> None:
    m1, m2, u1, u2, e = case
    r = model.run(_req(Collision1D(m1=m1, m2=m2, u1=u1, u2=u2, e=e)))
    assert all(c.passed for c in r.checks if c.passed is not None), [
        (c.id, c.value) for c in r.checks
    ]
    v1, v2 = _exact_1d(*case)
    scale = max(abs(u1), abs(u2))
    # The float answer is within a few ε of the exact one: 16ε of the velocity scale.
    assert abs(r.bodies[0]["v"][0] - v1) <= 16 * EPS * scale
    assert abs(r.bodies[1]["v"][0] - v2) <= 16 * EPS * scale
    # Plan D15 (proved): a 1-D collision never leaves faster than 3·max|u|.
    assert max(abs(v1), abs(v2)) <= 3 * scale
    expected = "elastic" if e == 1.0 else "perfectly_inelastic" if e == 0.0 else "inelastic"
    assert r.outcome == expected
    assert r.ke_change <= 0.0


@pytest.mark.parametrize(("m1", "m2"), list(itertools.product(MASSES, repeat=2)))
@pytest.mark.parametrize("u", [0.0, -2.5, 7.0])
def test_corner_grid_explosion(m1: float, m2: float, u: float) -> None:
    v1 = u - 0.5
    v2 = float((Fraction(m1 + m2) * Fraction(u) - Fraction(m1) * Fraction(v1)) / Fraction(m2))
    if abs(v2) > 1000.0:  # plan D15: refused, never computed past the cap
        with pytest.raises(ModelDomainError, match="v2x"):
            model.run(_req(Explosion1D(m1=m1, m2=m2, u=u, v1=v1)))
        return
    r = model.run(_req(Explosion1D(m1=m1, m2=m2, u=u, v1=v1)))
    assert all(c.passed for c in r.checks), [(c.id, c.value) for c in r.checks]
    assert r.bodies[1]["v"][0] == rel_approx(v2, 1e-15)  # one rounding of an exact quotient
    assert r.ke_change >= 0.0
    assert r.outcome == "explosion"


def test_corner_grid_2d_and_classification() -> None:
    def two_d(
        m1: float,
        m2: float,
        u1: tuple[float, float],
        u2: tuple[float, float],
        v1: tuple[float, float],
    ) -> dict[str, float]:
        return {
            "m1": m1,
            "m2": m2,
            "u1x": u1[0],
            "u1y": u1[1],
            "u2x": u2[0],
            "u2y": u2[1],
            "v1x": v1[0],
            "v1y": v1[1],
        }

    cases = [  # (setup, expected outcome)
        (two_d(1.0, 1.0, (4.0, 0.0), (0.0, 0.0), (2.0, 2.0)), "elastic"),
        (two_d(2.0, 1.0, (3.0, 0.0), (0.0, 6.0), (2.0, 2.0)), "perfectly_inelastic"),
        (two_d(1.0, 1.0, (4.0, 0.0), (0.0, 0.0), (1.0, 1.0)), "inelastic"),
        (two_d(1.0, 1.0, (4.0, 0.0), (0.0, 0.0), (3.0, 3.0)), "energy_gained"),
    ]
    for setup, outcome in cases:
        r = model.run(_req(Collision2D(**setup)))
        assert r.outcome == outcome, setup
        assert all(c.passed for c in r.checks if c.passed is not None)
        if outcome == "energy_gained":
            assert any("stored energy source" in n for n in r.notes)
    # Equal masses, inelastic case by hand: v2 = (3, −1); KE 8 → 1 + 5 = 6 J, so −2 J.
    r = model.run(_req(Collision2D(**cases[2][0])))
    assert r.bodies[1]["v"] == [3.0, -1.0]
    assert r.ke_change == -2.0


def test_2d_large_mass_ratio_checks_pass() -> None:
    # v1 differs from u1 by (1e-3, −5e-4), so v2 changes by at most 1e5 times that: in range.
    for m1, m2 in itertools.permutations([0.01, 1000.0]):
        r = model.run(
            _req(
                Collision2D(
                    m1=m1,
                    m2=m2,
                    u1x=-100.0,
                    u1y=37.0,
                    u2x=0.5,
                    u2y=-99.0,
                    v1x=-100.0 + 1e-3,
                    v1y=37.0 - 5e-4,
                )
            )
        )
        assert all(c.passed for c in r.checks if c.passed is not None)


def test_output_cap_refused() -> None:
    with pytest.raises(ModelDomainError, match="v2x"):
        model.run(_req(Explosion1D(m1=1000.0, m2=0.01, u=0.0, v1=-1.0)))
    with pytest.raises(ModelDomainError, match="v2y"):
        model.run(
            _req(
                Collision2D(
                    m1=1000.0, m2=0.01, u1x=0.0, u1y=0.0, u2x=0.0, u2y=0.0, v1x=0.0, v1y=-1.0
                )
            )
        )


def test_planted_mutant_fails_a_check(monkeypatch: pytest.MonkeyPatch) -> None:
    """u1 and u2 swapped in v2's formula (plan seam 2) must not pass the per-run checks."""

    original = core.collide_1d

    def mutant(m1: float, m2: float, u1: float, u2: float, e: float) -> tuple[float, float]:
        v1, _ = original(m1, m2, u1, u2, e)
        big_v = (m1 * u2 + m2 * u1) / (m1 + m2)  # u1 and u2 swapped
        return v1, big_v + e * m1 * (u1 - u2) / (m1 + m2)

    monkeypatch.setattr(core, "collide_1d", mutant)
    r = model.run(_req(Collision1D(m1=1.0, m2=3.0, u1=4.0, u2=0.0, e=1.0)))
    assert not all(c.passed for c in r.checks)


def test_pulse_area_and_shape() -> None:
    dt = 0.25
    r = model.run(_req(Collision1D(m1=1.0, m2=3.0, u1=4.0, u2=0.0, e=1.0), dt=dt))
    j = 6.0  # the impulse by hand: 3·(2 − 0)
    assert r.impulse_magnitude == j
    assert r.pulse["average_force"] == j / dt
    assert r.pulse["peak_force"] == rel_approx(math.pi / 2 * j / dt, 4 * EPS)
    t, f = r.pulse["t"], r.pulse["force"]
    assert t[0] == 0.0
    assert t[-1] == dt
    assert f[0] == f[-1] == 0.0
    # Area by an independent rule (Simpson on the same samples) is J to about 1e-9 for a
    # smooth pulse with 200 intervals (Simpson's error ~ h⁴): a wide 1e-8 relative bound.
    h = dt / (len(t) - 1)
    simpson = h / 3 * (f[0] + f[-1] + 4 * math.fsum(f[1:-1:2]) + 2 * math.fsum(f[2:-1:2]))
    assert simpson == rel_approx(j, 1e-8)


def test_frames_exact_and_continuous() -> None:
    r = model.run(_req(Collision1D(m1=1.0, m2=3.0, u1=4.0, u2=0.0, e=1.0)))
    fr = r.frames
    assert fr is not None
    assert len(fr["t"]) == 41
    assert fr["t"][0] == -1.0
    assert fr["t"][20] == 0.0
    assert fr["t"][-1] == 1.0
    # Contact at t = 0 at x = 0; slope u before and v after.
    assert fr["x1"][20] == 0.0
    assert fr["x2"][20] == 0.0
    assert fr["x1"][0] == -4.0
    assert fr["x1"][-1] == -2.0
    assert fr["x2"][-1] == 2.0
    # The faces never pass through each other: x1 ≤ x2 at every frame.
    assert all(a <= b for a, b in zip(fr["x1"], fr["x2"], strict=True))
    r2 = model.run(_req(Collision2D()))
    assert r2.frames is None


def test_max_check_ratio_on_grid_is_recorded() -> None:
    """Observed, for SCIENTIFIC_VALIDATION.md: the largest check ratio on the corner grid."""
    worst = 0.0
    for case in CORNERS_1D:
        m1, m2, u1, u2, e = case
        r = model.run(_req(Collision1D(m1=m1, m2=m2, u1=u1, u2=u2, e=e)))
        worst = max(worst, *(c.value for c in r.checks if c.threshold is not None))
    assert worst <= 0.5  # observed 2026-12-05: well below 1; a margin of 2 is kept


def test_rounded_elastic_input_gets_a_note() -> None:
    # Equal masses, u1 = (4, 0), v1 = (3, 1.732 ≈ √3): exact √3 would give an elastic collision
    # at 30°; the rounded input loses about 1.8e-4 J of 8 J, below the 0.1% note threshold.
    r = model.run(
        _req(Collision2D(m1=1.0, m2=1.0, u1x=4.0, u1y=0.0, u2x=0.0, u2y=0.0, v1x=3.0, v1y=1.732))
    )
    assert r.outcome == "inelastic"
    assert any("probably an elastic collision" in n for n in r.notes)
