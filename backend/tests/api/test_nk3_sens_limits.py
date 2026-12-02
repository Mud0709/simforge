"""Input limits of the NK sensitivity study over HTTP (roadmap 3.7, slice 2 check 1; plan D2,
D4-D6, D8; ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message)
and, where the plan gives one, the bound (compared with the plan's literal), and nothing is
stored: unknown fields, an outcome or sweep parameter not in the lists, ``lower >= upper``,
sweep bounds outside the parameter's range (3.3's ranges, written here), ``n_points``, delta
or H out of range, 3.4's persistence rules, ``inflation_long_run`` with a temporary shock,
non-finite values, an unstable base (3.3's exact check and message). A body over the request
cap is refused with 413 before it is read. Values at the bounds are accepted with finite
outputs, including D6's largest request (165,200 periods, under the 2e5 budget).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_nk3_limits import OUTSIDE

URL = "/api/v1/economy/nk3/sensitivity/simulate"
LOG = "/api/v1/experiments"
PARAMETERS = ("a", "kappa", "phi_pi", "phi_x", "beta")
RANGES = {
    "a": (0.01, 5.0),
    "kappa": (0.01, 5.0),
    "phi_pi": (0.01, 5.0),
    "phi_x": (0.0, 5.0),
    "beta": (0.5, 10.0),
}
PRESETS = tuple(
    f"{k}.{p}"
    for k in ("demand", "fiscal", "monetary", "cost_push")
    for p in ("one_off", "persistent", "permanent")
    if (k, p) != ("cost_push", "permanent")
)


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


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


# --- non-finite numbers, unknown fields, lists ----------------------------------------------


@pytest.mark.parametrize("field", PARAMETERS)
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_parameter_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, f'{{"parameters": {{"{field}": {literal}}}}}'), field)


@pytest.mark.parametrize("field", ["delta", "lower", "upper"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_study_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, f'{{"{field}": {literal}}}'), field)


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_persistence_is_refused_and_named(client: TestClient, literal: str) -> None:
    text = f'{{"preset": "demand.persistent", "persistence": {literal}}}'
    assert names_field(refused(client, text), "persistence")


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"parameters": {"eta": 0.8}}, "eta"),
        ({"outcome": "variance"}, "outcome"),
        ({"outcome": "Spectral_radius"}, "outcome"),
        ({"sweep_parameter": "sigma"}, "sweep_parameter"),
        ({"sweep_parameter": "persistence"}, "sweep_parameter"),
        ({"preset": "cost_push.permanent"}, "preset"),
        ({"preset": "supply.one_off"}, "preset"),
        ({"n_points": 41.5}, "n_points"),
        ({"n_points": "41"}, "n_points"),
        ({"horizon": 10.5}, "horizon"),
    ],
)
def test_unknown_fields_names_and_wrong_types_are_refused(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, body), field)


# --- the sweep range (D5) -------------------------------------------------------------------


@pytest.mark.parametrize(("lower", "upper"), [(1.0, 1.0), (2.0, 1.0)])
def test_lower_not_below_upper_is_refused(client: TestClient, lower: float, upper: float) -> None:
    r = refused(client, {"lower": lower, "upper": upper})
    assert names_field(r, "lower"), r.text
    assert names_field(r, "upper"), r.text


@pytest.mark.parametrize("name", PARAMETERS)
def test_sweep_bounds_outside_the_parameters_range_name_the_bound(
    client: TestClient, name: str
) -> None:
    lo, hi = RANGES[name]
    r = refused(client, {"sweep_parameter": name, "lower": lo - 0.005, "upper": hi})
    assert names_field(r, "lower"), r.text
    assert names_number(message(r), lo, rel=1e-12), message(r)
    r = refused(client, {"sweep_parameter": name, "lower": lo, "upper": hi + 0.01})
    assert names_field(r, "upper"), r.text
    assert names_number(message(r), hi, rel=1e-12), message(r)


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [
        ("n_points", 4, 5),
        ("n_points", 202, 201),
        ("delta", 0.009, 0.01),
        ("delta", 0.51, 0.5),
        ("horizon", 1, 2),
        ("horizon", 401, 400),
    ],
)
def test_points_delta_and_horizon_out_of_range_name_the_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, {field: value})
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


# --- shocks (3.4's rules) and the outcome-shock pairing (D2) --------------------------------


@pytest.mark.parametrize("preset", [p for p in PRESETS if not p.endswith(".persistent")])
def test_persistence_with_a_non_persistent_preset_is_refused(
    client: TestClient, preset: str
) -> None:
    assert names_field(refused(client, {"preset": preset, "persistence": 0.5}), "persistence")


@pytest.mark.parametrize(
    ("preset", "value", "cap"),
    [("demand.persistent", 0.96, 0.95), ("cost_push.persistent", 0.91, 0.9)],
)
def test_persistence_above_its_cap_is_refused_naming_the_cap(
    client: TestClient, preset: str, value: float, cap: float
) -> None:
    r = refused(client, {"preset": preset, "persistence": value})
    assert names_number(message(r), cap, rel=1e-12), message(r)


@pytest.mark.parametrize("preset", [p for p in PRESETS if not p.endswith(".permanent")])
def test_inflation_long_run_with_a_temporary_shock_is_refused(
    client: TestClient, preset: str
) -> None:
    r = refused(client, {"outcome": "inflation_long_run", "preset": preset})
    assert "permanent" in message(r), message(r)


# --- parameters (3.3's ranges and stability) ------------------------------------------------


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
def test_an_unstable_base_is_refused_with_the_nk3_message(
    client: TestClient, parameters: dict[str, float], left: float, right: float
) -> None:
    msg = message(refused(client, {"parameters": parameters}))
    assert msg.startswith("unstable"), msg
    # Products of dyadic inputs: exact, so compared exactly (as in 3.3).
    assert f"κ·a·φ_π = {left!r}" in msg, msg
    assert f"2(1 - a·φ_x) = {right!r}" in msg, msg


# --- accepted at the bounds -----------------------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {"n_points": 5, "delta": 0.01, "horizon": 2},
        {"n_points": 201, "delta": 0.5, "outcome": "spectral_radius"},
        # D6's largest cost: (201 + 12) 400 + 2 100 400 = 165,200 periods, under 2e5.
        {"n_points": 201, "horizon": 400, "outcome": "cumulative_output"},
    ],
)
def test_counts_delta_and_horizon_at_their_bounds_are_accepted(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = finite_body(client.post(URL, json={**body, "save_experiment": False}))
    assert len(out["sweep"]["values"]) == body["n_points"]
    assert len(out["tornado"]) == 5


@pytest.mark.parametrize("name", PARAMETERS)
def test_a_sweep_over_a_parameters_whole_range_is_accepted(client: TestClient, name: str) -> None:
    lo, hi = RANGES[name]
    body = {"sweep_parameter": name, "lower": lo, "upper": hi, "n_points": 9}
    out = finite_body(client.post(URL, json={**body, "save_experiment": False}))
    assert out["sweep"]["values"][0] == lo
    assert lo <= out["sweep"]["values"][-1] <= hi


def test_a_base_at_the_parameter_bounds_is_accepted_with_clamped_rows(client: TestClient) -> None:
    # 3.3's stable corner (a, kappa at 5, phi_pi at 0.01, phi_x 0, beta 10): the tornado's
    # (1 + delta) sides of a, kappa and beta would leave the range, so they are clamped.
    parameters = {"a": 5.0, "kappa": 5.0, "phi_pi": 0.01, "phi_x": 0.0, "beta": 10.0}
    body = {"parameters": parameters, "outcome": "spectral_radius", "n_points": 5}
    out = finite_body(client.post(URL, json={**body, "save_experiment": False}))
    rows = {row["parameter"]: row for row in out["tornado"]}
    for name in ("a", "kappa", "beta"):
        assert rows[name]["high_clamped"] is True, name
        assert rows[name]["high_parameter_value"] == parameters[name], name


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"horizon": 40, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
