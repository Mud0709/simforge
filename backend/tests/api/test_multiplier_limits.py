"""Input limits of the Keynesian dynamic multiplier over HTTP (roadmap 3.1, slice 3; plan D2,
D4; ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every slice-2 refusal (``tests/economy/test_multiplier_schemas.py``) is repeated through the
API: it must be a 422 whose message names the number to change (the bound or the offending
value, compared with hand-worked values from the plan), and nothing may be stored. A scenario
whose output falls to 0 or below is the model's ``ModelDomainError``, also a 422, naming the
period. A body over the request cap is refused with 413 before it is read.
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES

URL = "/api/v1/economy/multiplier/simulate"
LOG = "/api/v1/experiments"
G, T, P = "government_spending", "lump_sum_tax", "private_demand"
PARAM_FIELDS = (
    "mpc",
    "tax_rate",
    "import_propensity",
    "autonomous_consumption",
    "investment",
    "government_spending",
    "exports",
    "lump_sum_tax",
)
MINUS = "\N{MINUS SIGN}"
_NUMBER = re.compile("[-" + MINUS + r"]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?")


def numbers_in(message: str) -> list[float]:
    return [float(x.replace(MINUS, "-")) for x in _NUMBER.findall(message)]


def names_number(message: str, target: float, rel: float = 1e-3) -> bool:
    """``message`` writes ``target`` to 3 significant figures or better, sign ignored."""
    return any(math.isclose(abs(x), abs(target), rel_tol=rel) for x in numbers_in(message))


def shock(kind: str = G, size: float = 10.0, start: int = 5, rho: float = 1.0) -> dict[str, Any]:
    return {"kind": kind, "profile": {"size": size, "start_period": start, "persistence": rho}}


def message(r: Any) -> str:
    detail = r.json()["detail"]
    return detail if isinstance(detail, str) else " ".join(d.get("msg", "") for d in detail)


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


@pytest.mark.parametrize("field", PARAM_FIELDS)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_parameter_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    text = f'{{"parameters": {{"{field}": {literal}}}}}'
    refused(client, text)
    r = client.post(URL, content=text, headers={"Content-Type": "application/json"})
    assert any(field in d["loc"] for d in r.json()["detail"]), r.text


@pytest.mark.parametrize("field", ["size", "persistence"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_shock_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    profile = {"size": 10, "start_period": 5, "persistence": 1}
    text = json.dumps({"shocks": [{"kind": G, "profile": profile}]})
    text = text.replace(f'"{field}": {profile[field]}', f'"{field}": {literal}')
    assert literal in text
    refused(client, text)
    r = client.post(URL, content=text, headers={"Content-Type": "application/json"})
    assert any(field in d["loc"] for d in r.json()["detail"]), r.text


@pytest.mark.parametrize(
    "body",
    [
        {"unknown": 1},
        {"parameters": {"marginal_propensity": 0.8}},
        {"shocks": [{**shock(), "extra": 1}]},
        {"shocks": [{"kind": G, "profile": {**shock()["profile"], "decay": 0.5}}]},
        {"shocks": [shock(kind="monetary_policy")]},
        {"horizon": 10.5},
    ],
)
def test_unknown_fields_kinds_and_non_integers_are_refused(
    client: TestClient, body: dict[str, Any]
) -> None:
    refused(client, body)


# --- bounds (plan D2, D4) -------------------------------------------------------------------

OUTSIDE = [
    ("mpc", -0.01, 0.0),
    ("mpc", 0.96, 0.95),
    ("tax_rate", -0.01, 0.0),
    ("tax_rate", 0.61, 0.6),
    ("import_propensity", -0.01, 0.0),
    ("import_propensity", 0.61, 0.6),
    ("autonomous_consumption", -1.0, 0.0),
    ("autonomous_consumption", 10001.0, 1e4),
    ("investment", -1.0, 0.0),
    ("investment", 10001.0, 1e4),
    ("government_spending", -1.0, 0.0),
    ("government_spending", 10001.0, 1e4),
    ("exports", -10001.0, -1e4),
    ("exports", 10001.0, 1e4),
    ("lump_sum_tax", -10001.0, -1e4),
    ("lump_sum_tax", 10001.0, 1e4),
]


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    msg = refused(client, {"parameters": {field: value}})
    # rel 1e-12: the bound is a literal of the plan, written exactly.
    assert names_number(msg, bound, rel=1e-12), msg


@pytest.mark.parametrize(("horizon", "bound"), [(0, 1), (401, 400)])
def test_horizon_outside_its_range_is_refused_naming_the_bound(
    client: TestClient, horizon: int, bound: int
) -> None:
    msg = refused(client, {"shocks": [], "horizon": horizon})
    assert names_number(msg, bound, rel=0), msg


@pytest.mark.parametrize("size", [10001.0, -10001.0])
def test_shock_larger_than_1e4_is_refused_naming_the_bound(client: TestClient, size: float) -> None:
    msg = refused(client, {"shocks": [shock(size=size)]})
    assert names_number(msg, 1e4, rel=1e-12), msg


@pytest.mark.parametrize(("rho", "bound"), [(-0.1, 0.0), (1.1, 1.0)])
def test_persistence_outside_0_to_1_is_refused_naming_the_bound(
    client: TestClient, rho: float, bound: float
) -> None:
    msg = refused(client, {"shocks": [shock(rho=rho)]})
    assert names_number(msg, bound, rel=1e-12), msg


def test_negative_spending_propensity_is_refused_naming_both_numbers(client: TestClient) -> None:
    # c = 0.5, tau = 0.2: c(1 - tau) = 0.4 < m = 0.45, so b = -0.05 < 0.
    msg = refused(client, {"parameters": {"mpc": 0.5, "tax_rate": 0.2, "import_propensity": 0.45}})
    assert names_number(msg, 0.45), msg
    assert names_number(msg, 0.4), msg


@pytest.mark.parametrize(
    ("parameters", "a", "y_star"),
    [
        ({"exports": -500.0}, -100.0, -100.0 / 0.46),  # A = 400 - 500, w = 0.46
        ({"lump_sum_tax": 1e4}, -7600.0, -7600.0 / 0.46),  # A = 400 - 0.8 * 1e4
    ],
)
def test_non_positive_baseline_output_is_refused_naming_the_number(
    client: TestClient, parameters: dict[str, Any], a: float, y_star: float
) -> None:
    msg = refused(client, {"parameters": parameters})
    assert names_number(msg, y_star) or names_number(msg, a), msg


def test_baseline_output_exactly_zero_is_refused(client: TestClient) -> None:
    # A = 50 + 150 + 200 - 400 = 0 exactly in floats, so Y* = 0: not > 0.
    msg = refused(client, {"parameters": {"exports": -400.0}})
    assert names_number(msg, 0.0, rel=0), msg


def test_shock_starting_at_period_0_is_refused_naming_the_bound(client: TestClient) -> None:
    msg = refused(client, {"shocks": [shock(start=0)]})
    assert names_number(msg, 1, rel=0), msg


@pytest.mark.parametrize("start", [40, 41])
def test_shock_starting_at_or_after_the_horizon_is_refused_naming_both(
    client: TestClient, start: int
) -> None:
    msg = refused(client, {"shocks": [shock(), shock(kind=T, start=start)], "horizon": 40})
    assert names_number(msg, start, rel=0), msg
    assert names_number(msg, 40, rel=0), msg


def test_five_shocks_are_refused_naming_the_limit(client: TestClient) -> None:
    msg = refused(client, {"shocks": [shock(start=k) for k in range(1, 6)]})
    assert names_number(msg, 4, rel=0), msg


def test_scenario_output_falling_to_zero_or_below_names_the_period(client: TestClient) -> None:
    # Y* = 400 / 0.46 = 869.6; a private-demand fall of 1e4 at period 7 gives
    # Y_7 = 869.6 - 1e4 < 0 (the shock enters A_t at t), so period 7 is the first.
    msg = refused(client, {"shocks": [shock(kind=P, size=-1e4, start=7)]})
    assert "period 7" in msg, msg
    assert "shock" in msg, msg  # says what to change


def test_values_at_the_bounds_are_accepted(client: TestClient) -> None:
    body = {
        "parameters": {"mpc": 0.95, "tax_rate": 0.0, "import_propensity": 0.6},
        "shocks": [shock(kind=k, size=1e4, start=i + 1) for i, k in enumerate((G, T, P, G))],
        "horizon": 400,
        "save_experiment": False,
    }
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"horizon": 40, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
