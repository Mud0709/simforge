"""IB module P5: simple harmonic motion (core, model, schema).

References are independent of the code: hand-worked values, the same formulas in 50-digit
``decimal`` arithmetic (with sin and cos from their Taylor series), the complete elliptic
integral from SciPy (``scipy.special.ellipk``, a different algorithm from the AGM), the
known large-angle factors of the pendulum, and hand-worked SHM values.
"""

# ruff: noqa: RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
import math
from decimal import Decimal, getcontext

import pytest
from pydantic import ValidationError
from scipy.special import ellipk

from simforge.foundations.physics.shm import core, model
from simforge.foundations.physics.shm.schemas import (
    PRESETS,
    FoundationsShmRequest,
    PendulumSHM,
    SpringSHM,
)
from tests.approx import rel_approx

getcontext().prec = 50
PI_D = Decimal("3.14159265358979323846264338327950288419716939937510")


def _req(setup: SpringSHM | PendulumSHM) -> FoundationsShmRequest:
    return FoundationsShmRequest(setup=setup, save_experiment=False)


def _sin_d(x: Decimal) -> Decimal:
    """sin by its Taylor series, reduced to |x| ≤ π first (50 digits)."""
    x = (x + PI_D) % (2 * PI_D) - PI_D
    term, total, n = x, x, 1
    while abs(term) > Decimal("1e-60"):
        term *= -x * x / ((2 * n) * (2 * n + 1))
        total += term
        n += 1
    return total


def _cos_d(x: Decimal) -> Decimal:
    return _sin_d(x + PI_D / 2)


def test_hand_worked_spring() -> None:
    # m = 0.5 kg, k = 20 N/m: ω = √40 = 6.32456 rad/s, T = 2π/√40 = 0.993459 s.
    r = model.run(_req(SpringSHM()))
    assert r.shm["omega"] == pytest.approx(6.32456, abs=5e-6)
    assert r.shm["period"] == pytest.approx(0.993459, abs=5e-7)
    # x₀ = 0.1 m: v_max = 0.632456 m/s, a_max = 4 m/s², E = ½·20·0.01 = 0.1 J (k = mω²).
    assert r.shm["max_speed"] == pytest.approx(0.632456, abs=5e-7)
    assert r.shm["max_acceleration"] == rel_approx(4.0, 1e-15)
    assert r.shm["total_energy"] == rel_approx(0.1, 1e-15)


def test_hand_worked_pendulum() -> None:
    # l = 1 m, g = 9.81 N/kg: T = 2π√(1/9.81) = 2.00607 s.
    r = model.run(_req(PendulumSHM()))
    assert r.shm["period"] == pytest.approx(2.00607, abs=5e-6)
    # The seconds pendulum: l = 0.994 m beats seconds, T ≈ 2.000 s.
    s = model.run(_req(PendulumSHM(length=0.994, theta0_deg=5.0)))
    assert s.shm["period"] == pytest.approx(2.000, abs=5e-4)


@pytest.mark.parametrize("x0", [1e-3, 0.1, 2.0])
@pytest.mark.parametrize("omega", [0.03, 1.0, 1000.0])
@pytest.mark.parametrize("phi", [-math.pi, 0.0, 1.0])
def test_formulas_against_decimal(x0: float, omega: float, phi: float) -> None:
    for t in (0.0, 0.37 / omega, 5.1 / omega):
        arg = Decimal(omega) * Decimal(t) + Decimal(phi)
        x_ref = Decimal(x0) * _sin_d(arg)
        v_ref = Decimal(omega) * Decimal(x0) * _cos_d(arg)
        x = core.displacement(x0, omega, phi, t)
        v = core.velocity(x0, omega, phi, t)
        # sin and cos of an argument up to ~8 are within a few ε; the argument's own rounding
        # adds ε·|arg|: 1e-15 times x₀ (absolute) is about 5ε, generous.
        assert abs(x - float(x_ref)) <= 1e-15 * x0 * 8
        assert abs(v - float(v_ref)) <= 1e-15 * omega * x0 * 8
        assert core.acceleration(omega, x) == rel_approx(
            float(-(Decimal(omega) ** 2) * Decimal(x)), 1e-15
        )


def test_speed_at_matches_velocity() -> None:
    # |v| = ω√(x₀² − x²) is the energy equation rearranged: at x = 0 it is ωx₀, at ±x₀ zero.
    assert core.speed_at(0.1, 6.0, 0.0) == rel_approx(0.6, 1e-15)
    assert core.speed_at(0.1, 6.0, 0.1) == 0.0
    # 3-4-5: at x = 0.6x₀ the speed is 0.8ωx₀.
    assert core.speed_at(5.0, 2.0, 3.0) == rel_approx(8.0, 1e-15)


@pytest.mark.parametrize("theta_deg", [1.0, 10.0, 30.0, 60.0, 89.0, 90.0])
def test_exact_pendulum_period_against_scipy_ellipk(theta_deg: float) -> None:
    theta0 = math.radians(theta_deg)
    k2 = math.sin(theta0 / 2) ** 2
    t_ref = 4.0 * math.sqrt(1.0 / 9.81) * float(ellipk(k2))  # SciPy's parameter m = k²
    assert core.pendulum_period_exact(1.0, 9.81, theta0) == rel_approx(t_ref, 1e-14)


def test_known_large_angle_factors() -> None:
    # T/T₀ = 1.0019 at 10°, 1.0732 at 60° and 1.18034 at 90° (standard tables).
    t0 = 2 * math.pi
    assert core.pendulum_period_exact(9.81, 9.81, math.radians(10)) / t0 == pytest.approx(
        1.0019, abs=1e-4
    )
    assert core.pendulum_period_exact(9.81, 9.81, math.radians(60)) / t0 == pytest.approx(
        1.0732, abs=1e-4
    )
    assert core.pendulum_period_exact(9.81, 9.81, math.radians(90)) / t0 == pytest.approx(
        1.18034, abs=1e-5
    )
    # Small θ₀: T ≈ T₀(1 + θ₀²/16), the first term of the series.
    th = 0.01
    assert core.pendulum_period_exact(9.81, 9.81, th) / t0 == pytest.approx(
        1 + th * th / 16, abs=1e-9
    )


def test_pendulum_energy_exact() -> None:
    # mgl(1 − cos θ₀) at 60° is mgl/2; small angles give ½mglθ₀² (the SHM energy).
    assert core.pendulum_energy_exact(2.0, 9.81, 1.5, math.radians(60)) == rel_approx(
        2.0 * 9.81 * 1.5 / 2, 1e-15
    )
    r = model.run(_req(PendulumSHM(theta0_deg=1.0)))
    assert r.shm["energy_exact"] == rel_approx(r.shm["total_energy"], 1e-4)


def test_phase_sets_the_start() -> None:
    r0 = model.run(_req(SpringSHM(phi=0.0)))
    assert r0.shm["x_start"] == 0.0
    assert r0.shm["v_start"] == r0.shm["max_speed"]
    r1 = model.run(_req(SpringSHM(phi=math.pi / 2)))
    assert r1.shm["x_start"] == rel_approx(0.1, 1e-15)
    assert abs(r1.shm["v_start"]) <= 1e-16 * r1.shm["max_speed"] * 8


def test_period_independent_of_amplitude_and_halved_by_4k() -> None:
    small = model.run(_req(SpringSHM(x0=0.01))).shm["period"]
    large = model.run(_req(SpringSHM(x0=1.5))).shm["period"]
    assert small == large
    stiff = model.run(_req(SpringSHM(k=80.0))).shm["period"]
    assert stiff == rel_approx(small / 2, 1e-15)


def test_curves_are_two_periods_with_constant_energy() -> None:
    r = model.run(_req(SpringSHM(phi=0.4)))
    c = r.curves
    assert len(c["t"]) == 161
    assert c["t"][-1] == rel_approx(2 * r.shm["period"], 1e-15)
    e = r.shm["total_energy"]
    assert all(abs(k + p - e) <= 1e-14 * e for k, p in zip(c["ek"], c["ep"], strict=True))
    # The engine's resampled x is close to the closed form (dense output, not the step nodes).
    assert max(abs(a - b) for a, b in zip(c["x"], c["x_engine"], strict=True)) < 1e-6 * 0.1


@pytest.mark.parametrize("name", list(PRESETS))
def test_presets_pass_every_check(name: str) -> None:
    r = model.run(FoundationsShmRequest.model_validate({**PRESETS[name], "save_experiment": False}))
    assert all(c.passed for c in r.checks), [(c.id, c.value) for c in r.checks]


def test_check_ratios_on_a_grid_are_small() -> None:
    """Observed, for SCIENTIFIC_VALIDATION.md: the largest check ratio on a corner grid."""
    worst: dict[str, float] = {}
    for m, k, x0, phi in itertools.product(
        [0.01, 1.0, 100.0], [0.1, 20.0, 1e4], [1e-3, 2.0], [-math.pi, 0.0, 2.0]
    ):
        for c in model.run(_req(SpringSHM(m=m, k=k, x0=x0, phi=phi))).checks:
            worst[c.id] = max(worst.get(c.id, 0.0), c.value)
    for length, g, th in itertools.product([0.05, 50.0], [1.0, 30.0], [0.5, 30.0, 90.0]):
        for c in model.run(_req(PendulumSHM(length=length, g=g, theta0_deg=th))).checks:
            worst[c.id] = max(worst.get(c.id, 0.0), c.value)
    assert max(worst.values()) <= 0.5, worst  # observed 2026-12-05 well below; margin of 2


def test_large_angle_is_noted() -> None:
    r = model.run(_req(PendulumSHM(theta0_deg=60.0)))
    assert r.shm["period_error"] == pytest.approx(0.0682, abs=5e-4)
    assert any("not SHM" in n for n in r.notes)
    assert not any("not SHM" in n for n in model.run(_req(PendulumSHM())).notes)


@pytest.mark.parametrize(
    ("setup", "fragment"),
    [
        ({"kind": "spring", "m": 0.0}, "m"),
        ({"kind": "spring", "k": 1e5}, "k"),
        ({"kind": "spring", "x0": float("nan")}, "x0"),
        ({"kind": "spring", "phi": 4.0}, "phi"),
        ({"kind": "pendulum", "theta0_deg": 0.0}, "theta0_deg"),
        ({"kind": "pendulum", "theta0_deg": 5e-324}, "theta0_deg"),
        ({"kind": "pendulum", "theta0_deg": 95.0}, "theta0_deg"),
        ({"kind": "pendulum", "length": float("inf")}, "length"),
    ],
)
def test_schema_refusals(setup: dict[str, object], fragment: str) -> None:
    with pytest.raises(ValidationError, match=fragment):
        FoundationsShmRequest.model_validate({"setup": setup})
