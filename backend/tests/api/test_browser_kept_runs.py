"""A server that stores no runs hands each saved run back, and reruns what it is sent."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import sysconfig
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.config import Settings
from simforge.main import create_app

SIM = "/api/v1/physics/projectile/simulate"
RUNS = "/api/v1/experiments"
BACKEND = Path(__file__).resolve().parents[2]


@pytest.fixture
def hosted(tmp_path: Path) -> Iterator[TestClient]:
    never = tmp_path / "hosted" / "never.sqlite3"
    app = create_app(Settings(db_path=never, run_storage="browser"))
    with TestClient(app) as c:
        yield c
    assert not never.parent.exists()  # no database was ever created


def _saved(client: TestClient) -> dict[str, Any]:
    run = client.post(SIM, json={"parameters": {"mass": 2.5}}).json()
    saved: dict[str, Any] = json.loads(run["metadata"]["saved_run"])
    assert saved["run_id"] == run["metadata"]["run_id"]
    return saved


def test_saved_run_comes_back_as_the_log_would_show_it(
    hosted: TestClient, client: TestClient
) -> None:
    kept = _saved(hosted)
    run_id = client.post(SIM, json={"parameters": {"mass": 2.5}}).json()["metadata"]["run_id"]
    stored = client.get(f"{RUNS}/{run_id}").json()
    for own in ("run_id", "created_at"):  # different runs of the same question
        kept.pop(own)
        stored.pop(own)
    assert kept == stored


def test_nothing_is_visible_to_the_next_visitor(hosted: TestClient) -> None:
    run_id = _saved(hosted)["run_id"]
    assert hosted.get(RUNS).json() == []
    assert hosted.get(f"{RUNS}/{run_id}").status_code == 404
    assert hosted.patch(f"{RUNS}/{run_id}", json={"name": "x"}).status_code == 404
    assert hosted.delete(f"{RUNS}/{run_id}").status_code == 404
    assert hosted.post(f"{RUNS}/{run_id}/replay", json={}).status_code == 404


def test_run_is_only_handed_back_when_saved_and_not_stored(
    hosted: TestClient, client: TestClient
) -> None:
    unsaved = hosted.post(SIM, json={"save_experiment": False}).json()
    assert unsaved["metadata"]["saved_run"] is None
    assert client.post(SIM, json={}).json()["metadata"]["saved_run"] is None


def test_sent_run_replays_and_recomputes_bit_identically(hosted: TestClient) -> None:
    kept = _saved(hosted) | {"name": "mine", "note": "labels do not matter"}
    url = f"{RUNS}/{kept['run_id']}"
    body = {"record": json.dumps(kept)}
    replay = hosted.post(f"{url}/replay", json=body | {"save_experiment": True}).json()
    assert (replay["verdict"], replay["basis"]) == ("identical", "output_digest")
    assert json.loads(replay["metadata"]["saved_run"])["replay_of"] == kept["run_id"]
    assert hosted.post(f"{url}/outputs", json=body).json()["digest_match"] is True


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"run_id": "another"}, "not the one named"),
        ({"inputs": {"parameters": {"mass": 9.0}}}, "was changed"),
        ({"model_id": "physics.nothing"}, "no model"),
    ],
)
def test_altered_run_is_refused(hosted: TestClient, change: dict[str, Any], message: str) -> None:
    kept = _saved(hosted)
    for action in ("replay", "outputs"):
        r = hosted.post(
            f"{RUNS}/{kept['run_id']}/{action}", json={"record": json.dumps(kept | change)}
        )
        assert r.status_code == 422
        assert message in r.json()["detail"]


def test_changed_summary_is_never_a_server_error(hosted: TestClient) -> None:
    kept = _saved(hosted)
    url = f"{RUNS}/{kept['run_id']}/replay"
    for summary in ({}, {"analytical": 1}, dict.fromkeys(kept["summary"], "?"), {"x": [[[]]]}):
        changed = kept | {"summary": summary, "output_digest": None}
        r = hosted.post(url, json={"record": json.dumps(changed)})
        assert r.status_code == 422 or r.json()["verdict"] == "differs"


def test_non_finite_summary_is_refused(hosted: TestClient) -> None:
    kept = _saved(hosted) | {"summary": {"x": float("inf")}}
    r = hosted.post(
        f"{RUNS}/{kept['run_id']}/replay",
        content=json.dumps({"record": json.dumps(kept)}),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422


def test_server_with_its_own_log_refuses_a_sent_run(client: TestClient, hosted: TestClient) -> None:
    kept = _saved(hosted)
    r = client.post(f"{RUNS}/{kept['run_id']}/replay", json={"record": json.dumps(kept)})
    assert r.status_code == 422
    assert "keeps its own" in r.json()["detail"]


def test_public_entry_point_stores_nothing_and_names_the_commit() -> None:
    # The host has the libraries but not this package. Under -S the editable install's .pth file
    # is not read, so here too only hosted.py can make the package importable.
    env = {k: v for k, v in os.environ.items() if not k.startswith("SIMFORGE_")}
    code = (
        "import os, hosted; from simforge.config import Settings; "
        "print(Settings().run_storage, os.environ['SIMFORGE_GIT_COMMIT'])"
    )
    out = subprocess.run(
        [sys.executable, "-S", "-c", code],
        cwd=BACKEND,
        env=env | {"VERCEL_GIT_COMMIT_SHA": "abc123", "PYTHONPATH": sysconfig.get_path("purelib")},
        capture_output=True,
        text=True,
        check=True,
        timeout=60,
    )
    assert out.stdout.split() == ["browser", "abc123"]
