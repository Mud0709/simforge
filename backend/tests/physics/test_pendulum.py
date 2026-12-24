"""The pendulum at any amplitude against references of other kinds: published elliptic-integral
values, the amplitude and Fourier series, and limits worked by hand."""

from __future__ import annotations

import math

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.pendulum import core, model
from simforge.physics.pendulum.schemas import PRESETS, PendulumRequest
from tests.approx import rel_approx


def _run(**changes: float) -> model.PendulumComputation:
    return model.run(PendulumRequest(**changes, save_experiment=False))


def test_period_at_a_right_angle_is_the_lemniscate_value() -> None:
    """At θ₀ = 90° the parameter is ½ and K(½) = Γ(¼)²/(4√π) = 1.8540746773013719 (DLMF 19.6)."""
    k_half = math.gamma(0.25) ** 2 / (4.0 * math.sqrt(math.pi))
    assert k_half == pytest.approx(1.8540746773013719, rel=1e-15)
    assert core.period_ratio(math.pi / 2) == rel_approx(2.0 / math.pi * k_half, 1e-14)


@pytest.mark.parametrize("deg", [1.0, 5.0, 20.0])
def test_small_swings_follow_the_textbook_series(deg: float) -> None:
    """T/T₀ = 1 + θ²/16 + 11θ⁴/3072 + 173θ⁶/737280 + O(θ⁸); the next term is below θ⁸/40000."""
    a = math.radians(deg)
    series = 1 + a**2 / 16 + 11 * a**4 / 3072 + 173 * a**6 / 737280
    assert abs(core.period_ratio(a) - series) <= a**8 / 40000 + 1e-15


def _agm(a: float, b: float) -> float:
    for _ in range(40):
        a, b = (a + b) / 2, math.sqrt(a * b)
    return a


@pytest.mark.parametrize("deg", [1.0, 90.0, 175.0, 179.0])
def test_the_exact_motion_matches_its_fourier_series(deg: float) -> None:
    """The swing as a sum of cosines, with no elliptic function: with q = exp(-pi K'/K) and
    w = 2 pi/T, theta(t) = 8 sum (-1)^n q^(n+1/2) / ((2n+1)(1 + q^(2n+1))) cos((2n+1) w t).
    K = pi/(2 AGM(1, k')) is worked out here. q < 0.45 even at 179 degrees, so 60 terms reach far
    below rounding. (It follows from the nome series of the Jacobi amplitude.)"""
    a = math.radians(deg)
    k, k1 = math.sin(a / 2), math.cos(a / 2)
    big_k, big_k1 = (math.pi / (2 * _agm(1.0, c)) for c in (k1, k))
    q, w = math.exp(-math.pi * big_k1 / big_k), math.pi / (2 * big_k)
    t = np.linspace(0.0, 9.0, 40)
    n = np.arange(60)[:, None]
    odd = 2 * n + 1
    series = (8 * (-1.0) ** n * q ** (n + 0.5) / (odd * (1 + q**odd)) * np.cos(odd * w * t)).sum(0)
    got, _ = core.exact_motion(a, 1.0, t)
    # Near the top the inverse sine magnifies rounding by 1/cos(a/2), 115 times at 179 degrees.
    assert np.allclose(got, series, rtol=0, atol=2e-13 / k1)


def test_the_speed_is_the_slope_of_the_angle() -> None:
    a, h = math.radians(150.0), 1e-5
    t = np.linspace(0.1, 6.0, 30)
    _, rate = core.exact_motion(a, 1.3, t)
    ahead, behind = core.exact_motion(a, 1.3, t + h)[0], core.exact_motion(a, 1.3, t - h)[0]
    # Central difference: truncation about h²·|θ‴|/6 ~ 1e-10, rounding about ε·θ/h ~ 5e-11.
    assert np.allclose((ahead - behind) / (2 * h), rate, rtol=0, atol=1e-8)


def test_hand_worked_run_released_level_with_the_pivot() -> None:
    """l = 1 m, g = 10 N/kg, m = 0.5 kg from 90°: falls 1 m, so v = √20 m/s, E = 5 J, and the rod
    pulls with mg + mv²/l = 5 + 10 = 15 N at the bottom and with nothing at release."""
    p = _run(theta0_deg=90.0, length=1.0, g=10.0, mass=0.5).pendulum
    assert p.max_speed == rel_approx(math.sqrt(20.0), 1e-14)
    assert p.energy == rel_approx(5.0, 1e-14)
    assert p.rod_force_bottom == rel_approx(15.0, 1e-14)
    assert abs(p.rod_force_release) < 1e-15 * 100


def test_the_share_by_which_a_big_swing_is_slower_ignores_length_gravity_and_mass() -> None:
    base = _run(theta0_deg=120.0).pendulum
    for change in ({"length": 7.0}, {"g": 1.62}, {"mass": 50.0}):
        other = _run(theta0_deg=120.0, **change).pendulum
        assert other.period_ratio == base.period_ratio
    assert _run(theta0_deg=120.0, mass=50.0).pendulum.period == base.period


@pytest.mark.parametrize("deg", [1.0, 10.0, 90.0, 135.0, 175.0, 179.0])
@pytest.mark.parametrize(("length", "g"), [(0.05, 30.0), (50.0, 1.0)])
def test_every_check_passes_across_the_page(deg: float, length: float, g: float) -> None:
    c = _run(theta0_deg=deg, length=length, g=g)
    assert [k.id for k in c.checks if not k.passed] == []
    # Three periods, back at the release: the exact angle ends where it began.
    assert c.curves.theta[-1] == pytest.approx(deg, abs=1e-9 / math.cos(math.radians(deg / 2)))
    assert max(c.curves.theta) <= deg * (1 + 1e-12)


def test_a_wrong_force_law_is_caught(monkeypatch: pytest.MonkeyPatch) -> None:
    """Mutation: with sin θ replaced by θ the step-by-step solution must fail the check."""
    right = core.integrate

    def small(theta0: float, w0: float, t: core.FloatArray, *, rtol: float):  # type: ignore[no-untyped-def]
        right(theta0, w0, t, rtol=rtol)
        return theta0 * np.cos(w0 * t), -theta0 * w0 * np.sin(w0 * t)

    monkeypatch.setattr(core, "integrate", small)
    failed = {k.id for k in _run(theta0_deg=30.0).checks if not k.passed}
    assert {"PEND-MOTION", "PEND-ENERGY", "PEND-RETURN"} <= failed


@pytest.mark.parametrize("deg", [0.0, 0.99, 179.5, 180.0, math.nan, math.inf])
def test_refuses_angles_outside_the_page(deg: float) -> None:
    with pytest.raises(ValidationError):
        PendulumRequest(theta0_deg=deg)


def test_presets_are_valid_and_their_notes_hold() -> None:
    ratio = {k: model.run(PendulumRequest(**v)).pendulum.period_ratio for k, v in PRESETS.items()}
    assert ratio["small_swing"] - 1 < 0.002
    assert ratio["level_with_the_pivot"] == pytest.approx(1.18, abs=0.005)
    assert 2.7 < ratio["nearly_upside_down"] < 3.0
    assert ratio["on_the_moon"] == ratio["level_with_the_pivot"]
    assert math.sqrt(9.81 / 1.62) == pytest.approx(2.5, abs=0.05)
