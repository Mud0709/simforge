"""The colliding blocks against published digits of π, a separate exact simulation and hand work."""

from __future__ import annotations

import math
from fractions import Fraction

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.collisions import pi_model
from simforge.physics.collisions.pi_schemas import PiRequest

DIGITS = "31415"  # π = 3.1415926… (published)


@pytest.fixture(scope="module")
def runs() -> dict[int, pi_model.PiComputation]:
    return {d: pi_model.run(PiRequest(digits=d)) for d in range(1, 6)}


def exact_count(ratio: int) -> tuple[int, Fraction, Fraction]:
    """Collisions and final velocities in exact fractions, from the elastic-collision formulas
    alone: no times, no positions, no rounding. The blocks and the wall take turns, because after
    the blocks part the small one can only meet the wall next."""
    u, w, n = Fraction(0), Fraction(-1), 0
    while True:
        if u > w:  # the small block catches the big one
            u, w = (
                ((1 - ratio) * u + 2 * ratio * w) / (1 + ratio),
                ((ratio - 1) * w + 2 * u) / (1 + ratio),
            )
        elif u < 0:
            u = -u
        else:
            return n, u, w
        n += 1


@pytest.mark.parametrize("digits", [1, 2, 3])
def test_matches_exact_fractions(runs: dict[int, pi_model.PiComputation], digits: int) -> None:
    n, u, w = exact_count(100 ** (digits - 1))
    c = runs[digits]
    assert c.collisions == n == int(DIGITS[:digits])
    # Rounding of a few hundred collisions; the small block is up to √ratio times faster.
    assert c.v_end[0] == pytest.approx(float(u), abs=1e-10)
    assert c.v_end[1] == pytest.approx(float(w), abs=1e-10)


def test_every_offered_mass_spells_pi(runs: dict[int, pi_model.PiComputation]) -> None:
    assert [str(runs[d].collisions) for d in range(1, 6)] == ["3", "31", "314", "3141", "31415"]
    assert all(k.passed for c in runs.values() for k in c.checks)


def test_equal_blocks_by_hand(runs: dict[int, pi_model.PiComputation]) -> None:
    """Equal blocks swap velocities. The big one covers the 0.7 m gap (1 less 0.3) at 1 m/s, the
    small one then runs 1 m to the wall and back to the resting big block 1 m from the wall's
    side: hits at 0.7 s, 1.7 s and 2.7 s, after which the big one leaves at 1 m/s."""
    c = runs[1]
    assert (c.collisions, c.wall_collisions) == (3, 1)
    assert c.last_collision == pytest.approx(2.7, abs=1e-12)
    assert c.v_end == pytest.approx((0.0, 1.0), abs=1e-12)


def test_the_speed_changes_when_not_how_many() -> None:
    slow, fast = (pi_model.run(PiRequest(digits=3, speed=v)) for v in (0.5, 5.0))
    assert slow.collisions == fast.collisions == 314
    assert slow.last_collision == pytest.approx(10 * fast.last_collision, rel=1e-9)


@pytest.mark.parametrize("digits", [1, 3, 5])
def test_the_frames_tell_one_story(runs: dict[int, pi_model.PiComputation], digits: int) -> None:
    c = runs[digits]
    f = c.frames
    assert np.all(np.diff(f.t) > 0)
    assert np.all(np.diff(f.count) >= 0)
    assert (f.count[0], f.count[-1]) == (0, c.collisions)
    assert len(f.t) <= 2 * pi_model.FRAMES + 1
    small, big = np.array(f.x_small), np.array(f.x_big)
    assert small.min() >= -1e-12
    assert np.min(big - small - pi_model.SMALL_W) >= -1e-9  # never inside each other
    # The squeeze is watchable: no jump of more than 1 in 100 of the collisions between frames.
    assert np.max(np.diff(f.count)) <= max(1, c.collisions / 100)


def test_the_circle_is_a_circle(runs: dict[int, pi_model.PiComputation]) -> None:
    for c in runs.values():
        assert np.allclose(np.hypot(c.circle.small, c.circle.big), 1.0, atol=1e-9)
        assert len(c.circle.small) <= pi_model.CIRCLE_POINTS + 1
        # The graph's note talks about where the run ends, so its last point is the end.
        heavy = math.sqrt(c.mass_ratio)
        assert c.circle.small[-1] == pytest.approx(c.v_end[0] / heavy, abs=1e-12)
        assert c.circle.big[-1] == pytest.approx(c.v_end[1], abs=1e-12)


def test_the_prediction_is_not_pushed_up_by_rounding() -> None:
    # Equal masses: θ = 45°, π/θ = 4 exactly, so 3 bounces, never 4.
    assert pi_model.predicted(1.0) == 3
    # Tripled mass: θ = 30°, π/θ = 6 exactly, so 5.
    assert pi_model.predicted(3.0) == 5
    assert exact_count(3)[0] == 5
    assert pi_model.predicted(16.0) == exact_count(16)[0] == math.floor(math.pi / math.atan(0.25))


@pytest.mark.parametrize("bad", [{"digits": 0}, {"digits": 6}, {"digits": 2.5}, {"speed": 0.0}])
def test_refuses_what_the_page_does_not_offer(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        PiRequest(**bad)
