"""Correlation API (roadmap 5.3): results, refusals, stored data, replay."""

from __future__ import annotations

import base64
import math
import sqlite3
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/quant/stats/correlation"
COVERAGE = "/api/v1/quant/stats/correlation/coverage"
# Hand-checked: alpha_col and beta_col over rows 1, 2, 4, 5 (row 3 has no beta value).
CSV = b"alpha_col,beta_col,gamma_col,secret_label\n1,2,9,x\n2,1,7,x\n3,NA,8,y\n4,4,5,y\n5,5,4,z\n"


def upload(data: bytes, **extra: Any) -> dict[str, Any]:
    return {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        **extra,
    }


def test_matrix_by_hand(client: TestClient) -> None:
    r = client.post(URL, json=upload(CSV))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["model"]["id"] == "quant.stats.correlation"
    assert [c["name"] for c in body["columns"]] == ["alpha_col", "beta_col", "gamma_col"]
    ab = body["pairs"][0]
    assert (ab["a"], ab["b"], ab["n"]) == (0, 1, 4)
    # alpha 1,2,4,5 and beta 2,1,4,5: means 3 and 3; deviations -2,-1,1,2 and -1,-2,1,2;
    # Sxy = 2 + 2 + 1 + 4 = 9; Sxx = Syy = 10: r = 0.9. Ranks equal the values' order, r_s = 0.8.
    assert ab["pearson"]["value"] == pytest.approx(0.9, abs=1e-15)
    assert ab["spearman"]["value"] == pytest.approx(0.8, abs=1e-15)
    assert ab["spearman"]["p_label"] == "exact_permutation"
    assert ab["pearson"]["p_label"] == "exact_if_bivariate_normal"
    # n = 4: the Fisher interval uses z / √1.
    z = 1.959963984540054
    assert ab["pearson"]["interval_low"] == pytest.approx(math.tanh(math.atanh(0.9) - z))
    assert "3 pairs" in body["many_tests_note"]
    assert all(c["passed"] is not False for c in body["checks"])


def _refused(client: TestClient, url: str, body: dict[str, Any]) -> str:
    r = client.post(url, json=body)
    assert r.status_code == 422, r.text
    return r.text


def test_refusals(client: TestClient) -> None:
    assert "at least two" in _refused(client, URL, upload(CSV, columns=["alpha_col"]))
    assert "once" in _refused(client, URL, upload(CSV, columns=["alpha_col", "alpha_col"]))
    assert "not numeric" in _refused(
        client, URL, upload(CSV, columns=["alpha_col", "secret_label"])
    )
    _refused(client, URL, upload(CSV, columns=[f"c{i}" for i in range(9)]))
    assert "0.95" in _refused(client, URL, upload(CSV, confidence=0.9500001))
    assert "two numeric" in _refused(client, URL, upload(b"x,label\n1,a\n2,b\n"))


@pytest.mark.parametrize(
    "bad",
    [
        {"rho": 1.0},
        {"rho": -0.995},
        {"rho": "NaN"},
        {"n": 3},
        {"n": 1001},
        {"n": 10.0},
        {"replications": 99},
        {"replications": 20001},
        {"seed": -1},
        {"seed": 2**53},
        {"confidence": 0.8},
        {"scenario": "cauchy"},
    ],
)
def test_coverage_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    _refused(client, COVERAGE, bad)


def test_coverage_runs_and_replays(client: TestClient) -> None:
    body = {"rho": 0.5, "n": 10, "replications": 500, "seed": 9, "save_experiment": True}
    r = client.post(COVERAGE, json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["exact_pearson_coverage"] == pytest.approx(0.94961, abs=1e-5)
    assert 0 <= out["pearson"]["hits"] <= 500
    replay = client.post(f"/api/v1/experiments/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def _stored(db: Path) -> str:
    with sqlite3.connect(db) as conn:
        return repr(conn.execute("SELECT * FROM experiments").fetchall())


def test_a_saved_run_stores_positions_not_names_and_replays(
    client: TestClient, tmp_path: Path
) -> None:
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    body = upload(CSV, recipe=recipe, columns=["gamma_col", "alpha_col"], save_experiment=True)
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    stored = _stored(tmp_path / "test.sqlite3")
    for name in ("alpha_col", "beta_col", "gamma_col", "secret_label"):
        assert name not in stored
    run_id = r.json()["metadata"]["run_id"]
    file = {"content_base64": base64.b64encode(CSV).decode()}
    replay = client.post(
        f"/api/v1/experiments/{run_id}/replay", json={"dataset": file, "recipe": recipe}
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"
