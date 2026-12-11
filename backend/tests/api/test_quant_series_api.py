"""Time-series API (roadmap 5.5): results, refusals, stored data, replay, worst-case time."""

from __future__ import annotations

import base64
import sqlite3
import time
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/quant/series/analyse"
WORST_SECONDS = 8.0
VALUES = [((7 * t) % 11) + 0.5 * t for t in range(30)]
CSV = (
    "secret_day,secret_level,secret_label\n"
    + "".join(f"2024-01-{d + 1:02d},{v},x{d}\n" for d, v in enumerate(VALUES))
).encode()


def upload(data: bytes = CSV, **extra: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_level",
        "time_column": "secret_day",
    }
    body.update(extra)
    return body


def test_analyse(client: TestClient) -> None:
    r = client.post(URL, json=upload(transform="difference", lags=5))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["model"]["id"] == "quant.series.analyse"
    assert out["summary"]["n"] == 29
    assert len(out["autocorrelation"]["acf"]) == 5
    assert out["autocorrelation"]["bands_label"] == "approximate"
    assert out["ljung_box"]["label"] == "asymptotic"
    assert out["stationarity"]["run"] is False
    assert out["column"] == {"index": 1, "name": "secret_level"}
    assert out["time_column"] == {"index": 0, "name": "secret_day"}
    assert all(c["passed"] for c in out["checks"])


@pytest.mark.parametrize(
    "bad",
    [
        {"window": 1},
        {"window": 1001},
        {"window": "5"},
        {"lags": 0},
        {"lags": 201},
        {"period": 1},
        {"period": 1001},
        {"annualise": 5},
        {"transform": "square"},
        {"deterministic": "n"},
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

    assert "only for returns" in text(annualise=252)
    assert "too many" in text(lags=15)
    assert "not numeric" in text(column="secret_label")
    assert "above 0" in text(data=CSV.replace(b",0.0,", b",-1,"), transform="log")


def test_a_saved_run_stores_positions_not_names_and_replays(
    client: TestClient, tmp_path: Path
) -> None:
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    body = upload(recipe=recipe, transform="difference", save_experiment=True)
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    with sqlite3.connect(tmp_path / "test.sqlite3") as conn:
        stored = repr(conn.execute("SELECT * FROM experiments").fetchall())
    for name in ("secret_day", "secret_level", "secret_label"):
        assert name not in stored
    # Settings as sent: the defaults that depend on n stay null.
    assert '"window":null' in stored
    run_id = r.json()["metadata"]["run_id"]
    file = {"content_base64": base64.b64encode(CSV).decode()}
    replay = client.post(
        f"/api/v1/experiments/{run_id}/replay", json={"dataset": file, "recipe": recipe}
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def test_a_sample_run_replays_without_the_file(client: TestClient) -> None:
    body = {
        "source": {"kind": "sample", "sample_id": "random_walk_prices"},
        "column": "price",
        "time_column": "date",
        "transform": "log_return",
        "annualise": 252,
        "save_experiment": True,
    }
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["stationarity"]["run"] is True
    assert out["stationarity"]["adf"]["statistic"] is not None
    replay = client.post(f"/api/v1/experiments/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


# no_cover: wall-clock test; coverage tracing slows pure Python, so the limit is checked on
# untraced code, as the server runs it.
@pytest.mark.no_cover
def test_worst_request_completes_in_time(client: TestClient) -> None:
    # The costliest settings at the row limit: 50,000 values, robust STL with period 1,000,
    # a 1,000-value window, 200 lags, ADF and KPSS with a trend. The plan's target is 4 s,
    # measured at 3.0 s on the cloud machine (STL 1.8 s, ADF 0.7 s); 8 s leaves a factor of
    # two for a slower CI runner, as the gas test leaves a factor of three.
    rng = np.random.default_rng(1)
    x = np.cumsum(rng.normal(size=50_000)) + 10 * np.sin(np.arange(50_000) * 2 * np.pi / 1000)
    data = ("v\n" + "".join(f"{v:.6f}\n" for v in x)).encode()
    body = upload(
        data,
        column="v",
        time_column=None,
        period=1000,
        stl_robust=True,
        window=1000,
        lags=200,
        deterministic="ct",
    )
    start = time.perf_counter()
    r = client.post(URL, json=body)
    elapsed = time.perf_counter() - start
    print(f"\nworst series request: {elapsed:.2f} s")
    assert r.status_code == 200, r.text
    assert elapsed < WORST_SECONDS, elapsed
