"""Seam 3: the NK Monte Carlo over HTTP (roadmap 3.6, slice 2; plan D3, D5-D9).

Expected numbers are independent of the code under test: the draws from
``Generator(PCG64(SeedSequence(seed)))`` written here (D3), the structural equations run on them
by ``reference_paths`` (float) and ``path_bound`` (a rigorous rounding bound), the exact sd by
R2 in ``Fraction`` within ``sd_bounds`` (``tests/economy/test_nk3_mc.py``), and the D9
thresholds from SciPy's quantiles.

Interface the builder must implement (routes under ``/api/v1/economy/nk3/monte-carlo``):

* ``POST .../simulate`` takes ``MonteCarloRequest`` and returns fields ``model`` (id
  ``economy.nk3.monte_carlo``, version ``1.0.0``), ``parameters``, ``shocks``, ``horizon``,
  ``n_paths``, ``seed``, ``generator``, ``draw_order``, ``numpy_version``, ``periods`` (1..H),
  ``units``, ``assumptions``, ``equations``, ``series`` (per name: ``mean, sd, q05, q25, q50,
  q75, q95, exact_sd, exact_lower_90, exact_upper_90, coverage_90``; H values each, coverage
  null where the exact sd is 0), ``sample_paths`` (per name: the first 5 paths, H values each),
  ``summary`` (D7), ``checks``, ``method_note``, ``illustrative_note``, ``metadata``;
* ``GET .../info`` returns ``MODEL_INFO``;
* the registry entry: ``rebuild``, ``tolerances`` (D7: ``exact_sd``, counts and ``n_paths``
  exact; drawn statistics absolute 1e-9 times that series' exact sd) and ``headline``.
"""

from __future__ import annotations

import fnmatch
import json
import math
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx
from tests.economy.test_nk3 import DEFAULT, Params, U
from tests.economy.test_nk3_irf import NON_DYADIC
from tests.economy.test_nk3_mc import (
    SERIES,
    Z_95,
    Specs,
    path_bound,
    reference_paths,
    reference_sd,
    sd_bounds,
)

BASE = "/api/v1/economy/nk3/monte-carlo"
URL = f"{BASE}/simulate"
MODEL_ID = "economy.nk3.monte_carlo"
DEFAULT_SPECS: Specs = (("demand", 0.8, 1.0),)
STAT_FIELDS = ("mean", "sd", "q05", "q25", "q50", "q75", "q95")
EXACT_FIELDS = ("exact_sd", "coverage_90_count")
DRAWN_FIELDS = ("mc_mean", "mc_sd", "mc_q05", "mc_q50", "mc_q95")


def params(p: Params, beta: float = 2.0) -> dict[str, float]:
    return dict(zip(("a", "kappa", "phi_pi", "phi_x", "beta"), (*p, beta), strict=True))


def shocks_json(specs: Specs) -> list[dict[str, Any]]:
    return [{"kind": k, "persistence": r, "sigma": s} for k, r, s in specs]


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


def stated_draws(seed: int, k: int, h: int, n: int) -> Any:
    """D3 written here: one call, (K, H, N), shocks in request order."""
    return np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed))).standard_normal(
        (k, h, n)
    )


# --- The default run ----------------------------------------------------------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    out = post(client, {"save_experiment": False})
    assert out["model"]["id"] == MODEL_ID
    assert out["model"]["version"] == "1.0.0"
    assert (out["horizon"], out["n_paths"], out["seed"]) == (40, 2000, 12345)  # D3: never chosen
    assert out["shocks"] == shocks_json(DEFAULT_SPECS)
    assert out["periods"] == list(range(1, 41))
    assert "PCG64" in out["generator"], out["generator"]
    assert "SeedSequence" in out["generator"], out["generator"]
    assert out["draw_order"].strip()
    assert out["numpy_version"] == np.__version__
    for name in SERIES:
        assert out["units"][name], name
        s = out["series"][name]
        for field in (*STAT_FIELDS, "exact_sd", "exact_lower_90", "exact_upper_90", "coverage_90"):
            assert len(s[field]) == 40, (name, field)
        assert len(out["sample_paths"][name]) == 5, name
        assert all(len(path) == 40 for path in out["sample_paths"][name]), name
    assert out["assumptions"]
    assert out["equations"]
    assert out["method_note"].strip()
    assert out["illustrative_note"].strip()
    text = strings(out)
    # Scope/D6: estimates are labelled as Monte Carlo from N paths and the recorded seed (the
    # numbers N and s themselves are echoed fields; the panel writes them, slice 3), Sigma_t
    # numbers "exact", coverage "pointwise".
    assert any("Monte Carlo" in s and "estimate" in s and "seed" in s for s in text), text
    assert any("exact" in s for s in text)
    assert any("pointwise" in s for s in text)


def test_checks_at_the_defaults_pass_and_are_statistical(client: TestClient) -> None:
    out = post(client, {"save_experiment": False})
    checks = {c["id"]: c for c in out["checks"]}
    for cid in ("S-C1", "S-C2", "S-C3"):
        assert checks[cid]["kind"] == "statistical_test", cid
        assert checks[cid]["passed"] is True, checks[cid]


# --- Series against the independent references --------------------------------------------

REFERENCE_CASES: list[tuple[Params, Specs, int, int, int]] = [
    (DEFAULT, DEFAULT_SPECS, 40, 2000, 12345),
    (NON_DYADIC, (("monetary", 0.5, 0.7), ("demand", 0.8, 2.0)), 25, 1000, 7),
    (DEFAULT, (("cost_push", 0.9, 0.4), ("fiscal", 0.95, 3.0)), 12, 500, 2**53 - 1),
]


@pytest.mark.parametrize(("p", "specs", "h", "n", "seed"), REFERENCE_CASES)
def test_series_match_the_structural_equations_on_the_stated_draws(
    client: TestClient, p: Params, specs: Specs, h: int, n: int, seed: int
) -> None:
    payload = {
        "parameters": params(p),
        "shocks": shocks_json(specs),
        "horizon": h,
        "n_paths": n,
        "seed": seed,
        "save_experiment": False,
    }
    out = post(client, payload)
    eta = stated_draws(seed, len(specs), h, n)
    ref = reference_paths(p, specs, eta)
    # Both float evaluations are within path_bound of the exact paths: they differ by <= 2x.
    bound = {k: 2 * v for k, v in path_bound(p, specs, eta).items()}
    ref_sd, sd_tol = reference_sd(p, specs, h), sd_bounds(p, specs, h)
    for name in SERIES:
        s, y, b = out["series"][name], ref[name], bound[name]
        for i, path in enumerate(out["sample_paths"][name]):  # D6: the first five paths
            assert np.all(np.abs(np.array(path) - y[:, i]) <= b[:, i]), (name, i)
        for t in range(h):
            row, db = y[t], float(b[t].max())
            scale = float(np.abs(row).max())
            # mean, sd and type-7 quantiles move by at most the largest path change (sd by
            # sqrt(N/(N-1)) of it); their own float evaluation adds <= 32u of the scale (a
            # pairwise or fsum sum over N <= 2000 values, one division, one interpolation).
            slack = 1.01 * db + 32 * U * scale
            assert abs(s["mean"][t] - math.fsum(row.tolist()) / n) <= slack, (name, t)
            assert abs(s["sd"][t] - float(np.std(row, ddof=1))) <= slack, (name, t)
            for field, q in (("q05", 5), ("q25", 25), ("q50", 50), ("q75", 75), ("q95", 95)):
                expected = float(np.quantile(row, q / 100, method="linear"))  # H&F type 7
                assert abs(s[field][t] - expected) <= slack, (name, field, t)
            assert s["q05"][t] <= s["q25"][t] <= s["q50"][t] <= s["q75"][t] <= s["q95"][t]
            # Exact sd: R2 in Fraction within the propagated Sigma_t bound (slice 1).
            assert abs(s["exact_sd"][t] - ref_sd[name][t]) <= sd_tol[name][t], (name, t)
            # Exact Gaussian band: z sd with one rounding (<= u), at twice; symmetric.
            upper = s["exact_upper_90"][t]
            assert abs(upper - Z_95 * s["exact_sd"][t]) <= 2 * U * upper, (name, t)
            assert s["exact_lower_90"][t] == -upper, (name, t)
            # Coverage: between the paths certainly inside and those not certainly outside.
            cov = s["coverage_90"][t]
            if s["exact_sd"][t] == 0.0:
                assert cov is None, (name, t)
                continue
            inside = int(np.count_nonzero(np.abs(row) + b[t] <= upper))
            maybe = int(np.count_nonzero(np.abs(row) - b[t] <= upper))
            # cov = count / N, one correctly rounded division (4u admits a mean of booleans).
            assert inside / n - 4 * U <= cov <= maybe / n + 4 * U, (name, t, cov)


def test_coverage_is_null_where_the_exact_sd_is_zero(client: TestClient) -> None:
    # D6: a monetary shock alone moves neither x nor pi in period 1 (IS uses r_(t-1)).
    out = post(client, {"shocks": shocks_json((("monetary", 0.5, 1.0),)), "save_experiment": False})
    for name in ("output_gap", "inflation_gap", "unemployment_gap"):
        s = out["series"][name]
        assert s["exact_sd"][0] == 0.0, name
        assert s["coverage_90"][0] is None, name
        assert all(c is not None and 0.0 <= c <= 1.0 for c in s["coverage_90"][1:]), name
    assert out["series"]["rate_gap"]["coverage_90"][0] is not None


def test_summary_is_the_final_period_of_the_series(client: TestClient) -> None:
    out = post(client, {"horizon": 30, "n_paths": 1500, "seed": 99, "save_experiment": False})
    summary = out["summary"]
    assert summary["n_paths"] == 1500
    for name in SERIES:
        s, f = out["series"][name], summary[name]
        assert set(f) == {*DRAWN_FIELDS, *EXACT_FIELDS}, name
        assert f["exact_sd"] == s["exact_sd"][-1], name
        assert f["coverage_90_count"] / 1500 == rel_approx(s["coverage_90"][-1], 4 * U)
        # Stored statistics use fsum (D7), the display NumPy reductions (D6): they agree to the
        # reductions' rounding, <= 32u of the spread (the sd bounds |y| where it matters).
        spread = abs(s["q95"][-1]) + abs(s["q05"][-1]) + s["sd"][-1]
        for stored, shown in (("mc_mean", "mean"), ("mc_sd", "sd"), ("mc_q05", "q05")):
            assert abs(f[stored] - s[shown][-1]) <= 32 * U * spread, (name, stored)
        assert abs(f["mc_q50"] - s["q50"][-1]) <= 32 * U * spread, name
        assert abs(f["mc_q95"] - s["q95"][-1]) <= 32 * U * spread, name


# --- Reproducibility (R5) and input hashing ------------------------------------------------


def test_same_seed_is_identical_and_another_seed_differs(client: TestClient) -> None:
    body = {"horizon": 20, "n_paths": 300, "save_experiment": False}
    a = post(client, {**body, "seed": 5})
    b = post(client, {**body, "seed": 5})
    c = post(client, {**body, "seed": 6})
    assert a["series"] == b["series"]
    assert a["summary"] == b["summary"]
    assert a["sample_paths"] == b["sample_paths"]
    assert a["series"]["output_gap"]["mean"] != c["series"]["output_gap"]["mean"]
    assert a["series"]["output_gap"]["exact_sd"] == c["series"]["output_gap"]["exact_sd"]


def test_save_flag_is_not_hashed_and_the_seed_is(client: TestClient) -> None:
    a = post(client, {"horizon": 20, "n_paths": 300})
    b = post(client, {"horizon": 20, "n_paths": 300, "save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = post(client, {"horizon": 20, "n_paths": 300, "seed": 1, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


# --- Stored runs, replay and the registry (plan D7) ----------------------------------------


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, {"horizon": 25, "n_paths": 800, "seed": 31})
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert {"parameters", "shocks", "horizon", "n_paths", "seed"} <= set(record["inputs"])
    assert set(record["inputs"]) <= {"parameters", "shocks", "horizon", "n_paths", "seed"}
    assert record["summary"] == run["summary"]
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"/api/v1/experiments/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["series"] == run["series"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "parameters": params(NON_DYADIC),
        "shocks": shocks_json((("monetary", 0.3, 1.0), ("cost_push", 0.9, 0.25))),
        "horizon": 15,
        "n_paths": 400,
        "seed": 2**53 - 1,
    }
    run = post(client, payload)
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults
    {"shocks": shocks_json((("monetary", 0.5, 0.7), ("demand", 0.8, 2.0))), "horizon": 2},
    {"shocks": shocks_json((("cost_push", 0.9, 10.0),)), "n_paths": 100, "seed": 0},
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


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_one_d7_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    summary = record["summary"]
    for field in flat(summary):
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    assert (rule(rules, "n_paths").relative, rule(rules, "n_paths").absolute) == (0.0, 0.0)
    for name in SERIES:
        sd = summary[name]["exact_sd"]
        assert sd > 0.0, name  # H >= 2: every final-period sd is positive (precondition)
        for field in EXACT_FIELDS:
            r = rule(rules, f"{name}.{field}")
            assert (r.relative, r.absolute) == (0.0, 0.0), (name, field)
        for field in DRAWN_FIELDS:
            r = rule(rules, f"{name}.{field}")
            assert r.relative == 0.0, (name, field)
            # D7's literal 1e-9 times this series' exact sd; one product's rounding allowed.
            assert abs(r.absolute - 1e-9 * sd) <= 2 * U * 1e-9 * sd, (name, field)
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


def _bump(summary: dict[str, Any], name: str, field: str, value: Any) -> dict[str, Any]:
    return {**summary, name: {**summary[name], field: value}}


def test_a_last_bit_change_in_a_drawn_statistic_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, {})
    s = record["summary"]
    sd = s["output_gap"]["exact_sd"]
    changed = _bump(s, "output_gap", "mc_mean", s["output_gap"]["mc_mean"] + 1e-12 * sd)
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "output_gap.mc_mean"


@pytest.mark.parametrize(
    "change",
    [
        lambda s: _bump(
            s,
            "output_gap",
            "mc_mean",
            s["output_gap"]["mc_mean"] + 1e-6 * s["output_gap"]["exact_sd"],
        ),
        lambda s: _bump(
            s, "inflation_gap", "exact_sd", math.nextafter(s["inflation_gap"]["exact_sd"], 9.0)
        ),
        lambda s: _bump(s, "rate_gap", "coverage_90_count", s["rate_gap"]["coverage_90_count"] + 1),
        lambda s: {**s, "n_paths": s["n_paths"] + 1},
        lambda s: {k: v for k, v in s.items() if k != "unemployment_gap"},
        lambda s: {**s, "output_gap": None},
        lambda s: {},
    ],
    ids=[
        "mean_1e-6_sd",
        "exact_sd_one_ulp",
        "count_plus_one",
        "n_paths",
        "missing",
        "null",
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
        ({"parameters": {**params(DEFAULT), "a": 50.0}}, []),  # outside the schema's range
        ({"parameters": {**params(DEFAULT), "phi_pi": 2.0}}, ["unstable", "Lower φ_π"]),
        ({"seed": 2**53}, []),
        ({"shocks": shocks_json((("demand", 0.5, 1.0), ("demand", 0.2, 1.0)))}, []),
        ({"horizon": 200, "n_paths": 5001}, []),
    ],
)
def test_stored_inputs_that_no_longer_validate_or_are_unstable_are_422(
    client: TestClient, inputs_change: dict[str, Any], words: list[str]
) -> None:
    record, _ = rules_for(client, {"horizon": 10, "n_paths": 200})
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
