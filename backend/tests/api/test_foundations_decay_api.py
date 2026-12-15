"""IB module P10 over HTTP: info, presets, refusals, determinism and replay.

References: the exact Binomial(R·N0, ½) interval of the total survivors at one half-life, summed
in integer arithmetic by ``exact_central`` (tests/foundations/physics/test_decay_model.py);
closed forms N0·2^(−t/T½) and t_k = k·T½/s; the presets as defined in ``schemas.PRESETS``.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import json
import math
from fractions import Fraction
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.foundations.physics.decay.schemas import PRESET_NOTES, PRESETS
from tests.api.test_replay import replay_url
from tests.approx import rel_approx
from tests.foundations.physics.test_decay_model import exact_central

BASE = "/api/v1/foundations/physics/decay"
URL = f"{BASE}/simulate"
EPS = 2.0**-52


def _post(client: TestClient, body: dict[str, Any]) -> Any:
    return client.post(URL, json={**body, "save_experiment": False})


def test_info(client: TestClient) -> None:
    assert client.get(f"{BASE}/info").json()["id"] == "physics.foundations.decay"


def test_presets_run_and_pass(client: TestClient) -> None:
    presets = client.get(f"{BASE}/presets").json()
    assert {p["id"] for p in presets} == set(PRESETS)
    for p in presets:
        assert p["note"] == PRESET_NOTES[p["id"]]
        for key, value in PRESETS[p["id"]].items():
            assert p["request"][key] == value
        r = _post(client, p["request"])
        assert r.status_code == 200, (p["id"], r.text)
        assert all(c["passed"] is not False for c in r.json()["checks"]), p["id"]


def test_one_step_preset_draws_whole_half_lives(client: TestClient) -> None:
    body = next(
        p["request"]
        for p in client.get(f"{BASE}/presets").json()
        if p["id"] == "one_step_per_half_life"
    )
    j = _post(client, body).json()
    t_half = j["parameters"]["half_life"]
    h = j["parameters"]["half_lives"]
    assert len(j["curves"]["t"]) == h + 1
    for k, (tk, ek) in enumerate(zip(j["curves"]["t"], j["curves"]["expected"], strict=True)):
        assert tk == rel_approx(k * t_half, 4 * EPS)  # one multiplication
        # N0·2^(−k): exact in binary, at most k float products of ½ (exact) or p (s = 1: ½)
        assert ek == rel_approx(j["parameters"]["n0"] * 2.0**-k, 4 * EPS)


def test_defaults_over_http(client: TestClient) -> None:
    r = _post(client, {})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["model"]["id"] == "physics.foundations.decay"
    assert len(j["curves"]["runs"]) == 20
    assert len(j["curves"]["t"]) == 61
    assert all(c["passed"] is True for c in j["checks"]), j["checks"]
    # Total at one half-life of 20 runs of 1000: inside the exact central 1 − 1e-6 interval of
    # Binomial(20,000, ½) (the plan's 9,654 to 10,346).
    lo, hi = exact_central(20_000, Fraction(1, 2), Fraction(1, 10**6))
    assert lo <= round(j["decay"]["mean_at_half_life"] * 20) <= hi
    assert {e["method"] for e in j["decay"]["estimates"]} == {"first_run", "mean", "log_fit"}


def test_same_request_same_runs_other_seed_differs(client: TestClient) -> None:
    a = _post(client, {"seed": 7}).json()
    b = _post(client, {"seed": 7}).json()
    c = _post(client, {"seed": 8}).json()
    assert a["curves"] == b["curves"]
    assert a["decay"] == b["decay"]
    assert a["curves"]["runs"] != c["curves"]["runs"]
    # Run 1 does not change when R changes (one spawned stream per run).
    d = _post(client, {"seed": 7, "runs": 3}).json()
    assert d["curves"]["runs"][0] == a["curves"]["runs"][0]


@pytest.mark.parametrize("t_half", [1e-6, 1e12])
def test_half_life_bounds_serialise_finite(client: TestClient, t_half: float) -> None:
    r = _post(client, {"half_life": t_half})
    assert r.status_code == 200, r.text
    floats = json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))
    acts = floats["curves"]["activity_first_run"] + floats["curves"]["activity_expected"]
    assert all(math.isfinite(x) for x in acts)
    assert floats["decay"]["decay_constant"] == rel_approx(math.log(2) / t_half, 4 * EPS)


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        ({"n0": 0}, "n0"),
        ({"n0": -1}, "n0"),
        ({"n0": 1.5}, "n0"),
        ({"n0": True}, "n0"),
        ({"half_life": 0}, "half_life"),
        ({"half_life": -3.0}, "half_life"),
        ({"half_life": "NaN"}, "half_life"),
        ({"half_life": "Infinity"}, "half_life"),
        ({"half_life": 5e-324}, "half_life"),
        ({"half_life": 2e12}, "half_life"),
        ({"half_lives": 21}, "half_lives"),
        ({"steps_per_half_life": 0}, "steps_per_half_life"),
        ({"runs": 201}, "runs"),
        ({"runs": True}, "runs"),
        ({"seed": -1}, "seed"),
        ({"seed": 2**53}, "seed"),
        ({"extra": 1}, "extra"),
        ({"runs": 26, "half_lives": 20, "steps_per_half_life": 200}, "over the limit"),
    ],
)
def test_refusals_are_422(client: TestClient, body: dict[str, Any], fragment: str) -> None:
    r = client.post(
        URL,
        content=json.dumps({**body, "save_experiment": False}),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422, r.text
    assert fragment in r.text


def test_saved_run_replays_identically(client: TestClient) -> None:
    run = client.post(URL, json={"runs": 30, "save_experiment": True}).json()
    rid = run["metadata"]["run_id"]
    record = client.get(f"/api/v1/experiments/{rid}").json()
    assert record["model_id"] == "physics.foundations.decay"
    assert client.post(replay_url(rid), json={}).json()["verdict"] == "identical"
