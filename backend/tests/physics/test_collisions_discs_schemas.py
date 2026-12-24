"""Discs in a box: ``DiscsRequest`` refusals at the boundary and the presets (roadmap 4.2; D6, D8).

Every bound is the plan's (``docs/plans/ROADMAP_4_2_PLAN.md`` D8), checked on both sides with the
neighbouring float (``math.nextafter``) so an off-by-one bound (``<`` for ``<=``) is caught.
Non-finite values are refused everywhere. Geometry refusals (a disc not strictly inside the box,
touching or overlapping discs, a box no wider than a diameter) use dyadic numbers, so "exactly
touching" is exact in float and the boundary case is unambiguous. Messages are not matched: the
wording stays free (slice 2 checks that the API returns one).
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.physics.collisions.discs_schemas import PRESET_NOTES, PRESETS, Disc, DiscsRequest
from tests.approx import rel_approx

INF = math.inf
EPS = 2.0**-52  # float64 machine epsilon


def up(x: float) -> float:
    return math.nextafter(x, INF)


def down(x: float) -> float:
    return math.nextafter(x, -INF)


def disc(**kw: Any) -> dict[str, Any]:
    return {"mass": 1.0, "radius": 0.5, "x0": 1.0, "y0": 1.0, "vx0": 1.0, "vy0": 0.0, **kw}


def body(**kw: Any) -> dict[str, Any]:
    # two discs in a 4 m x 3 m box, centres 2.24 m apart, sigma = 0.75 m: valid
    second = disc(mass=2.0, radius=0.25, x0=3.0, y0=2.0, vx0=-1.0, vy0=0.5)
    base = {"discs": [disc(), second], "box_width": 4.0, "box_height": 3.0}
    return {**base, "duration": 5.0, "max_events": 100, "n_samples": 101, **kw}


def accepted(**kw: Any) -> DiscsRequest:
    return DiscsRequest.model_validate(body(**kw))


def refused(payload: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        DiscsRequest.model_validate(payload)


def test_restitution_defaults_are_elastic() -> None:
    r = accepted()
    assert r.restitution == 1.0
    assert r.wall_restitution == 1.0


def test_unknown_fields_are_refused() -> None:
    refused(body(gravity=9.81))
    refused(body(discs=[disc(spin=1.0)]))


def eight() -> list[dict[str, Any]]:
    # radius 0.25 m on a 1 m x 1.5 m grid inside 4 m x 3 m: no contacts, all inside
    return [disc(radius=0.25, x0=0.5 + k % 4, y0=0.75 + 1.5 * (k // 4)) for k in range(8)]


@pytest.mark.parametrize("n", [1, 8])
def test_one_to_eight_discs_are_accepted(n: int) -> None:
    assert len(accepted(discs=eight()[:n]).discs) == n


@pytest.mark.parametrize("n", [0, 9])
def test_zero_or_nine_discs_are_refused(n: int) -> None:
    discs = [*eight(), disc(radius=0.25, x0=0.5, y0=1.5)] if n == 9 else []
    refused(body(discs=discs))


DISC_BOUNDS = [("mass", 1e-2, 1e6), ("radius", 1e-3, 1e3), ("vx0", -1e4, 1e4), ("vy0", -1e4, 1e4)]


@pytest.mark.parametrize(("field", "lo", "hi"), DISC_BOUNDS)
def test_disc_bounds_are_inclusive_and_enforced(field: str, lo: float, hi: float) -> None:
    for ok in (lo, hi):
        Disc.model_validate(disc(**{field: ok}))
    for bad in (down(lo), up(hi)):
        with pytest.raises(ValidationError):
            Disc.model_validate(disc(**{field: bad}))


@pytest.mark.parametrize("field", ["mass", "radius", "x0", "y0", "vx0", "vy0"])
@pytest.mark.parametrize("value", [math.nan, INF, -INF])
def test_disc_non_finite_values_are_refused(field: str, value: float) -> None:
    with pytest.raises(ValidationError):
        Disc.model_validate(disc(**{field: value}))
    refused(body(discs=[disc(**{field: value})]))


@pytest.mark.parametrize(
    ("field", "lo", "hi"),
    [
        ("restitution", 0.01, 1.0),
        ("wall_restitution", 0.0, 1.0),
        ("duration", None, 1e6),
        ("box_width", None, 1e6),
        ("box_height", None, 1e6),
    ],
)
def test_request_float_bounds(field: str, lo: float | None, hi: float) -> None:
    accepted(**{field: hi})
    refused(body(**{field: up(hi)}))
    if lo is not None:
        accepted(**{field: lo})
        refused(body(**{field: down(lo)}))


def test_restitution_below_one_hundredth_is_refused() -> None:
    # D4: e = 0 stays in 4.1 (its bounce-and-stick cascade); e_w = 0 is allowed.
    refused(body(restitution=0.0))
    refused(body(restitution=0.009))
    accepted(wall_restitution=0.0)


def test_duration_and_box_are_strictly_positive() -> None:
    for field in ("duration", "box_width", "box_height"):
        refused(body(**{field: 0.0}))
        refused(body(**{field: -1.0}))
    accepted(duration=math.ulp(0.0))


@pytest.mark.parametrize(("field", "lo", "hi"), [("max_events", 1, 20_000), ("n_samples", 2, 2001)])
def test_request_integer_bounds(field: str, lo: int, hi: int) -> None:
    accepted(**{field: lo})
    accepted(**{field: hi})
    refused(body(**{field: lo - 1}))
    refused(body(**{field: hi + 1}))


@pytest.mark.parametrize(
    "field", ["restitution", "wall_restitution", "duration", "box_width", "box_height"]
)
@pytest.mark.parametrize("value", [math.nan, INF, -INF])
def test_request_non_finite_values_are_refused(field: str, value: float) -> None:
    refused(body(**{field: value}))


@pytest.mark.parametrize(
    "where",
    [{"x0": 0.5}, {"y0": 0.5}, {"x0": 3.5}, {"y0": 2.5}, {"x0": 0.25}, {"y0": -1.0}, {"x0": 5.0}],
)
def test_a_disc_not_strictly_inside_the_box_is_refused(where: dict[str, float]) -> None:
    # R = 0.5 m in a 4 m x 3 m box: the centre must be more than 0.5 m from every wall, so a
    # centre exactly 0.5 m away (touching, exact in float) is refused, as is anything beyond.
    refused(body(discs=[disc(**where)]))


def test_a_disc_just_inside_every_wall_is_accepted() -> None:
    gap = 2.0**-20  # clearly resolvable at 4 m (ulp 2^-50 m)
    for where in ({"x0": 0.5 + gap}, {"y0": 0.5 + gap}, {"x0": 3.5 - gap}, {"y0": 2.5 - gap}):
        accepted(discs=[disc(**where)])


def test_touching_discs_are_refused() -> None:
    # Δr = (0.75, 1.0): |Δr|² = 1.5625 = sigma² exactly with R = 0.5 + 0.75 (all dyadic).
    a = disc(x0=1.0, y0=1.0)
    refused(body(discs=[a, disc(radius=0.75, x0=1.75, y0=2.0)], box_height=3.0))


def test_overlapping_discs_are_refused_wherever_they_are_in_the_list() -> None:
    a, b = disc(x0=1.0, y0=1.0), disc(x0=3.0, y0=2.0, radius=0.25)
    refused(body(discs=[a, b, disc(radius=0.25, x0=1.5, y0=1.5)]))  # overlaps the first only
    refused(body(discs=[a, disc(x0=1.0, y0=1.0)]))  # same centre


def test_discs_with_a_tiny_gap_are_accepted() -> None:
    gap = 2.0**-20
    accepted(discs=[disc(x0=1.0, y0=1.0), disc(radius=0.75, x0=1.75 + gap, y0=2.0)])


def test_a_box_no_wider_than_a_diameter_is_refused() -> None:
    # R = 0.5 m: a 1 m box cannot hold the disc strictly inside; 1 m + 2^-20 can.
    refused(body(discs=[disc(x0=0.5)], box_width=1.0))
    refused(body(discs=[disc(y0=0.5)], box_height=1.0))
    w = 1.0 + 2.0**-20
    accepted(discs=[disc(x0=w / 2, y0=w / 2)], box_width=w, box_height=w)


# ---------------------------------------------------------------------------------------
# Presets (D8): data that validates, with what each one claims
# ---------------------------------------------------------------------------------------
NAMES = [
    "ninety_degrees",
    "head_on",
    "wall_bounce",
    "inelastic_pair",
    "wall_jam",
    "break",
    "box_of_eight",
]


def test_preset_names_and_notes() -> None:
    assert sorted(PRESETS) == sorted(NAMES)
    assert sorted(PRESET_NOTES) == sorted(NAMES)
    assert all(isinstance(n, str) and n.strip() for n in PRESET_NOTES.values())


@pytest.mark.parametrize("name", NAMES)
def test_every_preset_validates(name: str) -> None:
    DiscsRequest(**PRESETS[name])


def impact_parameter(req: DiscsRequest) -> tuple[float, float]:
    """(β, sigma) for two discs: the perpendicular distance from disc 1's centre to the line
    disc 0 moves along relative to it."""
    a, b = req.discs
    dr = (b.x0 - a.x0, b.y0 - a.y0)
    dv = (b.vx0 - a.vx0, b.vy0 - a.vy0)
    beta = abs(dr[0] * dv[1] - dr[1] * dv[0]) / math.hypot(*dv)
    return beta, a.radius + b.radius


def test_ninety_degrees_preset_is_equal_mass_elastic_with_beta_half_sigma() -> None:
    req = DiscsRequest(**PRESETS["ninety_degrees"])
    assert len(req.discs) == 2
    assert req.restitution == 1.0
    assert req.discs[0].mass == req.discs[1].mass
    assert sum(d.vx0 == d.vy0 == 0.0 for d in req.discs) == 1  # one target at rest
    beta, sigma = impact_parameter(req)
    # literals (½ulp each), a cross product, a norm and a division: < 8ε; 64ε allowed
    assert beta == rel_approx(sigma / 2, 64 * EPS)


def test_head_on_preset_is_on_one_horizontal_line_with_e_08() -> None:
    req = DiscsRequest(**PRESETS["head_on"])
    assert len(req.discs) == 2
    assert req.restitution == 0.8
    assert req.discs[0].y0 == req.discs[1].y0
    assert all(d.vy0 == 0.0 for d in req.discs)


def test_wall_bounce_preset_is_one_elastic_disc_at_30_degrees() -> None:
    req = DiscsRequest(**PRESETS["wall_bounce"])
    assert len(req.discs) == 1
    assert req.wall_restitution == 1.0
    d = req.discs[0]
    small, large = sorted((abs(d.vx0), abs(d.vy0)))
    # 30° to the normal: tangential / normal = tan 30° = 1/√3; literals to ½ulp, 64ε allowed
    assert small / large == rel_approx(1 / math.sqrt(3.0), 64 * EPS)


def test_inelastic_pair_preset_is_off_centre_with_e_05() -> None:
    req = DiscsRequest(**PRESETS["inelastic_pair"])
    assert len(req.discs) == 2
    assert req.restitution == 0.5
    beta, sigma = impact_parameter(req)
    assert 0.0 < beta < sigma  # off-centre, and the discs do meet


def test_break_preset_is_a_cue_and_six_discs() -> None:
    assert len(DiscsRequest(**PRESETS["break"]).discs) == 7


def test_box_of_eight_preset_is_eight_equal_elastic_discs() -> None:
    req = DiscsRequest(**PRESETS["box_of_eight"])
    assert len(req.discs) == 8
    assert req.restitution == req.wall_restitution == 1.0
    assert len({d.mass for d in req.discs}) == 1
