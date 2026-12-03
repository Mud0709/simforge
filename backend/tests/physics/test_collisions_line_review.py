"""Regression tests for the 4.1 review findings (engine and security reviews, 2026-12-03).

Every expected value is worked out by hand in the comments from the collision rules (plan D2,
R1) and the stated modelling rules (model.ASSUMPTIONS), never read from the code's output.
"""

from __future__ import annotations

import math
from typing import Any

import pytest

from simforge.api.routes.collisions import _headline
from simforge.physics.collisions import model
from simforge.physics.collisions.engine import EPS
from simforge.physics.collisions.schemas import LineRequest


def run(blocks: list[tuple[float, float, float, float]], **extra: Any) -> model.LineComputation:
    req = LineRequest.model_validate(
        {
            "blocks": [{"mass": m, "width": w, "x0": x, "v0": v} for m, w, x, v in blocks],
            "save_experiment": False,
            **extra,
        }
    )
    return model.run(req)


def assert_checks_pass(r: model.LineComputation) -> None:
    assert all(c.passed for c in r.checks), [(c.id, c.value) for c in r.checks]


@pytest.mark.parametrize("e_wall", [0.0, 0.5, 1.0])
def test_a_stuck_pair_driven_into_a_wall_comes_to_rest_in_one_event(e_wall: float) -> None:
    # A (1 kg) rests at x = 2; B (1 kg) at x = 4 moves at -2 m/s. Gap 1 m, c = 2 m/s, so they
    # stick at t = 0.5 s with V = (0 - 2)/2 = -1 m/s. A then travels 2 m to the wall: t = 2.5 s.
    # Wall cascade ratio r = (M - (1 + e_w) m_A)/M = (2 - (1 + e_w))/2 >= 0, so the limit is
    # rest (ASSUMPTIONS, sticking_cluster). Wall impulse = total momentum removed = +2 N s.
    # Before the review this spent the whole event cap at t = 2.5 s.
    r = run([(1, 1, 2, 0), (1, 1, 4, -2)], left_wall=0.0, restitution=0.0, wall_restitution=e_wall)
    assert r.events_total == 2
    assert r.stopped_reason == "no_more_events"
    assert not r.collapse_flag
    pair, wall = r.events
    assert pair.kind == "pair"
    assert math.isclose(pair.t, 0.5, rel_tol=8 * EPS)
    assert wall.kind == "left_wall"
    assert math.isclose(wall.t, 2.5, rel_tol=8 * EPS)
    assert wall.v_after == (0.0, 0.0)
    assert math.isclose(wall.impulse, 2.0, rel_tol=8 * EPS)
    # KE 2 J -> 1 J at the stick (-1 J = -1/2 sum m (v - V)^2) -> 0 J at the wall (-1 J).
    assert math.isclose(pair.dke, -1.0, rel_tol=8 * EPS)
    assert math.isclose(wall.dke, -1.0, rel_tol=8 * EPS)
    assert r.t_end == 10.0
    assert_checks_pass(r)


def test_a_stuck_pair_bounces_off_a_wall_when_the_block_at_the_wall_is_heavy() -> None:
    # A (3 kg) at rest, B (1 kg) at -2 m/s: stick at t = 0.5 s with V = -2/4 = -0.5 m/s. A reaches
    # the wall after 2 m / 0.5 m/s = 4 s, t = 4.5 s. r = (4 - 2 * 3)/4 = -0.5 < 0: an ordinary
    # bounce (A to +0.5), then B (-0.5) sticks to A at once: V = (1.5 - 0.5)/4 = +0.25 m/s.
    # Wall impulse 2 * 3 * 0.5 = 3 N s = P_end - P_0 = 1 - (-2).
    r = run([(3, 1, 2, 0), (1, 1, 4, -2)], left_wall=0.0, restitution=0.0, wall_restitution=1.0)
    assert [ev.kind for ev in r.events] == ["pair", "left_wall", "pair"]
    assert all(math.isclose(v, 0.25, rel_tol=16 * EPS) for v in r.events[-1].v_after)
    assert math.isclose(r.wall_impulse_total, 3.0, rel_tol=8 * EPS)
    assert r.stopped_reason == "no_more_events"
    assert_checks_pass(r)


def test_a_slow_pair_on_the_left_does_not_jump_ahead_of_the_first_collision() -> None:
    # Block 0 creeps at 1e-10 m/s; blocks 1 and 2 are 1 m apart and close at 1 m/s, so the first
    # collision is (1, 2) at t = 1 s. Before the review the slow pair's wide time window let it be
    # chosen first at t = 11 s, after the duration, and blocks 1 and 2 passed through each other.
    blocks = [(1, 1, 0.0, 1e-10), (1, 1, 1 + 1.1e-9, 0.0), (1, 1, 3 + 1.1e-9, -1.0)]
    for duration in (1.5, 5.0):
        r = run(blocks, left_wall=-1e6, duration=duration)
        assert r.events[0].kind == "pair"
        assert r.events[0].i == 1
        # gap 1 m computed from x near 3: rounding about 4 ulp(3) / (1 m/s)
        assert abs(r.events[0].t - 1.0) <= 16 * EPS * 4
        assert all(ev.t <= duration for ev in r.events)
        assert_checks_pass(r)


def test_a_slow_pair_is_not_ignored_because_another_block_is_fast() -> None:
    # Blocks 1 and 2 (equal masses) close at 1e-12 m/s over a 1e-9 m gap: they meet at t = 1000 s
    # and, elastic with equal masses, exchange velocities (R2). Block 0 flies off at -1e4 m/s.
    # Before the review the closing floor used the fastest block's speed and missed it.
    r = run([(1, 1, 0.0, -1e4), (1, 1, 10.0, 1e-12), (1, 1, 11 + 1e-9, 0.0)], duration=1e6)
    pairs = [ev for ev in r.events if ev.kind == "pair"]
    assert len(pairs) == 1
    assert pairs[0].i == 1
    # the 1e-9 m gap is computed from positions near 11 m: relative error up to ~2 ulp(11)/1e-9
    assert math.isclose(pairs[0].t, 1000.0, rel_tol=1e-5)
    assert pairs[0].v_after[1:] == (0.0, 1e-12)
    assert_checks_pass(r)


def test_the_largest_request_reaches_the_cap_with_the_grid_samples() -> None:
    # Four blocks between walls with |v| = 1e4 m/s collide far more than 50,000 times in 1e6 s,
    # so the run stops at the cap; above 2,000 events the samples are the grid only (plan D5).
    r = run(
        [(1, 1, 1, 1e4), (1, 1, 3, -1e4), (1, 1, 5, 1e4), (1, 1, 7, -1e4)],
        left_wall=0.0,
        right_wall=9.0,
        duration=1e6,
        max_events=50_000,
        n_samples=2001,
    )
    assert r.events_total == 50_000
    assert r.stopped_reason == "event_cap"
    assert len(r.samples_t) == 2001
    assert r.frames_skip_collisions
    assert_checks_pass(r)


def test_the_headline_survives_a_tampered_stopped_reason() -> None:
    # A stored summary is data: a non-string stop reason must not crash the experiment list.
    s = {"events_total": 1, "wall_events": 0, "stopped_reason": 5, "ke_end": 2.0}
    assert "stopped by 5" in _headline(s)
