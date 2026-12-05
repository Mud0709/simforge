"""Seam 3: the three-equation New Keynesian model over HTTP (roadmap 3.3, slice 3; plan D7, D10).

Expected numbers are independent of the code under test:

* **Eigenvalues** from the quadratic formula in ``decimal`` (50 digits) on the exact rationals
  of the float inputs (R2: tr A = T, det A = D).
* **Paths** from the structural equations (IS, PC, rule; plan D1) iterated in ``Fraction``
  with the shock paths written as ``Fraction(size) * Fraction(rho)**n``.
* **phi_x = 0 closed forms** (R3, R4): a permanent demand shift D_p from period s gives
  x_(s+n) = D_p q^n and pi_(s+n) = D_p (1 - q^(n+1)) / (a phi_pi), with q = 1 - kappa a phi_pi;
  the steady state is pi* = D_p / (a phi_pi), r* = D_p / a.
"""

from __future__ import annotations

import fnmatch
import json
import math
from decimal import Decimal, localcontext
from fractions import Fraction
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx

URL = "/api/v1/economy/nk3/simulate"
MODEL_ID = "economy.nk3"
U = 2.0**-53
SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")
DEFAULTS = {"a": 1.0, "kappa": 0.5, "phi_pi": 0.5, "phi_x": 0.5, "beta": 2.0}


def gamma(k: int) -> float:
    return k * U / (1 - k * U)


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def shock(kind: str, size: float, start: int, rho: float) -> dict[str, Any]:
    return {"kind": kind, "profile": {"size": size, "start_period": start, "persistence": rho}}


def decimal_eigenvalues(p: dict[str, float]) -> tuple[float, float]:
    """(lambda_big, lambda_small) of the R2 state matrix, in 50-digit decimal."""
    a, k, fp, fx = (Fraction(p[n]) for n in ("a", "kappa", "phi_pi", "phi_x"))
    t, d = 1 - k * a * fp - a * fx, -a * fx
    with localcontext() as ctx:
        ctx.prec = 50
        td = Decimal(t.numerator) / Decimal(t.denominator)
        dd = Decimal(d.numerator) / Decimal(d.denominator)
        root = (td * td - 4 * dd).sqrt()
        big = (td + root) / 2 if td >= 0 else (td - root) / 2
        small = dd / big if big != 0 else Decimal(0)
        return float(big), float(small)


def structural(
    p: dict[str, float], shocks: list[dict[str, Any]], horizon: int
) -> dict[str, list[Fraction]]:
    """IS x_t = -a r_(t-1) + d_t, PC pi_t = pi_(t-1) + kappa x_t + s_t, rule r_t = phi_pi pi_t +
    phi_x x_t + m_t, Okun u_t = -x_t / beta, from the steady state (all 0), in Fraction."""
    a, k, fp, fx, beta = (Fraction(p[n]) for n in ("a", "kappa", "phi_pi", "phi_x", "beta"))

    def drive(kinds: tuple[str, ...], t: int) -> Fraction:
        total = Fraction(0)
        for s in shocks:
            pr = s["profile"]
            if s["kind"] in kinds and t >= pr["start_period"]:
                n = t - pr["start_period"]
                total += Fraction(pr["size"]) * Fraction(pr["persistence"]) ** n
        return total

    x, pi, r, u = [Fraction(0)], [Fraction(0)], [Fraction(0)], [Fraction(0)]
    for t in range(1, horizon + 1):
        x.append(-a * r[-1] + drive(("demand", "fiscal"), t))
        pi.append(pi[-1] + k * x[-1] + drive(("cost_push",), t))
        r.append(fp * pi[-1] + fx * x[-1] + drive(("monetary",), t))
        u.append(-x[-1] / beta)
    return dict(zip(SERIES, (x, pi, r, u), strict=True))


def test_default_run_is_complete_labelled_and_matches_the_references(client: TestClient) -> None:
    r = client.post(URL, json={})
    assert r.status_code == 200, r.text
    body = strict(r.text)
    assert body["model"] == {**body["model"], "id": MODEL_ID, "version": "1.0.0"}
    h = body["horizon"]
    assert h == 40
    assert body["periods"] == list(range(h + 1))
    for key in SERIES:
        assert len(body[key]) == h + 1, key
        assert body["units"][key], key
    assert [e["id"] for e in body["equations"]] == [f"E{i}" for i in range(1, 9)]
    assert "Illustrative" in body["illustrative_note"]
    assert body["method_note"]
    assert body["assumptions"]
    assert [c["id"] for c in body["checks"]] == [
        "identical_before_first_effect",
        "is_residual",
        "pc_residual",
        "steady_state",
    ]
    assert all(c["passed"] is not False for c in body["checks"])

    s = body["summary"]
    big, small = decimal_eigenvalues(DEFAULTS)
    # T = 1/4, sqrt(T^2 + 4 a phi_x) ~ 1.44: plan "Tolerances" allows 2 gamma_10 (|T| + root) +
    # 2 delta_T ~ 4.2e-15; 1e-14 absolute is that bound with margin.
    assert s["eigenvalues"][0] == pytest.approx(big, rel=0, abs=1e-14)
    assert s["eigenvalues"][1] == pytest.approx(small, rel=0, abs=1e-14)
    assert s["eigenvalues"][0] == rel_approx(0.8430703308172536, rel=1e-12)  # D3: ~0.843
    assert s["spectral_radius"] == s["eigenvalues"][0]
    # 2 (1 - 1/2) - 1/4: every product and difference of these dyadic inputs is exact.
    assert s["stability_margin"] == 0.75
    assert s["alternating_mode"] is True  # phi_x > 0: a negative eigenvalue
    # One temporary demand shock: the steady state is the old one, 0 exactly (labelled).
    assert s["steady_state_inflation_gap"] == 0.0
    assert s["steady_state_rate_gap"] == 0.0

    ref = structural(DEFAULTS, [shock("demand", 1.0, 5, 0.8)], h)
    for key in SERIES:
        assert body[key][:5] == [0.0] * 5, key  # before the first effect: exact zeros
        assert s[f"final_{key}"] == body[key][-1], key
        # Twice the plan's first-order bounds E_H at n = 35 (model.path_bounds, checked in
        # slice 2; E^r and E^u as in the replay rules) are at most 2.6e-13 relative here; 1e-12
        # leaves the second-order margin.
        assert body[key][-1] == rel_approx(float(ref[key][-1]), rel=1e-12), key


def test_phi_x_zero_permanent_demand_matches_the_closed_forms(client: TestClient) -> None:
    params = {**DEFAULTS, "phi_x": 0.0}
    payload = {"parameters": params, "shocks": [shock("demand", 2.0, 5, 1.0)], "horizon": 40}
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    body = strict(r.text)
    q = 1 - Fraction(0.5) * Fraction(0.5)  # 3/4
    for t in range(5, 41):
        n = t - 5
        # gamma_(n+7) <= gamma_42 per step through the q-kernel (sum q^j <= 4): about 2e-14,
        # doubled 4e-14 relative; 1e-13 is the margin.
        assert body["output_gap"][t] == rel_approx(float(2 * q**n), rel=1e-13), t
        expected_pi = 2 * (1 - q ** (n + 1)) / Fraction(0.5)
        assert body["inflation_gap"][t] == rel_approx(float(expected_pi), rel=1e-13), t
    s = body["summary"]
    assert s["steady_state_inflation_gap"] == 4.0  # 2 / (1 * 0.5): exact
    assert s["steady_state_rate_gap"] == 2.0
    assert s["eigenvalues"] == [0.75, 0.0]  # 0 and q (R2); -0.0 == 0.0
    assert s["alternating_mode"] is False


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
    for key in SERIES:
        assert outputs["response"][key] == run[key], key


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = client.post(URL, json={"horizon": 30}).json()
    b = client.post(URL, json={"horizon": 30, "save_experiment": False}).json()
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["output_gap"] == b["output_gap"]  # deterministic: bit-identical floats
    assert client.get(f"/api/v1/experiments/{b['metadata']['run_id']}").status_code == 404
    c = client.post(URL, json={"horizon": 31, "save_experiment": False}).json()
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "parameters": {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.25, "beta": 3.0},
        "shocks": [shock("cost_push", 3.0, 2, 0.5), shock("monetary", -1.0, 6, 1.0)],
        "horizon": 25,
    }
    run = client.post(URL, json=payload).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES = [
    {},  # defaults: a temporary demand shock
    {"shocks": []},  # no shock: every series 0, compared exactly
    {  # permanent demand and monetary: a nonzero steady state (R4)
        "shocks": [shock("demand", 2.0, 3, 1.0), shock("monetary", 1.0, 6, 1.0)]
    },
    {  # cancelling pair (plan "Tolerances": components, never their sum)
        "shocks": [shock("demand", 5.0, 1, 0.5), shock("demand", -5.0, 1, 0.5000001)]
    },
    {  # every kind, long horizon
        "parameters": {"a": 0.5, "kappa": 0.2, "phi_pi": 1.5, "phi_x": 0.3, "beta": 2.5},
        "shocks": [
            shock("demand", 1.0, 1, 1.0),
            shock("fiscal", -2.0, 2, 0.8),
            shock("monetary", 3.0, 3, 1.0),
            shock("cost_push", -1.0, 4, 0.9),
        ],
        "horizon": 400,
    },
    {  # the underflow case of the plan's slice-1 grid (q = 0.01)
        "parameters": {"a": 1.0, "kappa": 0.99, "phi_pi": 1.0, "phi_x": 0.0},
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
    fields = list(flat(record["summary"]))
    fields += [f"eigenvalues.{i}" for i in range(2)]  # the list, element by element
    for field in fields:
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


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = client.post(URL, json=payload).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record["summary"], entry.tolerances(record["inputs"], record["summary"])


def test_replay_tolerances_follow_the_plans_bounds(client: TestClient) -> None:
    # Plan D10: eigenvalues and radius 2 gamma_10 (|T| + sqrt(T^2 + 4 a phi_x)) + 2 delta_T
    # absolute; margin and steady states 2 gamma_k sum |terms|; alternating_mode exact;
    # finals twice their path bounds.
    a, k, fp, fx = 0.5, 0.2, 1.5, 0.3
    payload = {
        "parameters": {"a": a, "kappa": k, "phi_pi": fp, "phi_x": fx},
        "shocks": [
            shock("demand", 2.0, 3, 1.0),
            shock("fiscal", -1.0, 4, 1.0),
            shock("monetary", 1.0, 6, 1.0),
        ],
    }
    s, rules = rules_for(client, payload)
    t = 1 - k * a * fp - a * fx
    delta_t = gamma(3) * (1 + k * a * fp + a * fx)
    eig = 2 * gamma(10) * (abs(t) + math.sqrt(t * t + 4 * a * fx)) + 2 * delta_t
    for field in ("eigenvalues.0", "eigenvalues.1", "spectral_radius"):
        rule = next(rules[p] for p in rules if fnmatch.fnmatchcase(field, p))
        assert rule.relative == 0.0
        assert rule.absolute == rel_approx(eig, rel=1e-6), field
    # margin 2 (1 - a phi_x) - kappa a phi_pi: 3 roundings on |2| + |2 a phi_x| + |kappa a phi_pi|.
    margin_terms = 2 + 2 * a * fx + k * a * fp
    assert allowed(rules["stability_margin"], 0.0) == rel_approx(
        2 * gamma(3) * margin_terms, rel=1e-6
    )
    # r* = D_p / a: up to 3 additions and one division; pi* = (r* - M_p) / phi_pi: 2 more.
    d_terms, m_terms = (2.0 + 1.0) / a, 1.0
    assert allowed(rules["steady_state_rate_gap"], 0.0) == rel_approx(
        2 * gamma(4) * d_terms, rel=1e-6
    )
    assert allowed(rules["steady_state_inflation_gap"], 0.0) == rel_approx(
        2 * gamma(6) * (d_terms + m_terms) / fp, rel=1e-6
    )
    assert (rules["alternating_mode"].relative, rules["alternating_mode"].absolute) == (0.0, 0.0)
    # Twice E_H: a small multiple of u |value| (not 0, not loose).
    for key in SERIES:
        field = f"final_{key}"
        assert 0 < allowed(rules[field], s[field]) < 1e-11 * abs(s[field]), field


def test_a_run_without_shocks_compares_every_zero_exactly(client: TestClient) -> None:
    s, rules = rules_for(client, {"shocks": []})
    zero = ["steady_state_inflation_gap", "steady_state_rate_gap"]
    for field in zero + [f"final_{key}" for key in SERIES]:
        assert s[field] == 0.0, field
        assert (rules[field].relative, rules[field].absolute) == (0.0, 0.0), field


def test_a_one_ulp_change_in_an_eigenvalue_is_within_tolerance_not_identical(
    client: TestClient,
) -> None:
    # The eigenvalue list is compared element by element under its rule, not as one value.
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    big, small = record["summary"]["eigenvalues"]
    near = {**record["summary"], "eigenvalues": [math.nextafter(big, 2.0), small]}
    run_id = store_variant(client, record, summary=near, output_digest="0" * 64)
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "within_tolerance"
    far = {**record["summary"], "eigenvalues": [big + 1e-9, small]}
    run_id = store_variant(client, record, summary=far, output_digest="0" * 64)
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "differs"


@pytest.mark.parametrize(
    "summary_change",
    [
        lambda s: {k: v for k, v in s.items() if k != "final_output_gap"},  # a field missing
        lambda s: {**s, "steady_state_rate_gap": None},  # a null where a number belongs
        lambda s: {**s, "eigenvalues": [0.5]},  # a list of the wrong length
        lambda s: {},  # no summary at all
    ],
)
def test_a_bad_stored_summary_is_a_verdict_never_a_500(
    client: TestClient, summary_change: Any
) -> None:
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    run_id = store_variant(
        client, record, summary=summary_change(record["summary"]), output_digest="0" * 64
    )
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "differs"


@pytest.mark.parametrize(
    ("parameters", "words"),
    [
        ({**DEFAULTS, "a": 50.0}, []),  # outside the schema's range
        ({**DEFAULTS, "phi_pi": 2.0}, ["unstable", "Lower φ_π"]),  # D4: at the boundary
    ],
)
def test_stored_inputs_that_no_longer_validate_or_are_unstable_are_422(
    client: TestClient, parameters: dict[str, float], words: list[str]
) -> None:
    run = client.post(URL, json={}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    run_id = store_variant(client, record, inputs={**record["inputs"], "parameters": parameters})
    for path in ("replay", "outputs"):
        r = client.post(f"/api/v1/experiments/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)
        assert all(w in r.text for w in words), (path, r.text)


def test_headline_names_both_eigenvalues_and_the_steady_inflation_gap(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = client.post(URL, json={}).json()
    # (1/4 +- sqrt(33/16)) / 2 = 0.84307..., -0.59307... to 4 significant figures.
    assert entry.headline(run["summary"]) == "λ 0.8431, -0.5931; π̃* 0"
    permanent = client.post(URL, json={"shocks": [shock("demand", 2.0, 5, 1.0)]}).json()
    assert entry.headline(permanent["summary"]).endswith("π̃* 4")  # 2 / (1 * 0.5)


def test_info_endpoint(client: TestClient) -> None:
    info = client.get("/api/v1/economy/nk3/info").json()
    assert info["id"] == MODEL_ID
    assert info["version"] == "1.0.0"
