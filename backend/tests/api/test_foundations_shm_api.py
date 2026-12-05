"""IB module P5 over HTTP: presets, refusals and replay.

Expected numbers are hand-worked: a 0.5 kg mass on a 20 N/m spring has T = 2π/√40 = 0.993459 s;
a 1 m pendulum with g = 9.81 N/kg has T = 2.00607 s, and at 90° the exact period is 1.18034
times that (the standard tabulated factor).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_replay import replay_url

BASE = "/api/v1/foundations/physics/shm"
URL = f"{BASE}/simulate"


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_info_and_presets(client: TestClient) -> None:
    assert client.get(f"{BASE}/info").json()["id"] == "physics.foundations.shm"
    presets = client.get(f"{BASE}/presets").json()
    assert len(presets) == 6
    for p in presets:
        r = _post(client, p["request"])
        assert r.status_code == 200, p["id"]
        assert all(c["passed"] is not False for c in r.json()["checks"])


def test_spring_and_pendulum_by_hand(client: TestClient) -> None:
    j = _post(client, {"setup": {"kind": "spring"}}).json()
    assert j["shm"]["period"] == pytest.approx(0.993459, abs=5e-7)
    assert j["shm"]["period_exact"] is None
    assert len(j["curves"]["t"]) == 161
    j = _post(client, {"setup": {"kind": "pendulum", "theta0_deg": 90.0}}).json()
    assert j["shm"]["period"] == pytest.approx(2.00607, abs=5e-6)
    assert j["shm"]["period_exact"] == pytest.approx(2.00607 * 1.18034, rel=1e-5)


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"setup": {"kind": "spring", "k": "NaN"}}, "k"),
        ({"setup": {"kind": "spring", "m": "Infinity"}}, "m"),
        ({"setup": {"kind": "pendulum", "theta0_deg": 120}}, "theta0_deg"),
        ({"setup": {"kind": "pendulum", "theta0_deg": 1e-300}}, "theta0_deg"),
        ({"setup": {"kind": "spring", "extra": 1}}, "extra"),
        ({"setup": {"kind": "rocket"}}, "kind"),
    ],
)
def test_refusals_are_422(client: TestClient, body: dict[str, Any], fragment: str) -> None:
    r = client.post(
        URL,
        content=json.dumps({**body, "save_experiment": False}),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422
    assert fragment in r.text


@pytest.mark.parametrize("kind", ["spring", "pendulum"])
def test_saved_run_replays(client: TestClient, kind: str) -> None:
    run = client.post(URL, json={"setup": {"kind": kind}, "save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"/api/v1/experiments/{rid}").json()
    assert record["model_id"] == "physics.foundations.shm"
    assert client.post(replay_url(rid), json={}).json()["verdict"] == "identical"
