"""Deleting a saved run: that run goes for good, and nothing else changes."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

LOG = "/api/v1/experiments"


def _saved(client: TestClient, savings_rate: float) -> str:
    body = {"parameters": {"savings_rate": savings_rate}, "save_experiment": True}
    run = client.post("/api/v1/economy/solow/simulate", json=body).json()
    run_id: str = run["metadata"]["run_id"]
    return run_id


def _ids(client: TestClient) -> list[str]:
    return [r["run_id"] for r in client.get(LOG).json()]


def test_only_the_named_run_goes(client: TestClient) -> None:
    first, second, third = (_saved(client, s) for s in (0.2, 0.25, 0.3))
    kept = [client.get(f"{LOG}/{i}").json() for i in (first, third)]
    deleted = client.delete(f"{LOG}/{second}")
    assert (deleted.status_code, deleted.content) == (204, b"")
    assert _ids(client) == [third, first]
    assert client.get(f"{LOG}/{second}").status_code == 404
    assert client.post(f"{LOG}/{second}/outputs", json={}).status_code == 404
    assert [client.get(f"{LOG}/{i}").json() for i in (first, third)] == kept


def test_deleting_twice_or_a_run_that_never_was_is_404(client: TestClient) -> None:
    run_id = _saved(client, 0.2)
    assert client.delete(f"{LOG}/{run_id}").status_code == 204
    assert client.delete(f"{LOG}/{run_id}").status_code == 404
    # A name with a wildcard is a name, not a pattern.
    other = _saved(client, 0.2)
    assert client.delete(f"{LOG}/%25").status_code == 404
    assert _ids(client) == [other]


def test_a_replay_outlives_the_run_it_repeated(client: TestClient) -> None:
    run_id = _saved(client, 0.2)
    replay = client.post(f"{LOG}/{run_id}/replay", json={"save_experiment": True}).json()
    client.delete(f"{LOG}/{run_id}")
    left = client.get(f"{LOG}/{replay['metadata']['run_id']}").json()
    assert left["replay_of"] == run_id


def test_a_damaged_run_can_be_deleted(client: TestClient) -> None:
    run_id = _saved(client, 0.2)
    db: Path = client.app.state.experiments._path  # type: ignore[attr-defined]
    with sqlite3.connect(db) as conn:
        conn.execute("UPDATE experiments SET inputs = '{not json' WHERE run_id = ?", (run_id,))
    assert client.get(f"{LOG}/{run_id}").status_code == 422
    assert client.delete(f"{LOG}/{run_id}").status_code == 204
    assert _ids(client) == []


def test_another_website_may_not_delete(client: TestClient) -> None:
    """A browser asks first (a CORS preflight), and DELETE is not among the methods allowed."""
    asked = client.options(
        f"{LOG}/any",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "DELETE",
        },
    )
    assert asked.status_code == 400
    assert "DELETE" not in asked.headers.get("access-control-allow-methods", "")
