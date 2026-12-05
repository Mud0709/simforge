"""Seam 3: the NK sensitivity study over HTTP (roadmap 3.7, slice 2; plan D2-D9).

Expected numbers are independent of the code under test: every point of a response is checked
by ``all_failures`` of ``tests/economy/test_nk3_sens.py`` (closed forms R1-R6, the Fraction
iteration of the 3.3 equations, exact stability, D4-D5's rules), on the JSON body read back
into attribute form. Replay rules are D7's, recomputed here from the stored inputs.

Interface the builder must implement (routes under ``/api/v1/economy/nk3/sensitivity``):

* ``POST .../simulate`` takes ``SensitivityRequest`` and returns ``SensitivityResponse``
  (``model`` id ``economy.nk3.sensitivity`` version ``1.0.0``, the echoed inputs,
  ``outcome_label``, ``outcome_unit``, ``uses`` (request field names the outcome depends on:
  ``beta`` only for ``cumulative_unemployment``; neither ``preset`` nor ``horizon`` for
  ``spectral_radius``), ``closed_form``, ``units``, ``assumptions``, ``base_value``,
  ``base_reason``, ``tornado``, ``sweep``, ``minimum``, ``maximum``, ``interior_peaks``,
  ``summary``, ``checks``, ``method_note``, ``illustrative_note``, ``metadata``);
* ``GET .../info`` returns ``MODEL_INFO``;
* the registry entry: stored inputs are the request without ``save_experiment``; ``rebuild``;
  ``tolerances`` with exactly one rule per flattened summary field (D7): ``undefined_points``
  and ``interior_peaks`` exact; ``minimum.at`` and ``maximum.at`` absolute
  2 (xatol + sqrt(eps) max(|lower|, |upper|)), xatol = 1e-6 (upper - lower); ``base_value``,
  ``tornado.<p>.low|high|swing``, ``minimum.value``, ``maximum.value`` relative 1e-9 with an
  absolute floor 1e-9 S, S the largest |outcome| among the stored summary's outcome values
  (base, tornado sides, extremes); ``headline``.
"""

from __future__ import annotations

import fnmatch
import json
import math
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.economy.nk3_sens.schemas import SensitivityRequest
from tests.api.test_replay import flat, replay_url, store_variant
from tests.economy.test_nk3 import U
from tests.economy.test_nk3_sens import DEF, NAMES, P0, all_failures, case_of, reference

BASE = "/api/v1/economy/nk3/sensitivity"
URL = f"{BASE}/simulate"
MODEL_ID = "economy.nk3.sensitivity"
SQRT_EPS = math.sqrt(2.0**-52)
INPUT_FIELDS = {
    "parameters",
    "outcome",
    "preset",
    "persistence",
    "horizon",
    "delta",
    "sweep_parameter",
    "lower",
    "upper",
    "n_points",
}
VALUE_FIELDS = ["base_value", "minimum.value", "maximum.value"] + [
    f"tornado.{p}.{s}" for p in NAMES for s in ("low", "high", "swing")
]


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def strings(v: Any) -> list[str]:
    if isinstance(v, str):
        return [v]
    if isinstance(v, dict):
        return [s for x in v.values() for s in strings(x)]
    if isinstance(v, list):
        return [s for x in v for s in strings(x)]
    return []


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def ns(v: Any, key: str | None = None) -> Any:
    """JSON -> attribute access, keeping ``summary.tornado`` a dict keyed by parameter."""
    if isinstance(v, list):
        return [ns(x) for x in v]
    if isinstance(v, dict):
        if key == "tornado":
            return {k: ns(x) for k, x in v.items()}
        return SimpleNamespace(**{k: ns(x, k) for k, x in v.items()})
    return v


def checked(client: TestClient, payload: dict[str, Any]) -> Any:
    out = post(client, {**payload, "save_experiment": False})
    request = SensitivityRequest.model_validate({**payload, "save_experiment": False})
    assert all_failures(request, ns(out)) == []
    return out


# --- The default run ----------------------------------------------------------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    out = checked(client, {})
    assert out["model"]["id"] == MODEL_ID
    assert out["model"]["version"] == "1.0.0"
    echoed = (out["outcome"], out["preset"], out["persistence"], out["horizon"], out["delta"])
    assert echoed == ("asymptotic_half_life", "demand.one_off", None, 40, 0.1)
    assert (out["sweep_parameter"], out["lower"], out["upper"], out["n_points"]) == (
        "kappa",
        0.01,
        5.0,
        41,
    )
    assert [row["rank"] for row in out["tornado"]] == [1, 2, 3, 4, 5]
    assert len(out["sweep"]["values"]) == len(out["sweep"]["outcome"]) == 41
    assert {c["id"] for c in out["checks"]} >= {"SN-C1", "SN-C2", "SN-C3"}
    assert out["outcome_label"].strip()
    assert out["outcome_unit"].strip()
    assert out["closed_form"]
    assert out["assumptions"]
    assert out["units"]
    assert out["method_note"].strip()
    assert out["illustrative_note"].strip()
    text = strings(out)
    # Scope: every number is labelled "computed"; closed forms "exact".
    assert any("computed" in s for s in text), text
    assert any("exact" in s for s in text), text


@pytest.mark.parametrize(
    ("outcome", "preset", "uses_beta", "uses_shock"),
    [
        ("spectral_radius", "demand.one_off", False, False),
        ("asymptotic_half_life", "demand.one_off", False, True),
        ("cumulative_output", "demand.one_off", False, True),
        ("cumulative_unemployment", "demand.one_off", True, True),
        ("inflation_long_run", "demand.permanent", False, True),
    ],
)
def test_uses_states_which_inputs_the_outcome_depends_on(
    client: TestClient, outcome: str, preset: str, uses_beta: bool, uses_shock: bool
) -> None:
    out = post(
        client, {"outcome": outcome, "preset": preset, "n_points": 5, "save_experiment": False}
    )
    assert ("beta" in out["uses"]) is uses_beta, out["uses"]
    assert ("preset" in out["uses"]) is uses_shock, out["uses"]
    if outcome == "spectral_radius":
        assert "horizon" not in out["uses"], out["uses"]


CASES: list[dict[str, Any]] = [
    {"parameters": P0, "outcome": "spectral_radius", "lower": 0.01, "upper": 1.7},
    {
        "parameters": P0,
        "outcome": "cumulative_unemployment",
        "preset": "monetary.persistent",
        "persistence": 0.7,
        "horizon": 24,
        "sweep_parameter": "beta",
        "lower": 0.5,
        "upper": 10.0,
        "n_points": 7,
    },
    {
        "parameters": P0,
        "outcome": "sacrifice_ratio",
        "preset": "cost_push.persistent",
        "persistence": 0.5,
        "horizon": 20,
        "sweep_parameter": "a",
        "lower": 0.5,
        "upper": 1.2,
        "n_points": 6,
    },
    {
        "parameters": P0,
        "outcome": "inflation_long_run",
        "preset": "monetary.permanent",
        "sweep_parameter": "phi_pi",
        "lower": 0.2,
        "upper": 3.0,
        "n_points": 9,
    },
]


@pytest.mark.parametrize("payload", CASES)
def test_responses_match_the_independent_references(
    client: TestClient, payload: dict[str, Any]
) -> None:
    checked(client, payload)


def test_the_closed_form_is_shown_for_r1(client: TestClient) -> None:
    out = checked(client, {"parameters": P0, "outcome": "spectral_radius", "n_points": 9})
    assert out["closed_form"]
    assert out["sweep"]["exact"] is not None


# --- Stored runs, replay and the registry (D7) --------------------------------------------


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, {"n_points": 9})
    b = post(client, {"n_points": 9, "save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["sweep"] == b["sweep"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = post(client, {"n_points": 9, "delta": 0.2, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, {"parameters": P0, "outcome": "spectral_radius", "n_points": 11})
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert INPUT_FIELDS - {"persistence"} <= set(record["inputs"]) <= INPUT_FIELDS
    assert record["summary"] == run["summary"]
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["sweep"] == run["sweep"]
    assert outputs["response"]["tornado"] == run["tornado"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "parameters": P0,
        "outcome": "cumulative_output",
        "preset": "cost_push.persistent",
        "persistence": 0.6,
        "horizon": 25,
        "delta": 0.2,
        "sweep_parameter": "phi_x",
        "lower": 0.0,
        "upper": 0.9,
        "n_points": 7,
    }
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults: gaps above kappa = 2, a refined minimum
    {"parameters": P0, "outcome": "spectral_radius", "lower": 0.01, "upper": 1.7},
    {"outcome": "sacrifice_ratio", "preset": "demand.permanent", "n_points": 5},  # null base
    {"lower": 2.5, "upper": 5.0, "n_points": 6},  # no defined grid point (kappa > 2)
    {
        "parameters": P0,
        "outcome": "inflation_long_run",
        "preset": "monetary.permanent",
        "n_points": 5,
    },  # negative outcomes
]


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


def scale(summary: dict[str, Any]) -> float:
    """S of D7: the largest |outcome| among the stored outcome values (0 if all null)."""
    f = flat(summary)
    keys = ["base_value", "minimum.value", "maximum.value"]
    keys += [f"tornado.{p}.{s}" for p in NAMES for s in ("low", "high")]
    return max((abs(f[k]) for k in keys if f[k] is not None), default=0.0)


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_exactly_one_d7_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    summary, inputs = record["summary"], record["inputs"]
    fields = flat(summary)
    assert set(fields) == {
        *VALUE_FIELDS,
        "minimum.at",
        "maximum.at",
        "undefined_points",
        "interior_peaks",
    }
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for field in ("undefined_points", "interior_peaks"):
        assert (rule(rules, field).relative, rule(rules, field).absolute) == (0.0, 0.0), field
    lower, upper = inputs["lower"], inputs["upper"]
    at_tol = 2 * (1e-6 * (upper - lower) + SQRT_EPS * max(abs(lower), abs(upper)))
    for field in ("minimum.at", "maximum.at"):
        r = rule(rules, field)
        assert r.relative == 0.0, field
        # D7's formula evaluated in float: a few roundings, 8u relative at most.
        assert abs(r.absolute - at_tol) <= 8 * U * at_tol, (field, r.absolute, at_tol)
    s = scale(summary)
    for field in VALUE_FIELDS:
        r = rule(rules, field)
        assert r.relative == 1e-9, field
        assert abs(r.absolute - 1e-9 * s) <= 2 * U * 1e-9 * s, (field, r.absolute, s)
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


def test_the_empty_extremes_are_stored_as_nulls(client: TestClient) -> None:
    record, _ = rules_for(client, {"lower": 2.5, "upper": 5.0, "n_points": 6})
    s = record["summary"]
    assert s["minimum"] == {"at": None, "value": None}
    assert s["maximum"] == {"at": None, "value": None}
    assert s["undefined_points"] == 6


def _set(summary: dict[str, Any], path: str, value: Any) -> dict[str, Any]:
    out = json.loads(json.dumps(summary))
    node = out
    *head, last = path.split(".")
    for k in head:
        node = node[k]
    node[last] = value
    return out


def test_a_tiny_change_in_a_value_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, {})
    s = record["summary"]
    changed = _set(s, "tornado.a.high", s["tornado"]["a"]["high"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "tornado.a.high"


@pytest.mark.parametrize(
    "change",
    [
        lambda s: _set(s, "base_value", s["base_value"] * (1 + 1e-6)),
        lambda s: _set(s, "minimum.at", s["minimum"]["at"] + 1e-3),
        lambda s: _set(s, "undefined_points", s["undefined_points"] + 1),
        lambda s: _set(s, "interior_peaks", s["interior_peaks"] + 1),
        lambda s: _set(s, "maximum.value", None),
        lambda s: {k: v for k, v in s.items() if k != "tornado"},
        lambda s: {},
    ],
    ids=[
        "value_1e-6",
        "at_1e-3",
        "undefined_plus_one",
        "peaks_plus_one",
        "null",
        "missing",
        "empty",
    ],
)
def test_changes_outside_d7_are_differs_never_a_500(client: TestClient, change: Any) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(
        client, record, summary=change(record["summary"]), output_digest="0" * 64
    )
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "differs"


@pytest.mark.parametrize(
    ("inputs_change", "words"),
    [
        ({"parameters": {**DEF, "a": 50.0}}, []),  # outside the schema's range
        ({"parameters": {**DEF, "phi_pi": 2.0}}, ["unstable"]),
        ({"lower": 5.0, "upper": 1.0}, ["lower"]),
        ({"outcome": "inflation_long_run"}, ["permanent"]),  # with demand.one_off
        ({"preset": "demand.one_off", "persistence": 0.5}, ["persistence"]),
        ({"n_points": 500}, []),
    ],
)
def test_stored_inputs_that_no_longer_validate_or_are_unstable_are_422(
    client: TestClient, inputs_change: dict[str, Any], words: list[str]
) -> None:
    record, _ = rules_for(client, {"n_points": 5})
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)
        assert all(w in r.text for w in words), (path, r.text)


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    headline = entry.headline(post(client, {"save_experiment": False})["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    assert r.json()["id"] == MODEL_ID
    assert r.json()["version"] == "1.0.0"


def test_the_base_value_is_r5_at_the_defaults(client: TestClient) -> None:
    # A direct closed-form spot check of one number over HTTP (R5 at 3.3's defaults).
    out = post(client, {"save_experiment": False, "n_points": 5})
    ref = reference(case_of(SensitivityRequest(n_points=5, save_experiment=False)), DEF)
    assert abs(out["base_value"] - float(ref.value)) <= ref.tol + U * abs(float(ref.value))
