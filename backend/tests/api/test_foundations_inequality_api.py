"""The IB inequality lab (Track A, E8) over HTTP: contract, presets, refusals and the record.

Expected numbers are the plan's hand example (shares 6, 11, 16, 22, 45: G = 0.356).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

BASE = "/api/v1/foundations/economy/inequality"


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def test_info(client: TestClient) -> None:
    body = client.get(f"{BASE}/info").json()
    assert body["id"] == "economy.foundations.inequality"
    assert body["version"] == "1.0.0"


def test_presets_all_simulate_with_checks_passed(client: TestClient) -> None:
    from simforge.foundations.economy.inequality.schemas import PRESETS

    presets = client.get(f"{BASE}/presets").json()
    assert {p["id"] for p in presets} == set(PRESETS)
    for p in presets:
        r = client.post(f"{BASE}/simulate", json={**p["request"], "save_experiment": False})
        assert r.status_code == 200, p["id"]
        body = strict(r.text)
        assert body["checks"]
        assert all(c["passed"] is not False for c in body["checks"]), p["id"]


def test_default_simulate_and_record(client: TestClient) -> None:
    r = client.post(f"{BASE}/simulate", json={})
    assert r.status_code == 200
    body = strict(r.text)
    assert body["gini_before"] == pytest.approx(0.356, abs=1e-12)
    assert body["gini_after"] == pytest.approx(0.2848, abs=1e-12)
    assert "save_experiment" not in body["parameters"]
    record = client.get(f"/api/v1/experiments/{body['metadata']['run_id']}")
    assert record.status_code == 200
    rec = record.json()
    assert rec["model_id"] == "economy.foundations.inequality"
    assert "save_experiment" not in rec["inputs"]


def test_zero_group_gives_json_null(client: TestClient) -> None:
    r = client.post(
        f"{BASE}/simulate", json={"income_shares": [0, 10, 20], "save_experiment": False}
    )
    assert r.status_code == 200
    body = strict(r.text)
    assert body["groups"][0]["net_rate"] is None
    assert body["groups"][0]["average_tax_rate"] is None
    assert body["rate_note"]


@pytest.mark.parametrize(
    "payload",
    [
        {"income_shares": [0, 0, 0]},
        {"income_shares": [True, 2, 3]},
        {"tax_rate": True},
        {"income_shares": [1.0] * 21},
        {"income_shares": [1.0]},
        {"tax_rate": 0.96},
        {"transfer_share": 1.5},
        {"income_shares": [1e-10, 1, 1]},
    ],
)
def test_bad_inputs_are_422(client: TestClient, payload: dict[str, Any]) -> None:
    assert client.post(f"{BASE}/simulate", json=payload).status_code == 422
