"""One throw in three kinds of air, against closed forms, a small RK4 written here, and limits."""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.projectile import comparison
from simforge.physics.projectile.comparison_schemas import PRESETS, DragComparisonRequest, Flight
from tests.approx import rel_approx


def _run(**changes: Any) -> comparison.DragComparison:
    return comparison.run(DragComparisonRequest(**changes, save_experiment=False))


def _by_air(c: comparison.DragComparison) -> dict[str, Flight]:
    return {f.air: f for f in c.flights}


def rk4_landing(v0: float, deg: float, h: float, share: float, g: float, power: int) -> float:
    """Range by classic RK4 in 4000 steps of time, with the drag written as share × weight ×
    (v/v₀)^power against the motion; the landing by a straight line across the last step."""

    def f(s: np.ndarray) -> np.ndarray:
        v = math.hypot(s[2], s[3])
        d = share * g * (v / v0) ** power / v
        return np.array([s[2], s[3], -d * s[2], -g - d * s[3]])

    a = math.radians(deg)
    s = np.array([0.0, h, v0 * math.cos(a), v0 * math.sin(a)])
    dt = (v0 * math.sin(a) + math.sqrt((v0 * math.sin(a)) ** 2 + 2 * g * h)) / g / 4000
    while True:
        k1 = f(s)
        k2 = f(s + dt / 2 * k1)
        k3 = f(s + dt / 2 * k2)
        k4 = f(s + dt * k3)
        new = s + dt / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
        if new[1] < 0:
            return float(s[0] + (new[0] - s[0]) * s[1] / (s[1] - new[1]))
        s = new


@pytest.mark.parametrize(
    "case",
    [
        {"initial_speed": 30.0, "launch_angle_deg": 45.0, "launch_height": 0.0, "drag_share": 1.0},
        {"initial_speed": 14.0, "launch_angle_deg": 38.0, "launch_height": 2.0, "drag_share": 0.05},
        {"initial_speed": 50.0, "launch_angle_deg": 5.0, "launch_height": 2.7, "drag_share": 3.0},
        {
            "initial_speed": 10.0,
            "launch_angle_deg": 85.0,
            "launch_height": 100.0,
            "drag_share": 5.0,
        },
    ],
)
def test_ranges_match_a_separate_rk4(case: dict[str, float]) -> None:
    flights = _by_air(_run(**case))
    args = (case["initial_speed"], case["launch_angle_deg"], case["launch_height"],
            case["drag_share"], 9.81)  # fmt: skip
    # The straight line across the last of 4000 steps is off by about g dt²/8 in height, below
    # 1e-6 of the range here; 2e-6 leaves a margin.
    assert flights["linear"].range == rel_approx(rk4_landing(*args, 1), 2e-6)
    assert flights["quadratic"].range == rel_approx(rk4_landing(*args, 2), 2e-6)


def test_no_air_is_the_textbook_throw() -> None:
    f = _by_air(_run(initial_speed=20.0, launch_angle_deg=30.0, gravity=10.0))["none"]
    assert f.range == rel_approx(400 * math.sin(math.radians(60)) / 10, 1e-12)
    assert f.flight_time == rel_approx(2.0, 1e-12)
    assert f.max_height == rel_approx(5.0, 1e-12)
    assert f.best_angle_deg == pytest.approx(45.0, abs=1e-5)


def test_from_the_ground_quadratic_drag_costs_less_than_linear() -> None:
    """From the ground the ball never beats its launch speed, so at every moment the matched
    quadratic drag is the weaker of the two; both cost range, and both lower the best angle."""
    for share in (0.05, 0.5, 1.0, 5.0):
        f = _by_air(_run(drag_share=share))
        assert f["none"].range > f["quadratic"].range > f["linear"].range
        assert f["linear"].best_angle_deg < 45
        assert f["quadratic"].best_angle_deg < 45
        assert max(f["quadratic"].speed) <= 30.0 * (1 + 1e-12)


def test_the_answer_can_turn_round_when_the_fall_beats_the_launch() -> None:
    """Dropped slowly from 100 m the ball falls far faster than it was thrown, where the quadratic
    drag is the stronger: it then travels less far than with linear drag."""
    f = _by_air(_run(initial_speed=5.0, launch_angle_deg=5.0, launch_height=100.0, drag_share=0.05))
    assert f["quadratic"].speed[-1] > 5.0
    assert f["quadratic"].range < f["linear"].range


def test_the_forces_meet_at_the_launch_speed() -> None:
    c = _run(initial_speed=40.0, drag_share=2.0)
    at = c.force_curve.speed.index(40.0)
    assert c.force_curve.linear[at] == c.force_curve.quadratic[at] == 2.0
    half = c.force_curve.speed.index(20.0)
    assert (c.force_curve.linear[half], c.force_curve.quadratic[half]) == (1.0, 0.5)


@pytest.mark.parametrize("name", list(PRESETS))
def test_presets_pass_every_check(name: str) -> None:
    c = _run(**PRESETS[name])
    assert [k.id for k in c.checks if not k.passed] == []
    for f in c.flights:
        assert f.y[0] == pytest.approx(PRESETS[name].get("launch_height", 0.0), abs=1e-12)
        assert f.y[-1] == 0.0
        assert max(f.range_by_angle) <= f.best_range * (1 + 1e-9)


def test_a_corner_of_the_page_is_quick_and_passes() -> None:
    for share in (0.05, 5.0):
        for v0 in (5.0, 100.0):
            c = _run(initial_speed=v0, drag_share=share, launch_height=100.0, launch_angle_deg=85.0)
            assert [k.id for k in c.checks if not k.passed] == []


@pytest.mark.parametrize("bad", [{"drag_share": 0.0}, {"launch_angle_deg": 90.0}, {"gravity": 0}])
def test_refuses_inputs_outside_the_page(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        DragComparisonRequest(**bad)
