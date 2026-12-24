"""A steady horizontal wind, for both kinds of drag.

References: the textbook solution evaluated in 50-digit decimals; Galileo's rule that someone
drifting with the wind sees still air; the exact vertical flight, reached with a wind equal to the
ball's own horizontal speed; and a separate fixed-step solution written here.
"""

from __future__ import annotations

import math
from decimal import Decimal, getcontext

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.projectile import analytical, model, quadratic_model, quadratic_numerical
from simforge.physics.projectile import quadratic_reference as qr
from simforge.physics.projectile.quadratic_numerical import QuadraticSetup
from simforge.physics.projectile.quadratic_schemas import (
    QuadraticAngleSweepRequest,
    QuadraticDragRequest,
)
from simforge.physics.projectile.schemas import (
    AngleSweepRequest,
    ProjectileRequest,
    SolverSettings,
)
from tests.approx import rel_approx

G = 9.80665


def linear(**p: float) -> model.ProjectileComputation:
    return model.run(ProjectileRequest.model_validate({"parameters": p}))


def quadratic(
    v0: float = 20.0,
    angle: float = 45.0,
    h: float = 0.0,
    c: float = 0.01,
    wind: float = 0.0,
    method: str = "DOP853",
) -> quadratic_model.QuadraticComputation:
    setup = QuadraticSetup(v0, math.radians(angle), h, 1.0, c, G, wind)
    solver = SolverSettings.model_validate({"method": method})
    return quadratic_model.run(setup, solver)


# --- Linear drag: exact -------------------------------------------------------------------


@pytest.mark.parametrize("wind", [-100.0, -7.0, 3.0, 60.0])
@pytest.mark.parametrize("b", ["0.0000001", "0.1", "5"])
def test_exact_position_against_the_textbook_form_in_50_digits(wind: float, b: str) -> None:
    """x = w t + (vx0 - w)(1 - e^(-kt))/k and vx = w + (vx0 - w) e^(-kt), with m = 1 kg.

    At b = 1e-7 that form loses 8 or more figures in float64; the code's must not. A few
    roundings of the terms, whose sizes are at most (v0 + |w|) t, are allowed: 1e-14 of that.
    """
    getcontext().prec = 50
    setup = analytical.ProjectileSetup(20.0, math.radians(35.0), 2.0, 1.0, float(b), G, wind)
    t = 1.75
    k, w, vx0, dt = Decimal(float(b)), Decimal(wind), Decimal(setup.vx0), Decimal(t)
    decay = (-k * dt).exp()
    x, _, vx, _ = analytical.state(setup, np.array([t]))
    scale = (20.0 + abs(wind)) * t
    assert abs(x[0] - float(w * dt + (vx0 - w) * (1 - decay) / k)) < 1e-14 * scale
    assert abs(vx[0] - float(w + (vx0 - w) * decay)) < 1e-14 * scale


def test_with_linear_drag_wind_moves_the_landing_and_nothing_else() -> None:
    still, tail, head = (linear(launch_height=5.0, wind_speed=w) for w in (0.0, 10.0, -10.0))
    for run in (tail, head):
        for q in ("flight_time", "max_height", "apex_time"):
            assert getattr(run.analytical, q) == getattr(still.analytical, q)
    # Range = still-air range + w (T - (1 - e^(-kT))/k), k = 0.1 s^-1: equal and opposite here.
    t = still.analytical.flight_time
    push = 10.0 * (t - (1 - math.exp(-0.1 * t)) / 0.1)
    assert push > 1.0
    assert tail.analytical.range - still.analytical.range == rel_approx(push, 1e-12)
    assert still.analytical.range - head.analytical.range == rel_approx(push, 1e-12)


@pytest.mark.parametrize("run", [linear, quadratic])
def test_wind_does_nothing_without_drag(run) -> None:  # type: ignore[no-untyped-def]
    off = {"drag_coefficient": 0.0} if run is linear else {"c": 0.0}
    name = "wind_speed" if run is linear else "wind"
    still, windy = run(**off), run(**off, **{name: 50.0})
    # The same equations; only the solver's rounding may differ.
    assert windy.numerical.range == rel_approx(still.numerical.range, 1e-9)
    assert windy.numerical.flight_time == rel_approx(still.numerical.flight_time, 1e-9)
    assert windy.series.t[-1] == rel_approx(still.series.t[-1], 1e-9)


def test_a_strong_headwind_brings_the_ball_back_past_the_launcher() -> None:
    r = linear(launch_angle_deg=80.0, drag_coefficient=0.8, wind_speed=-40.0)
    assert r.analytical.range < 0
    assert max(r.series.x_analytical) > 0  # it did set off forwards
    assert r.numerical.range == rel_approx(r.analytical.range, 1e-8)
    assert all(c.passed for c in r.checks)


def test_horizontal_reach_is_the_furthest_point_of_a_turning_flight() -> None:
    setup = analytical.ProjectileSetup(20.0, math.radians(60.0), 0.0, 1.0, 0.5, G, -8.0)
    t_end = analytical.flight_time(setup)
    x = analytical.state(setup, np.linspace(0.0, t_end, 200_001))[0]
    # The peak is flat, so a grid of 2e5 points misses it by about (dt)^2, far below 1e-9.
    assert analytical.horizontal_reach(setup, t_end) == rel_approx(float(np.max(np.abs(x))), 1e-9)


# --- Quadratic drag ------------------------------------------------------------------------


def _rk4_landing(v0: float, angle: float, c: float, wind: float, n: int) -> tuple[float, float]:
    """(range, flight time) from a plain RK4 written here (m = 1 kg, from the ground), landing
    found by a cubic through the last step."""
    a = math.radians(angle)

    def f(s: np.ndarray) -> np.ndarray:
        air = np.array([s[2] - wind, s[3]])
        drag = -c * math.sqrt(air @ air) * air
        return np.array([s[2], s[3], drag[0], drag[1] - G])

    s = np.array([0.0, 0.0, v0 * math.cos(a), v0 * math.sin(a)])
    h = 2 * v0 * math.sin(a) / G / n  # n steps in the drag-free flight time
    t = 0.0
    while True:
        k1 = f(s)
        k2 = f(s + h / 2 * k1)
        k3 = f(s + h / 2 * k2)
        k4 = f(s + h * k3)
        new = s + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
        if new[1] < 0:
            break
        s, t = new, t + h
    # Hermite cubic for y on [0, 1], bisected; x read from its own cubic.
    fs, fn = f(s), f(new)

    def cubic(i: int, u: float) -> float:
        return float(
            (1 + 2 * u) * (1 - u) ** 2 * s[i]
            + u * (1 - u) ** 2 * h * fs[i]
            + u * u * (3 - 2 * u) * new[i]
            - u * u * (1 - u) * h * fn[i]
        )

    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if cubic(1, mid) > 0 else (lo, mid)
    return cubic(0, lo), t + lo * h


@pytest.mark.parametrize("wind", [-25.0, -5.0, 8.0, 40.0])
def test_quadratic_flight_against_a_separate_fixed_step_solution(wind: float) -> None:
    far, late = _rk4_landing(20.0, 45.0, 0.02, wind, 2000)
    r = quadratic(c=0.02, wind=wind).numerical
    # RK4 at 2000 steps is good to about (1/2000)^4 ~ 1e-13 times a constant; DOP853 at
    # rtol = 1e-10 to about 1e-9. 1e-7 leaves a factor of 100.
    assert r.range == rel_approx(far, 1e-7)
    assert r.flight_time == rel_approx(late, 1e-7)


@pytest.mark.parametrize("method", ["DOP853", "RK45", "Radau"])
def test_a_wind_equal_to_the_horizontal_speed_is_an_exact_vertical_flight(method: str) -> None:
    v0, angle, c = 30.0, 50.0, 0.03
    wind = v0 * math.cos(math.radians(angle))
    r = quadratic(v0, angle, 4.0, c, wind, method)
    exact = qr.vertical_flight(v0 * math.sin(math.radians(angle)), 4.0, math.sqrt(G / c), G)
    assert r.vertical_reference is not None
    assert r.numerical.flight_time == rel_approx(exact.flight_time, 1e-7)
    assert r.numerical.max_height == rel_approx(exact.max_height, 1e-7)
    assert r.numerical.range == rel_approx(wind * exact.flight_time, 1e-7)
    assert r.numerical.impact_speed == rel_approx(math.hypot(exact.impact_speed, wind), 1e-7)
    assert {c.id: c.passed for c in r.checks}["vertical_flight_time"] is True


@pytest.mark.parametrize("wind", [-30.0, 12.0, 45.0])
def test_someone_drifting_with_the_wind_sees_still_air(wind: float) -> None:
    v0, angle = 25.0, math.radians(40.0)
    vx, vy = v0 * math.cos(angle) - wind, v0 * math.sin(angle)
    seen = quadratic(math.hypot(vx, vy), math.degrees(math.atan2(vy, abs(vx))), 3.0, 0.015)
    r = quadratic(v0, 40.0, 3.0, 0.015, wind).numerical
    assert r.flight_time == rel_approx(seen.numerical.flight_time, 1e-8)
    assert r.max_height == rel_approx(seen.numerical.max_height, 1e-8)
    drift = math.copysign(seen.numerical.range, vx) + wind * r.flight_time
    assert abs(r.range - drift) < 1e-7


def test_quadratic_wind_changes_the_flight_time_too() -> None:
    """Unlike linear drag: |v| couples the directions, so any speed through the air resists the
    climb as well."""
    assert quadratic(wind=-20.0).numerical.max_height < quadratic().numerical.max_height


# --- Checks, limits ---------------------------------------------------------------------------


@pytest.mark.parametrize("method", ["DOP853", "RK45", "Radau"])
@pytest.mark.parametrize("wind", [-100.0, -1.0, 14.0, 100.0])
def test_every_run_passes_its_own_checks(method: str, wind: float) -> None:
    p = {"initial_speed": 20.0, "launch_height": 10.0, "wind_speed": wind}
    r = model.run(ProjectileRequest.model_validate({"parameters": p, "solver": {"method": method}}))
    assert all(c.passed for c in r.checks)
    checks = quadratic(h=10.0, wind=wind, method=method).checks
    assert all(c.passed is not False for c in checks)
    assert {c.id: c.passed for c in checks}["energy_balance"] is True


def test_a_wrong_force_in_a_wind_fails_the_energy_balance(monkeypatch: pytest.MonkeyPatch) -> None:
    real = quadratic_numerical.drag_acceleration
    monkeypatch.setattr(
        quadratic_numerical, "drag_acceleration", lambda vx, vy, k: real(vx, vy, 1.001 * k)
    )
    checks = {c.id: c.passed for c in quadratic(wind=-15.0).checks}
    assert checks["energy_balance"] is False
    assert checks["hodograph_invariant"] is False


def test_limits_and_who_takes_a_wind() -> None:
    for wind in (100.1, -100.1, math.inf, math.nan):
        with pytest.raises(ValidationError):
            ProjectileRequest.model_validate({"parameters": {"wind_speed": wind}})
        with pytest.raises(ValidationError):
            QuadraticDragRequest.model_validate({"parameters": {"wind_speed": wind}})
    # The wind counts towards the drag rate: 9000 x 1 s^-1 passes, 9000 x 11 does not.
    rate = {"initial_speed": 1.0, "drag_constant": 9000.0, "launch_height": 1.0}
    solver = {"atol": 1e-14}
    QuadraticDragRequest.model_validate({"parameters": rate, "solver": solver})
    with pytest.raises(ValidationError, match="in this wind"):
        QuadraticDragRequest.model_validate(
            {"parameters": {**rate, "wind_speed": -10.0}, "solver": solver}
        )
    # The angle sweeps are for still air and refuse a wind instead of ignoring it.
    for sweep in (AngleSweepRequest, QuadraticAngleSweepRequest):
        with pytest.raises(ValidationError):
            sweep.model_validate({"parameters": {"wind_speed": 5.0}})
