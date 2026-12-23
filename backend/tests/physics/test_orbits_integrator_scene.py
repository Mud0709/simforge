"""The integrators' planets, frame by frame, against references that use no integrator: closed
forms for the frame times, a hand-made cubic for the drawing between steps, and the circle."""

from __future__ import annotations

import math

import numpy as np
import pytest

from simforge.physics.orbits import integrator_model as model
from simforge.physics.orbits import integrator_study as study
from simforge.physics.orbits.integrator_schemas import OrbitIntegratorRequest
from tests.approx import rel_approx

# mu = G (m1 + m2) with a circular orbit of radius R: v = sqrt(mu / R), T = 2 pi R / v.
G = 6.6743e-11
M = 1.989e30
R = 1.5e11


def _circle(**changes: object) -> OrbitIntegratorRequest:
    v = math.sqrt(G * (M + 1.0) / R)
    base = {"m1": M, "m2": 1.0, "x0": R, "y0": 0.0, "vx0": 0.0, "vy0": v}
    return OrbitIntegratorRequest.model_validate({**base, **changes})


def test_frames_are_equally_spaced_and_a_long_run_keeps_its_two_ends() -> None:
    assert study.frame_orbits(2, 4, 10).tolist() == [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
    assert study.frame_orbits(20, 1, 10).tolist() == list(range(21))
    # 21 orbits: 0 to 10 and 11 to 21, whole orbits at each end.
    assert study.frame_orbits(21, 1, 10).tolist() == list(range(22))
    assert study.frame_orbits(200, 1, 2).tolist() == [0, 1, 2, 198, 199, 200]


def test_between_steps_a_cubic_motion_is_drawn_exactly() -> None:
    """The cubic through two positions and two velocities is unique, so a motion that is itself
    cubic in time comes back to rounding wherever the frames fall."""
    n, h = 5, 0.7
    t = np.arange(n + 1) * h
    x, vx = 1 + 2 * t - 3 * t**2 + 0.5 * t**3, 2 - 6 * t + 1.5 * t**2
    y, vy = -2 + t**3, 3 * t**2
    zero = np.zeros(n + 1)
    run = study.LongRun(
        method="rk4", steps_per_orbit=n, h=h, n_steps=n, n_completed=n, stop_reason=None,
        orbits_completed=1, t=t, y=np.column_stack([x, y, vx, vy]), position_error=zero,
        along_track_error=zero, radial_error=zero, phase_error=zero, energy_error=zero,
        angular_momentum_error=zero, lrl_error=zero,
    )  # fmt: skip
    orbit = np.linspace(0, 1, 23)
    s = orbit * n * h
    got = study.positions_at(run, orbit)
    # Values are of order 10, so 1e-12 is a few thousand roundings.
    assert np.allclose(got[:, 0], 1 + 2 * s - 3 * s**2 + 0.5 * s**3, rtol=0, atol=1e-12)
    assert np.allclose(got[:, 1], -2 + s**3, rtol=0, atol=1e-12)


def test_the_exact_planet_goes_round_the_circle() -> None:
    out = model.exact_planet(model.run(_circle(orbits=1)).elements, 25)
    f = model.frames(25)
    assert len(out.x) == len(f) == 2 * (10 * 48 + 1)
    for k in range(0, len(f), 37):
        # 7 significant figures are kept: at most 5e-7 of the radius lost.
        assert out.x[k] == pytest.approx(R * math.cos(2 * math.pi * f[k]), abs=1e-6 * R)
        assert out.y[k] == pytest.approx(R * math.sin(2 * math.pi * f[k]), abs=1e-6 * R)


def test_verlet_on_a_circle_lags_by_the_textbook_amount() -> None:
    """Verlet on a harmonic (here circular) motion turns by 2 arcsin(theta/2) a step instead of
    theta; on the Kepler circle the leading phase error is of the same size, so after 20 orbits at
    1000 steps the planet is within 20 * 2 pi * theta^2 of its place and still on the circle."""
    c = model.run(_circle(orbits=20, steps_per_orbit=[1000], methods=["velocity_verlet"]))
    planet = model.run_out(c.runs[0]).planet
    exact = model.exact_planet(c.elements, 20)
    theta = 2 * math.pi / 1000
    away = np.hypot(np.subtract(planet.x, exact.x), np.subtract(planet.y, exact.y)) / R
    assert away[0] < 1e-6
    assert 1e-6 < away[-1] < 20 * 2 * math.pi * theta**2
    assert np.allclose(np.hypot(planet.x, planet.y), R, rtol=theta**2, atol=0)


def test_a_frame_on_a_step_is_that_step_and_a_stopped_run_is_shorter() -> None:
    c = model.run(_circle(orbits=20, steps_per_orbit=[8, 48], methods=["euler"]))
    coarse, fine = c.runs
    planet = model.run_out(fine).planet
    for k in (0, 1, 77, 960):
        assert planet.x[k] == rel_approx(float(fine.y[k, 0]), 1e-6)
    out = model.run_out(coarse)
    assert out.stop_reason == "escape"  # Euler at 8 steps an orbit flies away
    assert len(out.planet.x) == out.n_completed * 6 + 1  # 48 frames an orbit, 8 steps
