"""Regressions from the 4.2 reviews (science and security), each hand-derived.

A disc pressed into a wall or a corner with e < 1 is an inelastic collapse at one instant: each
round of collisions only shrinks the speeds, so the event sequence is infinite in exact
arithmetic. The engine must neither crash nor repeat noise at t + 0: the speeds must keep
shrinking, the run must stop by the event cap or with every disc at rest, the collapse label
must be set and every bookkeeping check must still pass.
"""

# ruff: noqa: RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from collections import Counter

import pytest
from pydantic import ValidationError

from simforge.physics.collisions import discs_model, engine_discs
from simforge.physics.collisions.discs_schemas import DiscsRequest

S2 = math.sqrt(2.0)


def _corner(e: float, e_w: float, max_events: int = 20_000) -> DiscsRequest:
    # Disc 1 at rest a hair off the corner, disc 2 driven along the diagonal into it.
    return DiscsRequest(
        discs=[
            {"mass": 1, "radius": 1, "x0": 1.001, "y0": 1.001, "vx0": 0, "vy0": 0},
            {
                "mass": 1,
                "radius": 1,
                "x0": 1.001 + S2 + 0.01,
                "y0": 1.001 + S2 + 0.01,
                "vx0": -1,
                "vy0": -1,
            },
        ],
        box_width=10,
        box_height=10,
        restitution=e,
        wall_restitution=e_w,
        duration=10,
        max_events=max_events,
        n_samples=101,
        jam_rule="none",
    )


@pytest.mark.parametrize(("e", "e_w"), [(0.01, 0.01), (0.3, 0.0), (0.1, 0.1)])
def test_a_corner_jam_shrinks_the_speeds_and_is_labelled_collapse(e: float, e_w: float) -> None:
    c = discs_model.run(_corner(e, e_w))
    assert c.stopped_reason in ("event_cap", "no_more_events", "duration")
    assert c.collapse_flag
    assert all(ch.passed for ch in c.checks), [(ch.id, ch.value) for ch in c.checks]
    # Not stuck on rounding noise: a run that uses up the cap keeps shrinking the speeds (the
    # review's failing run stopped shrinking at about 1e-164 m/s, where |v|² underflowed and the
    # floors became 0, and cycled with ΔKE = −0; after the fix the speeds reach 1e-198 m/s or
    # less by the cap). A cascade can also end with the discs drifting apart slowly (e = 0.1).
    if c.stopped_reason == "event_cap":
        assert max(abs(a) for v in c.v_end for a in v) < 1e-180
    assert c.ke_end < 1e-6 * c.ke0


def test_a_wall_jam_comes_to_rest() -> None:
    # Disc 1 at rest a hair from the left wall, disc 2 pushing it head-on at 1 m/s.
    res = engine_discs.simulate(
        [1.0, 1.0],
        [1.0, 1.0],
        [(1.001, 5.0), (3.1, 5.0)],
        [(0.0, 0.0), (-1.0, 0.0)],
        box=(10.0, 10.0),
        e=0.01,
        e_wall=0.01,
        duration=10.0,
        max_events=20_000,
    )
    assert res.stopped_reason == "no_more_events"
    assert res.velocities(res.t_end) == [(0.0, 0.0), (0.0, 0.0)]
    assert res.collapse_flag
    # The cascade happens at one instant (the true motion is a limit of infinitely many
    # collisions there): almost every event shares it.
    assert Counter(ev.t for ev in res.events).most_common(1)[0][1] > 0.9 * len(res.events)


def test_a_subnormal_speed_near_contact_does_not_divide_by_zero() -> None:
    # Security review: the schema's hypot said "apart" but |Δr|² − σ² rounds to 0, and a
    # velocity of 5e-324 squares to 0, so the closing speed was 0 and τ divided by it.
    r = 1.7214844075832683
    res = engine_discs.simulate(
        [1.0, 1.0],
        [r, r],
        [(10.0, 10.0), (10.876595661561115, 13.329506616353465)],
        [(5e-324, 0.0), (0.0, 0.0)],
        box=(30.0, 30.0),
        e=1.0,
        e_wall=1.0,
        duration=4.0,
        max_events=100,
    )
    assert res.stopped_reason == "duration"
    assert res.events == []


def test_the_schema_refuses_a_start_the_engine_would_call_touching() -> None:
    r = 1.7214844075832683
    dx, dy = 10.876595661561115 - 10.0, 13.329506616353465 - 10.0
    assert math.hypot(dx, dy) > 2 * r  # hypot alone says apart ...
    assert dx * dx + dy * dy - (2 * r) ** 2 <= 0.0  # ... the engine's form says touching
    with pytest.raises(ValidationError, match="must start apart"):
        DiscsRequest(
            discs=[
                {"mass": 1, "radius": r, "x0": 10.0, "y0": 10.0, "vx0": 0, "vy0": 0},
                {"mass": 1, "radius": r, "x0": 10.0 + dx, "y0": 10.0 + dy, "vx0": 0, "vy0": 0},
            ],
            box_width=30,
            box_height=30,
        )


@pytest.mark.parametrize(
    ("e", "e_w", "jams"), [(0.5, 0.0, True), (0.9, 0.0, True), (0.9, 0.1, False)]
)
def test_whether_a_wall_jam_forms_depends_on_the_wall_restitution(
    e: float, e_w: float, jams: bool
) -> None:
    # Whole-step review: with e_w = 0 the pair never separates (each round multiplies the speed by
    # about (1 - e)/2, so it cascades at one instant); with e_w = 0.1 and e = 0.9 the pushed disc
    # leaves the wall faster than its neighbour follows, so the run ends in a few events.
    res = engine_discs.simulate(
        [1.0, 1.0],
        [1.0, 1.0],
        [(1.001, 5.0), (3.1, 5.0)],
        [(0.0, 0.0), (-1.0, 0.0)],
        box=(10.0, 10.0),
        e=e,
        e_wall=e_w,
        duration=0.2,
        max_events=20_000,
    )
    if jams:
        assert res.stopped_reason == "no_more_events"
        assert res.collapse_flag
        assert len(res.events) > 100
    else:
        assert res.stopped_reason == "duration"
        assert not res.collapse_flag
        assert len(res.events) < 10
