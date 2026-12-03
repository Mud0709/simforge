"""1-D collisions: ``LineRequest`` refusals at the boundary (roadmap 4.1; plan D3, D7).

Every bound is the plan's (``docs/plans/ROADMAP_4_1_PLAN.md`` D7, interface
``docs/plans/ROADMAP_4_1_INTERFACE.md``), checked on both sides with the neighbouring float
(``math.nextafter``), so an off-by-one bound (``<`` for ``<=``) is caught. Non-finite values
are refused everywhere (``allow_inf_nan=False``). Geometry refusals (touching or overlapping
starts, walls out of order or not around the blocks) must name the problem; the message is
matched loosely ("gap"/"overlap"/"touch", "wall") so the wording stays free.
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.physics.collisions.schemas import PRESETS, Block, LineRequest

INF = math.inf
EPS = 2.0**-52  # float64 machine epsilon


def up(x: float) -> float:
    return math.nextafter(x, INF)


def down(x: float) -> float:
    return math.nextafter(x, -INF)


def block(**kw: Any) -> dict[str, Any]:
    return {"mass": 1.0, "width": 0.5, "x0": 0.0, "v0": 1.0, **kw}


def body(**kw: Any) -> dict[str, Any]:
    # two blocks, gap 1.5 m, no walls: valid
    return {"blocks": [block(), block(mass=2.0, width=1.0, x0=2.0, v0=-1.0)], **kw}


def accepted(**kw: Any) -> LineRequest:
    return LineRequest.model_validate(body(**kw))


def refused(payload: dict[str, Any], match: str | None = None) -> None:
    with pytest.raises(ValidationError, match=match):
        LineRequest.model_validate(payload)


def test_defaults_match_the_interface() -> None:
    r = accepted()
    assert r.left_wall is None
    assert r.right_wall is None
    assert r.restitution == 1.0
    assert r.wall_restitution == 1.0
    assert r.duration == 10.0
    assert r.max_events == 1000
    assert r.n_samples == 401
    assert r.save_experiment is True


def test_unknown_fields_are_refused() -> None:
    refused(body(gravity=9.81))
    refused(body(blocks=[block(colour="red")]))


@pytest.mark.parametrize("n", [1, 4])
def test_one_to_four_blocks_are_accepted(n: int) -> None:
    blocks = [block(x0=2.0 * k) for k in range(n)]  # width 0.5, gaps 1.5 m
    assert len(LineRequest.model_validate({"blocks": blocks}).blocks) == n


@pytest.mark.parametrize("n", [0, 5])
def test_zero_or_five_blocks_are_refused(n: int) -> None:
    refused({"blocks": [block(x0=2.0 * k) for k in range(n)]})


# (field, lowest accepted, highest accepted) from plan D7 / the interface
BLOCK_BOUNDS = [
    ("mass", 1e-2, 1e6),
    ("width", 1e-3, 1e3),
    ("x0", -1e6, 1e6),
    ("v0", -1e4, 1e4),
]


@pytest.mark.parametrize(("field", "lo", "hi"), BLOCK_BOUNDS)
def test_block_bounds_are_inclusive_and_enforced(field: str, lo: float, hi: float) -> None:
    for ok in (lo, hi):
        Block.model_validate(block(**{field: ok}))
    for bad in (down(lo), up(hi)):
        with pytest.raises(ValidationError):
            Block.model_validate(block(**{field: bad}))


@pytest.mark.parametrize("field", ["mass", "width", "x0", "v0"])
@pytest.mark.parametrize("value", [math.nan, INF, -INF])
def test_block_non_finite_values_are_refused(field: str, value: float) -> None:
    with pytest.raises(ValidationError):
        Block.model_validate(block(**{field: value}))


@pytest.mark.parametrize(
    ("field", "lo", "hi"),
    [
        ("restitution", 0.0, 1.0),
        ("wall_restitution", 0.0, 1.0),
        ("duration", None, 1e6),
    ],
)
def test_request_float_bounds(field: str, lo: float | None, hi: float) -> None:
    accepted(**{field: hi})
    refused(body(**{field: up(hi)}))
    if lo is not None:
        accepted(**{field: lo})
        refused(body(**{field: down(lo)}))


def test_duration_is_strictly_positive() -> None:
    # T in (0, 1e6]: 0 is refused, the smallest positive float is accepted
    refused(body(duration=0.0))
    refused(body(duration=-1.0))
    accepted(duration=math.ulp(0.0))


@pytest.mark.parametrize(("field", "lo", "hi"), [("max_events", 1, 50_000), ("n_samples", 2, 2001)])
def test_request_integer_bounds(field: str, lo: int, hi: int) -> None:
    accepted(**{field: lo})
    accepted(**{field: hi})
    refused(body(**{field: lo - 1}))
    refused(body(**{field: hi + 1}))


@pytest.mark.parametrize(
    "field", ["restitution", "wall_restitution", "duration", "left_wall", "right_wall"]
)
@pytest.mark.parametrize("value", [math.nan, INF, -INF])
def test_request_non_finite_values_are_refused(field: str, value: float) -> None:
    refused(body(**{field: value}))


def test_wall_positions_are_bounded() -> None:
    # |wall| <= 1e6 m; the blocks sit well inside
    accepted(left_wall=-1e6, right_wall=1e6)
    refused(body(left_wall=down(-1e6)))
    refused(body(right_wall=up(1e6)))


def test_touching_start_is_refused_and_named() -> None:
    # gap = x0[1] - (x0[0] + width[0]) = 0 exactly
    payload = {"blocks": [block(width=0.5), block(x0=0.5, v0=0.0)]}
    refused(payload, match=r"(?i)gap|overlap|touch")


def test_overlapping_start_is_refused_and_named() -> None:
    payload = {"blocks": [block(width=0.5), block(x0=0.25, v0=0.0)]}
    refused(payload, match=r"(?i)gap|overlap|touch")


def test_overlap_further_along_the_chain_is_refused() -> None:
    # first gap fine, the third block overlaps the second (asymmetric widths)
    blocks = [block(width=0.5), block(x0=1.0, width=1.25), block(x0=2.0, width=0.3)]
    refused({"blocks": blocks}, match=r"(?i)gap|overlap|touch")


def test_the_smallest_positive_gap_is_accepted() -> None:
    # the refusal is "gap <= 0": one ulp of separation is a valid start
    x1 = up(0.0 + 0.5)
    assert x1 - (0.0 + 0.5) > 0
    LineRequest.model_validate({"blocks": [block(width=0.5), block(x0=x1, v0=0.0)]})


def test_blocks_out_of_order_are_refused() -> None:
    blocks = [block(x0=2.0), block(x0=0.0)]
    refused({"blocks": blocks}, match=r"(?i)gap|overlap|touch|order")


def test_left_wall_must_be_left_of_the_first_block() -> None:
    accepted(left_wall=down(0.0))  # x0[0] = 0
    refused(body(left_wall=0.0), match=r"(?i)wall")  # left_wall >= x0[0] is refused
    refused(body(left_wall=1.0), match=r"(?i)wall")


def test_right_wall_must_be_right_of_the_last_block() -> None:
    # last block: x0 = 2, width 1, so its right edge is 3 m
    accepted(right_wall=up(3.0))
    refused(body(right_wall=3.0), match=r"(?i)wall")  # right_wall <= right edge refused
    refused(body(right_wall=2.5), match=r"(?i)wall")


def test_walls_in_the_wrong_order_are_refused() -> None:
    accepted(left_wall=-1.0, right_wall=4.0)
    refused(body(left_wall=4.0, right_wall=-1.0), match=r"(?i)wall")
    refused(body(left_wall=5.0, right_wall=5.0), match=r"(?i)wall")


EXPECTED_PRESETS = {
    "equal_masses",
    "newtons_cradle",
    "pi_billiard_1",
    "pi_billiard_100",
    "pi_billiard_10000",
    "pi_billiard_1000000",
    "inelastic_pair",
    "three_body_collapse",
}


def test_presets_are_the_listed_ids_and_all_validate() -> None:
    assert set(PRESETS) == EXPECTED_PRESETS
    for preset in PRESETS.values():
        LineRequest.model_validate(preset)


@pytest.mark.parametrize("ratio", [1, 100, 10_000, 1_000_000])
def test_pi_billiard_presets_have_the_stated_mass_ratio_and_a_wall(ratio: int) -> None:
    r = LineRequest.model_validate(PRESETS[f"pi_billiard_{ratio}"])
    masses = [b.mass for b in r.blocks]
    assert len(masses) == 2
    # one division of two floats that may themselves be rounded (e.g. 0.01): 4 eps relative
    assert abs(max(masses) / min(masses) - ratio) <= 4 * EPS * ratio
    assert (r.left_wall is not None) or (r.right_wall is not None)
    assert r.restitution == 1.0
    assert r.wall_restitution == 1.0


def test_three_body_collapse_preset_is_below_the_threshold() -> None:
    # plan D7: three blocks, e = 0.05 < 7 - 4 sqrt 3 ~ 0.0718
    r = LineRequest.model_validate(PRESETS["three_body_collapse"])
    assert len(r.blocks) == 3
    assert r.restitution == 0.05
    assert r.restitution < 7 - 4 * math.sqrt(3)
