"""Seam 4: the Keynesian dynamic multiplier over HTTP (roadmap 3.1, slice 3; plan D6, D9).

Expected numbers are independent of the code under test: the multiplier k = 1/w with
w = 1 - b and b = c(1 - tau) - m, the tax multiplier -c/w, the long-run dY* = a/w of a
permanent spending change a, and the finite-horizon response of a permanent change from
period s, dY_t = a (1 - b^(t-s+1)) / (1 - b), are written out here in exact rationals
(``Fraction`` of the float inputs, so only the code's rounding is measured).
"""

from __future__ import annotations

import fnmatch
import json
import math
from fractions import Fraction
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from tests.api.test_replay import flat
from tests.approx import rel_approx

URL = "/api/v1/economy/multiplier/simulate"
MODEL_ID = "economy.multiplier"
U = 2.0**-53

# Plan D10 defaults: c = 0.8, tau = 0.2, m = 0.1, one permanent +10 spending change at period 5.
C, TAU, M = Fraction(0.8), Fraction(0.2), Fraction(0.1)
B = C * (1 - TAU) - M  # 0.54 (to the floats' rationals)
W = 1 - B
SIZE, START, HORIZON = Fraction(10), 5, 40


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def exact_response(t: int) -> Fraction:
    """dY_t of a permanent change SIZE from START: SIZE * sum_{j=0}^{t-START} B^j."""
    return SIZE * sum((B**j for j in range(t - START + 1)), Fraction(0)) if t >= START else 0


def test_default_run_is_complete_labelled_and_matches_the_closed_forms(client: TestClient) -> None:
    r = client.post(URL, json={})
    assert r.status_code == 200, r.text
    body = strict(r.text)
    assert body["model"] == {**body["model"], "id": MODEL_ID, "version": "1.0.0"}
    h = body["horizon"]
    assert h == HORIZON
    assert body["periods"] == list(range(h + 1))
    for scenario in ("baseline", "scenario"):
        for key in (
            "output",
            "consumption",
            "investment",
            "government_spending",
            "net_exports",
            "tax_revenue",
            "budget_balance",
        ):
            assert len(body[scenario][key]) == h + 1, (scenario, key)
    assert len(body["deviation"]) == h + 1
    assert len(body["budget_deviation"]) == h + 1
    assert len(body["rounds"]) == min(h, 30) + 1  # plan D6
    assert [e["id"] for e in body["equations"]] == ["E1", "E2", "E3", "E4", "E5", "E6"]
    assert "Illustrative" in body["illustrative_note"]
    assert body["method_note"]
    assert body["units"]["output"]
    assert body["assumptions"]
    assert all(c["passed"] is not False for c in body["checks"])

    s = body["summary"]
    # k and -c/w: a few roundings in w (gamma_5) and one division; 1e-14 is above 2 * 6u.
    assert s["multiplier"] == rel_approx(float(1 / W), rel=1e-14)
    assert s["tax_multiplier"] == rel_approx(float(-C / W), rel=1e-14)
    # dY* = a/w: the plan's gamma_8 bound relative to |a/w| (one term); 1e-14 > 2 gamma_8.
    assert s["long_run_deviation"] == rel_approx(float(SIZE / W), rel=1e-14)
    # A spending change enters A_t unchanged at its start: dY_s = a exactly, so k_impact = 1.
    assert s["impact_multiplier"] == 1.0
    # dY_H with n = 35: twice the first-order E^D is about 2 gamma_112 |dY| + the delta_b term,
    # under 5e-14 relative here; 1e-13 leaves the second-order margin.
    assert s["final_deviation"] == rel_approx(float(exact_response(HORIZON)), rel=1e-13)
    assert body["deviation"][-1] == s["final_deviation"]
    cumulative = sum((exact_response(t) for t in range(h + 1)), Fraction(0)) / (SIZE * (h - 4))
    assert s["cumulative_multiplier"] == rel_approx(float(cumulative), rel=1e-13)


def test_period_zero_is_the_steady_state_and_the_budget_response_is_a_difference(
    client: TestClient,
) -> None:
    body = client.post(URL, json={}).json()
    y_star = Fraction(50) + 150 + 200  # A with X = T = 0
    assert body["steady_state_output"] == rel_approx(float(y_star / W), rel=1e-14)
    assert body["baseline"]["output"][0] == body["steady_state_output"]
    base, scen = body["baseline"]["budget_balance"], body["scenario"]["budget_balance"]
    assert body["budget_deviation"] == [s - b for s, b in zip(scen, base, strict=True)]
    assert body["deviation"][:START] == [0.0] * START


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert set(record["inputs"]) == {"parameters", "shocks", "horizon"}
    assert record["summary"] == run["summary"]
    replay = client.post(f"/api/v1/experiments/{record['run_id']}/replay", json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["deviation"] == run["deviation"]


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = client.post(URL, json={"horizon": 30}).json()
    b = client.post(URL, json={"horizon": 30, "save_experiment": False}).json()
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["deviation"] == b["deviation"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = client.post(URL, json={"horizon": 31, "save_experiment": False}).json()
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "parameters": {"mpc": 0.9, "tax_rate": 0.1, "import_propensity": 0.2, "exports": 30.0},
        "shocks": [
            {
                "kind": "lump_sum_tax",
                "profile": {"size": -5.0, "start_period": 3, "persistence": 0.5},
            },
            {
                "kind": "private_demand",
                "profile": {"size": 20.0, "start_period": 7, "persistence": 1.0},
            },
        ],
        "horizon": 25,
    }
    run = client.post(URL, json=payload).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == {
        **payload,
        "parameters": {**request.parameters.model_dump(), **payload["parameters"]},
    }
    assert record["inputs"]["shocks"] == payload["shocks"]


@pytest.mark.parametrize(
    "payload",
    [
        {},  # permanent spending change: every field a number
        {"shocks": []},  # no shock: no impact, no cumulative, no dY*
        {  # a transitory tax cut: dY* and the cumulative multiplier are null
            "shocks": [
                {
                    "kind": "lump_sum_tax",
                    "profile": {"size": -10.0, "start_period": 2, "persistence": 0.5},
                }
            ]
        },
        {  # cancelling spending pair (plan "Tolerances")
            "shocks": [
                {
                    "kind": "government_spending",
                    "profile": {"size": 5.0, "start_period": 1, "persistence": 0.5},
                },
                {
                    "kind": "government_spending",
                    "profile": {"size": -5.0, "start_period": 1, "persistence": 0.5000001},
                },
            ]
        },
    ],
)
def test_every_summary_field_has_one_finite_replay_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    run = client.post(URL, json=payload)
    assert run.status_code == 200, run.text
    record = client.get(f"/api/v1/experiments/{run.json()['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    for field in flat(record["summary"]):
        matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
        assert len(matching) == 1, (field, matching)
        rule = rules[matching[0]]
        assert rule.reason
        assert math.isfinite(rule.relative), field
        assert math.isfinite(rule.absolute), field
    replay = client.post(f"/api/v1/experiments/{record['run_id']}/replay", json={}).json()
    assert replay["verdict"] == "identical"


def test_replay_tolerances_follow_the_plans_bounds(client: TestClient) -> None:
    # Plan D9: k and -c/w at 1e-12 relative; dY* at twice gamma_8 of sum |a/w|.
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    assert rules["multiplier"].relative == 1e-12
    assert rules["tax_multiplier"].relative == 1e-12
    gamma_8 = 8 * U / (1 - 8 * U)
    lr = rules["long_run_deviation"]
    assert lr.absolute + lr.relative * float(SIZE / W) == rel_approx(
        2 * gamma_8 * float(SIZE / W), rel=1e-6
    )
    # dY_H: twice E^D, which is a small multiple of u |dY_H| here (not 0, not loose).
    final = rules["final_deviation"]
    allowed = final.absolute + final.relative * abs(record["summary"]["final_deviation"])
    assert 0 < allowed < 1e-12 * abs(record["summary"]["final_deviation"])


def test_headline_names_the_multiplier_and_the_long_run_response(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = client.post(URL, json={}).json()
    headline = entry.headline(run["summary"])
    assert "Multiplier 2.17," in headline  # 1 / 0.46
    assert "21.7 higher" in headline  # 10 / 0.46
    transitory = client.post(
        URL,
        json={
            "shocks": [
                {
                    "kind": "government_spending",
                    "profile": {"size": 10.0, "start_period": 5, "persistence": 0.5},
                }
            ]
        },
    ).json()
    assert entry.headline(transitory["summary"]) == "Multiplier 2.17"


def test_info_endpoint(client: TestClient) -> None:
    info = client.get("/api/v1/economy/multiplier/info").json()
    assert info["id"] == MODEL_ID
    assert info["version"] == "1.0.0"
