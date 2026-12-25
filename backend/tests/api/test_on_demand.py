"""The public site's API imports a page's models only when asked, and answers like the whole API."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from simforge.api.app import API_PREFIX, ROUTES, OnDemand, create_app, module_for
from simforge.config import Settings

BACKEND = Path(__file__).resolve().parents[2]
PAGES = BACKEND.parent / "frontend" / "src" / "app"
BROWSER = Settings(run_storage="browser")


@pytest.fixture
def on_demand() -> OnDemand:
    return OnDemand(BROWSER)


def test_every_address_is_found_in_the_module_that_answers_it() -> None:
    whole = set(create_app(BROWSER).openapi()["paths"])
    assert len(whole) > 100
    for name in ROUTES:
        paths = set(create_app(BROWSER, [name]).openapi()["paths"])
        assert {module_for(p.removeprefix(API_PREFIX)) for p in paths} == {name}
        whole -= paths
    assert whole == set()


def test_every_page_of_a_model_has_something_to_get_ready() -> None:
    pages = [
        "/" + str(p.parent.relative_to(PAGES))
        for lab in ("physics", "economy", "quant", "foundations")
        for p in (PAGES / lab).rglob("page.tsx")
    ]
    indexes = {"/physics", "/foundations"}
    assert len(pages) > 60
    assert {p for p in pages if module_for(p) is None} <= indexes


def test_part_of_a_name_is_not_a_match() -> None:
    assert module_for("/physics/orbits-of-mars") is None
    assert module_for("/physics/collisions/pi/simulate") == "physics_more"
    assert module_for("/physics/collisions/line/simulate") == "collisions"


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/api/v1/physics/pendulum/info", None),
        ("POST", "/api/v1/physics/projectile/simulate", {"parameters": {"mass": -1}}),
        ("POST", "/api/v1/economy/solow/simulate", {"nonsense": 1}),
        ("PUT", "/api/v1/economy/solow/simulate", {}),
        ("GET", "/api/v1/physics/nothing", None),
        ("GET", "/api/v1/experiments", None),
        ("GET", "/openapi.json", None),
        ("GET", "/elsewhere", None),
    ],
)
def test_answers_are_the_same_as_the_whole_api(
    on_demand: OnDemand, method: str, path: str, body: dict[str, object] | None
) -> None:
    with TestClient(on_demand) as part, TestClient(create_app(BROWSER)) as whole:
        got, expected = (c.request(method, path, json=body) for c in (part, whole))
    assert (got.status_code, got.content) == (expected.status_code, expected.content)


def test_a_run_and_its_replay_work_across_the_parts(on_demand: OnDemand) -> None:
    with TestClient(on_demand) as client:
        run = client.post("/api/v1/physics/projectile/simulate", json={"save_experiment": True})
        meta = run.json()["metadata"]
        again = client.post(
            f"/api/v1/experiments/{meta['run_id']}/outputs", json={"record": meta["saved_run"]}
        )
    assert again.json()["digest_match"] is True


def test_health_gets_the_named_page_ready(on_demand: OnDemand) -> None:
    with TestClient(on_demand) as client:
        assert client.get("/api/v1/health?page=/physics/gas").status_code == 200
        assert set(on_demand.parts) == {"kinetic", "health"}
        assert client.get("/api/v1/health?page=//%00&page=").status_code == 200
        assert set(on_demand.parts) == {"kinetic", "health"}


def test_a_projectile_run_does_not_import_the_other_labs() -> None:
    code = (
        "import sys, hosted; from fastapi.testclient import TestClient; "
        "r = TestClient(hosted.app).post('/api/v1/physics/projectile/simulate', json={}); "
        "print(r.status_code, [m for m in ('simforge.api.registry', 'simforge.economy.nk3.model', "
        "'simforge.quant.backtest.walk_forward', 'scipy.stats') if m in sys.modules])"
    )
    out = subprocess.run(
        [sys.executable, "-c", code],
        cwd=BACKEND,
        capture_output=True,
        text=True,
        check=True,
        timeout=60,
    )
    assert out.stdout.strip() == "200 []"


def test_needs_a_server_that_stores_nothing() -> None:
    with pytest.raises(ValueError, match="browser"):
        OnDemand(Settings(run_storage="server"))
