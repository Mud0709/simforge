"""Cleaning-recipe API (roadmap 5.1): results, refusals naming the step, limits, privacy, replay."""

from __future__ import annotations

import base64
import sqlite3
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from simforge.quant.data.recipe import MAX_RECIPE_BYTES
from simforge.quant.profiling.limits import MAX_FILE_BYTES

URL = "/api/v1/quant/data/clean"
# Hand-checked: 5 data rows; row 3 repeats row 1; row 4 has a missing value ("NA").
CSV = b"city,temp_c\nOslo,-3.5\nLima,19\nOslo,-3.5\nRiga,NA\nCairo,31\n"
RECIPE = {
    "steps": [
        {"op": "drop_duplicates"},
        {"op": "drop_missing", "columns": ["temp_c"]},
        {"op": "rename_column", "column": "temp_c", "to": "secret_name_x"},
    ]
}


def upload(data: bytes, **extra: Any) -> dict[str, Any]:
    return {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        **extra,
    }


def test_a_recipe_runs_and_logs_every_step(client: TestClient) -> None:
    r = client.post(URL, json=upload(CSV, recipe=RECIPE))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["model"]["id"] == "quant.data.clean"
    assert body["n_rows_in"] == 5
    assert body["n_rows"] == 3  # Oslo, Lima, Cairo
    assert [(s["rows_before"], s["rows_after"]) for s in body["recipe_log"]] == [
        (5, 4),
        (4, 3),
        (3, 3),
    ]
    assert [c["name"] for c in body["columns"]] == ["city", "secret_name_x"]
    assert body["preview"]["rows"] == [["Oslo", "-3.5"], ["Lima", "19"], ["Cairo", "31"]]
    assert body["preview_source_rows"] == [1, 2, 5]
    assert all(c["passed"] is not False for c in body["checks"])


def test_an_empty_recipe_matches_the_profile(client: TestClient) -> None:
    clean = client.post(URL, json=upload(CSV)).json()
    profile = client.post("/api/v1/quant/datasets/profile", json=upload(CSV)).json()
    assert clean["columns"] == profile["columns"]
    assert clean["duplicates"] == profile["duplicates"]
    assert clean["recipe_log"] == []


def _refused(client: TestClient, recipe: dict[str, Any]) -> str:
    r = client.post(URL, json=upload(CSV, recipe=recipe))
    assert r.status_code == 422, r.text
    return str(r.json()["detail"])


def test_a_missing_column_is_refused_naming_the_step(client: TestClient) -> None:
    detail = _refused(client, {"steps": [{"op": "drop_duplicates"}, {"op": "sort", "column": "x"}]})
    assert detail.startswith("Step 2 (sort)")
    assert "'x'" in detail


def test_an_unknown_op_is_refused(client: TestClient) -> None:
    _refused(client, {"steps": [{"op": "mean_fill", "column": "temp_c"}]})


def test_a_non_finite_bound_is_refused_naming_the_step(client: TestClient) -> None:
    detail = _refused(client, {"steps": [{"op": "filter_range", "column": "temp_c", "max": "inf"}]})
    assert detail.startswith("Step 1 (filter_range)")


def test_too_many_steps_are_refused(client: TestClient) -> None:
    _refused(client, {"steps": [{"op": "drop_duplicates"}] * 31})


def test_a_recipe_over_32_kib_is_a_422_not_a_413(client: TestClient) -> None:
    long = "v" * 200
    steps = [
        {"op": "filter_categories", "column": "city", "values": [long] * 100, "keep": False}
    ] * 2
    r = client.post(URL, json=upload(CSV, recipe={"steps": steps}))
    assert r.status_code == 422
    assert f"{MAX_RECIPE_BYTES:,}" in r.text


def test_a_largest_file_with_a_largest_recipe_is_not_refused_by_the_body_limit(
    client: TestClient,
) -> None:
    # 2 MiB of CSV (one numeric column) and a recipe just under 32 KiB of non-ASCII text, sent
    # with every character escaped (the worst case the body limit allows for).
    line = b"1\n"
    data = b"x\n" + line * ((MAX_FILE_BYTES - 2) // len(line))
    assert len(data) <= MAX_FILE_BYTES
    value = "é" * 150  # 300 UTF-8 bytes each
    steps = [{"op": "filter_categories", "column": "x", "values": [value] * 10, "keep": False}]
    steps = steps * 10
    import json

    body = json.dumps(upload(data, recipe={"steps": steps}), ensure_ascii=True).encode()
    r = client.post(URL, content=body, headers={"content-type": "application/json"})
    assert r.status_code in (200, 422), r.status_code


def _stored(db: Path) -> str:
    with sqlite3.connect(db) as conn:
        return repr(conn.execute("SELECT * FROM experiments").fetchall())


def test_a_saved_run_stores_no_recipe_names_or_values(client: TestClient, tmp_path: Path) -> None:
    r = client.post(URL, json=upload(CSV, recipe=RECIPE, save_experiment=True))
    assert r.status_code == 200
    stored = _stored(tmp_path / "test.sqlite3")
    assert "secret_name_x" not in stored
    assert "temp_c" not in stored
    assert r.json()["recipe_sha256"] in stored


def _replay(client: TestClient, run_id: str, **body: Any) -> Any:
    return client.post(f"/api/v1/experiments/{run_id}/replay", json=body)


def test_replay_needs_the_file_and_the_recipe(client: TestClient) -> None:
    run = client.post(URL, json=upload(CSV, recipe=RECIPE, save_experiment=True)).json()
    run_id = run["metadata"]["run_id"]
    logged = next(r for r in client.get("/api/v1/experiments").json() if r["run_id"] == run_id)
    assert logged["replay_needs_file"] is True
    assert logged["replay_needs_recipe"] is True
    file = {"content_base64": base64.b64encode(CSV).decode()}

    no_recipe = _replay(client, run_id, dataset=file)
    assert no_recipe.status_code == 422
    assert "recipe" in no_recipe.text

    other = {"steps": RECIPE["steps"][:2]}
    wrong = _replay(client, run_id, dataset=file, recipe=other)
    assert wrong.status_code == 422
    assert "SHA-256" in wrong.text

    ok = _replay(client, run_id, dataset=file, recipe=RECIPE)
    assert ok.status_code == 200, ok.text
    assert ok.json()["verdict"] == "identical"


def test_a_sample_with_an_empty_recipe_replays_without_anything(client: TestClient) -> None:
    body = {"source": {"kind": "sample", "sample_id": "messy_survey"}, "save_experiment": True}
    run_id = client.post(URL, json=body).json()["metadata"]["run_id"]
    r = _replay(client, run_id)
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "identical"


def test_a_recipe_sent_to_a_model_without_one_is_refused(client: TestClient) -> None:
    body = {"source": {"kind": "sample", "sample_id": "messy_survey"}, "save_experiment": True}
    run_id = client.post("/api/v1/quant/datasets/profile", json=body).json()["metadata"]["run_id"]
    r = _replay(client, run_id, recipe=RECIPE)
    assert r.status_code == 422


def test_a_recipe_that_keeps_no_rows_is_profiled_not_a_500(client: TestClient) -> None:
    recipe = {"steps": [{"op": "filter_categories", "column": "city", "values": ["Nowhere"]}]}
    r = client.post(URL, json=upload(CSV, recipe=recipe))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["n_rows"] == 0
    assert all(c["missing_percent"] == 0.0 for c in body["columns"])
