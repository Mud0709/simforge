"""Input limits of the impulse-response study over HTTP (roadmap 3.4, slice 2 check 1; plan D2,
D6; ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound of D6 refuses with a strict-JSON 422 that names the field (in ``loc`` or in the
message) and, where the plan gives one, the bound (compared with the plan's literal), and
nothing is stored: non-finite values, an unknown preset (``cost_push.permanent`` included),
persistence sent with a non-persistent preset, persistence outside [0, 0.95] (cost-push
[0, 0.9]), H outside [2, 400], 3.3's parameter box, and unstable parameters (3.3's exact check
and message). A body over the request cap is refused with 413 before it is read. Values at
the bounds are accepted with finite outputs and passing checks. The interface is fixed in
``tests/economy/test_nk3_irf_schemas.py`` and ``tests/api/test_nk3_irf_api.py``.
"""

from __future__ import annotations

import json
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_nk3_limits import OUTSIDE, STABLE_AT_BOUNDS
from tests.economy.test_nk3_irf import PRESET_IDS, SERIES

URL = "/api/v1/economy/nk3/impulse-responses/simulate"
LOG = "/api/v1/experiments"
PARAMETERS = ("a", "kappa", "phi_pi", "phi_x", "beta")
PERSISTENT = [p for p in PRESET_IDS if p.endswith(".persistent")]
NOT_PERSISTENT = [p for p in PRESET_IDS if not p.endswith(".persistent")]


def post_text(client: TestClient, text: str) -> Any:
    return client.post(URL, content=text, headers={"Content-Type": "application/json"})


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = post_text(client, body)
    else:
        r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))
    assert client.get(LOG).json() == [], "a refused run was stored"
    return r


def names_field(r: Any, field: str) -> bool:
    detail = r.json()["detail"]
    if isinstance(detail, str):
        return field in detail
    return any(field in (str(x) for x in d.get("loc", ())) or field in d["msg"] for d in detail)


# --- non-finite numbers, unknown fields and presets -----------------------------------------


@pytest.mark.parametrize("field", PARAMETERS)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_parameter_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    r = refused(client, f'{{"parameters": {{"{field}": {literal}}}}}')
    assert names_field(r, field), r.text


@pytest.mark.parametrize("preset", PERSISTENT)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_persistence_is_refused_and_named(
    client: TestClient, preset: str, literal: str
) -> None:
    r = refused(client, f'{{"preset": "{preset}", "persistence": {literal}}}')
    assert names_field(r, "persistence"), r.text


@pytest.mark.parametrize(
    "preset", ["cost_push.permanent", "supply.one_off", "demand", "", "Demand.One_Off", 7, None]
)
def test_unknown_preset_is_refused_and_named(client: TestClient, preset: Any) -> None:
    r = refused(client, {"preset": preset})
    assert names_field(r, "preset"), r.text


@pytest.mark.parametrize(
    "body",
    [
        {"unknown": 1},
        {"parameters": {"eta": 0.8}},
        {"shocks": []},  # the study takes a preset, not a shock list (D1)
        {"size": 2.0},  # unit-normalised (D3): no size input
        {"start_period": 3},  # starts at s = 1 (D3)
        {"horizon": 10.5},
        {"horizon": "40"},
        {"persistence": "0.5", "preset": "demand.persistent"},
    ],
)
def test_unknown_fields_and_wrong_types_are_refused(
    client: TestClient, body: dict[str, Any]
) -> None:
    refused(client, body)


# --- persistence (plan D2, D6) --------------------------------------------------------------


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
    # rel 1e-12: the bound is a literal of the plan (D2), written exactly.
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize("rho", [0.9000001, 0.95, 1.0])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(
    client: TestClient, rho: float
) -> None:
    r = refused(client, {"preset": "cost_push.persistent", "persistence": rho})
    assert names_field(r, "persistence"), r.text
    assert names_number(message(r), 0.9, rel=1e-12), message(r)


# --- horizon and the nk3 parameter box (plan D6; 3.3 D3) ------------------------------------


@pytest.mark.parametrize(("horizon", "bound"), [(1, 2), (0, 2), (401, 400)])
def test_horizon_outside_2_to_400_is_refused_naming_the_bound(
    client: TestClient, horizon: int, bound: int
) -> None:
    r = refused(client, {"horizon": horizon})
    assert names_field(r, "horizon"), r.text
    assert names_number(message(r), bound, rel=0), message(r)


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, {"parameters": {field: value}})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(
    ("parameters", "left", "right"),
    [
        ({"phi_pi": 2.0}, 1.0, 1.0),  # kappa a phi_pi = 1 = 2 (1 - 1/2): the boundary itself
        ({"phi_pi": 3.0}, 1.5, 1.0),  # above it
        ({"phi_x": 2.0}, 0.25, -2.0),  # a phi_x > 1: the right side is negative
        ({"a": 2.0, "kappa": 2.0, "phi_pi": 1.0, "phi_x": 0.0}, 4.0, 2.0),
    ],
)
@pytest.mark.parametrize("preset", ["demand.one_off", "cost_push.persistent"])
def test_unstable_parameters_are_refused_with_the_nk3_message(
    client: TestClient, parameters: dict[str, float], left: float, right: float, preset: str
) -> None:
    msg = message(refused(client, {"parameters": parameters, "preset": preset}))
    assert msg.startswith("unstable"), msg
    # The two sides are products of dyadic inputs: exact, so compared exactly (as in 3.3).
    assert f"κ·a·φ_π = {left!r}" in msg, msg
    assert f"2(1 - a·φ_x) = {right!r}" in msg, msg
    assert "Lower φ_π or φ_x" in msg, msg


def test_one_ulp_inside_the_stability_boundary_is_accepted(client: TestClient) -> None:
    body = {"parameters": {"phi_pi": math.nextafter(2.0, 0.0)}, "save_experiment": False}
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"])


# --- accepted at the bounds -----------------------------------------------------------------


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


@pytest.mark.parametrize("parameters", STABLE_AT_BOUNDS)
@pytest.mark.parametrize(
    ("preset", "persistence"),
    [
        ("demand.permanent", None),
        ("monetary.permanent", None),
        ("demand.persistent", 0.95),
        ("cost_push.persistent", 0.9),
        ("fiscal.one_off", None),
    ],
)
def test_values_at_the_bounds_are_accepted(
    client: TestClient, parameters: dict[str, Any], preset: str, persistence: float | None
) -> None:
    body: dict[str, Any] = {
        "parameters": parameters,
        "preset": preset,
        "horizon": 400,
        "save_experiment": False,
    }
    if persistence is not None:
        body["persistence"] = persistence
    out = finite_body(client.post(URL, json=body))
    assert all(len(out[k]) == 400 for k in SERIES)
    assert all(c["passed"] is not False for c in out["checks"])


@pytest.mark.parametrize("horizon", [2, 400])
@pytest.mark.parametrize("preset", ["monetary.one_off", "cost_push.one_off"])
def test_horizon_at_its_bounds_is_accepted(client: TestClient, horizon: int, preset: str) -> None:
    # H = 2 is the shortest horizon with a lag after impact (monetary acts at lag 1).
    body = {"preset": preset, "horizon": horizon, "save_experiment": False}
    out = finite_body(client.post(URL, json=body))
    assert out["lags"] == list(range(horizon))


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
