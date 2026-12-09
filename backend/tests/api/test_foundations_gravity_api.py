"""IB module P9 over HTTP: presets, refusals and replay.

Expected numbers are hand-worked: g at the Earth's surface 9.82 N/kg; the geostationary period
of one sidereal day (86 164 s); the Earth-Moon null point at 3.460e8 m from the Earth.
"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_replay import replay_url

BASE = "/api/v1/foundations/physics/gravity"
URL = f"{BASE}/simulate"


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_info_and_presets(client: TestClient) -> None:
    assert client.get(f"{BASE}/info").json()["id"] == "physics.foundations.gravity"
    presets = client.get(f"{BASE}/presets").json()
    assert len(presets) == 6
    for p in presets:
        r = _post(client, p["request"])
        assert r.status_code == 200, p["id"]
        assert all(c["passed"] is not False for c in r.json()["checks"])


def test_orbit_and_line_by_hand(client: TestClient) -> None:
    j = _post(client, {"setup": {"kind": "circular_orbit", "r": 4.2164e7}}).json()
    assert j["orbit"]["g_surface"] == pytest.approx(9.82, abs=0.005)
    assert j["orbit"]["period"] == pytest.approx(86164.1, rel=1e-4)
    assert j["line"] is None
    assert len(j["samples"]["t"]) == 73
    j = _post(client, {"setup": {"kind": "field_on_line"}}).json()
    assert j["line"]["null_point"] == pytest.approx(3.46023e8, rel=1e-5)
    assert j["line"]["null_between_surfaces"] is True
    assert j["orbit"] is None


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"setup": {"kind": "circular_orbit", "r": "NaN"}}, "r"),
        ({"setup": {"kind": "circular_orbit", "big_m": 1e33}}, "big_m"),
        ({"setup": {"kind": "circular_orbit", "r": 1e6}}, "larger than the body"),
        ({"setup": {"kind": "field_on_line", "d": 1e6}}, "overlap"),
        ({"setup": {"kind": "black_hole"}}, "kind"),
    ],
)
def test_refusals_are_422(client: TestClient, body: dict[str, Any], fragment: str) -> None:
    import json

    r = client.post(
        URL,
        content=json.dumps({**body, "save_experiment": False}),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422
    assert fragment in r.text


@pytest.mark.parametrize("kind", ["circular_orbit", "field_on_line"])
def test_saved_run_replays(client: TestClient, kind: str) -> None:
    run = client.post(URL, json={"setup": {"kind": kind}, "save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"/api/v1/experiments/{rid}").json()
    assert record["model_id"] == "physics.foundations.gravity"
    assert client.post(replay_url(rid), json={}).json()["verdict"] == "identical"
