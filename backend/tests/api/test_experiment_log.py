"""The generic experiment log: model-written headlines, filtering by lab and paging.

Headline strings are hand-written literals (the same ones the frontend used to produce), so a
change of wording or rounding is caught rather than copied.
"""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.persistence.experiments import ExperimentRecord, ExperimentRepository

LOG = "/api/v1/experiments"


def store(client: TestClient, model_id: str, summary: dict[str, Any], **extra: Any) -> str:
    repo: ExperimentRepository = client.app.state.experiments  # type: ignore[attr-defined]
    run_id = str(uuid.uuid4())
    repo.add(
        ExperimentRecord(
            run_id=run_id,
            model_id=model_id,
            model_version="1.0.0",
            created_at=extra.pop("created_at", "2026-10-23T00:00:00+00:00"),
            input_hash="a" * 64,
            inputs={},
            summary=summary,
            environment={},
            **extra,
        )
    )
    return run_id


def logged(client: TestClient, run_id: str) -> dict[str, Any]:
    entry: dict[str, Any] = next(r for r in client.get(LOG).json() if r["run_id"] == run_id)
    return entry


@pytest.mark.parametrize(
    ("model_id", "summary", "headline"),
    [
        (
            "physics.projectile",
            {"analytical": {"range": 36.3885591}, "comparison": {"max_position_error": 2.2e-11}},
            "Landed 36.4 m away",
        ),
        (
            "physics.projectile.integrators",
            {"methods": {"euler": {"position_order": 1.0089}, "rk4": {"position_order": None}}},
            "Euler gains most from smaller steps",
        ),
        (
            "physics.projectile.angle_sweep",
            {"best_angle_deg": 42.482715067753304, "best_range": 34.20957706621005},
            "Best angle 42.5°, landing 34.2 m away",
        ),
        (
            "economy.solow",
            {
                "baseline_steady_state_capital": 3.689237466703935,
                "scenario_steady_state_capital": 6.584086866307975,
                "half_life_years": 12.369823364170164,
            },
            "Long-run capital rose from 3.69 to 6.58",
        ),
        (
            "quant.dataset_profile",
            {"rows": 10, "columns": 6, "missing_cells": 7, "duplicate_rows": 1},
            "10 rows, 6 columns, 7 missing cells",
        ),
        (
            "physics.projectile.quadratic_drag",
            {"numerical": {"range": 30.12345678}, "terminal_speed": 31.31557},
            "Landed 30.1 m away",
        ),
        (
            "physics.projectile.quadratic_drag",
            {"numerical": {"range": 10.183098861837907}, "terminal_speed": None},
            "Landed 10.2 m away",
        ),
        (
            "physics.projectile.quadratic_angle_sweep",
            {"best_angle_deg": 42.97849, "best_range": 30.12345678, "terminal_speed": 31.31557},
            "Best angle 43.0°, landing 30.1 m away",
        ),
        (
            "physics.projectile.quadratic_angle_sweep",
            {"best_angle_deg": 45.0000001, "best_range": 10.19716212977928, "terminal_speed": None},
            "Best angle 45.0°, landing 10.2 m away",
        ),
        (
            "physics.projectile.integrators",
            {"methods": {"euler": {"position_order": None}, "rk4": {"position_order": None}}},
            "2 methods compared",
        ),
        (
            "physics.foundations.shm",
            # A pendulum shows its exact period, not the small-angle approximation.
            {"kind": "pendulum", "period": 8.83075, "period_exact": 9.04121},
            "One swing takes 9.04 s",
        ),
        ("physics.orbits.two_body", {"period": 31558149.5}, "One orbit takes 365 days"),
        (
            "physics.foundations.uncertainty",
            {"value": 0.140507, "ib_absolute": 0.0341773},
            "Answer 0.14 ± 0.03",
        ),
        (
            "economy.foundations.market",
            {"equilibrium_price_before": 10.0, "equilibrium_price_after": 10.0001},
            "Price stayed at 10",
        ),
        (
            "economy.multiplier",
            {"multiplier": 2.17391, "long_run_deviation": -21.7391},
            "Multiplier 2.17, output ends 21.7 lower",
        ),
    ],
)
def test_each_model_writes_its_own_headline(
    client: TestClient, model_id: str, summary: dict[str, Any], headline: str
) -> None:
    entry = logged(client, store(client, model_id, summary))
    assert entry["headline"] == headline
    assert entry["lab"] == model_id.split(".")[0]


def test_a_real_run_gets_a_headline(client: TestClient) -> None:
    run = client.post("/api/v1/economy/solow/simulate", json={}).json()
    assert logged(client, run["metadata"]["run_id"])["headline"].startswith(
        "Long-run capital rose from 3.69 "
    )


@pytest.mark.parametrize(
    ("model_id", "summary"),
    [("economy.retired_model", {"x": 1}), ("economy.solow", {"unexpected": "shape"})],
)
def test_an_unknown_model_or_old_summary_gets_a_dash(
    client: TestClient, model_id: str, summary: dict[str, Any]
) -> None:
    assert logged(client, store(client, model_id, summary))["headline"] == "—"


def test_the_log_can_be_filtered_by_lab(client: TestClient) -> None:
    store(client, "economy.solow", {})
    store(client, "physics.projectile", {})
    store(client, "quant.dataset_profile", {})
    labs = {r["lab"] for r in client.get(LOG, params={"lab": "physics"}).json()}
    assert labs == {"physics"}
    assert client.get(LOG, params={"lab": "chemistry"}).status_code == 422


def test_the_log_pages_newest_first(client: TestClient) -> None:
    ids = [
        store(client, "economy.solow", {}, created_at=f"2026-10-2{i}T00:00:00+00:00")
        for i in range(1, 4)
    ]  # ids[2] is the newest
    first = [r["run_id"] for r in client.get(LOG, params={"limit": 2}).json()]
    rest = [r["run_id"] for r in client.get(LOG, params={"limit": 2, "offset": 2}).json()]
    assert first == [ids[2], ids[1]]
    assert rest == [ids[0]]


def test_a_single_run_has_its_headline_too(client: TestClient) -> None:
    run_id = store(client, "economy.solow", {"half_life_years": 1.0})
    assert client.get(f"{LOG}/{run_id}").json()["headline"] == "—"


def test_the_log_says_which_runs_need_their_file_to_replay(client: TestClient) -> None:
    import base64

    upload = base64.b64encode(b"a,b\n1,2\n").decode()
    runs = {
        "upload": (
            "/api/v1/quant/datasets/profile",
            {"source": {"kind": "upload", "content_base64": upload}},
        ),
        "sample": (
            "/api/v1/quant/datasets/profile",
            {"source": {"kind": "sample", "sample_id": "messy_survey"}},
        ),
        "solow": ("/api/v1/economy/solow/simulate", {}),
    }
    needs = {}
    for name, (url, body) in runs.items():
        run_id = client.post(url, json={**body, "save_experiment": True}).json()["metadata"][
            "run_id"
        ]
        needs[name] = client.get(f"{LOG}/{run_id}").json()["replay_needs_file"]
    assert needs == {"upload": True, "sample": False, "solow": False}
