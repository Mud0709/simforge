"""OLS API (roadmap 5.4): results, refusals, stored data, replay."""

from __future__ import annotations

import base64
import math
import sqlite3
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/quant/stats/ols"
COVERAGE = "/api/v1/quant/stats/ols/coverage"
# The hand-worked regression of tests/quant/stats/test_ols.py (x = 1..5, y = 2, 4, 5, 4, 5:
# slope 0.6, intercept 2.2, R² = 0.6) plus a row with a missing y, a constant column and text.
CSV = (
    b"secret_day,alpha_x,beta_y,flat_c,secret_label\n"
    b"2024-01-05,1,2,7,a\n2024-01-04,2,4,7,b\n2024-01-03,3,5,7,c\n"
    b"2024-01-02,4,4,7,d\n2024-01-01,5,5,7,e\n2024-01-06,6,NA,7,f\n"
)


def upload(data: bytes = CSV, **extra: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "response": "beta_y",
        "predictors": ["alpha_x"],
    }
    body.update(extra)
    return body


def test_fit_by_hand(client: TestClient) -> None:
    r = client.post(URL, json=upload(time_column="secret_day"))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["model"]["id"] == "quant.stats.ols"
    slope = out["coefficients"][1]
    assert slope["estimate"] == pytest.approx(0.6, abs=1e-15)
    assert slope["se"] == pytest.approx(math.sqrt(0.08), rel=1e-14)
    assert slope["label"] == "exact_if_classical_assumptions"
    assert [h["type"] for h in slope["robust"]] == ["HC3"]
    assert slope["robust"][0]["label"] == "asymptotic"
    assert out["fit"]["n_used"] == 5
    assert out["fit"]["n_dropped"] == 1
    assert out["fit"]["r2"] == pytest.approx(0.6, abs=1e-15)
    assert out["durbin_watson"]["statistic"] == pytest.approx(4.84 / 2.4, rel=1e-13)
    assert {t["id"] for t in out["tests"]} == {"breusch_pagan", "jarque_bera"}
    assert all(c["passed"] is not False for c in out["checks"])


def _refused(client: TestClient, url: str, body: dict[str, Any]) -> str:
    r = client.post(url, json=body)
    assert r.status_code == 422, r.text
    return r.text


def test_refusals(client: TestClient) -> None:
    assert "not numeric" in _refused(client, URL, upload(predictors=["secret_label"]))
    assert "response cannot" in _refused(client, URL, upload(predictors=["beta_y"]))
    assert "only once" in _refused(client, URL, upload(predictors=["alpha_x", "alpha_x"]))
    assert "only once" in _refused(client, URL, upload(robust=["HC1", "HC1"]))
    _refused(client, URL, upload(robust=["HC4"]))
    _refused(client, URL, upload(predictors=[f"c{i}" for i in range(11)]))
    _refused(client, URL, upload(predictors=[]))
    assert "0.95" in _refused(client, URL, upload(confidence=0.9500001))
    assert "flat_c is constant, so it duplicates the intercept" in _refused(
        client, URL, upload(predictors=["alpha_x", "flat_c"])
    )
    assert "not a date column" in _refused(client, URL, upload(time_column="alpha_x"))
    assert "more complete rows" in _refused(client, URL, upload(b"alpha_x,beta_y\n1,2\n2,3\n"))
    assert "no column named" in _refused(client, URL, upload(predictors=["missing_col"]))
    assert "no column named" in _refused(client, URL, upload(time_column="missing_col"))


@pytest.mark.parametrize(
    "bad",
    [
        {"n": 5},
        {"n": 1001},
        {"n": 10.0},
        {"replications": 99},
        {"replications": 20001},
        {"seed": -1},
        {"seed": 2**53},
        {"confidence": 0.8},
        {"scenario": "normal"},
    ],
)
def test_coverage_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    _refused(client, COVERAGE, bad)


def test_coverage_runs_and_replays(client: TestClient) -> None:
    body = {"n": 10, "replications": 500, "seed": 9, "save_experiment": True}
    r = client.post(COVERAGE, json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    hits = {c["method"]: c["hits"] for c in out["counts"]}
    assert hits["HC0"] <= hits["HC1"]
    assert hits["HC0"] <= hits["HC2"] <= hits["HC3"] <= 500
    replay = client.post(f"/api/v1/experiments/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def test_a_saved_run_stores_positions_not_names_and_replays(
    client: TestClient, tmp_path: Path
) -> None:
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    body = upload(
        recipe=recipe, time_column="secret_day", robust=["HC3", "HC0"], save_experiment=True
    )
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    with sqlite3.connect(tmp_path / "test.sqlite3") as conn:
        stored = repr(conn.execute("SELECT * FROM experiments").fetchall())
    for name in ("alpha_x", "beta_y", "flat_c", "secret_label", "secret_day"):
        assert name not in stored
    run_id = r.json()["metadata"]["run_id"]
    file = {"content_base64": base64.b64encode(CSV).decode()}
    replay = client.post(
        f"/api/v1/experiments/{run_id}/replay", json={"dataset": file, "recipe": recipe}
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def test_exactly_fitted_group_is_undefined_not_a_500(client: TestClient) -> None:
    # Predictor a alone, no intercept: a's rows are fitted exactly (robust variance 0/0 once).
    rows = ["y,a", *["4,1"] * 4, *[f"{v},0" for v in (1, 2, 4, 7, 3, 9)]]
    body = {
        "source": {
            "kind": "upload",
            "content_base64": base64.b64encode("\n".join(rows).encode()).decode(),
        },
        "response": "y",
        "predictors": ["a"],
        "intercept": False,
        "robust": ["HC0", "HC1", "HC2", "HC3"],
    }
    r = client.post("/api/v1/quant/stats/ols", json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    (a,) = out["coefficients"]
    assert a["estimate"] == pytest.approx(4.0, rel=1e-14)
    for row in a["robust"]:
        for field in ("se", "t", "p_value", "p_below", "interval_low", "interval_high"):
            assert row[field] is None
    assert any("fitted exactly (for example a group" in n for n in out["notes"])
