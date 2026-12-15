"""IB module P11, part 1 over HTTP: shape, presets, refusals, storing and replay.

Expected numbers are hand-worked: (10 +- 0.1) x (5 +- 0.2) has IB rule 50 (0.01 + 0.04) = 2.5
(5 %) and exact worst case 10.1 x 5.2 - 50 = 2.52.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_replay import replay_url
from tests.approx import rel_approx

BASE = "/api/v1/foundations/physics/uncertainty"
URL = f"{BASE}/simulate"
LOG = "/api/v1/experiments"


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_default_run_has_the_documented_shape_and_hand_values(client: TestClient) -> None:
    r = _post(client, {})
    assert r.status_code == 200, r.text
    j = r.json()
    assert set(j) == {
        "model",
        "parameters",
        "units",
        "assumptions",
        "result",
        "checks",
        "notes",
        "metadata",
    }
    assert j["model"]["id"] == "physics.foundations.uncertainty"
    assert j["parameters"]["operation"] == "multiply"
    res = j["result"]
    # hand values; the JSON round trip of a double is exact, so only arithmetic rounding remains
    assert res["value"] == rel_approx(50.0, 1e-12)
    assert res["ib_absolute"] == rel_approx(2.5, 1e-12)
    assert res["ib_fractional"] == rel_approx(0.05, 1e-12)
    assert res["exact_deviation"] == rel_approx(2.52, 1e-12)
    assert res["exact_sd"] == rel_approx(1.19026, 1e-5)  # hand value has six digits
    assert len(res["histogram"]["counts"]) == 40
    assert len(res["histogram"]["edges"]) == 41
    assert sum(res["histogram"]["counts"]) == 100_000
    assert [c["id"] for c in j["checks"]] == [
        "inside_worst_case",
        "ib_rule_exact_for_sums",
        "sample_mean",
        "sample_variance",
    ]
    assert all(c["passed"] is not False for c in j["checks"])


def test_info(client: TestClient) -> None:
    j = client.get(f"{BASE}/info").json()
    assert j["id"] == "physics.foundations.uncertainty"
    assert j["version"] == "1.0.0"


def test_presets_listed_and_every_one_runs_with_every_check_passing(client: TestClient) -> None:
    presets = client.get(f"{BASE}/presets").json()
    assert {p["id"] for p in presets} == {
        "rectangle_area",
        "nearly_equal_difference",
        "period_squared",
    }
    for p in presets:
        assert p["note"]
        r = _post(client, p["request"])
        assert r.status_code == 200, (p["id"], r.text)
        assert all(c["passed"] is not False for c in r.json()["checks"]), p["id"]


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"operation": "divide", "error_shape": "normal"}, "cannot be used with divide"),
        ({"a": 0.0}, "needs a > 0"),
        ({"a": -3.0}, "needs a > 0"),
        ({"operation": "power", "exponent": 0.0}, "exponent n = 0"),
        (
            {"operation": "power", "exponent": 0.5, "error_shape": "normal"},
            "whole positive exponent",
        ),
        ({"a": 10.0, "delta_a": 5.5}, "over 0.5"),
        ({"a": 10.0, "delta_a": 2.5, "error_shape": "normal"}, "normal error shape"),
        ({"operation": "add", "a": 10.0, "delta_a": 1e-7}, "part per million"),
        ({"delta_a": 0.0}, "delta_a"),
        ({"samples": 100}, "samples"),
        ({"seed": -1}, "seed"),
        ({"operation": "log"}, "operation"),
        ({"colour": "red"}, "colour"),
    ],
)
def test_refusals_are_422_with_a_readable_reason(
    client: TestClient, body: dict[str, Any], fragment: str
) -> None:
    r = _post(client, body)
    assert r.status_code == 422, r.text
    assert fragment in r.text
    assert client.get(LOG).json() == [], "a refused run was stored"


@pytest.mark.parametrize("value", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_numbers_are_422(client: TestClient, value: str) -> None:
    r = client.post(
        URL,
        content=json.dumps({"save_experiment": False}).replace("}", f', "a": {value}}}'),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422
    assert "a" in r.text


def test_save_experiment_false_does_not_store_and_true_does(client: TestClient) -> None:
    assert _post(client, {}).status_code == 200
    assert client.get(LOG).json() == []
    r = client.post(URL, json={"save_experiment": True})
    assert r.status_code == 200
    assert len(client.get(LOG).json()) == 1


def test_saved_run_replays_identically(client: TestClient) -> None:
    run = client.post(URL, json={"samples": 10_000, "save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"{LOG}/{rid}").json()
    assert record["model_id"] == "physics.foundations.uncertainty"
    assert client.post(replay_url(rid), json={}).json()["verdict"] == "identical"


def test_same_seed_gives_the_same_sample_and_another_seed_differs(client: TestClient) -> None:
    a = _post(client, {"seed": 5, "samples": 10_000}).json()["result"]
    b = _post(client, {"seed": 5, "samples": 10_000}).json()["result"]
    c = _post(client, {"seed": 6, "samples": 10_000}).json()["result"]
    assert a == b
    assert a["mc_mean"] != c["mc_mean"]
