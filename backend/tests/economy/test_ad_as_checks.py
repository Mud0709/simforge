"""AD-AS, short and long run: model content, summary and per-run checks (roadmap 3.2, slice 2).

Evidence kinds, kept separate:

* **Exact references** - paths, summary values and check values are compared with the
  per-period exact structural solve and the closed forms R3-R5 of the plan, in
  ``fractions.Fraction`` of the float inputs (helpers of ``tests/economy/test_ad_as.py``),
  never with the code under test.
* **Rounding bounds** - the plan's "Tolerances" (first-order E^x_t, E^p_t from slice 1's
  ``path_bounds``; B^AD_t and B^S_t rebuilt here from the plan's formulas) decide what a check
  must accept and what it must reject, each period against its own bound.
* **Planted faults** - each check is fed hand-made perturbations (1 ulp, or a stated multiple
  of the plan's bound) to prove it can fail, and correct runs to prove it does not fail falsely.

Interface the builder must implement (choices where the plan leaves names open):

* ``simforge.economy.ad_as.schemas`` (see ``test_ad_as_schemas.py``): ``AdAsParameters``
  (``eta``, ``kappa``), ``AdAsShock`` (``kind``, ``profile: ShockProfile``), ``AdAsRequest``
  (``parameters``, ``shocks``, ``horizon``, ``save_experiment``) and ``AdAsSummary`` with
  float fields ``convergence_factor``, ``adjustment_half_life``, ``long_run_price_change``,
  ``impact_output_gap``, ``impact_price_change``, ``final_output_gap``,
  ``final_price_change``; the ``Field`` descriptions of ``convergence_factor`` and
  ``adjustment_half_life`` say they are properties of the adjustment **mechanism**, not of
  this run's **response** (D6). With no shock, every summary value except phi and the
  half-life is 0.0.
* ``simforge.economy.ad_as.model``:
  - ``MODEL_INFO`` (``economy.ad_as``, ``1.0.0``), ``UNITS`` (keys at least ``eta``,
    ``kappa``, ``shock_size``, ``persistence``, ``start_period``, ``horizon``,
    ``output_gap``, ``price``, ``inflation``; the last three in "log points"),
    ``ASSUMPTIONS`` (one id containing ``"expectation"``, one containing ``"timing"``, and a
    statement saying the link to levels is an approximation, D2), ``EQUATIONS``
    (``list[Equation]``, ids ``E1``..``E7``; E3's meaning calls it an assumption),
    ``METHOD_NOTE`` (contains "up to rounding");
  - thresholds ``AD_RESIDUAL_THRESHOLD`` (C2) and ``SRAS_RESIDUAL_THRESHOLD`` (C3), both 2.0,
    each preceded by a comment deriving it;
  - ``run(request) -> AdAsComputation`` with at least float arrays over periods 0..H
    ``output_gap`` (x_t), ``price`` (p_t), ``inflation`` (pi_t = fl(p_t - p_(t-1)),
    pi_0 = 0), ``ad_position`` (p*_t = m_t + d_t / eta), ``sras_position``
    (p_(t-1) + s_t, period 0: 0), and ``summary`` (``AdAsSummary``) and ``checks``;
  - ``per_run_checks(request, output_gap, price, inflation) -> list[ValidationCheck]``,
    computed only from its arguments (so tests can tamper), ids:
    C1 ``identical_before_first_effect``: number of entries of x, p, pi not exactly 0 for
    t < s_min (kind ``exact_identity``, threshold 0);
    C2 ``ad_residual``: max over t >= s_min of |r^AD_t| / B^AD_t, r^AD_t = x_t -
    fl(d_t + eta (m_t - p_t)), B^AD_t the plan's first-order bound (with its underflow term),
    threshold 2; a nonzero residual at t < s_min (where B_t = 0) fails it;
    C3 ``sras_residual``: the same for r^S_t = p_t - p_(t-1) - kappa x_t - s_t and B^S_t;
    C4 ``distance_to_long_run``: value max(|x_H|, |p_H - Dp*|) in log points, threshold and
    ``passed`` None, kind ``informational``; its note names lambda = max(phi, the largest
    rho < 1 among the shocks), and says "all shocks temporary" when no shock is permanent.
"""

from __future__ import annotations

import inspect
import math
import re
from collections.abc import Sequence
from decimal import Decimal, localcontext
from fractions import Fraction
from typing import Any

import numpy as np
import pytest

from simforge.core.schemas import ValidationCheck
from simforge.economy import equations
from simforge.economy.ad_as import model
from simforge.economy.ad_as.schemas import AdAsRequest, AdAsSummary
from tests.approx import rel_approx
from tests.economy.test_ad_as import (
    CASES,
    DEFAULT,
    FAST,
    MU,
    PARAMS,
    S_CANCEL,
    S_COST,
    S_COST_ONE,
    S_FISCAL,
    S_LR,
    S_MIX4,
    S_NEAR_PERM,
    S_PERM_D,
    S_PERM_M,
    UNDERFLOW,
    C,
    D,
    F,
    M,
    Params,
    Shocks,
    earliest_start,
    exact_drivers,
    exact_path,
    exact_phi,
    exact_shocks,
    exact_solution,
    gamma,
    path_bounds,
    r4_exact,
    v_max,
)
from tests.economy.test_ad_as_schemas import names_number

CHECK_IDS = {
    "identical_before_first_effect",
    "ad_residual",
    "sras_residual",
    "distance_to_long_run",
}
PATHS = ("output_gap", "price", "inflation")
THRESHOLDS = {"ad_residual": "AD_RESIDUAL_THRESHOLD", "sras_residual": "SRAS_RESIDUAL_THRESHOLD"}
TINY = 2.0**-1022  # smallest normal float64


def make_request(p: Params = DEFAULT, shocks: Shocks = S_PERM_M, horizon: int = 40) -> AdAsRequest:
    eta, kappa = p
    return AdAsRequest.model_validate(
        {
            "parameters": {"eta": eta, "kappa": kappa},
            "shocks": [
                {"kind": k, "profile": {"size": a, "start_period": s, "persistence": r}}
                for k, a, s, r in shocks
            ],
            "horizon": horizon,
        }
    )


def by_id(checks: Sequence[ValidationCheck]) -> dict[str, ValidationCheck]:
    return {c.id: c for c in checks}


def checks_with(request: AdAsRequest, **override: Any) -> dict[str, ValidationCheck]:
    """Re-run the per-run checks on a computed run, with some arguments replaced."""
    c = model.run(request)
    args = {name: getattr(c, name) for name in PATHS}
    args.update(override)
    return by_id(model.per_run_checks(request, **args))


def bumped(values: Any, t: int, delta: float | None = None) -> np.ndarray:
    """A copy with entry t moved by ``delta``, or by 1 ulp upwards if ``delta`` is None."""
    out = np.array(values, dtype=np.float64, copy=True)
    out[t] = np.nextafter(out[t], np.inf) if delta is None else out[t] + delta
    return out


# --- The plan's C2 and C3 bounds, rebuilt independently (plan, "Tolerances") ----------------


def plan_bounds(
    p: Params, shocks: Shocks, horizon: int, x: np.ndarray, pr: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """First-order B^AD_t and B^S_t of the plan, 0 for t < s_min:

    B^AD_t = E^x_t + eta E^p_t + gamma_(n+3) (K^d_t + eta K^m_t) + gamma_4 sigma_t + 4 v mu,
    sigma_t = |d_t| + eta |m_t| + eta |p_t| + |x_t|;
    B^S_t = E^p_t + E^p_(t-1) + kappa E^x_t + gamma_n K^s_t
            + gamma_4 (|p_t| + |p_(t-1)| + kappa |x_t| + |s_t|) + 5 v mu,
    n = t - s_min, v = max(1, eta, kappa, eta kappa). The mu terms (operations of each
    residual, absolute underflow error) are not load-bearing in the planted tests below,
    which plant in periods whose values are far above the subnormal range.
    """
    eta, kappa = p
    e_x, e_p = path_bounds(p, shocks, horizon)
    sh = exact_shocks(shocks)
    d, m, s = exact_drivers(sh, horizon)

    def k_of(kinds: tuple[str, ...]) -> list[float]:
        rows = [exact_path(x_, horizon) for x_ in sh if x_[0] in kinds]
        return [float(sum((abs(r[t]) for r in rows), Fraction())) for t in range(horizon + 1)]

    k_d, k_m, k_s = k_of((D, F)), k_of((M,)), k_of((C,))
    vm = v_max(p)
    b_ad, b_s = np.zeros(horizon + 1), np.zeros(horizon + 1)
    for t in range(earliest_start(shocks), horizon + 1):
        n = t - earliest_start(shocks)
        sigma = abs(float(d[t])) + eta * abs(float(m[t])) + eta * abs(pr[t]) + abs(x[t])
        b_ad[t] = (
            e_x[t]
            + eta * e_p[t]
            + gamma(n + 3) * (k_d[t] + eta * k_m[t])
            + gamma(4) * sigma
            + 4 * vm * MU
        )
        sigma_s = abs(pr[t]) + abs(pr[t - 1]) + kappa * abs(x[t]) + abs(float(s[t]))
        b_s[t] = (
            e_p[t]
            + e_p[t - 1]
            + kappa * e_x[t]
            + gamma(n) * k_s[t]
            + gamma(4) * sigma_s
            + 5 * vm * MU
        )
    return b_ad, b_s


def exact_residuals(
    p: Params, shocks: Shocks, horizon: int, x: np.ndarray, pr: np.ndarray, t: int
) -> tuple[Fraction, Fraction, float, float]:
    """r^AD_t, r^S_t of the float paths in exact arithmetic (exact d, m, s), and the two
    sigmas whose gamma_4 multiples bound the code's own evaluation of the residuals."""
    eta, kappa = (Fraction(v) for v in p)
    d, m, s = exact_drivers(exact_shocks(shocks), horizon)
    xt, pt, pt1 = Fraction(x[t]), Fraction(pr[t]), Fraction(pr[t - 1])
    r_ad = xt - (d[t] + eta * (m[t] - pt))
    r_s = pt - pt1 - kappa * xt - s[t]
    sigma = float(abs(d[t]) + eta * abs(m[t]) + eta * abs(pt) + abs(xt))
    sigma_s = float(abs(pt) + abs(pt1) + kappa * abs(xt) + abs(s[t]))
    return r_ad, r_s, sigma, sigma_s


# --- Model content (plan D6, D8; check 4) ---------------------------------------------------


def test_model_info() -> None:
    assert (model.MODEL_INFO.id, model.MODEL_INFO.version) == ("economy.ad_as", "1.0.0")


def test_equations_e1_to_e7_are_present_each_with_a_one_line_meaning() -> None:
    assert [e.id for e in model.EQUATIONS] == [f"E{i}" for i in range(1, 8)]
    for e in model.EQUATIONS:
        assert isinstance(e, equations.Equation)
        assert e.text.strip()
        assert e.meaning.strip()
        assert "\n" not in e.meaning
    text = {e.id: e.text for e in model.EQUATIONS}
    # Unicode symbols as a person writes them (D8): AD carries eta, SRAS kappa, E5 phi.
    assert "η" in text["E1"]
    assert "κ" in text["E2"]
    assert "φ" in text["E5"]


def test_expectations_and_timing_are_labelled_assumptions() -> None:
    # D8 and Before deciding 1a: p^e_t = p_(t-1) and the within-period timing are assumptions,
    # stated as such, not results.
    ids = [a.id for a in model.ASSUMPTIONS]
    assert any("expectation" in i for i in ids), ids
    assert any("timing" in i for i in ids), ids
    e3 = next(e for e in model.EQUATIONS if e.id == "E3")
    assert "assum" in e3.meaning.lower(), e3.meaning


def test_the_link_to_levels_is_labelled_an_approximation() -> None:
    # D2: the model is linear in log points; reading it as levels is a log-linearisation.
    assert any("approximat" in a.statement.lower() for a in model.ASSUMPTIONS)


def test_notes_are_stated() -> None:
    assert equations.ILLUSTRATIVE_NOTE.strip()
    assert "up to rounding" in model.METHOD_NOTE


def test_every_input_and_path_has_a_unit() -> None:
    for name in ("eta", "kappa", "shock_size", "persistence", "start_period", "horizon"):
        assert name in model.UNITS, name
    for name in PATHS:
        assert "log point" in model.UNITS[name], (name, model.UNITS.get(name))


def _user_facing_texts() -> list[str]:
    texts = [model.METHOD_NOTE, *model.UNITS.values()]
    texts += [a.statement for a in model.ASSUMPTIONS]
    texts += [t for e in model.EQUATIONS for t in (e.text, e.meaning)]
    texts += [f.description or "" for f in AdAsSummary.model_fields.values()]
    for p, shocks in ((DEFAULT, S_PERM_M), (DEFAULT, S_FISCAL), (FAST, S_MIX4), (DEFAULT, ())):
        for c in model.run(make_request(p, shocks, 40)).checks:
            if c.kind != "exact_identity":  # C1 is an exact identity: "exactly" is true there
                texts += [c.label, c.note]
    return texts


def test_no_user_facing_text_calls_a_float_result_exact() -> None:
    # Slice 2 check 4 (the grep for "exactly"): floats are "up to rounding", never exact.
    # The manual reading of `grep -n exactly backend/src/simforge/economy/ad_as/` stays with
    # the reviewer; this test covers every string the model reports.
    offenders = [t for t in _user_facing_texts() if "exactly" in t.lower()]
    assert not offenders, offenders


def test_the_default_run_reports_the_four_checks_and_passes() -> None:
    checks = model.run(AdAsRequest()).checks
    assert {c.id for c in checks} == CHECK_IDS
    kinds = {c.id: c.kind for c in checks}
    assert kinds["identical_before_first_effect"] == "exact_identity"
    assert kinds["ad_residual"] == kinds["sras_residual"] == "numerical_diagnostic"
    assert kinds["distance_to_long_run"] == "informational"
    assert all(c.passed is not False for c in checks), [c for c in checks if c.passed is False]


# --- Paths, diagram data (plan D6) ----------------------------------------------------------

PATH_CASES = [
    (DEFAULT, S_PERM_M, 40),
    (DEFAULT, S_MIX4, 400),
    (FAST, S_CANCEL, 40),
    ((0.1, 0.01), S_NEAR_PERM, 400),
    UNDERFLOW[3],
]


@pytest.mark.parametrize(("p", "shocks", "horizon"), PATH_CASES)
def test_paths_match_the_exact_structural_solve(p: Params, shocks: Shocks, horizon: int) -> None:
    # Twice the slice-1 first-order bounds E^x_t, E^p_t, each period against its own.
    c = model.run(make_request(p, shocks, horizon))
    x_ref, p_ref = exact_solution(p, shocks, horizon)
    e_x, e_p = path_bounds(p, shocks, horizon)
    assert len(c.output_gap) == len(c.price) == len(c.inflation) == horizon + 1
    for t in range(horizon + 1):
        assert abs(Fraction(float(c.output_gap[t])) - x_ref[t]) <= 2 * Fraction(e_x[t]), t
        assert abs(Fraction(float(c.price[t])) - p_ref[t]) <= 2 * Fraction(e_p[t]), t


@pytest.mark.parametrize(("p", "shocks", "horizon"), PATH_CASES)
def test_inflation_is_one_subtraction_of_the_price_path(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # D6: pi_t = fl(p_t - p_(t-1)), one rounding; pi_0 = 0 (no period -1 change).
    c = model.run(make_request(p, shocks, horizon))
    pr = np.asarray(c.price, dtype=np.float64)
    assert float(c.inflation[0]) == 0.0
    assert np.array_equal(np.asarray(c.inflation)[1:], pr[1:] - pr[:-1])


def test_ad_position_is_m_plus_d_over_eta() -> None:
    # D6: p*_t = m_t + d_t / eta. A permanent +5 monetary shift at 5: 0 before, 5 from t = 5
    # (5 + 0 / eta is exact). A permanent +3 demand shift at 2 with eta = 2.5: 3 / 2.5 = 1.2 in
    # one division, rel u; tested at 2 gamma_2.
    c = model.run(make_request(DEFAULT, S_PERM_M, 20))
    assert list(c.ad_position) == [0.0] * 5 + [5.0] * 16
    c = model.run(make_request((2.5, 0.3), S_PERM_D, 20))
    assert list(c.ad_position[:2]) == [0.0, 0.0]
    for t in range(2, 21):
        assert abs(Fraction(float(c.ad_position[t])) - Fraction(3) / Fraction(2.5)) <= Fraction(
            2 * gamma(2) * 1.2
        )


def test_sras_position_is_last_price_plus_s() -> None:
    # D6: p_(t-1) + s_t. A one-off cost-push of 5 at period 1: 0 + 5 = 5 at t = 1, and
    # p_(t-1) + 0 (exact) afterwards; period 0 is the start, 0.
    c = model.run(make_request(FAST, S_COST_ONE, 20))
    sras = np.asarray(c.sras_position, dtype=np.float64)
    assert sras[0] == 0.0
    assert sras[1] == 5.0
    assert np.array_equal(sras[2:], np.asarray(c.price, dtype=np.float64)[1:-1])


# --- Summary (plan D6, D9) ------------------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_convergence_factor_and_half_life_against_independent_references(p: Params) -> None:
    s = model.run(make_request(p)).summary
    # phi_hat = fl(1 / fl(1 + fl(eta kappa))): relative gamma_3, tested at twice.
    assert abs(Fraction(s.convergence_factor) / exact_phi(p) - 1) <= Fraction(2 * gamma(3))
    # ln 2 / ln(1 + eta kappa) at 50 digits; the plan fixes 1e-13 relative (R8).
    with localcontext() as ctx:
        ctx.prec = 50
        eta, kappa = (Decimal(v) for v in p)
        ref = Decimal(2).ln() / (1 + eta * kappa).ln()
        assert abs(Decimal(s.adjustment_half_life) / ref - 1) <= Decimal("1e-13")


@pytest.mark.parametrize("name", ["convergence_factor", "adjustment_half_life"])
def test_mechanism_properties_are_labelled_as_such(name: str) -> None:
    # D6: properties of the adjustment mechanism, not of this run's response (which decays at
    # the slower of phi and the shocks' rho).
    description = (AdAsSummary.model_fields[name].description or "").lower()
    assert "mechanism" in description, description
    assert "response" in description, description


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("shocks", [S_FISCAL, S_COST, S_COST_ONE, S_NEAR_PERM, S_CANCEL])
def test_long_run_price_change_is_zero_when_every_shock_is_temporary(
    p: Params, shocks: Shocks
) -> None:
    # R5: any rho < 1 shock leaves p -> 0, so Dp* = 0, compared exactly (D9), and labelled.
    c = model.run(make_request(p, shocks, 40))
    assert c.summary.long_run_price_change == 0.0
    note = by_id(c.checks)["distance_to_long_run"].note.lower()
    assert "all shocks temporary" in note, note


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize(
    ("shocks", "terms"),
    [
        (S_PERM_M, ((M, 5.0),)),
        (S_PERM_D, ((D, 3.0),)),
        (S_MIX4, ((M, 5.0),)),
        (S_LR, ((D, 3.0), (F, -4.0), (M, 5.0))),
    ],
)
def test_long_run_price_change_closed_form(
    p: Params, shocks: Shocks, terms: tuple[tuple[str, float], ...]
) -> None:
    # R5: Dp* = sum of Dm and Dd / eta over permanent shocks; D9: absolute 2 gamma_4 sum |terms|.
    eta = Fraction(p[0])
    exact = [Fraction(a) if k == M else Fraction(a) / eta for k, a in terms]
    got = Fraction(model.run(make_request(p, shocks, 40)).summary.long_run_price_change)
    assert float(abs(got - sum(exact))) <= 2 * gamma(4) * float(sum(abs(v) for v in exact))


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize(
    "shocks",
    [
        S_MIX4,
        # The first-listed shock is not the earliest: the impact is the cost-push shock's (D6).
        ((C, 2.0, 6, 0.5), (D, 3.0, 2, 1.0)),
        ((F, -100.0, 3, 0.9),),
    ],
)
def test_impact_is_the_first_listed_shock_alone_by_r4(p: Params, shocks: Shocks) -> None:
    # D9: 2 gamma_6 relative (phi_hat's gamma_3, the coefficient's 1-2 roundings, one product).
    s = model.run(make_request(p, shocks, 40)).summary
    kind, size = shocks[0][0], shocks[0][1]
    rx, rp = r4_exact(p, kind, Fraction(size))
    assert abs(Fraction(s.impact_output_gap) / rx - 1) <= Fraction(2 * gamma(6))
    assert abs(Fraction(s.impact_price_change) / rp - 1) <= Fraction(2 * gamma(6))


@pytest.mark.parametrize(("p", "shocks", "horizon"), PATH_CASES)
def test_final_values_are_x_h_and_p_h(p: Params, shocks: Shocks, horizon: int) -> None:
    # Twice E^x_H and E^p_H against the exact solve (never against Dp*, R5).
    s = model.run(make_request(p, shocks, horizon)).summary
    x_ref, p_ref = exact_solution(p, shocks, horizon)
    e_x, e_p = path_bounds(p, shocks, horizon)
    assert abs(Fraction(s.final_output_gap) - x_ref[horizon]) <= 2 * Fraction(e_x[horizon])
    assert abs(Fraction(s.final_price_change) - p_ref[horizon]) <= 2 * Fraction(e_p[horizon])


def test_a_run_without_shocks_is_the_baseline() -> None:
    # No shock: x = p = pi = 0 exactly (exact zeros, no arithmetic on nonzero values), every
    # summary value except phi and the half-life 0, and every check passes (C2, C3: all
    # residuals 0 where all bounds are 0).
    c = model.run(make_request(DEFAULT, (), 40))
    for name in PATHS:
        assert not np.any(np.asarray(getattr(c, name))), name
    s = c.summary
    assert (
        s.long_run_price_change,
        s.impact_output_gap,
        s.impact_price_change,
        s.final_output_gap,
        s.final_price_change,
    ) == (0.0, 0.0, 0.0, 0.0, 0.0)
    checks = by_id(c.checks)
    assert all(checks[i].passed is True for i in CHECK_IDS - {"distance_to_long_run"}), checks
    assert checks["distance_to_long_run"].value == 0.0


# --- C1 identical_before_first_effect (plan D7; check 1) ------------------------------------


def test_c1_is_zero_on_the_default_run() -> None:
    check = by_id(model.run(AdAsRequest()).checks)["identical_before_first_effect"]
    assert (check.value, check.threshold, check.passed) == (0.0, 0.0, True)


@pytest.mark.parametrize("t", [0, 1, 4])
@pytest.mark.parametrize("field", PATHS)
def test_c1_counts_a_one_ulp_change_before_the_first_effect(field: str, t: int) -> None:
    # The default shock starts at s = 5: x, p, pi must be exactly 0 on t = 0..4. One ulp up
    # from 0 is the smallest subnormal, 5e-324.
    request = make_request(DEFAULT, S_PERM_M, 40)
    c = model.run(request)
    check = checks_with(request, **{field: bumped(getattr(c, field), t)})
    assert check["identical_before_first_effect"].value == 1.0
    assert check["identical_before_first_effect"].passed is False


def test_c1_counts_every_mismatch() -> None:
    request = make_request(DEFAULT, S_PERM_M, 40)
    c = model.run(request)
    check = checks_with(
        request,
        output_gap=bumped(c.output_gap, 2),
        price=bumped(c.price, 3),
        inflation=bumped(c.inflation, 0),
    )
    assert check["identical_before_first_effect"].value == 3.0


@pytest.mark.parametrize("field", PATHS)
def test_c1_ignores_the_first_effect_period(field: str) -> None:
    # Periods t >= s_min move with the shock: they are C2 and C3's business, not C1's.
    request = make_request(DEFAULT, S_PERM_M, 40)
    c = model.run(request)
    check = checks_with(request, **{field: bumped(getattr(c, field), 5)})
    assert check["identical_before_first_effect"].passed is True


def test_c1_uses_the_earliest_start_of_all_shocks() -> None:
    # S_MIX4 lists starts 1, 4, 2, 6: s_min = 1, so only period 0 is compared.
    request = make_request(DEFAULT, S_MIX4, 40)
    c = model.run(request)
    assert (
        checks_with(request, price=bumped(c.price, 0))["identical_before_first_effect"].value == 1.0
    )
    assert (
        checks_with(request, price=bumped(c.price, 1))["identical_before_first_effect"].passed
        is True
    )


# --- C2 and C3 thresholds (check 2) ---------------------------------------------------------


@pytest.mark.parametrize(("check_id", "name"), THRESHOLDS.items())
def test_threshold_is_a_named_constant_with_its_derivation_in_a_comment(
    check_id: str, name: str
) -> None:
    # D7: value = max |r_t| / B_t with B_t first order; "twice" is the threshold.
    value = getattr(model, name)
    assert value == 2.0
    assert by_id(model.run(AdAsRequest()).checks)[check_id].threshold == value
    lines = inspect.getsource(model).splitlines()
    (row,) = [i for i, line in enumerate(lines) if re.match(rf"{name}\s*(:[^=]*)?=", line)]
    assert row > 0
    assert lines[row - 1].lstrip().startswith("#"), f"{name} needs a derivation"


def test_worst_value_on_the_slice_1_grid_is_below_two() -> None:
    # Slice 2 check 2: every case of the slice-1 grid (including the underflow cases) passes
    # C1-C3, and the worst C2 and C3 values are below their threshold 2.
    worst = dict.fromkeys(THRESHOLDS, 0.0)
    failed = []
    for p, shocks, horizon in CASES:
        checks = by_id(model.run(make_request(p, shocks, horizon)).checks)
        for check_id in (*THRESHOLDS, "identical_before_first_effect"):
            if checks[check_id].passed is not True:
                failed.append((p, shocks, horizon, check_id, checks[check_id].value))
        for check_id in THRESHOLDS:
            worst[check_id] = max(worst[check_id], checks[check_id].value)
    assert not failed, failed
    assert all(v < 2.0 for v in worst.values()), worst


@pytest.mark.parametrize(("p", "shocks", "horizon"), UNDERFLOW)
def test_c2_c3_pass_the_underflow_case(p: Params, shocks: Shocks, horizon: int) -> None:
    # eta = kappa = 5, a one-off size-5 shock at period 1, H = 400: the paths decay as
    # 26^-n through the subnormal range to 0, where relative bounds alone are ~0 and only the
    # absolute underflow term (mu per operation) bounds the residuals (plan, "Tolerances").
    c = model.run(make_request(p, shocks, horizon))
    values = np.abs(np.concatenate([np.asarray(c.output_gap), np.asarray(c.price)]))
    assert np.any((values > 0) & (values < TINY)), "precondition: the run reaches subnormals"
    checks = by_id(c.checks)
    assert checks["ad_residual"].passed is True, checks["ad_residual"]
    assert checks["sras_residual"].passed is True, checks["sras_residual"]


# Planted residuals (slice 2 check 2). Each case: a run and a period t. FAST one-off demand at
# t = 30 is a late period whose bound is ~1e-40 of the run's largest (so a check scaled by one
# global bound would miss it), and t = 3 an ordinary period of the same run whose late periods
# are tiny or subnormal; DEFAULT S_PERM_M at t = H, the default run's last period.
PLANTS = [
    ((FAST, ((D, 5.0, 1, 0.0),), 400), 30),
    ((FAST, ((D, 5.0, 1, 0.0),), 400), 3),
    ((DEFAULT, S_PERM_M, 40), 40),
    ((DEFAULT, S_MIX4, 400), 200),
]


def _planted(
    case: tuple[Params, Shocks, int], t: int, which: str, multiple: float
) -> dict[str, ValidationCheck]:
    """Move x_t so that r^AD_t (which = "ad") or r^S_t ("sras") changes by ``multiple`` B_t.

    Why the verdicts are forced (B = the plan's first-order bound at t, rebuilt above):
    * precondition, asserted: |honest exact residual| + gamma_4 sigma <= B / 2, so the code's
      honest float residual (its evaluation adds at most gamma_4 sigma) is within B / 2;
    * the float x_t + delta is checked to move the residual by multiple B within 5%;
    * multiple 1: |r| <= 1.05 B + B / 2 = 1.55 B, value <= 2 for any code bound >= 0.78 B;
    * multiple 4: |r| >= 3.8 B - B / 2 = 3.3 B, value > 2 for any code bound < 1.65 B.
    The code's B_t (the same plan formula, its own operation counts) must lie in that window.
    """
    p, shocks, horizon = case
    request = make_request(p, shocks, horizon)
    c = model.run(request)
    x = np.asarray(c.output_gap, dtype=np.float64)
    pr = np.asarray(c.price, dtype=np.float64)
    b_ad, b_s = plan_bounds(p, shocks, horizon, x, pr)
    r_ad, r_s, sigma, sigma_s = exact_residuals(p, shocks, horizon, x, pr, t)
    if which == "ad":
        bound, honest, slack, coef = b_ad[t], r_ad, gamma(4) * sigma, Fraction(1)
    else:
        bound, honest, slack, coef = b_s[t], r_s, gamma(4) * sigma_s, -Fraction(p[1])
    assert bound > 0
    assert float(abs(honest)) + slack <= bound / 2, "precondition: honest residual is small"
    # Plant in the direction that grows |r| (a residual of 0 is grown upwards).
    direction = 1.0 if (honest * coef) >= 0 else -1.0
    moved = bumped(x, t, direction * multiple * bound / float(abs(coef)))
    change = float(abs(coef * (Fraction(moved[t]) - Fraction(x[t]))))
    assert abs(change - multiple * bound) <= 0.05 * multiple * bound, "precondition: plant size"
    return checks_with(request, output_gap=moved)


def test_the_late_plant_period_has_a_bound_far_below_the_runs_largest() -> None:
    # Precondition of the per-period requirement (3.1 lesson): one global scale would hide it.
    p, shocks, horizon = PLANTS[0][0]
    c = model.run(make_request(p, shocks, horizon))
    x, pr = (np.asarray(getattr(c, n), dtype=np.float64) for n in ("output_gap", "price"))
    for b in plan_bounds(p, shocks, horizon, x, pr):
        assert b[PLANTS[0][1]] < 1e-30 * float(np.max(b))


@pytest.mark.parametrize(("which", "check_id"), [("ad", "ad_residual"), ("sras", "sras_residual")])
@pytest.mark.parametrize(("case", "t"), PLANTS)
def test_c2_c3_flag_a_plant_of_four_times_the_periods_bound(
    case: tuple[Params, Shocks, int], t: int, which: str, check_id: str
) -> None:
    assert _planted(case, t, which, 4.0)[check_id].passed is False


@pytest.mark.parametrize(("which", "check_id"), [("ad", "ad_residual"), ("sras", "sras_residual")])
@pytest.mark.parametrize(("case", "t"), PLANTS)
def test_c2_c3_pass_a_plant_of_once_the_periods_bound(
    case: tuple[Params, Shocks, int], t: int, which: str, check_id: str
) -> None:
    assert _planted(case, t, which, 1.0)[check_id].passed is True


@pytest.mark.parametrize("t", [1, 2, 4])
def test_c2_fails_a_nonzero_residual_where_the_bound_is_zero(t: int) -> None:
    # t < s_min = 5: B^AD_t = 0, so the AD residual must be 0 exactly; x_t = 5e-324 breaks it.
    request = make_request(DEFAULT, S_PERM_M, 40)
    c = model.run(request)
    check = checks_with(request, output_gap=bumped(c.output_gap, t))["ad_residual"]
    assert check.passed is False
    assert math.isfinite(check.value)


@pytest.mark.parametrize("t", [1, 2, 4])
def test_c3_fails_a_nonzero_residual_where_the_bound_is_zero(t: int) -> None:
    # p_t = 5e-324 at t < s_min: r^S_t = p_t - p_(t-1) - kappa x_t - s_t = 5e-324 != 0.
    request = make_request(DEFAULT, S_PERM_M, 40)
    c = model.run(request)
    check = checks_with(request, price=bumped(c.price, t))["sras_residual"]
    assert check.passed is False
    assert math.isfinite(check.value)


# --- C4 distance_to_long_run (informational) ------------------------------------------------


def test_c4_reports_the_distance_by_the_r3_closed_form() -> None:
    # R3, a permanent monetary shift a = 5 at s = 5, eta = 2.5, kappa = 0.3, H = 20, n = 15:
    # p_H = a (1 - phi^16), x_H = eta a phi^16, Dp* = a, so max(|x_H|, |p_H - Dp*|) =
    # eta a phi^16 = 1.6e-3. Float errors are ~1e-14 absolute (2 E_H), ~1e-11 relative: rel 1e-9.
    p: Params = (2.5, 0.3)
    check = by_id(model.run(make_request(p, S_PERM_M, 20)).checks)["distance_to_long_run"]
    ref = float(Fraction(2.5) * 5 * exact_phi(p) ** 16)
    assert check.value == rel_approx(ref, rel=1e-9)
    assert (check.threshold, check.passed, check.kind) == (None, None, "informational")


def test_c4_without_permanent_shocks_measures_from_the_start() -> None:
    # Dp* = 0: the value is max(|x_H|, |p_H|), checked against the exact solve (rel 1e-9 as
    # above; the values are ~1e-3, far from underflow).
    p, shocks, horizon = DEFAULT, S_COST, 40
    x_ref, p_ref = exact_solution(p, shocks, horizon)
    ref = float(max(abs(x_ref[horizon]), abs(p_ref[horizon])))
    check = by_id(model.run(make_request(p, shocks, horizon)).checks)["distance_to_long_run"]
    assert check.value == rel_approx(ref, rel=1e-9)


@pytest.mark.parametrize(
    ("p", "shocks", "lam"),
    [
        (DEFAULT, S_PERM_M, 2 / 3),  # no rho < 1: lambda = phi
        (DEFAULT, S_MIX4, 0.999),  # rho = 0.999 decays slower than phi = 2/3
        (FAST, S_FISCAL, 0.5),  # phi = 1/26 < rho = 0.5
    ],
)
def test_c4_note_names_the_slower_of_phi_and_rho(p: Params, shocks: Shocks, lam: float) -> None:
    # D7: lambda = max(phi, the largest rho < 1), the rate the remaining gap decays at.
    note = by_id(model.run(make_request(p, shocks, 40)).checks)["distance_to_long_run"].note
    assert names_number(note, lam), note


def test_checks_depend_only_on_their_arguments() -> None:
    # per_run_checks is computed only from its arguments: calling it twice on the same inputs
    # gives the same checks, and it does not modify the arrays it is given.
    request = make_request(DEFAULT, S_MIX4, 40)
    c = model.run(request)
    before = {n: np.array(getattr(c, n), copy=True) for n in PATHS}
    first = model.per_run_checks(request, **{n: getattr(c, n) for n in PATHS})
    second = model.per_run_checks(request, **{n: getattr(c, n) for n in PATHS})
    assert first == second
    for n in PATHS:
        assert np.array_equal(np.asarray(getattr(c, n)), before[n]), n
