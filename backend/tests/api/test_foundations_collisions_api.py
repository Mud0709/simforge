"""IB module P3 over HTTP: refusals, presets, info and replay (plan TRACK_A_A2, seam 3).

Expected numbers are hand-worked (the plan's examples): m = (1, 3), e = 1, (4, 0) → (−2, 2);
the explosion m = (1, 3) from rest with v1 = −3 → v2 = 1 and 6 J released; the 2-D equal-mass
case u1 = (4, 0), v1 = (2, 2) → v2 = (2, −2).
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_replay import replay_url

BASE = "/api/v1/foundations/physics/collisions"
URL = f"{BASE}/simulate"


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_info_and_presets(client: TestClient) -> None:
    info = client.get(f"{BASE}/info").json()
    assert info["id"] == "physics.foundations.collisions"  # the lab filter keeps "physics."
    assert info["version"] == "1.0.0"
    presets = client.get(f"{BASE}/presets").json()
    assert len(presets) == 7
    for p in presets:
        r = _post(client, p["request"])
        assert r.status_code == 200, p["id"]
        assert all(c["passed"] is not False for c in r.json()["checks"])


def test_default_is_the_light_on_heavy_example(client: TestClient) -> None:
    j = _post(client, {}).json()
    assert j["setup"]["kind"] == "collision_1d"
    assert [b["v"] for b in j["bodies"]] == [[-2.0, 0.0], [2.0, 0.0]]
    assert j["p_before"] == j["p_after"] == [4.0, 0.0]
    assert j["ke_before"] == j["ke_after"] == 8.0
    assert j["ke_change"] == 0.0
    assert j["outcome"] == "elastic"
    assert [b["impulse"] for b in j["bodies"]] == [[-6.0, 0.0], [6.0, 0.0]]
    assert j["pulse"]["average_force"] == 60.0  # 6 N s over the default 0.1 s
    assert j["frames"] is not None


def test_explosion_and_2d_by_hand(client: TestClient) -> None:
    j = _post(
        client, {"setup": {"kind": "explosion_1d", "m1": 1, "m2": 3, "u": 0, "v1": -3}}
    ).json()
    assert j["bodies"][1]["v"] == [1.0, 0.0]
    assert j["ke_change"] == 6.0
    assert j["p_after"] == [0.0, 0.0]
    j = _post(
        client,
        {
            "setup": {
                "kind": "collision_2d",
                "m1": 1,
                "m2": 1,
                "u1x": 4,
                "u1y": 0,
                "u2x": 0,
                "u2y": 0,
                "v1x": 2,
                "v1y": 2,
            }
        },
    ).json()
    assert j["bodies"][1]["v"] == [2.0, -2.0]
    assert j["outcome"] == "elastic"
    assert j["frames"] is None


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"setup": {"kind": "collision_1d", "u1": "NaN"}}, "u1"),
        ({"setup": {"kind": "collision_1d", "m1": "Infinity"}}, "m1"),
        ({"setup": {"kind": "collision_1d", "m2": 0.001}}, "m2"),
        ({"setup": {"kind": "collision_1d", "m2": 1001}}, "m2"),
        ({"setup": {"kind": "collision_1d", "u1": 100.5}}, "u1"),
        ({"setup": {"kind": "collision_1d", "e": 1.01}}, "e"),
        ({"setup": {"kind": "collision_1d", "u1": 1, "u2": 1}}, "never meet"),
        ({"setup": {"kind": "explosion_1d", "u": 0, "v1": 0.5}}, "v1 must not exceed u"),
        ({"setup": {"kind": "collision_2d", "v1y": -100.01}}, "v1y"),
        ({"setup": {"kind": "rocket"}}, "kind"),
        ({"setup": {"kind": "collision_1d", "masss": 2}}, "masss"),
        ({"contact_time": 0}, "contact_time"),
        ({"contact_time": 11}, "contact_time"),
    ],
)
def test_refusals_are_422_naming_the_input(
    client: TestClient, body: dict[str, Any], fragment: str
) -> None:
    r = client.post(URL, content=_json(body), headers={"Content-Type": "application/json"})
    assert r.status_code == 422
    assert fragment in r.text


def _json(body: dict[str, Any]) -> str:
    # Python's json writes NaN and Infinity as bare literals, as a hostile client could.
    import json

    return json.dumps({**body, "save_experiment": False})


def test_output_above_the_cap_is_422(client: TestClient) -> None:
    r = _post(client, {"setup": {"kind": "explosion_1d", "m1": 1000, "m2": 0.01, "v1": -1}})
    assert r.status_code == 422
    assert "v2x" in r.text
    assert "1000 m/s" in r.text


def test_saved_run_replays_identically(client: TestClient) -> None:
    run = client.post(URL, json={"save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"/api/v1/experiments/{rid}").json()
    assert record["model_id"] == "physics.foundations.collisions"
    assert record["summary"]["v2x"] == 2.0
    replay = client.post(replay_url(rid), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{rid}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["bodies"] == run["bodies"]
