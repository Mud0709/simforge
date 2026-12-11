"""Exploration API (roadmap 5.2): hand-checked results, refusals, privacy and replay."""

from __future__ import annotations

import base64
import sqlite3
from fractions import Fraction
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

URL = "/api/v1/quant/data/explore"
# Hand-checked below. Row 4 has no date; row 3 has no beta value.
CSV = (
    b"zz_day,alpha_col,beta_col,secret_label\n"
    b"2024-01-03,3,30,x\n"
    b"2024-01-01,1,10,x\n"
    b"2024-01-02,2,NA,y\n"
    b"NA,5,50,z\n"
    b"2024-01-10,4,40,y\n"
)


def upload(data: bytes, **extra: Any) -> dict[str, Any]:
    return {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        **extra,
    }


def test_table_order_by_hand(client: TestClient) -> None:
    r = client.post(URL, json=upload(CSV))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["model"]["id"] == "quant.data.explore"
    assert [c["name"] for c in body["columns"]] == ["alpha_col", "beta_col"]  # first numerics
    assert [c["index"] for c in body["columns"]] == [1, 2]
    alpha = body["columns"][0]
    # alpha in table order 3,1,2,5,4: mean 3, deviations 0,-2,-1,2,1; sum of squares 10;
    # adjacent products 0 + 2 - 2 + 2 = 2; r1 = 2/10.
    assert alpha["lag1_order"] == "table"
    assert alpha["lag1_pairs"] == 4
    assert alpha["lag1"] == float(Fraction(2, 10))
    assert alpha["summary"]["mean"] == 3.0
    # Complete rows (both columns valid): data rows 1, 2, 4, 5.
    assert body["scatter"]["n_complete"] == 4
    assert body["scatter"]["k"] == 1
    assert body["scatter"]["source_rows"] == [1, 2, 4, 5]
    assert body["scatter"]["values"] == [[3, 1, 5, 4], [30, 10, 50, 40]]
    assert body["scatter"]["pair_counts"] == [{"a": 0, "b": 1, "complete": 4}]
    assert body["time"] is None
    assert all(c["passed"] for c in body["checks"])


def test_time_order_by_hand(client: TestClient) -> None:
    r = client.post(URL, json=upload(CSV, time_column="zz_day"))
    assert r.status_code == 200, r.text
    body = r.json()
    alpha, beta = body["columns"]
    # Time order (row 4 has no date, left out): alpha 1,2,3,4, r1 = 0.25 (mean 2.5,
    # deviations -1.5,-0.5,0.5,1.5: products 0.75-0.25+0.75 = 1.25 over 5).
    assert alpha["lag1_order"] == "time"
    assert alpha["lag1"] == 0.25
    assert alpha["lag1_pairs"] == 3
    # beta 10, NA, 30, 40: mean 80/3, deviations -50/3, 10/3, 40/3; sum of squares 4200/9;
    # the one valid pair (30, 40) gives 400/9; r1 = 400/4200 = 2/21.
    assert beta["lag1_pairs"] == 1
    assert abs(beta["lag1"] - 2 / 21) <= 4 * 2.220446049250313e-16 * (2 / 21)  # a few roundings
    t = body["time"]
    assert t["column"] == "zz_day"
    assert t["rows_left_out"] == 1
    assert t["times"] == [f"2024-01-{d}T00:00:00" for d in ("01", "02", "03", "10")]
    assert t["values"] == [[1, 2, 3, 4], [10, None, 30, 40]]
    # Distinct intervals 1, 1, 7 days: median 1, so the 7-day step is the one gap.
    assert t["median_interval_days"] == 1.0
    assert t["gaps_total"] == 1
    assert t["gaps"] == [
        {"start": "2024-01-03T00:00:00", "end": "2024-01-10T00:00:00", "days": 7.0}
    ]
    assert t["repeated"] == 0
    assert all(c["passed"] for c in body["checks"])


def _refusal(client: TestClient, **extra: Any) -> str:
    r = client.post(URL, json=upload(CSV, **extra))
    assert r.status_code == 422, r.text
    return r.text


def test_refusals(client: TestClient) -> None:
    assert "not numeric" in _refusal(client, columns=["secret_label"])
    assert "not a date" in _refusal(client, columns=["alpha_col"], time_column="alpha_col")
    assert "once" in _refusal(client, columns=["alpha_col", "alpha_col"])
    _refusal(client, columns=[f"c{i}" for i in range(9)])
    assert "no column named" in _refusal(client, columns=["nope"])


def test_a_recipe_that_keeps_no_rows_says_so(client: TestClient) -> None:
    recipe = {"steps": [{"op": "filter_categories", "column": "secret_label", "values": ["q"]}]}
    assert "no rows" in _refusal(client, recipe=recipe)


def test_a_table_without_numbers_is_refused(client: TestClient) -> None:
    assert client.post(URL, json=upload(b"a,b\nx,y\n")).status_code == 422


def _stored(db: Path) -> str:
    with sqlite3.connect(db) as conn:
        return repr(conn.execute("SELECT * FROM experiments").fetchall())


def test_a_saved_run_stores_positions_not_names(client: TestClient, tmp_path: Path) -> None:
    body = upload(CSV, columns=["beta_col"], time_column="zz_day", save_experiment=True)
    assert client.post(URL, json=body).status_code == 200
    stored = _stored(tmp_path / "test.sqlite3")
    for name in ("zz_day", "alpha_col", "beta_col", "secret_label"):
        assert name not in stored


def test_replay_rebuilds_the_chosen_columns(client: TestClient) -> None:
    recipe = {"steps": [{"op": "drop_columns", "columns": ["alpha_col"]}]}
    body = upload(CSV, recipe=recipe, columns=["beta_col"], time_column="zz_day")
    run = client.post(URL, json={**body, "save_experiment": True}).json()
    run_id = run["metadata"]["run_id"]
    logged = next(r for r in client.get("/api/v1/experiments").json() if r["run_id"] == run_id)
    assert logged["replay_needs_file"] is True
    assert logged["replay_needs_recipe"] is True
    file = {"content_base64": base64.b64encode(CSV).decode()}
    r = client.post(
        f"/api/v1/experiments/{run_id}/replay", json={"dataset": file, "recipe": recipe}
    )
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "identical"


def test_a_sample_replays_without_anything(client: TestClient) -> None:
    body = {
        "source": {"kind": "sample", "sample_id": "lab_measurements"},
        "time_column": "date",
        "save_experiment": True,
    }
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    run_id = r.json()["metadata"]["run_id"]
    replay = client.post(f"/api/v1/experiments/{run_id}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"
