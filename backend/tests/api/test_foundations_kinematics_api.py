"""IB module P1 over HTTP: presets, refusals and replay.

Expected numbers are hand-worked: u = 4 m/s, a = −2 m/s² for 5 s ends at v = −6 m/s, s = −5 m
after 13 m of travel; 20 m/s at 45° on level ground flies 2u sin45°/g = 2.88321 s and lands
u² sin90°/g = 40.7747 m away.
"""

# ruff: noqa: RUF002 (maths symbols in the docstring)

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_replay import replay_url

BASE = "/api/v1/foundations/physics/kinematics"
URL = f"{BASE}/simulate"


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_info_and_presets(client: TestClient) -> None:
    assert client.get(f"{BASE}/info").json()["id"] == "physics.foundations.kinematics"
    presets = client.get(f"{BASE}/presets").json()
    assert len(presets) == 7
    for p in presets:
        r = _post(client, p["request"])
        assert r.status_code == 200, p["id"]
        assert all(c["passed"] is not False for c in r.json()["checks"])


def test_line_and_projectile_by_hand(client: TestClient) -> None:
    j = _post(client, {"setup": {"kind": "line"}}).json()
    assert j["line"]["v_end"] == -6.0
    assert j["line"]["s_end"] == -5.0
    assert j["line"]["distance"] == 13.0
    assert j["projectile"] is None
    assert len(j["line_curves"]["t"]) == 201
    j = _post(client, {"setup": {"kind": "projectile"}}).json()
    assert j["projectile"]["time_of_flight"] == pytest.approx(2.88321, abs=5e-6)
    assert j["projectile"]["range"] == pytest.approx(40.7747, abs=5e-5)
    assert j["projectile_curves"]["drag_x"] is None


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"setup": {"kind": "line", "u": "NaN"}}, "u"),
        ({"setup": {"kind": "line", "duration": "Infinity"}}, "duration"),
        ({"setup": {"kind": "projectile", "angle_deg": 0, "height": 0}}, "never leaves"),
        ({"setup": {"kind": "projectile", "drag_coefficient": 11}}, "drag_coefficient"),
        ({"setup": {"kind": "line", "jerk": 1}}, "jerk"),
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


@pytest.mark.parametrize(
    "setup",
    [
        {"kind": "line"},
        {"kind": "line", "u": 3.0, "a": -1.5, "duration": 4.0},  # back where it started: s = 0
        {"kind": "projectile", "drag_coefficient": 0.05},
    ],
)
def test_saved_run_replays(client: TestClient, setup: dict[str, Any]) -> None:
    run = client.post(URL, json={"setup": setup, "save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"/api/v1/experiments/{rid}").json()
    assert record["model_id"] == "physics.foundations.kinematics"
    assert client.post(replay_url(rid), json={}).json()["verdict"] == "identical"
