"""Input limits of discs in a box over HTTP (roadmap 4.2, slice 2 acceptance 1 and 2; plan D7-D8;
ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message)
and the bound (compared with the plan's literal), and nothing is stored: non-finite values (sent
as raw JSON text), unknown fields, wrong types, N = 0 and N = 9, every ``Disc`` bound, e < 0.01,
a disc not inside the box, touching or overlapping starts, and a box not larger than a disc. The
work budget (``max_events x (N(N - 1)/2 + 2N)``, D7) refuses at the API, before the engine runs,
with a smaller injected limit. A body over the request cap is refused with 413. Values at the
bounds are accepted with finite outputs, and the worst valid request (8 discs, 20,000 events,
fast discs, a small box) completes; its time and response size are printed (``pytest -s``) and
bounded by generous ceilings.
"""

from __future__ import annotations

import copy
import json
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.physics.collisions import discs_model, engine_discs
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number

URL = "/api/v1/physics/collisions/discs/simulate"
LOG = "/api/v1/experiments"
DISC_FIELDS = ("mass", "radius", "x0", "y0", "vx0", "vy0")
RUN_FIELDS = ("box_width", "box_height", "restitution", "wall_restitution", "duration")
NON_FINITE = ["NaN", "Infinity", "-Infinity"]


def disc(
    mass: float = 1.0,
    radius: float = 0.5,
    x0: float = 1.0,
    y0: float = 5.0,
    vx0: float = 1.0,
    vy0: float = 0.5,
) -> dict[str, float]:
    return {"mass": mass, "radius": radius, "x0": x0, "y0": y0, "vx0": vx0, "vy0": vy0}


def row(i: int) -> dict[str, float]:
    """The i-th disc of a valid row: radius 0.5, centres 3 m apart in a 30 x 10 box."""
    return disc(x0=1.5 + 3.0 * i)


def valid(**changes: Any) -> dict[str, Any]:
    """A valid request (two discs 3 m apart in a 30 x 10 box), with ``changes`` applied."""
    return {
        "discs": [row(0), row(1)],
        "box_width": 30.0,
        "box_height": 10.0,
        "duration": 5.0,
        "max_events": 100,
        **changes,
    }


def one(**changes: float) -> list[dict[str, float]]:
    return [disc(**changes)]


def post_text(client: TestClient, text: str) -> Any:
    return client.post(URL, content=text, headers={"Content-Type": "application/json"})


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = post_text(client, body)
    else:
        r = client.post(URL, json={"save_experiment": True, **body})
    assert r.status_code == 422, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))
    assert client.get(LOG).json() == [], "a refused run was stored"
    return r


def names_field(r: Any, field: str) -> bool:
    detail = r.json()["detail"]
    if isinstance(detail, str):
        return field in detail
    return any(field in (str(x) for x in d.get("loc", ())) or field in d["msg"] for d in detail)


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


def accepted(client: TestClient, body: dict[str, Any]) -> Any:
    return finite_body(client.post(URL, json={"save_experiment": False, **body}))


def raw_text(body: dict[str, Any], path: tuple[Any, ...], literal: str) -> str:
    """The body as JSON text with the value at ``path`` replaced by a raw literal (NaN, ...)."""
    b = copy.deepcopy(body)
    node = b
    for key in path[:-1]:
        node = node[key]
    node[path[-1]] = "@@literal@@"
    return json.dumps(b).replace('"@@literal@@"', literal)


def words_in(r: Any, *words: str) -> bool:
    """The message mentions at least one of ``words`` (a useful message says what to change)."""
    msg = message(r).lower()
    return any(w in msg for w in words)


# --- non-finite numbers, unknown fields, wrong types ---------------------------------------


@pytest.mark.parametrize("field", DISC_FIELDS)
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_disc_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    text = raw_text(valid(), ("discs", 1, field), literal)
    assert names_field(refused(client, text), field)


@pytest.mark.parametrize("field", RUN_FIELDS)
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_run_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    text = raw_text(valid(), (field,), literal)
    assert names_field(refused(client, text), field)


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"pad": "x"}, "pad"),
        ({"discs": [{**disc(), "colour": "red"}]}, "colour"),
        ({"discs": "two"}, "discs"),
        ({"discs": {"mass": 1.0}}, "discs"),
        ({"discs": [1.0, 2.0]}, "discs"),
        ({"discs": [{"mass": 1.0}]}, "radius"),  # missing fields
        ({"discs": [{**disc(), "mass": "heavy"}]}, "mass"),
        ({"discs": [{**disc(), "vx0": [1.0]}]}, "vx0"),
        ({"discs": [{**disc(), "x0": None}]}, "x0"),
        ({"restitution": "elastic"}, "restitution"),
        ({"restitution": None}, "restitution"),
        ({"wall_restitution": "sticky"}, "wall_restitution"),
        ({"duration": "ten"}, "duration"),
        ({"box_width": "wide"}, "box_width"),
        ({"box_height": None}, "box_height"),
        ({"max_events": 10.5}, "max_events"),
        ({"max_events": "1000"}, "max_events"),
        ({"max_events": True}, "max_events"),
        ({"max_events": None}, "max_events"),
        ({"n_samples": 401.5}, "n_samples"),
        ({"n_samples": "401"}, "n_samples"),
        ({"n_samples": False}, "n_samples"),
        ({"save_experiment": "maybe"}, "save_experiment"),
    ],
)
def test_unknown_fields_and_wrong_types_are_refused_and_named(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, {**valid(), **body}), field)


def test_a_body_that_is_not_json_or_not_an_object_is_refused(client: TestClient) -> None:
    for text in ["", "{", "[]", "null", '"discs"', "42"]:
        r = post_text(client, text)
        assert r.status_code == 422, (text, r.text)
    assert client.get(LOG).json() == []


# --- N = 0 and N = 9 (D8) -----------------------------------------------------------------------


def test_no_discs_is_refused_naming_the_lower_bound(client: TestClient) -> None:
    r = refused(client, valid(discs=[]))
    assert names_field(r, "discs"), r.text
    assert names_number(message(r), 1, rel=1e-12), message(r)


def test_nine_discs_are_refused_naming_the_upper_bound(client: TestClient) -> None:
    r = refused(client, valid(discs=[row(i) for i in range(9)], box_width=40.0))
    assert names_field(r, "discs"), r.text
    assert names_number(message(r), 8, rel=1e-12), message(r)


@pytest.mark.parametrize("n", range(1, 9))
def test_one_to_eight_discs_are_accepted(client: TestClient, n: int) -> None:
    out = accepted(client, valid(discs=[row(i) for i in range(n)], box_width=40.0))
    assert len(out["discs"]) == n
    assert len(out["samples"]["x"]) == n
    assert len(out["v_end"]) == n


# --- every Disc bound (D8) ----------------------------------------------------------------------

DISC_BOUNDS = [
    ("mass", 0.0099, 0.01),
    ("mass", 1_000_001.0, 1e6),
    ("mass", 0.0, 0.01),
    ("mass", -1.0, 0.01),
    ("radius", 0.0009, 0.001),
    ("radius", 1000.1, 1e3),
    ("radius", 0.0, 0.001),
    ("radius", -1.0, 0.001),
    ("x0", -0.001, 0.0),
    ("x0", 1_000_001.0, 1e6),
    ("y0", -0.001, 0.0),
    ("y0", 1_000_001.0, 1e6),
    ("vx0", -10_001.0, 1e4),
    ("vx0", 10_001.0, 1e4),
    ("vy0", -10_001.0, 1e4),
    ("vy0", 10_001.0, 1e4),
]


@pytest.mark.parametrize(("field", "value", "bound"), DISC_BOUNDS)
def test_disc_field_outside_its_bound_is_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, valid(discs=[row(0), {**row(1), field: value}]))
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("mass", 0.01),
        ("mass", 1e6),
        ("radius", 0.001),
        ("vx0", -1e4),
        ("vx0", 1e4),
        ("vy0", -1e4),
        ("vy0", 1e4),
    ],
)
def test_disc_field_at_its_bound_is_accepted(client: TestClient, field: str, value: float) -> None:
    out = accepted(client, valid(discs=[{**row(0), field: value}], duration=1.0, max_events=50))
    assert out["discs"][0][field] == value


def test_the_largest_radius_is_accepted_in_a_box_larger_than_its_diameter(
    client: TestClient,
) -> None:
    # R = 1000 m needs a box wider than 2000 m, with the centre more than R from every wall.
    body = valid(
        discs=[disc(radius=1e3, x0=1500.0, y0=1500.0, vx0=10.0, vy0=5.0)],
        box_width=3000.0,
        box_height=3000.0,
        duration=100.0,
        max_events=50,
    )
    assert accepted(client, body)["discs"][0]["radius"] == 1e3


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [
        ("restitution", 0.0099, 0.01),  # D4: e >= 0.01 (e = 0 stays in the line view)
        ("restitution", 0.0, 0.01),
        ("restitution", -0.1, 0.01),
        ("restitution", 1.001, 1.0),
        ("wall_restitution", -0.001, 0.0),
        ("wall_restitution", 1.001, 1.0),
        ("box_width", 0.0, 0.0),
        ("box_width", -1.0, 0.0),
        ("box_width", 1_000_001.0, 1e6),
        ("box_height", 0.0, 0.0),
        ("box_height", -1.0, 0.0),
        ("box_height", 1_000_001.0, 1e6),
        ("duration", 0.0, 0.0),
        ("duration", -1.0, 0.0),
        ("duration", 1_000_001.0, 1e6),
        ("max_events", 0, 1),
        ("max_events", -5, 1),
        ("max_events", 20_001, 20_000),
        ("n_samples", 1, 2),
        ("n_samples", 0, 2),
        ("n_samples", 2002, 2001),
    ],
)
def test_run_fields_outside_their_bounds_are_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, valid(**{field: value}))
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("restitution", 0.01),
        ("restitution", 1.0),
        ("wall_restitution", 0.0),
        ("wall_restitution", 1.0),
        ("duration", 1e6),
        ("max_events", 1),
        ("max_events", 20_000),
        ("n_samples", 2),
        ("n_samples", 2001),
    ],
)
def test_run_fields_at_their_bounds_are_accepted(
    client: TestClient, field: str, value: float
) -> None:
    out = accepted(client, valid(**{field: value}))
    assert out[field] == value


def test_a_box_of_the_largest_size_is_accepted(client: TestClient) -> None:
    out = accepted(client, valid(box_width=1e6, box_height=1e6, duration=100.0))
    assert (out["box_width"], out["box_height"]) == (1e6, 1e6)


# --- a disc inside the box, starts apart, a box larger than a disc (D6, D8) --------------------


@pytest.mark.parametrize(
    ("x0", "y0"),
    [
        (0.5, 5.0),  # centre exactly R from the left wall: touching
        (0.2, 5.0),  # inside the wall's reach
        (-0.0, 5.0),  # on the wall
        (29.5, 5.0),  # touching the right wall (30 - 0.5)
        (29.9, 5.0),
        (35.0, 5.0),  # outside the box
        (1.5, 0.5),  # touching the floor
        (1.5, 0.1),
        (1.5, 9.5),  # touching the ceiling (10 - 0.5)
        (1.5, 12.0),  # above the box
    ],
)
def test_a_disc_not_inside_the_box_is_refused_with_a_message(
    client: TestClient, x0: float, y0: float
) -> None:
    r = refused(client, valid(discs=[disc(x0=x0, y0=y0)]))
    assert "disc 1" in message(r), message(r)
    assert words_in(r, "inside", "wall"), message(r)


def test_the_disc_that_is_outside_is_named_by_its_number(client: TestClient) -> None:
    r = refused(client, valid(discs=[row(0), row(1), disc(x0=50.0)]))
    assert "disc 3" in message(r), message(r)


def test_a_disc_just_inside_the_box_is_accepted(client: TestClient) -> None:
    body = valid(discs=[disc(x0=0.5 + 1e-6, y0=5.0, vx0=0.0, vy0=0.0)], duration=1.0)
    assert accepted(client, body)["events_total"] == 0


@pytest.mark.parametrize(
    "second",
    [
        {"x0": 2.0, "y0": 5.0},  # centres exactly sigma = 1 apart: touching
        {"x0": 1.5, "y0": 5.0},  # on top of each other
        {"x0": 1.5, "y0": 5.9},  # overlapping vertically
        {"x0": 2.2, "y0": 5.6},  # overlapping diagonally (distance < 1)
        {"x0": 1.0, "y0": 5.0},  # overlapping to the left
    ],
)
def test_touching_or_overlapping_starts_are_refused_with_a_message(
    client: TestClient, second: dict[str, float]
) -> None:
    r = refused(client, valid(discs=[disc(x0=1.5, y0=5.0), disc(**second)]))
    assert words_in(r, "touch", "apart", "overlap"), message(r)
    assert "1" in message(r), message(r)  # names both discs
    assert "2" in message(r), message(r)


def test_touching_discs_in_the_middle_of_a_row_are_refused(client: TestClient) -> None:
    discs = [row(0), disc(x0=5.0), disc(x0=6.0)]  # discs 2 and 3 are 1 m apart (= sigma)
    r = refused(client, valid(discs=discs))
    assert "2" in message(r), message(r)
    assert "3" in message(r), message(r)


def test_unlike_radii_touch_when_the_distance_equals_the_sum_of_the_radii(
    client: TestClient,
) -> None:
    # sigma = 0.5 + 0.3 = 0.8; centres 0.8 apart.
    discs = [disc(radius=0.5, x0=2.0), disc(radius=0.3, x0=2.8)]
    refused(client, valid(discs=discs))


def test_a_small_positive_gap_is_accepted(client: TestClient) -> None:
    out = accepted(client, valid(discs=[disc(x0=1.5), disc(x0=2.51)], max_events=50))
    assert len(out["discs"]) == 2


@pytest.mark.parametrize(
    ("box_width", "box_height"),
    [
        (0.9, 5.0),  # narrower than the diameter (1.0)
        (1.0, 5.0),  # exactly one diameter: the disc would touch both walls
        (5.0, 0.9),
        (5.0, 1.0),
        (0.9, 0.9),
        (0.001, 0.001),
    ],
)
def test_a_box_not_larger_than_a_disc_is_refused_with_a_message(
    client: TestClient, box_width: float, box_height: float
) -> None:
    r = refused(
        client,
        valid(
            discs=[disc(x0=box_width / 2, y0=box_height / 2, vx0=0.0, vy0=0.0)],
            box_width=box_width,
            box_height=box_height,
        ),
    )
    assert words_in(r, "box"), message(r)
    assert words_in(r, "fit", "larger", "diameter"), message(r)


def test_the_largest_disc_of_several_decides_whether_the_box_is_big_enough(
    client: TestClient,
) -> None:
    discs = [disc(radius=0.1, x0=0.5, y0=0.55), disc(radius=0.6, x0=2.0, y0=0.55)]  # diameter 1.2
    r = refused(client, valid(discs=discs, box_width=5.0, box_height=1.1))
    assert "disc 2" in message(r), message(r)


# --- the work budget (D7): max_events x (N(N - 1)/2 + 2N), charged before the engine runs -----


def candidates(n: int) -> int:
    """Pairs plus two wall candidates per disc (plan D1, D7), worked here from the formula."""
    return n * (n - 1) // 2 + 2 * n


@pytest.fixture
def no_work(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    calls: list[int] = []

    def forbidden(*args: Any, **kwargs: Any) -> Any:
        calls.append(1)
        raise AssertionError("the engine ran although the budget should have refused the run")

    monkeypatch.setattr(engine_discs, "simulate", forbidden)
    return calls


def test_the_budget_refuses_an_over_limit_request_at_the_api_with_no_work_done(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, no_work: list[int]
) -> None:
    monkeypatch.setattr(discs_model, "WORK_LIMIT_DISCS", 100)
    r = refused(client, valid(max_events=21))  # 21 x (1 + 4) = 105 > 100
    assert no_work == []
    msg = message(r)
    assert names_number(msg, 105, rel=1e-12), msg  # the cost asked
    assert names_number(msg, 100, rel=1e-12), msg  # the limit
    assert "max_events" in msg or "event" in msg.lower(), msg


@pytest.mark.parametrize("n", range(1, 9))
def test_the_budget_charges_events_times_candidates_for_every_n(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, no_work: list[int], n: int
) -> None:
    limit = 7 * candidates(n)
    monkeypatch.setattr(discs_model, "WORK_LIMIT_DISCS", limit - 1)  # one unit short
    r = refused(client, valid(discs=[row(i) for i in range(n)], box_width=40.0, max_events=7))
    assert no_work == []
    assert names_number(message(r), 7 * candidates(n), rel=1e-12), message(r)


@pytest.mark.parametrize("n", range(1, 9))
def test_a_request_exactly_at_the_budget_is_accepted(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, n: int
) -> None:
    monkeypatch.setattr(discs_model, "WORK_LIMIT_DISCS", 7 * candidates(n))
    body = valid(discs=[row(i) for i in range(n)], box_width=40.0, max_events=7)
    assert accepted(client, body)["max_events"] == 7


def test_the_schema_bounds_never_exceed_the_default_budget() -> None:
    # D7: the worst valid request costs 20,000 x (28 + 16) = 880,000, so the limit (set from the
    # measured time of that request) must admit it: the schema cannot offer what the budget refuses.
    assert 20_000 * candidates(8) <= discs_model.WORK_LIMIT_DISCS


# --- the worst valid request (D7, acceptance 2) -------------------------------------------------

# Generous ceilings: the plan's target is under 2 s on the CI machine; 10 s leaves a factor of five
# for a slower runner (a measurement, not a derived bound). The response was estimated at about
# 1 MB in the plan; 8 MB is a ceiling against a runaway payload, not a claim about the size.
WORST_SECONDS = 10.0
WORST_BYTES = 8_000_000


def worst_request() -> dict[str, Any]:
    """8 discs of R = 0.1 m at up to 1e4 m/s in a 2.5 x 2 m box, elastic, for 20,000 events."""
    discs = [
        disc(
            mass=1.0 + k,
            radius=0.1,
            x0=0.5 + 0.5 * (k % 4),
            y0=0.5 + 1.0 * (k // 4),
            vx0=1e4 * (0.6 if k % 2 else -0.8),  # speeds of exactly 1e4 m/s (3-4-5)
            vy0=1e4 * (-0.8 if k % 2 else 0.6),
        )
        for k in range(8)
    ]
    return {
        "discs": discs,
        "box_width": 2.5,
        "box_height": 2.0,
        "restitution": 1.0,
        "wall_restitution": 1.0,
        "duration": 1e6,
        "max_events": 20_000,
        "n_samples": 2001,
        "save_experiment": False,
    }


def test_the_worst_valid_request_completes_within_a_generous_time_and_size(
    client: TestClient,
) -> None:
    start = time.perf_counter()
    r = client.post(URL, json=worst_request())
    seconds = time.perf_counter() - start
    out = finite_body(r)
    size = len(r.content)
    print(f"\nworst valid request: {seconds:.2f} s, {size} bytes ({size / 1e6:.2f} MB)")
    assert out["events_total"] == 20_000
    assert out["stopped_reason"] == "event_cap"  # elastic discs in a closed box never come to rest
    assert out["frames_skip_collisions"] is True
    assert len(out["events"]) == 2000
    assert len(out["samples"]["t"]) == 2001
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []
    assert seconds < WORST_SECONDS, seconds
    assert size < WORST_BYTES, size


def test_the_largest_response_keeps_every_event_time_and_stays_within_the_ceiling(
    client: TestClient,
) -> None:
    # Security review: at 2,000 events or fewer every event time joins the 2,001 grid times, so
    # the samples nearly double and this response is larger than the 20,000-event one.
    body = {**worst_request(), "max_events": 2000}
    start = time.perf_counter()
    r = client.post(URL, json=body)
    seconds = time.perf_counter() - start
    out = finite_body(r)
    size = len(r.content)
    print(f"\nlargest response: {seconds:.2f} s, {size} bytes ({size / 1e6:.2f} MB)")
    assert out["events_total"] == 2000
    assert out["frames_skip_collisions"] is False
    assert len(out["samples"]["t"]) > 3000  # the grid plus the event times
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []
    assert seconds < WORST_SECONDS, seconds
    assert size < WORST_BYTES, size


# --- request size (ARCHITECTURE decision 14) ----------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"max_events": 10, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
