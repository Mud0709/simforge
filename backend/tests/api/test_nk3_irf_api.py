"""Seam 3: the impulse-response study over HTTP (roadmap 3.4, slice 2; plan D1-D7).

Expected numbers are independent of the code under test: the exact IRFs, bounds, metric
definitions and the sacrifice-ratio reference of ``tests/economy/test_nk3_irf.py`` (structural
equations in ``Fraction``; 3.3's per-period bounds at twice), the closed forms of D5 (SR =
1/kappa) and I6, and ``economy.nk3``'s own endpoint for the same unit shock (D1: the study
reuses that run, so its series and per-run checks must be the nk3 run's, bit for bit).

Interface the builder must implement (routes under ``/api/v1/economy/nk3/impulse-responses``):

* ``POST .../simulate`` takes ``ImpulseRequest`` and returns ``ImpulseResponse`` with fields
  ``model`` (id ``economy.nk3.impulse_responses``, version ``1.0.0``), ``parameters``,
  ``preset``, ``shock`` (an ``Nk3Shock``: the unit shock actually run, size 1, start period 1,
  persistence rho), ``horizon``, ``lags`` (0..H-1), ``output_gap``, ``inflation_gap``,
  ``rate_gap``, ``unemployment_gap`` (H values each, at lags 0..H-1), ``units`` (a non-empty
  unit per series), ``assumptions``, ``equations`` (3.3's E1-E8 unchanged, then at least four
  metric definitions with their own ids), ``summary``, ``checks`` (the nk3 run's C1-C4,
  unchanged), ``method_note``, ``illustrative_note`` (contains "Illustrative") and
  ``metadata``;
* ``summary`` has, for each of the four series names, an object ``{steady_state, peak_lag,
  peak_value, half_life, half_life_reason, cumulative}`` (``half_life`` an integer number of
  lags after the peak or null, ``half_life_reason`` null exactly when it is not), and
  ``asymptotic_half_life`` (float or null), ``sacrifice_ratio`` (float or null),
  ``sacrifice_ratio_peak_lag``, ``sacrifice_ratio_trough_lag`` (lags p, q or null) and
  ``sacrifice_ratio_reason`` (null exactly when the ratio is not);
* the labels "measured within the horizon", "asymptotic" and, only where D5 proves it and
  SR is defined, "proved: SR = 1/κ here", each somewhere among the response's strings;
* ``GET .../info`` returns ``MODEL_INFO``; ``GET .../library`` returns a JSON array of the 11
  presets, each an object with at least ``id``, ``kind``, ``profile``, ``name``,
  ``description``;
* the registry entry: ``rebuild``, ``tolerances`` (one finite rule with a reason per summary
  field; the integer lags compared exactly, plan D7) and ``headline``.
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
from tests.economy.test_nk3 import DEFAULT, ZERO_TD, Params, decimal_eigenvalues, eigen_tol, err
from tests.economy.test_nk3_irf import (
    ALT_Q,
    NON_DYADIC,
    PRESET_IDS,
    PROVED,
    SERIES,
    asymptotic_tol,
    decimal_half_life,
    exact_irf,
    exact_steady,
    irf_bounds,
    reference_metrics,
    rho_of,
    sr_reference,
    steady_tols,
)

BASE = "/api/v1/economy/nk3/impulse-responses"
URL = f"{BASE}/simulate"
NK3_URL = "/api/v1/economy/nk3/simulate"
MODEL_ID = "economy.nk3.impulse_responses"
H = 40
PROVED_LABEL = "proved: SR = 1/κ here"


def params(p: Params, beta: float = 2.0) -> dict[str, float]:
    return dict(zip(("a", "kappa", "phi_pi", "phi_x", "beta"), (*p, beta), strict=True))


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def strings(v: Any) -> list[str]:
    """Every string value anywhere in a JSON body."""
    if isinstance(v, str):
        return [v]
    if isinstance(v, dict):
        return [s for x in v.values() for s in strings(x)]
    if isinstance(v, list):
        return [s for x in v for s in strings(x)]
    return []


def has_label(body: Any, label: str) -> bool:
    return any(label in s for s in strings(body))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def nk3_twin(client: TestClient, p: Params, preset: str, persistence: float | None) -> Any:
    """The economy.nk3 run of the same unit shock (D1, D3): size 1 at period 1, horizon H."""
    shock = {
        "kind": preset.split(".")[0],
        "profile": {"size": 1.0, "start_period": 1, "persistence": rho_of(preset, persistence)},
    }
    payload = {"parameters": params(p), "shocks": [shock], "horizon": H, "save_experiment": False}
    r = client.post(NK3_URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def study_payload(p: Params, preset: str, persistence: float | None = None) -> dict[str, Any]:
    body: dict[str, Any] = {"parameters": params(p), "preset": preset, "horizon": H}
    if persistence is not None:
        body["persistence"] = persistence
    return body


# --- The response: complete, labelled, and the nk3 run of the unit shock -------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    body = post(client, {})
    assert body["model"] == {**body["model"], "id": MODEL_ID, "version": "1.0.0"}
    assert body["preset"] == "demand.one_off"
    assert body["horizon"] == H
    assert body["lags"] == list(range(H))
    for key in SERIES:
        assert len(body[key]) == H, key
        assert body["units"][key], key
    assert body["assumptions"]
    assert "Illustrative" in body["illustrative_note"]
    assert body["method_note"]
    assert has_label(body, "measured within the horizon")
    assert has_label(body, "asymptotic")
    assert has_label(body, PROVED_LABEL)  # demand.one_off: SR defined and = 1/kappa (D5)
    ids = [e["id"] for e in body["equations"]]
    assert len(ids) >= 8 + 4  # 3.3's E-list plus peak, half-life, cumulative, SR
    assert len(set(ids)) == len(ids)


TWIN_CASES = [
    (DEFAULT, "demand.one_off", None),
    (DEFAULT, "monetary.persistent", 0.7),
    (DEFAULT, "cost_push.persistent", 0.9),
    (NON_DYADIC, "fiscal.permanent", None),
    (NON_DYADIC, "monetary.permanent", None),
]


@pytest.mark.parametrize(("p", "preset", "persistence"), TWIN_CASES)
def test_the_study_is_the_nk3_run_of_the_unit_shock(
    client: TestClient, p: Params, preset: str, persistence: float | None
) -> None:
    # D1: same engine, same inputs, deterministic: series are the nk3 periods 1..H exactly,
    # the C1-C4 per-run checks are the nk3 run's unchanged, and E1-E8 are 3.3's equations.
    body = post(client, study_payload(p, preset, persistence))
    twin = nk3_twin(client, p, preset, persistence)
    for key in SERIES:
        assert body[key] == twin[key][1:], key
    assert body["checks"] == twin["checks"]
    assert [c["id"] for c in body["checks"]] == [
        "identical_before_first_effect",
        "is_residual",
        "pc_residual",
        "steady_state",
    ]
    assert all(c["passed"] is not False for c in body["checks"])
    assert body["equations"][:8] == twin["equations"]
    assert body["shock"] == {
        "kind": preset.split(".")[0],
        "profile": {"size": 1.0, "start_period": 1, "persistence": rho_of(preset, persistence)},
    }


@pytest.mark.parametrize(
    ("preset", "persistence", "rho"),
    [
        ("demand.one_off", None, 0.0),
        ("demand.persistent", None, 0.5),  # D2's default
        ("demand.persistent", 0.8, 0.8),
        ("cost_push.persistent", 0.9, 0.9),
        ("monetary.permanent", None, 1.0),
    ],
)
def test_the_profile_sets_the_shocks_persistence(
    client: TestClient, preset: str, persistence: float | None, rho: float
) -> None:
    body = post(client, study_payload(DEFAULT, preset, persistence))
    assert body["shock"]["profile"]["persistence"] == rho
    # The response echoes the request's persistence as sent (null when the preset's own or the
    # default rho was used), so the stored inputs and the comparison's fields agree.
    assert body["persistence"] == persistence


# --- Values against the independent references ---------------------------------------------


@pytest.mark.parametrize("preset", PRESET_IDS)
def test_irfs_and_metrics_match_the_references_at_the_defaults(
    client: TestClient, preset: str
) -> None:
    # Series within twice 3.3's per-lag bounds of the Fraction reference; metrics as in slice
    # 1 (margins asserted there and here; lags exact, values within their bounds).
    body = post(client, study_payload(DEFAULT, preset))
    ref = exact_irf(DEFAULT, preset)
    bounds = irf_bounds(DEFAULT, preset)
    for key in SERIES:
        assert all(err(body[key][j], ref[key][j]) <= bounds[key][j] for j in range(H)), key
    for key, m in reference_metrics(DEFAULT, preset).items():
        s = body["summary"][key]
        assert m.peak_margin > 0, (key, "peak has no margin")
        assert m.half_life_margin > 0, (key, "half-life has no margin")
        assert err(s["steady_state"], m.steady_state) <= m.steady_tol, key
        assert s["peak_lag"] == m.peak_lag, key
        assert err(s["peak_value"], m.peak_value) <= m.peak_value_tol, key
        assert s["half_life"] == m.half_life, key
        assert (s["half_life_reason"] is None) == (m.half_life is not None), key
        assert err(s["cumulative"], m.cumulative) <= m.cumulative_tol, key


@pytest.mark.parametrize("preset", ["demand.permanent", "fiscal.permanent", "monetary.permanent"])
def test_i6_steady_states_at_non_dyadic_parameters(client: TestClient, preset: str) -> None:
    # pi* = 1/(a phi_pi), r* = 1/a (demand, fiscal); pi* = -1/phi_pi, r* = 0 (monetary);
    # within 3.3's steady-state bounds at twice; x and u settle at 0 exactly.
    s = post(client, study_payload(NON_DYADIC, preset))["summary"]
    pi_s, r_s = exact_steady(NON_DYADIC, preset)
    tol_pi, tol_r = steady_tols(NON_DYADIC, preset)
    assert err(s["inflation_gap"]["steady_state"], pi_s) <= tol_pi
    assert err(s["rate_gap"]["steady_state"], r_s) <= tol_r
    assert s["output_gap"]["steady_state"] == 0.0
    assert s["unemployment_gap"]["steady_state"] == 0.0


@pytest.mark.parametrize(
    ("p", "preset"),
    [
        (DEFAULT, "monetary.one_off"),  # SR = 1/kappa = 2 (plan slice 3 check 1)
        (DEFAULT, "demand.persistent"),
        (NON_DYADIC, "monetary.one_off"),  # 1/kappa = 1/fl(0.3)
        (ALT_Q, "fiscal.permanent"),  # kappa a phi_pi = 1.5, phi_x = 0: 1/kappa = 4/3
        (DEFAULT, "cost_push.persistent"),  # I4 with the s-term: not 1/kappa
    ],
)
def test_sacrifice_ratio_matches_d5_and_i4(client: TestClient, p: Params, preset: str) -> None:
    sr, tol, p_margin, q_margin = sr_reference(p, preset)
    assert sr.value is not None
    assert p_margin > 0, "p has no margin"
    assert q_margin > 0, "q has no margin"
    body = post(client, study_payload(p, preset))
    s = body["summary"]
    assert s["sacrifice_ratio"] is not None
    assert err(s["sacrifice_ratio"], sr.value) <= tol
    assert (s["sacrifice_ratio_peak_lag"], s["sacrifice_ratio_trough_lag"]) == (
        sr.peak_lag,
        sr.trough_lag,
    )
    assert s["sacrifice_ratio_reason"] is None
    proved = preset in PROVED or preset.endswith(".permanent")
    if proved:
        assert sr.value == 1 / Fraction(p[1])  # D5, exact
    assert has_label(body, PROVED_LABEL) is proved


def test_monetary_one_off_at_the_defaults_reports_sr_2(client: TestClient) -> None:
    # 1/kappa with kappa = 0.5; the float bound of sr_reference is ~2e-14 here, so 1e-13
    # relative is above it with margin.
    s = post(client, study_payload(DEFAULT, "monetary.one_off"))["summary"]
    assert math.isclose(s["sacrifice_ratio"], 2.0, rel_tol=1e-13, abs_tol=0.0)


@pytest.mark.parametrize("preset", ["demand.permanent", "fiscal.permanent"])
@pytest.mark.parametrize("horizon", [H, 400])
def test_sacrifice_ratio_is_null_with_a_reason_for_permanent_demand_at_the_defaults(
    client: TestClient, preset: str, horizon: int
) -> None:
    # Inflation rises at every lag (asserted in slice 1, also at H = 400's float plateau).
    body = post(client, {**study_payload(DEFAULT, preset), "horizon": horizon})
    s = body["summary"]
    assert s["sacrifice_ratio"] is None
    assert isinstance(s["sacrifice_ratio_reason"], str)
    assert s["sacrifice_ratio_reason"].strip()
    assert not has_label(body, PROVED_LABEL)


def test_asymptotic_half_life_at_the_defaults_and_null_at_r_zero(client: TestClient) -> None:
    s = post(client, study_payload(DEFAULT, "demand.one_off"))["summary"]
    r = max(abs(v) for v in decimal_eigenvalues(DEFAULT))
    ref = float(decimal_half_life(r))
    assert abs(s["asymptotic_half_life"] - ref) <= asymptotic_tol(ref, float(r), eigen_tol(DEFAULT))
    s = post(client, study_payload(ZERO_TD, "cost_push.one_off"))["summary"]
    assert s["asymptotic_half_life"] is None  # T = D = 0 and rho_shock = 0: r = 0


# --- Stored runs, replay and the registry (plan D7) ----------------------------------------


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, study_payload(DEFAULT, "monetary.persistent", 0.7))
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert {"parameters", "preset", "horizon"} <= set(record["inputs"])
    assert set(record["inputs"]) <= {"parameters", "preset", "persistence", "horizon"}
    assert record["summary"] == run["summary"]
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    for key in SERIES:
        assert outputs["response"][key] == run[key], key


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, {"horizon": 30})
    b = post(client, {"horizon": 30, "save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["output_gap"] == b["output_gap"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = post(client, {"horizon": 31, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]
    d = post(client, {"horizon": 30, "preset": "demand.persistent", "save_experiment": False})
    assert d["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {**study_payload(NON_DYADIC, "cost_push.persistent", 0.6), "horizon": 25}
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults
    {"preset": "demand.permanent"},  # SR null, a nonzero steady state
    {"preset": "demand.permanent", "horizon": 400},  # the float plateau
    {**study_payload(NON_DYADIC, "cost_push.persistent", 0.9)},
    {**study_payload(ZERO_TD, "monetary.one_off")},  # asymptotic half-life null
    {"preset": "fiscal.one_off", "horizon": 2},  # the shortest horizon
]
LAG_FIELDS = (
    [f"{k}.peak_lag" for k in SERIES]
    + [f"{k}.half_life" for k in SERIES]
    + ["sacrifice_ratio_peak_lag", "sacrifice_ratio_trough_lag"]
)


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_one_finite_rule_lags_exact_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    for field in flat(record["summary"]):
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for field in LAG_FIELDS:  # D7: integer lags compared exactly
        r = rule(rules, field)
        assert (r.relative, r.absolute) == (0.0, 0.0), field
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


@pytest.mark.parametrize(
    "summary_change",
    [
        lambda s: {
            **s,
            "output_gap": {**s["output_gap"], "peak_lag": s["output_gap"]["peak_lag"] + 1},
        },
        lambda s: {**s, "inflation_gap": {**s["inflation_gap"], "half_life": None}},
        lambda s: {**s, "sacrifice_ratio_trough_lag": s["sacrifice_ratio_trough_lag"] + 1},
    ],
    ids=["peak_lag_flip", "half_life_null", "trough_lag_flip"],
)
def test_a_changed_lag_is_differs_never_within_tolerance(
    client: TestClient, summary_change: Any
) -> None:
    # D7: a tie flip of a recorded lag is "differs", by design.
    record, _ = rules_for(client, {})
    assert record["summary"]["inflation_gap"]["half_life"] is not None  # precondition
    run_id = store_variant(
        client, record, summary=summary_change(record["summary"]), output_digest="0" * 64
    )
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "differs"


@pytest.mark.parametrize(
    "summary_change",
    [
        lambda s: {k: v for k, v in s.items() if k != "sacrifice_ratio"},  # a field missing
        lambda s: {**s, "output_gap": None},  # a null where an object belongs
        lambda s: {},  # no summary at all
    ],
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
        ({"parameters": {**params(DEFAULT), "a": 50.0}}, []),  # outside the schema's range
        ({"parameters": {**params(DEFAULT), "phi_pi": 2.0}}, ["unstable", "Lower φ_π"]),
        ({"preset": "cost_push.permanent"}, []),  # not in the library
        ({"preset": "demand.one_off", "persistence": 0.5}, ["persistence"]),
    ],
)
def test_stored_inputs_that_no_longer_validate_or_are_unstable_are_422(
    client: TestClient, inputs_change: dict[str, Any], words: list[str]
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)
        assert all(w in r.text for w in words), (path, r.text)


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = post(client, {})
    headline = entry.headline(run["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline


# --- Info and library endpoints ------------------------------------------------------------


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    assert r.json()["id"] == MODEL_ID
    assert r.json()["version"] == "1.0.0"


def test_library_endpoint_serves_the_11_presets(client: TestClient) -> None:
    r = client.get(f"{BASE}/library")
    assert r.status_code == 200, r.text
    presets = strict(r.text)
    assert isinstance(presets, list)
    assert [p["id"] for p in presets] == list(dict.fromkeys(p["id"] for p in presets))  # unique
    assert {p["id"] for p in presets} == set(PRESET_IDS)  # D2: 11, no cost_push.permanent
    for p in presets:
        assert p["id"] == f"{p['kind']}.{p['profile']}"
        assert p["name"].strip()
        assert p["description"].strip()


def test_the_nk3_model_is_unchanged(client: TestClient) -> None:
    # Fork 2a: economy.nk3 keeps its id and version (its golden digest is checked by
    # tests/api/test_golden_digests.py, unchanged).
    assert client.get("/api/v1/economy/nk3/info").json()["version"] == "1.0.0"
