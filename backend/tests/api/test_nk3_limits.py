"""Input limits of the NK model over HTTP (roadmap 3.3, slice 3; plan D3, D4, D5; ARCHITECTURE
decision 14): a result or a refusal, never a 500.

Every slice-2 refusal (``tests/economy/test_nk3_schemas.py``, ``test_nk3_checks.py``) is
repeated through the API: a 422 whose message names the number to change (the bound or the
offending value, compared with the plan's literals), and nothing stored. The D4 instability
(kappa a phi_pi >= 2 (1 - a phi_x)) is a 422 naming both sides. A body over the request cap
is refused with 413 before it is read.
"""

from __future__ import annotations

import json
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number

URL = "/api/v1/economy/nk3/simulate"
LOG = "/api/v1/experiments"
D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
PARAMETERS = ("a", "kappa", "phi_pi", "phi_x", "beta")


def shock(kind: str = D, size: float = 1.0, start: int = 5, rho: float = 0.8) -> dict[str, Any]:
    return {"kind": kind, "profile": {"size": size, "start_period": start, "persistence": rho}}


def refused(client: TestClient, body: dict[str, Any] | str) -> str:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the message."""
    if isinstance(body, str):
        r = client.post(URL, content=body, headers={"Content-Type": "application/json"})
    else:
        r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))
    assert client.get(LOG).json() == [], "a refused run was stored"
    return message(r)


# --- non-finite numbers and unknown fields --------------------------------------------------


@pytest.mark.parametrize("field", PARAMETERS)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_parameter_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    text = f'{{"parameters": {{"{field}": {literal}}}}}'
    refused(client, text)
    r = client.post(URL, content=text, headers={"Content-Type": "application/json"})
    assert any(field in d["loc"] for d in r.json()["detail"]), r.text


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("field", ["size", "persistence"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_shock_value_is_refused_and_named(
    client: TestClient, kind: str, field: str, literal: str
) -> None:
    profile = {"size": 5, "start_period": 5, "persistence": 0}
    text = json.dumps({"shocks": [{"kind": kind, "profile": profile}]})
    text = text.replace(f'"{field}": {profile[field]}', f'"{field}": {literal}')
    assert literal in text
    refused(client, text)
    r = client.post(URL, content=text, headers={"Content-Type": "application/json"})
    assert any(field in d["loc"] for d in r.json()["detail"]), r.text


@pytest.mark.parametrize(
    "body",
    [
        {"unknown": 1},
        {"parameters": {"eta": 0.8}},
        {"shocks": [{**shock(), "extra": 1}]},
        {"shocks": [{"kind": D, "profile": {**shock()["profile"], "decay": 0.5}}]},
        {"shocks": [shock(kind="supply")]},
        {"shocks": [shock(kind="government_spending")]},
        {"horizon": 10.5},
    ],
)
def test_unknown_fields_kinds_and_non_integers_are_refused(
    client: TestClient, body: dict[str, Any]
) -> None:
    refused(client, body)


# --- bounds (plan D3, D5) -------------------------------------------------------------------

OUTSIDE = [
    ("a", 0.009, 0.01),
    ("a", 0.0, 0.01),
    ("a", -1.0, 0.01),
    ("a", 5.01, 5.0),
    ("kappa", 0.009, 0.01),
    ("kappa", 0.0, 0.01),
    ("kappa", 5.01, 5.0),
    ("phi_pi", 0.009, 0.01),
    ("phi_pi", 5.01, 5.0),
    ("phi_x", -0.1, 0.0),
    ("phi_x", 5.01, 5.0),
    ("beta", 0.49, 0.5),
    ("beta", 10.01, 10.0),
]


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    msg = refused(client, {"parameters": {field: value}})
    # rel 1e-12: the bound is a literal of the plan, written exactly.
    assert names_number(msg, bound, rel=1e-12), msg


@pytest.mark.parametrize("value", [0.0, -0.5])
def test_phi_pi_not_positive_is_refused_with_the_unit_root_message(
    client: TestClient, value: float
) -> None:
    msg = refused(client, {"parameters": {"phi_pi": value}})
    assert "φ_π must be positive" in msg, msg
    assert "unit root" in msg, msg


@pytest.mark.parametrize(("horizon", "bound"), [(0, 1), (401, 400)])
def test_horizon_outside_its_range_is_refused_naming_the_bound(
    client: TestClient, horizon: int, bound: int
) -> None:
    msg = refused(client, {"shocks": [], "horizon": horizon})
    assert names_number(msg, bound, rel=0), msg


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("size", [100.5, -100.5, 1e4])
def test_shock_larger_than_100_is_refused_naming_the_bound(
    client: TestClient, kind: str, size: float
) -> None:
    msg = refused(client, {"shocks": [shock(kind=kind, size=size, rho=0.5)]})
    assert names_number(msg, 100.0, rel=1e-12), msg


@pytest.mark.parametrize(("rho", "bound"), [(-0.1, 0.0), (1.01, 1.0)])
def test_persistence_outside_0_to_1_is_refused_naming_the_bound(
    client: TestClient, rho: float, bound: float
) -> None:
    msg = refused(client, {"shocks": [shock(rho=rho)]})
    assert names_number(msg, bound, rel=1e-12), msg


@pytest.mark.parametrize("rho", [1.0, 0.95, 0.9000001])
def test_cost_push_persistence_above_the_cap_is_refused_naming_the_cap(
    client: TestClient, rho: float
) -> None:
    msg = refused(client, {"shocks": [shock(), shock(kind=C, start=3, rho=rho)]})
    assert names_number(msg, 0.9, rel=1e-12), msg


def test_shock_starting_at_period_0_is_refused_naming_the_bound(client: TestClient) -> None:
    msg = refused(client, {"shocks": [shock(start=0)]})
    assert names_number(msg, 1, rel=0), msg


@pytest.mark.parametrize("start", [40, 41])
def test_shock_starting_at_or_after_the_horizon_is_refused_naming_both(
    client: TestClient, start: int
) -> None:
    msg = refused(client, {"shocks": [shock(), shock(kind=M, start=start)], "horizon": 40})
    assert names_number(msg, start, rel=0), msg
    assert names_number(msg, 40, rel=0), msg


def test_five_shocks_are_refused_naming_the_limit(client: TestClient) -> None:
    msg = refused(client, {"shocks": [shock(start=k) for k in range(1, 6)]})
    assert names_number(msg, 4, rel=0), msg


# --- stability (plan D4): refused, decided exactly -------------------------------------------


@pytest.mark.parametrize(
    ("parameters", "left", "right"),
    [
        ({"phi_pi": 2.0}, 1.0, 1.0),  # kappa a phi_pi = 1 = 2 (1 - 1/2): the boundary itself
        ({"phi_pi": 3.0}, 1.5, 1.0),  # above it
        ({"phi_x": 2.0}, 0.25, -2.0),  # a phi_x > 1: the right side is negative
        ({"a": 2.0, "kappa": 2.0, "phi_pi": 1.0, "phi_x": 0.0}, 4.0, 2.0),
    ],
)
def test_unstable_parameters_are_refused_naming_both_sides_and_what_to_lower(
    client: TestClient, parameters: dict[str, float], left: float, right: float
) -> None:
    msg = refused(client, {"parameters": parameters})
    assert msg.startswith("unstable"), msg
    # The two sides are products of dyadic inputs: exact, so compared exactly.
    assert f"κ·a·φ_π = {left!r}" in msg, msg
    assert f"2(1 - a·φ_x) = {right!r}" in msg, msg
    assert "Lower φ_π or φ_x" in msg, msg


def test_one_ulp_inside_the_stability_boundary_is_accepted(client: TestClient) -> None:
    # kappa a phi_pi = 0.5 phi_pi < 1 exactly when phi_pi < 2: decided in rationals (D4).
    inside = math.nextafter(2.0, 0.0)
    body = {"parameters": {"phi_pi": inside}, "save_experiment": False}
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"])


STABLE_AT_BOUNDS = [
    {"a": 0.01, "kappa": 0.01, "phi_pi": 0.01, "phi_x": 0.0, "beta": 0.5},
    {"a": 5.0, "kappa": 5.0, "phi_pi": 0.01, "phi_x": 0.0, "beta": 10.0},  # 0.25 < 2
    {"a": 0.01, "kappa": 5.0, "phi_pi": 5.0, "phi_x": 5.0, "beta": 10.0},  # 0.25 < 1.9
]


@pytest.mark.parametrize("parameters", STABLE_AT_BOUNDS)
def test_values_at_the_bounds_are_accepted(client: TestClient, parameters: dict[str, Any]) -> None:
    body = {
        "parameters": parameters,
        "shocks": [
            shock(kind=D, size=100.0, start=1, rho=1.0),
            shock(kind=F, size=-100.0, start=2, rho=0.0),
            shock(kind=M, size=100.0, start=3, rho=1.0),
            shock(kind=C, size=-100.0, start=399, rho=0.9),
        ],
        "horizon": 400,
        "save_experiment": False,
    }
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    body_out = json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))
    assert all(c["passed"] is not False for c in body_out["checks"])


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"horizon": 40, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
