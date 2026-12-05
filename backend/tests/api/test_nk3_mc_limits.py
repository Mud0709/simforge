"""Input limits of the NK Monte Carlo over HTTP (roadmap 3.6, slice 2 check 1; plan D2, D3, D8;
ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message)
and, where the plan gives one, the bound (compared with the plan's literal), and nothing is
stored: unknown fields, duplicate kinds, 0 or more than 4 shocks, sigma <= 0 or > 10,
persistence above its cap (0.95; cost-push 0.9), non-finite values, a seed outside
[0, 2^53 - 1] or not a strict integer (1e5, true, "5"), N and H out of range, H N above 10^6,
unstable parameters (3.3's exact check and message). A body over the request cap is refused
with 413 before it is read. Values at the bounds are accepted with finite outputs. The
interface is fixed in ``tests/economy/test_nk3_mc_schemas.py`` and ``test_nk3_mc_api.py``.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_nk3_limits import OUTSIDE, STABLE_AT_BOUNDS
from tests.economy.test_nk3_mc import SERIES

URL = "/api/v1/economy/nk3/monte-carlo/simulate"
LOG = "/api/v1/experiments"
PARAMETERS = ("a", "kappa", "phi_pi", "phi_x", "beta")
KINDS = ("demand", "fiscal", "monetary", "cost_push")
MAX_SEED = 2**53 - 1


def shock(kind: str = "demand", persistence: float = 0.5, sigma: float = 1.0) -> dict[str, Any]:
    return {"kind": kind, "persistence": persistence, "sigma": sigma}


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


def names_field(r: Any, field: str) -> bool:
    detail = r.json()["detail"]
    if isinstance(detail, str):
        return field in detail
    return any(field in (str(x) for x in d.get("loc", ())) or field in d["msg"] for d in detail)


# --- non-finite numbers, unknown fields, kinds and counts -----------------------------------


@pytest.mark.parametrize("field", PARAMETERS)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_parameter_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, f'{{"parameters": {{"{field}": {literal}}}}}'), field)


@pytest.mark.parametrize("field", ["persistence", "sigma"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_shock_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    other = {"persistence": "0.5", "sigma": "1.0"}
    other[field] = literal
    text = (
        '{"shocks": [{"kind": "demand", '
        f'"persistence": {other["persistence"]}, "sigma": {other["sigma"]}}}]}}'
    )
    assert names_field(refused(client, text), field)


@pytest.mark.parametrize(
    "body",
    [
        {"unknown": 1},
        {"parameters": {"eta": 0.8}},
        {"shocks": [{**shock(), "size": 1.0}]},
        {"shocks": [{**shock(), "profile": {}}]},
        {"shocks": [shock("supply")]},
        {"horizon": 10.5},
        {"n_paths": "2000"},
    ],
)
def test_unknown_fields_and_wrong_types_are_refused(
    client: TestClient, body: dict[str, Any]
) -> None:
    refused(client, body)


@pytest.mark.parametrize("kind", KINDS)
def test_duplicate_kinds_are_refused(client: TestClient, kind: str) -> None:
    r = refused(client, {"shocks": [shock(kind), shock(kind, 0.1, 2.0)]})
    assert names_field(r, "shocks") or kind in message(r), r.text


@pytest.mark.parametrize(
    "shocks", [[], [shock(k) for k in KINDS] + [shock("demand")]], ids=["none", "five"]
)
def test_zero_or_more_than_four_shocks_are_refused(
    client: TestClient, shocks: list[dict[str, Any]]
) -> None:
    assert names_field(refused(client, {"shocks": shocks}), "shocks")


# --- sigma and persistence (D2) ------------------------------------------------------------


@pytest.mark.parametrize(
    ("sigma", "bound"),
    [
        (0.0, 1e-6),
        (-0.5, 1e-6),
        (9.99e-7, 1e-6),
        (1e-200, 1e-6),
        (10.000001, 10.0),
    ],
)
def test_sigma_outside_1e_6_to_10_is_refused_naming_the_bound(
    client: TestClient, sigma: float, bound: float
) -> None:
    r = refused(client, {"shocks": [shock(sigma=sigma)]})
    assert names_field(r, "sigma"), r.text
    # rel 1e-12: the bound is a literal of the plan (D2), written exactly.
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize("kind", ["demand", "fiscal", "monetary"])
@pytest.mark.parametrize(("rho", "bound"), [(0.9500001, 0.95), (1.0, 0.95), (-0.1, 0.0)])
def test_persistence_outside_0_to_0_95_is_refused_naming_the_bound(
    client: TestClient, kind: str, rho: float, bound: float
) -> None:
    r = refused(client, {"shocks": [shock(kind, rho)]})
    assert names_field(r, "persistence"), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize("rho", [0.9000001, 0.95])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(
    client: TestClient, rho: float
) -> None:
    r = refused(client, {"shocks": [shock("cost_push", rho)]})
    assert names_number(message(r), 0.9, rel=1e-12), message(r)


# --- seed, horizon, paths (D3, D8) ---------------------------------------------------------


@pytest.mark.parametrize(
    "seed", ["-1", str(MAX_SEED + 1), "1e5", "100000.0", "true", '"5"', "null"]
)
def test_seed_outside_the_safe_range_or_not_a_strict_integer_is_refused(
    client: TestClient, seed: str
) -> None:
    assert names_field(refused(client, f'{{"seed": {seed}}}'), "seed")


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [("horizon", 1, 2), ("horizon", 201, 200), ("n_paths", 99, 100), ("n_paths", 20001, 20000)],
)
def test_horizon_and_paths_out_of_range_are_refused_naming_the_bound(
    client: TestClient, field: str, value: int, bound: int
) -> None:
    r = refused(client, {field: value})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=0), message(r)


@pytest.mark.parametrize(("h", "n"), [(200, 5001), (51, 20000)])
def test_horizon_times_paths_above_a_million_is_refused_naming_what_to_lower(
    client: TestClient, h: int, n: int
) -> None:
    msg = message(refused(client, {"horizon": h, "n_paths": n}))
    assert "horizon" in msg or "n_paths" in msg or "paths" in msg, msg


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
        ({"phi_x": 2.0}, 0.25, -2.0),  # a phi_x > 1: the right side is negative
    ],
)
def test_unstable_parameters_are_refused_with_the_nk3_message(
    client: TestClient, parameters: dict[str, float], left: float, right: float
) -> None:
    msg = message(refused(client, {"parameters": parameters}))
    assert msg.startswith("unstable"), msg
    # Products of dyadic inputs: exact, so compared exactly (as in 3.3).
    assert f"κ·a·φ_π = {left!r}" in msg, msg
    assert f"2(1 - a·φ_x) = {right!r}" in msg, msg
    assert "Lower φ_π or φ_x" in msg, msg


# --- accepted at the bounds ----------------------------------------------------------------


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


FOUR_AT_CAPS = [
    shock("demand", 0.95, 10.0),
    shock("fiscal", 0.0, 1e-6),
    shock("monetary", 0.95, 10.0),
    shock("cost_push", 0.9, 10.0),
]


@pytest.mark.parametrize("parameters", STABLE_AT_BOUNDS)
def test_parameters_and_shocks_at_their_bounds_are_accepted(
    client: TestClient, parameters: dict[str, Any]
) -> None:
    body = {
        "parameters": parameters,
        "shocks": FOUR_AT_CAPS,
        "horizon": 200,
        "n_paths": 100,
        "seed": MAX_SEED,
        "save_experiment": False,
    }
    out = finite_body(client.post(URL, json=body))
    assert all(len(out["series"][k]["mean"]) == 200 for k in SERIES)


@pytest.mark.parametrize(("h", "n"), [(2, 100), (200, 5000), (50, 20000)])
def test_horizon_and_paths_at_their_bounds_are_accepted(client: TestClient, h: int, n: int) -> None:
    # H N = 10^6 exactly at the last two: D8's cap is inclusive.
    body = {"horizon": h, "n_paths": n, "seed": 0, "save_experiment": False}
    out = finite_body(client.post(URL, json=body))
    assert out["periods"] == list(range(1, h + 1))
    assert out["summary"]["n_paths"] == n


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"horizon": 40, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
