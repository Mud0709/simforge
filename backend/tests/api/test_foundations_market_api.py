"""The IB market lab (Track A, A1) over HTTP: the contract, refusals and the stored record.

Expected numbers are the plan's hand-worked example (Qd = 1000 - 50P, Qs = -200 + 100P, demand
+300): P* 8 -> 10, Q* 600 -> 800, independent of the code under test. Replay and the registry
are covered for every model by test_replay.py and test_registry.py.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/foundations/economy/market/simulate"


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def test_default_run_and_its_record(client: TestClient) -> None:
    r = client.post(URL, json={})
    assert r.status_code == 200
    body = strict(r.text)
    assert body["model"]["id"] == "economy.foundations.market"
    assert body["after"]["equilibrium_price"] == 10.0
    assert body["after"]["equilibrium_quantity"] == 800.0
    assert body["at_price"]["situation"] == "equilibrium"
    assert "save_experiment" not in body["parameters"]
    assert len(body["diagram"]["price"]) == 101
    assert all(c["passed"] is not False for c in body["checks"])
    record = client.get(f"/api/v1/experiments/{body['metadata']['run_id']}").json()
    assert record["model_id"] == "economy.foundations.market"
    assert record["summary"]["equilibrium_price_before"] == 8.0
    assert "save_experiment" not in record["inputs"]
    # The Economy lab's filter of the log keeps it (ids start with "economy.").
    listed = client.get("/api/v1/experiments", params={"lab": "economy"}).json()
    assert body["metadata"]["run_id"] in json.dumps(listed)


def test_info(client: TestClient) -> None:
    assert client.get("/api/v1/foundations/economy/market/info").json()["version"] == "1.0.0"


def test_undefined_elasticity_is_null_not_an_error(client: TestClient) -> None:
    body = client.post(URL, json={"price_gap": 15.0, "save_experiment": False}).json()
    assert body["demand_elasticity"] is None
    assert "choke price" in body["demand_elasticity_note"]
    assert body["summary"]["ped_ib"] is None


@pytest.mark.parametrize(
    ("bad", "fragment"),
    [
        ({"price_change_pct": 0.0}, "too small"),
        ({"supply_intercept": 2000.0, "demand_shift": 0.0}, "no equilibrium"),
        ({"price_gap": -10.0}, "examined price"),
        ({"demand_slope": 0}, "greater than or equal"),
        ({"extra": 1}, "Extra inputs"),
    ],
)
def test_refusals_say_what_to_change(
    client: TestClient, bad: dict[str, Any], fragment: str
) -> None:
    r = client.post(URL, json={**bad, "save_experiment": False})
    assert r.status_code == 422
    assert fragment in r.text


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_non_finite_numbers_are_refused(client: TestClient, literal: str) -> None:
    r = client.post(
        URL,
        content=f'{{"demand_intercept": {literal}, "save_experiment": false}}',
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 422
