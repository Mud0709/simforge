"""Seam 3: AD-AS, short and long run, over HTTP (roadmap 3.2, slice 3; plan D6, D9).

Expected numbers are independent of the code under test. A permanent monetary shift a from
period s with p^e_t = p_(t-1) solves by hand (plan R-formulas): with phi = 1/(1 + eta kappa),
p_t = a (1 - phi^(n+1)) and x_t = eta a phi^(n+1), n = t - s; the long run is Dp* = a, the
impact x_s = eta phi a, p_s = kappa eta phi a. They are written in exact rationals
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
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx

URL = "/api/v1/economy/ad-as/simulate"
MODEL_ID = "economy.ad_as"
U = 2.0**-53

# Plan D3 defaults: eta = 1, kappa = 0.5, one permanent +5 monetary shift at period 5, H = 40.
ETA, KAPPA = Fraction(1), Fraction(0.5)
PHI = 1 / (1 + ETA * KAPPA)  # 2/3
SIZE, START, HORIZON = Fraction(5), 5, 40


def gamma(k: int) -> float:
    return k * U / (1 - k * U)


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def exact_price(t: int) -> Fraction:
    return SIZE * (1 - PHI ** (t - START + 1)) if t >= START else Fraction(0)


def exact_gap(t: int) -> Fraction:
    return ETA * SIZE * PHI ** (t - START + 1) if t >= START else Fraction(0)


def shock(kind: str, size: float, start: int, rho: float) -> dict[str, Any]:
    return {"kind": kind, "profile": {"size": size, "start_period": start, "persistence": rho}}


def test_default_run_is_complete_labelled_and_matches_the_closed_forms(client: TestClient) -> None:
    r = client.post(URL, json={})
    assert r.status_code == 200, r.text
    body = strict(r.text)
    assert body["model"] == {**body["model"], "id": MODEL_ID, "version": "1.0.0"}
    h = body["horizon"]
    assert h == HORIZON
    assert body["periods"] == list(range(h + 1))
    for key in ("output_gap", "price", "inflation", "ad_position", "sras_position"):
        assert len(body[key]) == h + 1, key
    assert [e["id"] for e in body["equations"]] == ["E1", "E2", "E3", "E4", "E5", "E6", "E7"]
    assert "Illustrative" in body["illustrative_note"]
    assert body["method_note"]
    assert body["units"]["output_gap"]
    assert body["assumptions"]
    assert [c["id"] for c in body["checks"]] == [
        "identical_before_first_effect",
        "ad_residual",
        "sras_residual",
        "distance_to_long_run",
    ]
    assert all(c["passed"] is not False for c in body["checks"])

    s = body["summary"]
    # phi: gamma_3 (one product, one sum, one division); 1e-14 > 2 gamma_3.
    assert s["convergence_factor"] == rel_approx(float(PHI), rel=1e-14)
    # ln 2 / ln 1.5: a few roundings and libm's log/log1p within a few ulp; 1e-14 is the margin.
    assert s["adjustment_half_life"] == rel_approx(math.log(2) / math.log(1.5), rel=1e-14)
    assert s["long_run_price_change"] == 5.0  # one permanent monetary term, copied: exact
    # Impact (R4): x = eta phi a (gamma_4), p = fl(kappa eta) phi a (gamma_6); 1e-14 > 2 gamma_6.
    assert s["impact_output_gap"] == rel_approx(float(ETA * PHI * SIZE), rel=1e-14)
    assert s["impact_price_change"] == rel_approx(float(KAPPA * ETA * PHI * SIZE), rel=1e-14)
    # x_H, p_H at n = 35: twice the first-order E^x_H, E^p_H is under 6e-14 relative here
    # (gamma_113 and the delta_phi term for x; gamma_112 and delta_phi T for p); 1e-13 leaves
    # the second-order margin.
    assert s["final_output_gap"] == rel_approx(float(exact_gap(HORIZON)), rel=1e-13)
    assert s["final_price_change"] == rel_approx(float(exact_price(HORIZON)), rel=1e-13)
    assert body["output_gap"][-1] == s["final_output_gap"]
    assert body["price"][-1] == s["final_price_change"]
    assert body["output_gap"][:START] == [0.0] * START
    assert body["price"][:START] == [0.0] * START


def test_diagram_positions_follow_the_shock_paths(client: TestClient) -> None:
    # AD position p* = m + d / eta: 0 before the shift, a = 5 from period 5 (eta = 1, exact).
    body = client.post(URL, json={}).json()
    assert body["ad_position"] == [0.0] * START + [5.0] * (HORIZON + 1 - START)
    # SRAS position p_(t-1) + s_t with no cost push: the previous price, 0 at t = 0.
    assert body["sras_position"] == [0.0, *body["price"][:-1]]
    # Inflation is p_t - p_(t-1), one rounding (labelled in D6).
    assert body["inflation"] == [0.0] + [
        b - a for a, b in zip(body["price"][:-1], body["price"][1:], strict=True)
    ]


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert set(record["inputs"]) == {"parameters", "shocks", "horizon"}
    assert record["summary"] == run["summary"]
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["output_gap"] == run["output_gap"]
    assert outputs["response"]["price"] == run["price"]


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = client.post(URL, json={"horizon": 30}).json()
    b = client.post(URL, json={"horizon": 30, "save_experiment": False}).json()
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["price"] == b["price"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = client.post(URL, json={"horizon": 31, "save_experiment": False}).json()
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "parameters": {"eta": 2.0, "kappa": 0.25},
        "shocks": [
            shock("cost_push", 3.0, 2, 0.5),
            shock("fiscal", -4.0, 6, 1.0),
        ],
        "horizon": 25,
    }
    run = client.post(URL, json=payload).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload
    assert record["inputs"]["shocks"] == payload["shocks"]


REPLAY_CASES = [
    {},  # permanent monetary shift: every field nonzero
    {"shocks": []},  # no shock: every value 0, compared exactly
    {"shocks": [shock("cost_push", 2.0, 3, 0.9)]},  # temporary only: Dp* = 0 (labelled)
    {  # cancelling demand pair (plan "Tolerances": components, never their sum)
        "shocks": [shock("demand", 5.0, 1, 0.5), shock("demand", -5.0, 1, 0.5000001)]
    },
    {  # every kind
        "parameters": {"eta": 0.1, "kappa": 0.01},
        "shocks": [
            shock("demand", 1.0, 1, 1.0),
            shock("fiscal", -2.0, 2, 0.8),
            shock("monetary", 3.0, 3, 1.0),
            shock("cost_push", -1.0, 4, 0.9),
        ],
        "horizon": 400,
    },
    {  # the underflow case of the plan's "Tolerances"
        "parameters": {"eta": 5.0, "kappa": 5.0},
        "shocks": [shock("demand", 5.0, 1, 0.0)],
        "horizon": 400,
    },
]


@pytest.mark.parametrize("payload", REPLAY_CASES)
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
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


def allowed(rule: Any, value: float) -> float:
    return float(rule.absolute + rule.relative * abs(value))


def test_replay_tolerances_follow_the_plans_bounds(client: TestClient) -> None:
    # Plan D9: phi and the half-life 1e-12 relative; Dp* absolute 2 gamma_4 sum |terms|;
    # impacts 2 gamma_6 relative; finals twice E^x_H and E^p_H.
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    s = record["summary"]
    rules = entry.tolerances(record["inputs"], s)
    assert rules["convergence_factor"].relative == 1e-12
    assert rules["adjustment_half_life"].relative == 1e-12
    assert allowed(rules["long_run_price_change"], 5.0) == rel_approx(2 * gamma(4) * 5, rel=1e-6)
    for field in ("impact_output_gap", "impact_price_change"):
        assert allowed(rules[field], s[field]) == rel_approx(2 * gamma(6) * abs(s[field]), rel=1e-6)
    # Twice E_H: a small multiple of u |value| here (not 0, not loose).
    for field in ("final_output_gap", "final_price_change"):
        assert 0 < allowed(rules[field], s[field]) < 1e-12 * abs(s[field]), field


def test_a_run_without_shocks_compares_every_zero_exactly(client: TestClient) -> None:
    run = client.post(URL, json={"shocks": []}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    for field in (
        "long_run_price_change",
        "impact_output_gap",
        "impact_price_change",
        "final_output_gap",
        "final_price_change",
    ):
        assert record["summary"][field] == 0.0, field
        assert (rules[field].relative, rules[field].absolute) == (0.0, 0.0), field


@pytest.mark.parametrize(
    "summary_change",
    [
        lambda s: {k: v for k, v in s.items() if k != "final_output_gap"},  # a field missing
        lambda s: {**s, "impact_output_gap": None},  # a null where a number belongs
        lambda s: {},  # no summary at all
    ],
)
def test_a_bad_stored_summary_is_a_verdict_never_a_500(
    client: TestClient, summary_change: Any
) -> None:
    # 3.1 security-review lesson: the replay rules must come from the validated inputs, so a
    # stored summary of the wrong shape gives a verdict, not a server error.
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    run_id = store_variant(
        client, record, summary=summary_change(record["summary"]), output_digest="0" * 64
    )
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "differs"


def test_stored_inputs_that_no_longer_validate_are_422(client: TestClient) -> None:
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    inputs = {**record["inputs"], "parameters": {"eta": 50.0, "kappa": 0.5}}
    run_id = store_variant(client, record, inputs=inputs)
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)


def test_headline_names_phi_and_the_long_run_price_change(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = client.post(URL, json={}).json()
    headline = entry.headline(run["summary"])
    assert "φ 0.6667" in headline  # 1 / 1.5
    assert "long-run Δp 5" in headline
    temporary = client.post(URL, json={"shocks": [shock("demand", 5.0, 5, 0.5)]}).json()
    assert "long-run Δp 0" in entry.headline(temporary["summary"])


def test_info_endpoint(client: TestClient) -> None:
    info = client.get("/api/v1/economy/ad-as/info").json()
    assert info["id"] == MODEL_ID
    assert info["version"] == "1.0.0"
