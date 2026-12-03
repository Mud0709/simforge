"""Input limits of collisions on a line over HTTP (roadmap 4.1, slice 2 check 1; plan D6-D7;
ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message)
and the bound (compared with the plan's literal), and nothing is stored: non-finite values,
unknown fields, wrong types, N = 0 and N = 5, every ``Block`` bound, walls out of order, not
around the blocks or touching them, touching or overlapping starts, and the bounds of
``max_events``, ``n_samples`` and ``duration``. The work budget (``max_events x N``, D6) refuses
at the API, before any work, with a smaller injected limit. A body over the request cap is
refused with 413 before it is read. Values at the bounds are accepted with finite outputs,
including the largest valid request (4 blocks, 50,000 events, 2,001 samples, T = 10^6 s).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.physics.collisions import engine, model
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number

URL = "/api/v1/physics/collisions/line/simulate"
LOG = "/api/v1/experiments"
BLOCK_FIELDS = ("mass", "width", "x0", "v0")
NON_FINITE = ["NaN", "Infinity", "-Infinity"]


def block(
    mass: float = 1.0, width: float = 1.0, x0: float = 0.0, v0: float = 1.0
) -> dict[str, Any]:
    return {"mass": mass, "width": width, "x0": x0, "v0": v0}


def one(**changes: float) -> list[dict[str, Any]]:
    return [block(**changes)]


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


def block_text(field: str, literal: str) -> str:
    fields = {"mass": "1.0", "width": "1.0", "x0": "0.0", "v0": "1.0", field: literal}
    inner = ", ".join(f'"{k}": {v}' for k, v in fields.items())
    return f'{{"blocks": [{{{inner}}}]}}'


# --- non-finite numbers, unknown fields, wrong types ---------------------------------------


@pytest.mark.parametrize("field", BLOCK_FIELDS)
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_block_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, block_text(field, literal)), field)


@pytest.mark.parametrize(
    "field", ["left_wall", "right_wall", "restitution", "wall_restitution", "duration"]
)
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_run_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, f'{{"{field}": {literal}}}'), field)


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"pad": "x"}, "pad"),
        ({"blocks": [{**block(), "colour": "red"}]}, "colour"),
        ({"blocks": "two"}, "blocks"),
        ({"blocks": {"mass": 1.0}}, "blocks"),
        ({"blocks": [1.0, 2.0]}, "blocks"),
        ({"blocks": [{"mass": 1.0}]}, "width"),  # missing fields
        ({"blocks": [{**block(), "mass": "heavy"}]}, "mass"),
        ({"blocks": [{**block(), "v0": [1.0]}]}, "v0"),
        ({"blocks": [{**block(), "x0": None}]}, "x0"),
        ({"restitution": "elastic"}, "restitution"),
        ({"restitution": None}, "restitution"),
        ({"duration": "ten"}, "duration"),
        ({"left_wall": "left"}, "left_wall"),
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
    assert names_field(refused(client, body), field)


def test_a_body_that_is_not_json_or_not_an_object_is_refused(client: TestClient) -> None:
    for text in ["", "{", "[]", "null", '"blocks"', "42"]:
        r = post_text(client, text)
        assert r.status_code == 422, (text, r.text)
    assert client.get(LOG).json() == []


# --- N = 0 and N = 5 ---------------------------------------------------------------------------


def row(i: int) -> dict[str, Any]:
    return block(x0=3.0 * i, v0=0.0)  # width 1, gap 2: valid


def test_no_blocks_is_refused_naming_the_lower_bound(client: TestClient) -> None:
    r = refused(client, {"blocks": []})
    assert names_field(r, "blocks"), r.text
    assert names_number(message(r), 1, rel=1e-12), message(r)


def test_five_blocks_are_refused_naming_the_upper_bound(client: TestClient) -> None:
    r = refused(client, {"blocks": [row(i) for i in range(5)]})
    assert names_field(r, "blocks"), r.text
    assert names_number(message(r), 4, rel=1e-12), message(r)


@pytest.mark.parametrize("n", [1, 2, 3, 4])
def test_one_to_four_blocks_are_accepted(client: TestClient, n: int) -> None:
    out = finite_body(
        client.post(URL, json={"blocks": [row(i) for i in range(n)], "save_experiment": False})
    )
    assert len(out["blocks"]) == n
    assert len(out["samples"]["x"]) == n


# --- every Block bound (D7) ---------------------------------------------------------------------

BLOCK_BOUNDS = [
    ("mass", 0.0099, 0.01),
    ("mass", 1_000_001.0, 1e6),
    ("width", 0.0009, 0.001),
    ("width", 1000.1, 1e3),
    ("x0", -1_000_001.0, 1e6),
    ("x0", 1_000_001.0, 1e6),
    ("v0", -10_001.0, 1e4),
    ("v0", 10_001.0, 1e4),
    ("mass", 0.0, 0.01),
    ("mass", -1.0, 0.01),
    ("width", 0.0, 0.001),
    ("width", -1.0, 0.001),
]


@pytest.mark.parametrize(("field", "value", "bound"), BLOCK_BOUNDS)
def test_block_field_outside_its_bound_is_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, {"blocks": one(**{field: value})})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("mass", 0.01),
        ("mass", 1e6),
        ("width", 0.001),
        ("width", 1e3),
        ("x0", -1e6),
        ("x0", 1e6),
        ("v0", -1e4),
        ("v0", 1e4),
    ],
)
def test_block_field_at_its_bound_is_accepted(client: TestClient, field: str, value: float) -> None:
    out = finite_body(
        client.post(URL, json={"blocks": one(**{field: value}), "save_experiment": False})
    )
    assert out["blocks"][0][field] == value


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [
        ("restitution", -0.001, 0.0),
        ("restitution", 1.001, 1.0),
        ("wall_restitution", -0.001, 0.0),
        ("wall_restitution", 1.001, 1.0),
        ("left_wall", -1_000_001.0, 1e6),
        ("right_wall", 1_000_001.0, 1e6),
        ("left_wall", 1_000_001.0, 1e6),
        ("right_wall", -1_000_001.0, 1e6),
    ],
)
def test_restitution_and_wall_bounds_are_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, {"blocks": one(), field: value})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize("value", [0.0, 1.0])
def test_restitution_at_its_bounds_is_accepted(client: TestClient, value: float) -> None:
    body = {"restitution": value, "wall_restitution": value, "save_experiment": False}
    out = finite_body(client.post(URL, json=body))
    assert (out["restitution"], out["wall_restitution"]) == (value, value)


# --- walls and starting positions ---------------------------------------------------------------


def words_in(r: Any, *words: str) -> bool:
    msg = message(r).lower()
    return all(w in msg for w in words)


@pytest.mark.parametrize("left_wall", [0.0, 0.5, 3.0])  # at the left edge, inside, beyond
def test_a_left_wall_not_left_of_the_first_block_is_refused(
    client: TestClient, left_wall: float
) -> None:
    r = refused(client, {"blocks": one(x0=0.0), "left_wall": left_wall})
    assert words_in(r, "left wall"), message(r)


@pytest.mark.parametrize(
    "right_wall", [1.0, 0.5, -3.0]
)  # at the right edge x0 + w = 1, inside, beyond
def test_a_right_wall_not_right_of_the_last_block_is_refused(
    client: TestClient, right_wall: float
) -> None:
    r = refused(client, {"blocks": one(x0=0.0, width=1.0), "right_wall": right_wall})
    assert words_in(r, "right wall"), message(r)


@pytest.mark.parametrize(
    "right_wall", [0.0, 3.0, 5.0]
)  # left of, inside and at the last right edge (5)
def test_a_right_wall_not_right_of_a_row_of_blocks_is_refused(
    client: TestClient, right_wall: float
) -> None:
    blocks = [block(x0=0.0, v0=0.0), block(x0=4.0, width=1.0, v0=0.0)]  # right edge at 5
    r = refused(client, {"blocks": blocks, "right_wall": right_wall})
    assert words_in(r, "right wall"), message(r)


@pytest.mark.parametrize(("left", "right"), [(5.0, 5.0), (6.0, 5.0), (10.0, -10.0)])
def test_walls_out_of_order_are_refused(client: TestClient, left: float, right: float) -> None:
    # With the blocks between the walls the order cannot fail on its own (left < x0 and
    # right edge < right force left < right), so every out-of-order pair here also misplaces a
    # wall relative to the blocks: the refusal must name a wall.
    r = refused(client, {"blocks": one(x0=0.0), "left_wall": left, "right_wall": right})
    assert words_in(r, "wall"), message(r)


def test_walls_around_the_blocks_are_accepted(client: TestClient) -> None:
    body = {
        "blocks": [block(x0=1.0, v0=1.0), block(x0=4.0, v0=-1.0)],
        "left_wall": 0.0,
        "right_wall": 10.0,
        "save_experiment": False,
    }
    out = finite_body(client.post(URL, json=body))
    assert out["left_wall"] == 0.0
    assert out["right_wall"] == 10.0
    assert out["events_total"] >= 1


@pytest.mark.parametrize(
    ("second_x0", "gap"),
    [
        (1.0, 0.0),  # touching: the right edge of block 1 (0 + 1) is the left edge of block 2
        (0.5, -0.5),  # overlapping
        (0.0, -1.0),  # on top of each other
        (-2.0, -3.0),  # listed right to left
    ],
)
def test_touching_overlapping_or_misordered_blocks_are_refused(
    client: TestClient, second_x0: float, gap: float
) -> None:
    r = refused(client, {"blocks": [block(x0=0.0, width=1.0), block(x0=second_x0)]})
    assert words_in(r, "block"), message(r)
    assert any(w in message(r).lower() for w in ("apart", "gap", "touch", "overlap")), message(r)


def test_touching_blocks_in_the_middle_of_a_row_are_refused(client: TestClient) -> None:
    blocks = [block(x0=0.0), block(x0=3.0), block(x0=4.0)]  # blocks 2 and 3 touch
    r = refused(client, {"blocks": blocks})
    assert words_in(r, "block 2", "3") or words_in(r, "blocks 2 and 3"), message(r)


def test_a_small_positive_gap_is_accepted(client: TestClient) -> None:
    # A gap of 1e-6 m is positive in float (1.000001 - 1 ~ 1e-6, far above eps): accepted.
    blocks = [block(x0=0.0, v0=1.0), block(x0=1.000001, v0=0.0)]
    out = finite_body(client.post(URL, json={"blocks": blocks, "save_experiment": False}))
    assert out["events_total"] >= 1


# --- max_events, n_samples and duration (D7) ----------------------------------------------------


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [
        ("max_events", 0, 1),
        ("max_events", -5, 1),
        ("max_events", 50_001, 50_000),
        ("n_samples", 0, 2),
        ("n_samples", 1, 2),
        ("n_samples", 2002, 2001),
        ("duration", 0.0, 0),
        ("duration", -1.0, 0),
        ("duration", 1_000_001.0, 1e6),
    ],
)
def test_event_sample_and_duration_bounds_are_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, {field: value})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(
    "body",
    [
        {"max_events": 1},
        {"max_events": 50_000},  # 50,000 x 2 blocks = 100,000, under the budget
        {"n_samples": 2},
        {"n_samples": 2001},
        {"duration": 1e6},
        {"duration": 1e-9},  # (0, 1e6]: any positive value
    ],
)
def test_event_sample_and_duration_at_their_bounds_are_accepted(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = finite_body(client.post(URL, json={**body, "save_experiment": False}))
    for key, value in body.items():
        assert out[key] == value
    if "n_samples" in body:
        assert len(out["samples"]["t"]) >= body["n_samples"]
    assert out["events_total"] <= out["max_events"]


# --- the work budget (D6): max_events x N, charged before any work -----------------------------


@pytest.fixture
def no_work(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    calls: list[int] = []

    def forbidden(*args: Any, **kwargs: Any) -> Any:
        calls.append(1)
        raise AssertionError("the engine ran although the budget should have refused the run")

    monkeypatch.setattr(engine, "simulate", forbidden)
    return calls


def test_the_budget_refuses_an_over_limit_request_at_the_api_with_no_work_done(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, no_work: list[int]
) -> None:
    monkeypatch.setattr(model, "WORK_LIMIT", 100)
    body = {"blocks": [row(0), row(1)], "max_events": 51}  # 51 x 2 = 102 > 100
    r = refused(client, body)
    assert no_work == []
    msg = message(r)
    assert names_number(msg, 102, rel=1e-12), msg  # the cost asked
    assert names_number(msg, 100, rel=1e-12), msg  # the limit
    assert "max_events" in msg or "event" in msg.lower(), msg


@pytest.mark.parametrize(("n", "max_events"), [(1, 101), (2, 51), (3, 34), (4, 26)])
def test_the_budget_charges_events_times_blocks(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, no_work: list[int], n: int, max_events: int
) -> None:
    monkeypatch.setattr(model, "WORK_LIMIT", 100)
    assert n * max_events > 100
    refused(client, {"blocks": [row(i) for i in range(n)], "max_events": max_events})
    assert no_work == []


@pytest.mark.parametrize(("n", "max_events"), [(1, 100), (2, 50), (4, 25)])
def test_a_request_exactly_at_the_budget_is_accepted(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, n: int, max_events: int
) -> None:
    monkeypatch.setattr(model, "WORK_LIMIT", 100)
    assert n * max_events == 100
    body = {"blocks": [row(i) for i in range(n)], "max_events": max_events}
    out = finite_body(client.post(URL, json={**body, "save_experiment": False}))
    assert out["max_events"] == max_events


def test_the_schema_bounds_never_exceed_the_default_budget(client: TestClient) -> None:
    # D6: at most 50,000 x 4 = 200,000 from the schema bounds, which is the default limit.
    assert model.WORK_LIMIT == 200_000
    assert model.WORK_LIMIT >= 50_000 * 4


# --- the largest valid request -----------------------------------------------------------------


def test_the_largest_valid_request_is_accepted(client: TestClient) -> None:
    # 4 blocks, 50,000 events, 2,001 samples, T = 10^6 s: cost 50,000 x 4 = 200,000, the budget.
    # Four elastic blocks between elastic walls never come to rest (kinetic energy is kept and
    # there is nothing for it to turn into), so the run reaches the event cap.
    body = {
        "blocks": [
            block(1.0, 0.5, x, v) for x, v in [(1.0, 1.0), (2.0, -1.0), (3.0, 2.0), (4.0, -2.0)]
        ],
        "left_wall": 0.0,
        "right_wall": 6.0,
        "restitution": 1.0,
        "wall_restitution": 1.0,
        "duration": 1e6,
        "max_events": 50_000,
        "n_samples": 2001,
        "save_experiment": False,
    }
    out = finite_body(client.post(URL, json=body))
    assert out["events_total"] == 50_000
    assert out["stopped_reason"] == "event_cap"
    assert out["frames_skip_collisions"] is True
    assert len(out["events"]) == 2000
    assert len(out["samples"]["t"]) == 2001
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []


# --- request size (ARCHITECTURE decision 14) ----------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"max_events": 10, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
