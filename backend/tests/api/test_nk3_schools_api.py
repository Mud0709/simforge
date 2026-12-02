"""Seam 3: the schools-of-thought study over HTTP (roadmap 3.5, slice 2; plan D1-D8).

Expected values are independent of the code under test: the plan's set values (D3) written in
``tests/economy/test_nk3_schools.py``, its closed forms (S2, S3) in ``Fraction``, 3.3's
per-period bounds at twice, and the 3.4 endpoint run here with each set's parameters (D1: each
school is that run, so its series, summary, note and checks must be the 3.4 run's, bit for bit;
orchestration evidence, not science).

Interface (given by the caller; routes under ``/api/v1/economy/nk3/schools``):

* ``POST .../simulate`` takes ``SchoolsRequest`` and returns ``SchoolsResponse`` (fields in
  ``tests/economy/test_nk3_schools_schemas.py``); ``schools`` in D3's order, each with
  ``id``, ``name``, ``assumes``, ``policy_views``, ``parameters``, the four series, its 3.4
  ``summary``, ``sacrifice_ratio_note`` and ``checks``;
* ``GET .../info`` returns ``MODEL_INFO`` (``economy.nk3.schools`` 1.0.0); ``GET .../sets``
  returns a JSON array of ``{id, name, assumes, policy_views, parameters}``;
* the stored summary is ``{set id: 3.4 summary}``; replay rules are 3.4's per set, prefixed
  with the set id (D7); the headline names each set's output-gap peak (D8).

The golden digests of ``economy.nk3`` and ``economy.nk3.impulse_responses`` (slice 2 check 3)
are checked by ``tests/api/test_golden_digests.py``, not duplicated here.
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
from tests.economy.test_nk3 import err
from tests.economy.test_nk3_irf import SERIES, exact_irf, irf_bounds, rho_of
from tests.economy.test_nk3_schools import (
    PHI_PI,
    PHI_X,
    PLAN_SETS,
    SET_IDS,
    SET_PARAMS,
    closed_one_off_demand,
    window_sr,
    window_tol,
)

BASE = "/api/v1/economy/nk3/schools"
URL = f"{BASE}/simulate"
IRF_URL = "/api/v1/economy/nk3/impulse-responses/simulate"
MODEL_ID = "economy.nk3.schools"
H = 40
SET_KEYS = {"id", "name", "assumes", "policy_views", "parameters"}
CHECK_IDS = ["identical_before_first_effect", "is_residual", "pc_residual", "steady_state"]
FRAMING_PHRASES = (
    "assumption sets",
    "what follows if you assume this",
    "same policy rule",
    "say nothing about which school is right",
)


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def plan_params(sid: str) -> dict[str, float]:
    a, kappa, phi_pi, phi_x = SET_PARAMS[sid]
    return {"a": a, "kappa": kappa, "phi_pi": phi_pi, "phi_x": phi_x, "beta": 2.0}


def payload(preset: str, persistence: float | None = None, horizon: int = H) -> dict[str, Any]:
    body: dict[str, Any] = {"preset": preset, "horizon": horizon}
    if persistence is not None:
        body["persistence"] = persistence
    return body


def irf_twin(client: TestClient, sid: str, body: dict[str, Any]) -> Any:
    """The 3.4 run of the same study with the set's parameters (D1)."""
    r = client.post(
        IRF_URL, json={**body, "parameters": plan_params(sid), "save_experiment": False}
    )
    assert r.status_code == 200, r.text
    return strict(r.text)


def schools(body: Any) -> dict[str, Any]:
    return {s["id"]: s for s in body["schools"]}


# --- The response: complete, framed, every set's texts (slice 2 check 4) --------------------


def test_default_run_is_complete_and_framed(client: TestClient) -> None:
    body = post(client, {})
    assert body["model"] == {**body["model"], "id": MODEL_ID, "version": "1.0.0"}
    assert (body["preset"], body["persistence"], body["horizon"]) == ("demand.one_off", None, H)
    assert body["lags"] == list(range(H))
    assert body["shock"] == {
        "kind": "demand",
        "profile": {"size": 1.0, "start_period": 1, "persistence": 0.0},
    }
    for key in SERIES:
        assert body["units"][key], key
    assert [s["id"] for s in body["schools"]] == list(SET_IDS)  # D3's order, never sorted
    for s in body["schools"]:
        assert s["parameters"] == plan_params(s["id"]), s["id"]
        assert s["name"].strip()
        assert s["assumes"]
        assert all(isinstance(t, str) and t.strip() for t in s["assumes"])
        assert "not modelled" in s["policy_views"].lower(), s["id"]
        for key in SERIES:
            assert len(s[key]) == H, (s["id"], key)
        assert s["sacrifice_ratio_note"].strip()
        assert [c["id"] for c in s["checks"]] == CHECK_IDS
        assert all(c["passed"] is not False for c in s["checks"])
    note = body["framing_note"].lower()
    assert all(phrase in note for phrase in FRAMING_PHRASES), body["framing_note"]
    assert "Illustrative" in body["illustrative_note"]
    assert body["method_note"].strip()
    nc = schools(body)["new_classical"]
    nc_text = " ".join([nc["name"], *nc["assumes"], nc["policy_views"]]).lower()
    assert "backward-looking expectations" in nc_text
    assert "rational expectations" in nc_text


def test_equations_are_3_4s_and_assumptions_add_the_common_rule_and_shared_curve(
    client: TestClient,
) -> None:
    body = post(client, {})
    twin = irf_twin(client, "keynesian", {})
    assert body["equations"] == twin["equations"]  # D6: 3.4's
    base = twin["assumptions"]
    extra = body["assumptions"][len(base) :]
    assert body["assumptions"][: len(base)] == base
    # D6 names "common rule" and "shared Phillips curve"; more (such as the calibration's
    # provenance, D3) is allowed, never fewer.
    assert len(extra) >= 2, extra
    ids = [a["id"] for a in body["assumptions"]]
    assert len(set(ids)) == len(ids)
    texts = " ".join(a["statement"] for a in extra)
    assert "Phillips" in texts
    assert "0.5" in texts  # the common rule's phi_pi (D3)


def test_the_set_texts_in_the_response_are_the_served_sets(client: TestClient) -> None:
    r = client.get(f"{BASE}/sets")
    assert r.status_code == 200, r.text
    served = strict(r.text)
    assert isinstance(served, list)
    assert [s["id"] for s in served] == list(SET_IDS)
    for s in served:
        assert set(s) == SET_KEYS, s
        assert s["parameters"] == plan_params(s["id"])  # D3's values; the rule is common
        assert (s["parameters"]["phi_pi"], s["parameters"]["phi_x"]) == (PHI_PI, PHI_X)
    body = post(client, {"preset": "monetary.one_off"})
    for s, got in zip(served, body["schools"], strict=True):
        assert {k: got[k] for k in SET_KEYS} == s


def test_info_and_the_unchanged_models(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    assert (r.json()["id"], r.json()["version"]) == (MODEL_ID, "1.0.0")
    # 3.3 and 3.4 keep their ids and versions (their golden digests: test_golden_digests.py).
    assert client.get("/api/v1/economy/nk3/info").json()["version"] == "1.0.0"
    assert client.get("/api/v1/economy/nk3/impulse-responses/info").json()["version"] == "1.0.0"


# --- Each school is the 3.4 run with its set (S1 over HTTP) ----------------------------------


TWIN_CASES: list[tuple[str, float | None]] = [
    ("demand.one_off", None),
    ("monetary.persistent", 0.7),
    ("cost_push.persistent", 0.9),
    ("fiscal.permanent", None),
    ("monetary.permanent", None),
]


@pytest.mark.parametrize(("preset", "persistence"), TWIN_CASES)
def test_each_school_is_the_3_4_run_with_its_set(
    client: TestClient, preset: str, persistence: float | None
) -> None:
    body = post(client, payload(preset, persistence))
    assert body["persistence"] == persistence  # echoed as sent
    assert body["shock"]["profile"]["persistence"] == rho_of(preset, persistence)
    for sid, s in schools(body).items():
        twin = irf_twin(client, sid, payload(preset, persistence))
        for key in (*SERIES, "summary", "checks", "sacrifice_ratio_note"):
            assert s[key] == twin[key], (sid, key)
        assert body["shock"] == twin["shock"]
        assert body["units"] == twin["units"]


# --- Values against the independent references ---------------------------------------------


def test_demand_one_off_matches_the_closed_form_for_each_set(client: TestClient) -> None:
    body = post(client, payload("demand.one_off"))
    for sid, s in schools(body).items():
        p = SET_PARAMS[sid]
        closed = closed_one_off_demand(p)
        bounds = irf_bounds(p, "demand.one_off")  # 3.3's per-lag bounds at twice
        for key in SERIES:
            bad = [j for j in range(H) if not err(s[key][j], closed[key][j]) <= bounds[key][j]]
            assert not bad, (sid, key, bad[:3])


def test_monetary_one_off_reports_sr_one_over_kappa_for_each_set(client: TestClient) -> None:
    body = post(client, payload("monetary.one_off"))
    for sid, s in schools(body).items():
        p = SET_PARAMS[sid]
        ref = exact_irf(p, "monetary.one_off")
        x, pi = ref["output_gap"], ref["inflation_gap"]
        summ = s["summary"]
        p_, q_ = summ["sacrifice_ratio_peak_lag"], summ["sacrifice_ratio_trough_lag"]
        assert (p_, q_) == (0, 1), sid  # pi_0 = 0 is the peak, pi_1 = -kappa a the trough
        sr, num, den = window_sr(x, pi, p_, q_)
        assert sr == 1 / Fraction(p[1])  # S3, exact
        bounds = irf_bounds(p, "monetary.one_off")
        assert err(summ["sacrifice_ratio"], sr) <= window_tol(x, num, den, bounds, p_, q_), sid
    # S4 (a): one lag after the rate shock x = -a exactly; keynesian / monetarist = 1/3.
    xs = {sid: schools(body)[sid]["output_gap"][1] for sid in SET_IDS}
    assert xs == {sid: -a for sid, a, _ in PLAN_SETS}
    assert Fraction(xs["keynesian"]) / Fraction(xs["monetarist"]) == Fraction(1, 3)


# --- Stored runs, replay and the registry (plan D6, D7, D8) ---------------------------------


def record_of(client: TestClient, run: Any) -> Any:
    return client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, payload("monetary.persistent", 0.7))
    record = record_of(client, run)
    assert record["model_id"] == MODEL_ID
    assert {"preset", "horizon"} <= set(record["inputs"])
    assert set(record["inputs"]) <= {"preset", "persistence", "horizon"}  # sets are not inputs
    assert record["summary"] == {s["id"]: s["summary"] for s in run["schools"]}  # D6
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    for got, want in zip(outputs["response"]["schools"], run["schools"], strict=True):
        for key in SERIES:
            assert got[key] == want[key], (want["id"], key)


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, {"horizon": 30})
    b = post(client, {"horizon": 30, "save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["schools"] == b["schools"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = post(client, {"horizon": 31, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]
    d = post(client, {"horizon": 30, "preset": "demand.persistent", "save_experiment": False})
    assert d["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    body = payload("cost_push.persistent", 0.6, 25)
    record = record_of(client, post(client, body))
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == body


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults
    payload("demand.permanent"),  # SR null, a nonzero steady state
    payload("demand.permanent", None, 400),  # the float plateau
    payload("cost_push.persistent", 0.9),
    payload("monetary.permanent"),  # new classical's trough on a float plateau (slice 1)
    payload("monetary.one_off", None, 2),  # the shortest horizon
]


def lag_fields(sid: str) -> list[str]:
    return (
        [f"{sid}.{k}.peak_lag" for k in SERIES]
        + [f"{sid}.{k}.half_life" for k in SERIES]
        + [f"{sid}.sacrifice_ratio_peak_lag", f"{sid}.sacrifice_ratio_trough_lag"]
    )


def rules_for(client: TestClient, body: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    record = record_of(client, post(client, body))
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


@pytest.mark.parametrize("body", REPLAY_CASES)
def test_every_summary_field_has_one_finite_rule_lags_exact_and_replays_identically(
    client: TestClient, body: dict[str, Any]
) -> None:
    record, rules = rules_for(client, body)
    fields = flat(record["summary"])
    assert {f.split(".")[0] for f in fields} == set(SET_IDS)
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for sid in SET_IDS:  # D7: 3.4's integer lags compared exactly, per set
        for field in lag_fields(sid):
            r = rule(rules, field)
            assert (r.relative, r.absolute) == (0.0, 0.0), field
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


@pytest.mark.parametrize("sid", SET_IDS)
def test_a_difference_inside_its_rule_replays_within_tolerance(
    client: TestClient, sid: str
) -> None:
    # Slice 2 check 2: nudge one set's cumulative output by half its declared tolerance.
    # The rule must be nonzero: the cumulative sums H rounded terms (3.4 D7).
    record, rules = rules_for(client, {})
    field = f"{sid}.output_gap.cumulative"
    r = rule(rules, field)
    value = record["summary"][sid]["output_gap"]["cumulative"]
    allowed = max(r.absolute, r.relative * abs(value))
    assert allowed > 0, field
    summary = json.loads(json.dumps(record["summary"]))
    summary[sid]["output_gap"]["cumulative"] = value + allowed / 2
    run_id = store_variant(client, record, summary=summary, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance", replay
    assert replay["largest_difference"]["field"] == field
    summary[sid]["output_gap"]["cumulative"] = value + 4 * allowed + 1e-6
    run_id = store_variant(client, record, summary=summary, output_digest="0" * 64)
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "differs"


@pytest.mark.parametrize("sid", SET_IDS)
@pytest.mark.parametrize("field", ["output_gap.peak_lag", "sacrifice_ratio_trough_lag"])
def test_a_changed_lag_of_any_set_differs(client: TestClient, sid: str, field: str) -> None:
    # D7: a recorded lag that moves by one is "differs", by design.
    record, _ = rules_for(client, {})
    summary = json.loads(json.dumps(record["summary"]))
    node = summary[sid]
    *path, last = field.split(".")
    for key in path:
        node = node[key]
    assert isinstance(node[last], int)  # precondition: SR defined for demand.one_off
    node[last] += 1
    run_id = store_variant(client, record, summary=summary, output_digest="0" * 64)
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "differs"


@pytest.mark.parametrize(
    "summary_change",
    [
        lambda s: {k: v for k, v in s.items() if k != "monetarist"},  # a set missing
        lambda s: {**s, "keynesian": None},  # a null where a summary belongs
        lambda s: {**s, "new_classical": {**s["new_classical"], "output_gap": None}},
        lambda s: {},  # no summary at all
    ],
    ids=["set_missing", "set_null", "series_null", "empty"],
)
def test_a_bad_stored_summary_is_a_verdict_never_a_500(
    client: TestClient, summary_change: Any
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(
        client, record, summary=summary_change(record["summary"]), output_digest="0" * 64
    )
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "differs"


@pytest.mark.parametrize(
    ("inputs_change", "words"),
    [
        ({"preset": "cost_push.permanent"}, []),  # not in the library
        ({"preset": "demand.one_off", "persistence": 0.5}, ["persistence"]),
        ({"horizon": 401}, []),
        ({"parameters": plan_params("keynesian")}, []),  # D2: sets are not stored inputs
    ],
)
def test_stored_inputs_that_no_longer_validate_are_422(
    client: TestClient, inputs_change: dict[str, Any], words: list[str]
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)
        assert all(w in r.text for w in words), (path, r.text)


def test_headline_is_one_line_naming_every_set(client: TestClient) -> None:
    # D8: each set's output-gap peak, e.g. "x peak K 1, M 1, NC 1" (an example: a set may be
    # named by its id or by that abbreviation).
    entry = get_entry(MODEL_ID)
    assert entry is not None
    headline = entry.headline(record_of(client, post(client, {}))["summary"])  # the stored dict
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline
    words = set(headline.replace(",", " ").replace(";", " ").split())
    for sid, tag in zip(SET_IDS, ("K", "M", "NC"), strict=True):
        assert sid in words or tag in words, (sid, headline)
    assert "peak" in headline, headline
