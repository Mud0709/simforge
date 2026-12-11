"""Forecast API (roadmap 5.6): results, every refusal, stored data, replay, worst-case time."""

from __future__ import annotations

import base64
import sqlite3
import time
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/quant/series/forecast"
COVERAGE_URL = "/api/v1/quant/series/forecast/coverage"
WORST_SECONDS = 8.0
VALUES = [((7 * t) % 11) + 0.5 * t + 1.0 for t in range(40)]
CSV = (
    "secret_day,secret_level,secret_label\n"
    + "".join(f"2024-01-{d + 1:02d},{v},x{d}\n" for d, v in enumerate(VALUES[:31]))
    + "".join(f"2024-02-{d + 1:02d},{v},x{d}\n" for d, v in enumerate(VALUES[31:]))
).encode()


def upload(data: bytes = CSV, **extra: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_level",
        "time_column": "secret_day",
    }
    body.update(extra)
    return body


def plain(values: list[float]) -> bytes:
    return ("v\n" + "".join(f"{v!r}\n" for v in values)).encode()


def test_forecast(client: TestClient) -> None:
    r = client.post(URL, json=upload(horizon=4, period=4, origins=5))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["model"]["id"] == "quant.series.forecast"
    assert out["resolved"]["t"] == 40
    assert out["resolved"]["methods"] == ["mean", "naive", "seasonal_naive", "drift", "ar"]
    assert out["resolved"]["benchmark"] == "seasonal_naive"
    for f in out["forecasts"]:
        assert len(f["point"]) == 4
        assert [iv["level"] for iv in f["intervals"]] == [0.8, 0.95]
        assert f["label"] == "approximate"
    assert out["evaluation"]["origins"] == [20, 24, 28, 32, 36]
    assert out["column"] == {"index": 1, "name": "secret_level"}
    assert all(c["passed"] for c in out["checks"])


@pytest.mark.parametrize(
    "bad",
    [
        {"horizon": 0},
        {"horizon": 101},
        {"horizon": "5"},
        {"period": 1},
        {"period": 1001},
        {"methods": []},
        {"methods": ["naive", "naive"]},
        {"methods": ["arima"]},
        {"ar_order": 0},
        {"ar_order": 25},
        {"origins": -1},
        {"origins": 201},
        {"initial": 9},
        {"log": "yes"},
        {"column": ""},
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    assert client.post(URL, json=upload(**bad)).status_code == 422


def test_data_refusals(client: TestClient) -> None:
    def text(**extra: Any) -> str:
        r = client.post(URL, json=upload(**extra))
        assert r.status_code == 422, r.text
        return r.text

    assert "not numeric" in text(column="secret_label")
    assert "above 0" in text(data=CSV.replace(b",1.0,", b",-1,"), log=True)
    assert "at least 20" in text(
        data=plain([float(v) for v in range(15)]), column="v", time_column=None
    )
    assert "does not vary" in text(data=plain([3.0] * 30), column="v", time_column=None)
    assert "needs a period" in text(methods=["seasonal_naive"])
    assert "two full cycles" in text(period=21)
    assert "below T/2" in text(horizon=20)
    assert "lower the order" in text(ar_order=13)  # 40 - 13 = 27 <= 2·14
    assert "too short" in text(initial=11, ar_order=3)  # needs 3·3 + 3 = 12
    assert "within" in text(initial=35, horizon=10)
    line = plain([1.0 + 0.5 * t for t in range(30)])
    assert "collinear" in text(data=line, column="v", time_column=None, ar_order=2)
    gap = CSV.replace(b"2024-01-05,", b"2024-01-04,")
    assert "repeat an earlier date" in text(data=gap)


def test_work_budget_is_charged_before_running(client: TestClient) -> None:
    rng = np.random.default_rng(1)
    data = plain((np.cumsum(rng.normal(size=50_000)) + 1000.0).round(6).tolist())
    start = time.perf_counter()
    r = client.post(URL, json=upload(data, column="v", time_column=None, origins=200))
    assert r.status_code == 422, r.text
    assert "work units" in r.text
    assert time.perf_counter() - start < 2.0  # refused before any fit


def test_a_saved_run_stores_positions_not_names_and_replays(
    client: TestClient, tmp_path: Path
) -> None:
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    body = upload(recipe=recipe, period=4, save_experiment=True)
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    with sqlite3.connect(tmp_path / "test.sqlite3") as conn:
        stored = repr(conn.execute("SELECT * FROM experiments").fetchall())
    for name in ("secret_day", "secret_level", "secret_label"):
        assert name not in stored
    assert '"horizon":null' in stored  # settings as sent
    for value in ("1.0", "5.5"):
        assert f":{value}," not in stored  # no data values in the summary
    run_id = r.json()["metadata"]["run_id"]
    file = {"content_base64": base64.b64encode(CSV).decode()}
    replay = client.post(
        f"/api/v1/experiments/{run_id}/replay", json={"dataset": file, "recipe": recipe}
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


@pytest.mark.parametrize(
    ("sample", "column", "time_column", "extra"),
    [
        ("random_walk_prices", "price", "date", {"log": True}),
        ("ar1_series", "value", "date", {}),
        ("monthly_season", "value", "month", {"period": 12}),
    ],
)
def test_samples_run_and_replay(
    client: TestClient, sample: str, column: str, time_column: str, extra: dict[str, Any]
) -> None:
    body = {
        "source": {"kind": "sample", "sample_id": sample},
        "column": column,
        "time_column": time_column,
        "save_experiment": True,
        **extra,
    }
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert all(c["passed"] for c in out["checks"])
    replay = client.post(f"/api/v1/experiments/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def test_coverage(client: TestClient) -> None:
    body = {"scenario": "random_walk", "n": 30, "horizon": 2, "replications": 2000, "seed": 5}
    r = client.post(COVERAGE_URL, json={**body, "save_experiment": True})
    assert r.status_code == 200, r.text
    out = r.json()
    rows = {x["row"]: x for x in out["rows"]}
    assert set(rows) == {"naive_known_sigma", "naive", "drift"}
    assert rows["naive_known_sigma"]["exact"] == 0.95
    assert rows["naive"]["label"] == "exact"
    assert rows["naive"]["exact"] < 0.95
    replay = client.post(f"/api/v1/experiments/{out['metadata']['run_id']}/replay", json={})
    assert replay.json()["verdict"] == "identical"
    ar = client.post(COVERAGE_URL, json={**body, "scenario": "ar1"}).json()
    labels = {x["row"]: x["label"] for x in ar["rows"]}
    assert labels == {"ar1_known_parameters": "exact", "ar1_fitted": "observed"}


@pytest.mark.parametrize(
    "bad",
    [
        {"n": 19},
        {"n": 1001},
        {"horizon": 0},
        {"horizon": 21},
        {"replications": 99},
        {"replications": 20001},
        {"level": 0.9},
        {"scenario": "garch"},
        {"seed": -1},
        {"n": 1000, "horizon": 20, "replications": 20000},  # 22.4 million values > 20 million
    ],
)
def test_coverage_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    assert client.post(COVERAGE_URL, json=bad).status_code == 422


# no_cover: wall-clock test; coverage tracing slows pure Python, so the limit is checked on
# untraced code, as the server runs it.
@pytest.mark.no_cover
@pytest.mark.parametrize(
    "extra",
    [
        {"origins": 200, "ar_order": 1},
        {"origins": 70},
        {"origins": 80, "ar_order": 24, "log": True, "horizon": 100, "period": 1000},
    ],
)
def test_worst_request_completes_in_time(client: TestClient, extra: dict[str, Any]) -> None:
    # Near the work limit at the row limit: 50,000 values, every method, 200 origins with a
    # given AR(1) (144 million units), 70 origins with AIC up to order 12 (141 million), or the
    # widest design (AR(24), log, h = 100, period 1,000; QR cost grows faster than its units). The
    # plan's target is 4 s (measured on the cloud machine: see SCIENTIFIC_VALIDATION); 8 s
    # leaves a factor of two for a slower CI runner, as 5.5's test does.
    rng = np.random.default_rng(1)
    data = plain((np.cumsum(rng.normal(size=50_000)) + 1e4).round(6).tolist())
    body = upload(data, column="v", time_column=None, **extra)
    start = time.perf_counter()
    r = client.post(URL, json=body)
    elapsed = time.perf_counter() - start
    print(f"\nworst forecast request {extra}: {elapsed:.2f} s")
    assert r.status_code == 200, r.text
    assert elapsed < WORST_SECONDS, elapsed
