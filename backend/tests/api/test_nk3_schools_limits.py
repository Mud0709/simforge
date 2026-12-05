"""Input limits of the schools-of-thought study over HTTP (roadmap 3.5, slice 2 check 1; plan
D1, D2; 3.4 D2, D6; ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message)
and, where 3.4's plan gives one, the bound (compared with the plan's literal), and nothing is
stored: unknown fields (``parameters`` included: the sets are fixed, D2), an unknown preset
(``cost_push.permanent`` included), non-finite or out-of-range persistence, the cost-push cap,
persistence sent with a non-persistent preset, H outside [2, 400] and wrong types. A body over
the request cap is refused with 413 before it is read (as every model; the plan's Acceptance
says 422, reported to the caller). Values at the bounds are accepted with finite outputs and
passing checks for every set. The interface is fixed in ``tests/api/test_nk3_schools_api.py``.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_nk3_irf_limits import names_field
from tests.economy.test_nk3_irf import PRESET_IDS, SERIES
from tests.economy.test_nk3_schools import SET_IDS

URL = "/api/v1/economy/nk3/schools/simulate"
LOG = "/api/v1/experiments"
PERSISTENT = [p for p in PRESET_IDS if p.endswith(".persistent")]
NOT_PERSISTENT = [p for p in PRESET_IDS if not p.endswith(".persistent")]


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = client.post(URL, content=body, headers={"Content-Type": "application/json"})
    else:
        r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))
    assert client.get(LOG).json() == [], "a refused run was stored"
    return r


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


# --- unknown fields, presets and types ------------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {"unknown": 1},
        {"parameters": {"a": 1.0}},  # D2: the sets are fixed, not editable
        {"parameters": {}},
        {"sets": ["keynesian"]},
        {"shocks": []},  # a preset, not a shock list (3.4 D1)
        {"size": 2.0},  # unit-normalised: no size input
        {"start_period": 3},
        {"horizon": 10.5},
        {"horizon": "40"},
        {"horizon": True},
        {"persistence": "0.5", "preset": "demand.persistent"},
    ],
)
def test_unknown_fields_and_wrong_types_are_refused(
    client: TestClient, body: dict[str, Any]
) -> None:
    r = refused(client, body)
    field = next(iter(body))
    assert names_field(r, field), r.text


@pytest.mark.parametrize(
    "preset", ["cost_push.permanent", "supply.one_off", "demand", "", "Demand.One_Off", 7, None]
)
def test_unknown_preset_is_refused_and_named(client: TestClient, preset: Any) -> None:
    r = refused(client, {"preset": preset})
    assert names_field(r, "preset"), r.text


# --- persistence (3.4 D2, D6) ---------------------------------------------------------------


@pytest.mark.parametrize("preset", PERSISTENT)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_persistence_is_refused_and_named(
    client: TestClient, preset: str, literal: str
) -> None:
    r = refused(client, f'{{"preset": "{preset}", "persistence": {literal}}}')
    assert names_field(r, "persistence"), r.text


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_horizon_is_refused_and_named(client: TestClient, literal: str) -> None:
    r = refused(client, f'{{"horizon": {literal}}}')
    assert names_field(r, "horizon"), r.text


@pytest.mark.parametrize("preset", NOT_PERSISTENT)
@pytest.mark.parametrize("rho", [0.0, 0.5, 1.0])
def test_persistence_with_a_non_persistent_preset_is_refused_with_a_message(
    client: TestClient, preset: str, rho: float
) -> None:
    r = refused(client, {"preset": preset, "persistence": rho})
    assert "persistence" in message(r), r.text


@pytest.mark.parametrize("preset", [p for p in PERSISTENT if not p.startswith("cost_push")])
@pytest.mark.parametrize(("rho", "bound"), [(0.9500001, 0.95), (1.0, 0.95), (-0.1, 0.0)])
def test_persistence_outside_0_to_0_95_is_refused_naming_the_bound(
    client: TestClient, preset: str, rho: float, bound: float
) -> None:
    r = refused(client, {"preset": preset, "persistence": rho})
    assert names_field(r, "persistence"), r.text
    # rel 1e-12: the bound is a literal of 3.4's plan (D2), written exactly.
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize("rho", [0.9000001, 0.95, 1.0])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(
    client: TestClient, rho: float
) -> None:
    r = refused(client, {"preset": "cost_push.persistent", "persistence": rho})
    assert names_field(r, "persistence"), r.text
    assert names_number(message(r), 0.9, rel=1e-12), message(r)  # 3.3's cap, exact literal


# --- horizon (3.4 D6) -----------------------------------------------------------------------


@pytest.mark.parametrize(("horizon", "bound"), [(1, 2), (0, 2), (-3, 2), (401, 400)])
def test_horizon_outside_2_to_400_is_refused_naming_the_bound(
    client: TestClient, horizon: int, bound: int
) -> None:
    r = refused(client, {"horizon": horizon})
    assert names_field(r, "horizon"), r.text
    assert names_number(message(r), bound, rel=0), message(r)


# --- accepted at the bounds -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("preset", "persistence"),
    [
        ("demand.permanent", None),
        ("monetary.permanent", None),
        ("demand.persistent", 0.95),
        ("monetary.persistent", 0.0),
        ("cost_push.persistent", 0.9),
        ("cost_push.one_off", None),
    ],
)
def test_values_at_the_bounds_are_accepted_for_every_set(
    client: TestClient, preset: str, persistence: float | None
) -> None:
    body: dict[str, Any] = {"preset": preset, "horizon": 400, "save_experiment": False}
    if persistence is not None:
        body["persistence"] = persistence
    out = finite_body(client.post(URL, json=body))
    assert [s["id"] for s in out["schools"]] == list(SET_IDS)
    for s in out["schools"]:
        assert all(len(s[k]) == 400 for k in SERIES), s["id"]
        assert all(c["passed"] is not False for c in s["checks"]), s["id"]


@pytest.mark.parametrize("horizon", [2, 400])
@pytest.mark.parametrize("preset", ["monetary.one_off", "cost_push.one_off"])
def test_horizon_at_its_bounds_is_accepted(client: TestClient, horizon: int, preset: str) -> None:
    # H = 2 is the shortest horizon with a lag after impact (monetary acts at lag 1).
    body = {"preset": preset, "horizon": horizon, "save_experiment": False}
    out = finite_body(client.post(URL, json=body))
    assert out["lags"] == list(range(horizon))
    assert all(len(s["output_gap"]) == horizon for s in out["schools"])


@pytest.mark.parametrize("preset", PERSISTENT)
def test_persistence_zero_and_null_are_accepted_for_persistent_presets(
    client: TestClient, preset: str
) -> None:
    for rho in (0.0, None):
        body = {"preset": preset, "persistence": rho, "save_experiment": False}
        out = finite_body(client.post(URL, json=body))
        assert out["shock"]["profile"]["persistence"] == (0.5 if rho is None else 0.0)


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"horizon": 40, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
