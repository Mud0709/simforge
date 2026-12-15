"""IB module P11, part 2 (graphing) over HTTP: shape, presets, refusals, no storage."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.approx import rel_approx

BASE = "/api/v1/foundations/physics/graphing"
URL = f"{BASE}/simulate"


def _pts(rows: list[tuple[float, float, float]]) -> list[dict[str, float]]:
    return [{"x": x, "y": y, "delta_y": d} for x, y, d in rows]


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_default_run_shape(client: TestClient) -> None:
    r = _post(client, {})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["model"]["id"] == "physics.foundations.graphing"
    assert len(j["parameters"]["points"]) == 5
    res = j["result"]
    assert res["n_points"] == 5
    # hand: x = 1..5, y = 2.1, 3.9, 6.2, 7.8, 10.1 gives m = 1.99, c = 0.05
    assert res["least_squares"]["gradient"] == rel_approx(1.99, 1e-12)
    assert res["least_squares"]["intercept"] == pytest.approx(0.05, abs=1e-12)
    assert res["line_fits_all"] is True
    assert res["max_line"]["gradient"] > res["min_line"]["gradient"]
    assert res["fallback_max"] is None
    assert res["fallback_min"] is None
    assert {"gradient_uncertainty", "gradient_uncertainty_largest_gap"} <= set(res)
    assert j["assumptions"]
    assert j["notes"]
    assert j["units"]
    assert {c["id"] for c in j["checks"]} == {
        "least_squares_residuals",
        "extreme_lines_fit",
        "least_squares_between",
    }
    assert all(c["passed"] is not False for c in j["checks"])


def test_info_and_presets(client: TestClient) -> None:
    info = client.get(f"{BASE}/info").json()
    assert info["id"] == "physics.foundations.graphing"
    assert info["version"] == "1.0.0"
    presets = client.get(f"{BASE}/presets").json()
    assert [p["id"] for p in presets] == ["spring_extension", "no_line_fits", "pendulum_linearised"]
    assert all(p["note"] and p["request"]["points"] for p in presets)


def test_every_preset_runs(client: TestClient) -> None:
    for p in client.get(f"{BASE}/presets").json():
        r = _post(client, p["request"])
        assert r.status_code == 200, p["id"]
        j = r.json()
        assert all(c["passed"] is not False for c in j["checks"]), p["id"]
        assert j["result"]["line_fits_all"] is (p["id"] != "no_line_fits"), p["id"]
        if p["id"] == "no_line_fits":
            assert j["result"]["max_line"] is None
            assert j["result"]["fallback_max"] is not None


@pytest.mark.parametrize(
    ("points", "fragment"),
    [
        (_pts([(2.0, 1.0, 0.1), (2.0, 2.0, 0.1), (2.0, 3.0, 0.1)]), "must not all be the same"),
        (_pts([(1.0, 1.0, 0.1), (2.0, 2.0, 0.1)]), "at least 3"),
        (_pts([(1.0, 1.0, 0.0), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)]), "delta_y"),
        (_pts([(1.0, 1.0, 0.1), (2.0, 2.0, 0.1), (3.0, 3.0, -1.0)]), "delta_y"),
        (_pts([(float(i), 1.0, 0.1) for i in range(51)]), "at most 50"),
    ],
)
def test_refusals_are_readable_422s(
    client: TestClient, points: list[dict[str, float]], fragment: str
) -> None:
    r = _post(client, {"points": points})
    assert r.status_code == 422, r.text
    assert fragment in r.text


def test_unknown_field_is_422(client: TestClient) -> None:
    r = _post(client, {"points": _pts([(1, 1, 0.1), (2, 2, 0.1), (3, 3, 0.1)]), "extra": 1})
    assert r.status_code == 422


def test_save_experiment_false_does_not_store(client: TestClient) -> None:
    def n_runs() -> int:
        return len(client.get("/api/v1/experiments").json())

    before = n_runs()
    assert _post(client, {}).status_code == 200
    assert n_runs() == before
    saved = client.post(URL, json={"save_experiment": True})
    assert saved.status_code == 200
    assert n_runs() == before + 1
