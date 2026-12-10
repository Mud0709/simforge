"""A stored row changed outside SimForge: the log still lists the other runs, and the damaged
run is a 422 that says so, never a 500 (found 2026-12-10).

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
    assert [r["run_id"] for r in listed.json()] == [intact]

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
