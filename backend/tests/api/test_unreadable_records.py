"""A stored row changed outside SimForge: the log lists it as a placeholder that says its data
cannot be read (so pages keep their size), and the damaged run itself is a 422 that says so,
never a 500 (found 2026-12-10).

The rows are damaged directly in SQLite, the only way such a row can exist: the app itself
never stores a non-object ``inputs`` or a non-finite number.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

LOG = "/api/v1/experiments"
SOLOW = "/api/v1/economy/solow/simulate"


def _two_runs(client: TestClient) -> tuple[str, str]:
    ids = []
    for s in (0.2, 0.3):
        r = client.post(SOLOW, json={"parameters": {"savings_rate": s}, "save_experiment": True})
        assert r.status_code == 200, r.text
        ids.append(r.json()["metadata"]["run_id"])
    return ids[0], ids[1]


def _damage(client: TestClient, run_id: str, column: str, text: str) -> None:
    db: Path = client.app.state.experiments._path  # type: ignore[attr-defined]
    with sqlite3.connect(db) as conn:
        conn.execute(f"UPDATE experiments SET {column} = ? WHERE run_id = ?", (text, run_id))


@pytest.mark.parametrize(
    ("column", "text"),
    [
        ("inputs", "[1]"),  # not an object
        ("inputs", "{not json"),
        ("summary", '{"k_star": Infinity}'),  # a non-finite number
        ("summary", '{"k_star": NaN}'),
        ("environment", '{"python": 3}'),  # a value of the wrong type
        ("inputs", "[" * 100_000 + "]" * 100_000),  # nested beyond the parser's recursion
    ],
    ids=["list-inputs", "bad-json", "infinity", "nan", "wrong-type", "deep-nesting"],
)
def test_a_damaged_row_is_refused_alone(client: TestClient, column: str, text: str) -> None:
    damaged, intact = _two_runs(client)
    _damage(client, damaged, column, text)

    listed = client.get(LOG)
    assert listed.status_code == 200, listed.text
    entries = listed.json()
    # Newest first; the damaged run keeps its place, with no data and a note saying why.
    assert [r["run_id"] for r in entries] == [intact, damaged]
    assert entries[0]["inputs"] != {}
    assert entries[1]["inputs"] == entries[1]["summary"] == {}
    assert "cannot be read" in entries[1]["note"]
    assert entries[1]["model_id"] == "economy.solow"

    for method, suffix, body in (
        ("GET", "", None),
        ("GET", "/export", None),
        ("PATCH", "", {"name": "x"}),
        ("POST", "/replay", {}),
    ):
        kwargs: dict[str, Any] = {} if body is None else {"json": body}
        r = client.request(method, f"{LOG}/{damaged}{suffix}", **kwargs)
        assert r.status_code == 422, (method, suffix, r.status_code, r.text)
        assert "cannot be read" in r.json()["detail"]
        assert damaged in r.json()["detail"]

    assert client.get(f"{LOG}/{intact}").status_code == 200


def test_paging_counts_a_damaged_row(client: TestClient) -> None:
    # A page of 1 that lands on the damaged run must still hold one entry, so the next
    # offset reaches the intact run instead of skipping it.
    damaged, intact = _two_runs(client)
    _damage(client, damaged, "inputs", "{not json")
    first = client.get(LOG, params={"limit": 1, "offset": 0}).json()
    second = client.get(LOG, params={"limit": 1, "offset": 1}).json()
    assert [r["run_id"] for r in first + second] == [intact, damaged]
