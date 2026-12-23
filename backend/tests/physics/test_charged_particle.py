"""Circular motion of a charge in a magnetic field, against hand-worked values with published
constants, exact scaling laws and the right-hand rule."""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the notation)

from __future__ import annotations

import math

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.charged import model
from simforge.physics.charged.schemas import PRESETS, ChargedRequest
from tests.approx import rel_approx


def _run(**changes: float) -> model.ChargedComputation:
    return model.run(ChargedRequest(**changes, save_experiment=False))


def test_proton_radius_and_period_from_published_constants() -> None:
    """m_p = 1.67262192595e-27 kg and e = 1.602176634e-19 C (CODATA 2022): at 1e6 m/s in 0.5 T,
    r = mv/eB = 0.0208794 m and T = 2πm/eB = 1.31189e-7 s, by hand to six figures."""
    m, e = 1.67262192595e-27, 1.602176634e-19
    out = _run(charge=1.0, mass=1.0072764665789, speed=1e6, field=0.5).motion
    # The mass in u times u agrees with the mass in kg to the constants' last digits.
    assert out.radius == rel_approx(m * 1e6 / (e * 0.5), 1e-9)
    assert out.radius == rel_approx(0.0208794, 5e-6)
    assert out.period == rel_approx(1.31189e-7, 5e-6)
    assert out.force == rel_approx(e * 1e6 * 0.5, 1e-14)


def test_scaling_laws() -> None:
    base = _run(speed=1e6).motion
    fast = _run(speed=2e6).motion
    assert fast.radius == rel_approx(2 * base.radius, 1e-14)
    assert fast.period == base.period  # no speed in the period at all
    assert fast.kinetic_energy == rel_approx(4 * base.kinetic_energy, 1e-14)
    strong = _run(field=1.0).motion
    assert strong.radius == rel_approx(base.radius / 2, 1e-14)
    assert strong.period == rel_approx(base.period / 2, 1e-14)


@pytest.mark.parametrize(
    ("charge", "field", "turn"),
    [
        (1, 1, "clockwise"),
        (-1, 1, "anticlockwise"),
        (1, -1, "anticlockwise"),
        (-1, -1, "clockwise"),
    ],
)
def test_direction_follows_the_right_hand_rule(charge: float, field: float, turn: str) -> None:
    """Moving up with B out of the screen, qv × B points right for a positive charge."""
    c = _run(charge=charge, field=field)
    assert c.motion.direction == turn
    side = 1.0 if turn == "clockwise" else -1.0
    assert side * c.curves.x[10] > 0  # it has bent towards the force
    assert c.curves.vy[0] > 0


@pytest.mark.parametrize("name", list(PRESETS))
def test_the_path_is_a_circle_about_one_centre(name: str) -> None:
    c = _run(**PRESETS[name])
    r, curves = c.motion.radius, c.curves
    centre = r if c.motion.direction == "clockwise" else -r
    away = np.hypot(np.subtract(curves.x, centre), curves.y)
    assert np.allclose(away, r, rtol=1e-8, atol=0)
    # Two whole circles, so it ends where it began.
    assert math.hypot(curves.x[-1], curves.y[-1]) < 1e-8 * r
    assert max(math.hypot(x - 2 * centre, y) for x, y in zip(curves.x_fast, curves.y_fast,
               strict=True)) == rel_approx(2 * r, 1e-12)  # fmt: skip
    assert all(k.passed for k in c.checks)


def test_the_error_of_newtons_mass_at_the_speed_limit() -> None:
    """γ − 1 at β = 0.1 is 1/√0.99 − 1 = 0.0050378, the 0.5% the page states."""
    out = _run(speed=2.9979e7).motion
    assert out.mass_error == rel_approx(1 / math.sqrt(1 - (2.9979e7 / 299792458) ** 2) - 1, 1e-12)
    assert out.mass_error == pytest.approx(0.0050378, abs=1e-6)


def test_a_reversed_force_is_caught(monkeypatch: pytest.MonkeyPatch) -> None:
    right = model.integrate
    monkeypatch.setattr(model, "integrate", lambda w, t: right(-w, t))
    failed = {k.id for k in _run().checks if not k.passed}
    assert failed == {"CHG-PATH"}


@pytest.mark.parametrize(
    "bad", [{"charge": 0.0}, {"field": 0.0}, {"speed": 3e8}, {"mass": 0.0}, {"field": math.nan}]
)
def test_refuses_what_does_not_turn(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        ChargedRequest(**bad)
