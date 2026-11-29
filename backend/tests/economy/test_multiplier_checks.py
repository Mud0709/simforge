"""Keynesian dynamic multiplier: model content and per-run checks (roadmap 3.1, slice 2).

Evidence kinds, kept separate:

* **Exact references** - expected periods, deviations and summary values come from exact
  rational iteration (``fractions.Fraction`` of the float inputs) or from the closed forms
  R1-R4 of the plan, never from the code under test.
* **Rounding bounds** - the slice-1 bounds (``tests/economy/test_multiplier.py``, plan
  "Tolerances", used at twice the first-order value) decide what a check must accept.
* **Planted faults** - each check is fed hand-made perturbations (1 ulp, or a clearly
  excessive error) to prove it can fail, and correct runs to prove it does not fail falsely.

Interface the builder must implement (choices where the plan leaves names open):

* ``simforge.economy.equations``: ``Equation(StrictModel)`` with fields ``id``, ``text``
  (Unicode) and ``meaning`` (one line); ``ILLUSTRATIVE_NOTE: str``.
* ``simforge.economy.multiplier.schemas``:
  - ``MultiplierParameters(StrictModel)``: the engine's field names (``mpc``, ``tax_rate``,
    ``import_propensity``, ``autonomous_consumption``, ``investment``,
    ``government_spending``, ``exports``, ``lump_sum_tax``), defaults of plan D10;
  - ``MultiplierShock(StrictModel)``: ``kind`` (the three literals), ``profile:
    ShockProfile``; ``|profile.size| <= 1e4``;
  - ``MultiplierRequest(StrictModel)``: ``parameters``, ``shocks`` (at most 4; default one
    permanent +10 government-spending change at period 5), ``horizon`` (1..400).
* ``simforge.economy.multiplier.model``:
  - ``MODEL_INFO``, ``UNITS``, ``ASSUMPTIONS`` (one with ``"timing"`` in its id),
    ``EQUATIONS`` (``list[Equation]``, ids ``E1``..``E6``), ``METHOD_NOTE``;
  - thresholds ``STEADY_STATE_RESIDUAL_THRESHOLD`` (C2), ``DEVIATION_CONSISTENCY_THRESHOLD``
    (C3), ``EXPENDITURE_IDENTITY_THRESHOLD`` (C4), each preceded by a comment deriving it;
  - ``MultiplierPaths`` frozen dataclass of float arrays over periods 0..H: ``output``,
    ``consumption``, ``investment``, ``government_spending``, ``net_exports`` (X - M),
    ``tax_revenue`` (tau Y_t + T_t), ``budget_balance`` (tau Y_t + T_t - G_t);
  - ``run(request) -> MultiplierComputation`` with at least ``baseline`` and ``scenario``
    (``MultiplierPaths``), ``deviation`` (dY_0..dY_H, the engine's own recurrence),
    ``steady_state`` (baseline Y* as a float), ``summary`` (attributes ``multiplier`` = k,
    ``tax_multiplier`` = -c / w, ``long_run_deviation`` = dY* or None) and ``checks``;
    raises ``ModelDomainError`` naming the first period with Y_t <= 0;
  - ``per_run_checks(request, baseline, scenario, deviation, steady_state)
    -> list[ValidationCheck]``, computed only from its arguments (so tests can tamper),
    with ids and values:
    C1 ``identical_before_first_effect``: value = number of mismatching entries (plan D7);
    C2 ``steady_state_residual``: |A + b Y* - Y*| / Y* with Y* = the ``steady_state``
    argument and A, b the float baseline autonomous spending and b of the parameters;
    C3 ``deviation_consistency``: from max_t |(Y^scen_t - Y^base_t) - dY_t|, normalised as
    the builder derives (the tests fix only its verdicts against the plan's bound);
    C4 ``expenditure_identity``: max over both paths and t of |Y_t - (C + I + G + X - M)_t|
    / |Y_t|; C5 ``distance_to_long_run``: |dY_H - dY*| / |dY*|, ``passed = None``.
"""

from __future__ import annotations

import dataclasses
import inspect
import re
from collections.abc import Sequence
from fractions import Fraction
from typing import Any

import numpy as np
import pytest

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import ValidationCheck
from simforge.economy import equations
from simforge.economy.multiplier import model
from simforge.economy.multiplier.schemas import MultiplierParameters, MultiplierRequest
from tests.approx import rel_approx
from tests.economy.test_multiplier import (
    AUTO,
    CASES,
    DEFAULT,
    PARAMS,
    S_CANCEL,
    S_MIX4,
    S_ONE_OFF,
    S_PERM_G,
    S_TAX,
    Params,
    Shocks,
    U,
    deviation_bound,
    exact_b,
    exact_w,
    gamma,
    level_bound,
    long_run_bound,
)

G, T, P = "government_spending", "lump_sum_tax", "private_demand"
Y_GROUP = ("output", "consumption", "investment", "government_spending", "net_exports")
FISCAL_GROUP = ("tax_revenue", "budget_balance")
CHECK_IDS = {
    "identical_before_first_effect",
    "steady_state_residual",
    "deviation_consistency",
    "expenditure_identity",
    "distance_to_long_run",
}


def make_request(
    p: Params = DEFAULT,
    shocks: Shocks = S_PERM_G,
    horizon: int = 40,
    auto: tuple[float, float, float, float, float] = AUTO,
) -> MultiplierRequest:
    c, tau, m = p
    cbar, ibar, gbar, xbar, tbar = auto
    return MultiplierRequest.model_validate(
        {
            "parameters": {
                "mpc": c,
                "tax_rate": tau,
                "import_propensity": m,
                "autonomous_consumption": cbar,
                "investment": ibar,
                "government_spending": gbar,
                "exports": xbar,
                "lump_sum_tax": tbar,
            },
            "shocks": [
                {"kind": k, "profile": {"size": a, "start_period": s, "persistence": r}}
                for k, a, s, r in shocks
            ],
            "horizon": horizon,
        }
    )


def by_id(checks: Sequence[ValidationCheck]) -> dict[str, ValidationCheck]:
    return {c.id: c for c in checks}


def checks_with(request: MultiplierRequest, **override: Any) -> dict[str, ValidationCheck]:
    """Re-run the per-run checks on a computed run, with some arguments replaced."""
    c = model.run(request)
    args = {
        "baseline": c.baseline,
        "scenario": c.scenario,
        "deviation": c.deviation,
        "steady_state": c.steady_state,
    }
    args.update(override)
    return by_id(model.per_run_checks(request, **args))


def tampered(paths: Any, field: str, t: int) -> Any:
    """``paths`` with ``field[t]`` moved by exactly 1 ulp."""
    changed = np.array(getattr(paths, field), dtype=np.float64, copy=True)
    changed[t] = np.nextafter(changed[t], np.inf)
    return dataclasses.replace(paths, **{field: changed})


# --- Model content (plan D6, D8) ------------------------------------------------------------


def test_model_info() -> None:
    assert (model.MODEL_INFO.id, model.MODEL_INFO.version) == ("economy.multiplier", "1.0.0")


def test_equations_e1_to_e6_are_present_each_with_a_one_line_meaning() -> None:
    assert [e.id for e in model.EQUATIONS] == ["E1", "E2", "E3", "E4", "E5", "E6"]
    for e in model.EQUATIONS:
        assert isinstance(e, equations.Equation)
        assert e.text.strip()
        assert e.meaning.strip()
        assert "\n" not in e.meaning


def test_equation_schema_is_strict() -> None:
    with pytest.raises(ValueError, match="extra"):
        equations.Equation.model_validate({"id": "E9", "text": "x", "meaning": "y", "extra": 1})


def test_notes_and_assumptions_are_stated() -> None:
    assert equations.ILLUSTRATIVE_NOTE.strip()
    assert model.METHOD_NOTE.strip()
    # The expenditure lag is an assumption of timing, stated in the UI (plan D1).
    assert any("timing" in a.id for a in model.ASSUMPTIONS)


def test_every_input_has_a_unit() -> None:
    for name in [*MultiplierParameters.model_fields, "horizon"]:
        assert name in model.UNITS, name


def test_the_default_run_reports_the_five_checks_and_passes() -> None:
    checks = model.run(MultiplierRequest()).checks
    assert {c.id for c in checks} == CHECK_IDS
    kinds = {c.id: c.kind for c in checks}
    assert kinds["identical_before_first_effect"] == "exact_identity"
    assert kinds["distance_to_long_run"] == "informational"
    for name in ("steady_state_residual", "deviation_consistency", "expenditure_identity"):
        assert kinds[name] == "numerical_diagnostic"
    assert all(c.passed is not False for c in checks), [c for c in checks if c.passed is False]


# --- Summary (plan D6; check 4) -------------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_summary_multiplier_is_one_over_w(p: Params) -> None:
    s = model.run(make_request(p)).summary
    w = exact_w(p)
    # k = fl(1 / w_hat): gamma_5 for the direct sum w_hat, 1 for the division; twice that.
    assert abs(Fraction(s.multiplier) - 1 / w) <= 2 * gamma(6) * float(1 / w)
    # -c / w: one more division of the exact input c by w_hat (gamma_6), twice.
    tax_k = -Fraction(p[0]) / w
    assert abs(Fraction(s.tax_multiplier) - tax_k) <= 2 * gamma(6) * abs(float(tax_k))


@pytest.mark.parametrize("shocks", [S_TAX, S_ONE_OFF, S_CANCEL])
def test_long_run_deviation_is_null_without_a_permanent_shock(shocks: Shocks) -> None:
    assert model.run(make_request(DEFAULT, shocks)).summary.long_run_deviation is None


@pytest.mark.parametrize("p", PARAMS)
def test_long_run_deviation_of_a_permanent_spending_change_is_a_over_w(p: Params) -> None:
    got = model.run(make_request(p, S_PERM_G)).summary.long_run_deviation
    ref = Fraction(10.0) / exact_w(p)  # R4: a / w, a = +10
    assert got is not None
    assert abs(Fraction(got) - ref) <= long_run_bound([ref])


# --- C1 identical_before_first_effect (plan D7; check 1) ------------------------------------


def test_c1_is_zero_on_the_default_run() -> None:
    check = by_id(model.run(MultiplierRequest()).checks)["identical_before_first_effect"]
    assert (check.value, check.threshold, check.passed) == (0.0, 0.0, True)


@pytest.mark.parametrize("t", [0, 4])
@pytest.mark.parametrize("field", Y_GROUP + FISCAL_GROUP)
def test_c1_counts_a_one_ulp_change_before_the_first_effect(field: str, t: int) -> None:
    # One G shock at s = 5: e_min = s_min = 5, so every series is compared on t = 0..4.
    request = make_request(DEFAULT, S_PERM_G, 40)
    c = model.run(request)
    check = checks_with(request, scenario=tampered(c.scenario, field, t))
    assert check["identical_before_first_effect"].value == 1.0
    assert check["identical_before_first_effect"].passed is False


def test_c1_counts_every_mismatch() -> None:
    request = make_request(DEFAULT, S_PERM_G, 40)
    scen = model.run(request).scenario
    scen = tampered(tampered(scen, "output", 1), "budget_balance", 3)
    assert checks_with(request, scenario=scen)["identical_before_first_effect"].value == 2.0


@pytest.mark.parametrize("field", Y_GROUP + FISCAL_GROUP)
def test_c1_ignores_the_period_of_the_first_effect(field: str) -> None:
    # A spending shock at s = 5 moves every series at t = 5: not part of the identity.
    request = make_request(DEFAULT, S_PERM_G, 40)
    c = model.run(request)
    check = checks_with(request, scenario=tampered(c.scenario, field, 5))
    assert check["identical_before_first_effect"].passed is True


# A tax change at s = 2 and a spending change at s = 5: e_min = min(2 + 1, 5) = 3 for
# Y, C, I, G, X - M; s_min = 2 for tax revenue and the budget balance (D7).
MIXED: Shocks = ((T, 7.0, 2, 0.5), (G, 10.0, 5, 1.0))


@pytest.mark.parametrize("field", Y_GROUP)
def test_c1_uses_the_tax_lag_for_the_expenditure_series(field: str) -> None:
    request = make_request(DEFAULT, MIXED, 40)
    c = model.run(request)
    at = {t: checks_with(request, scenario=tampered(c.scenario, field, t)) for t in (2, 3)}
    assert at[2]["identical_before_first_effect"].value == 1.0  # t = 2 < e_min = 3
    assert at[3]["identical_before_first_effect"].value == 0.0  # t = 3 = e_min


@pytest.mark.parametrize("field", FISCAL_GROUP)
def test_c1_uses_the_raw_start_for_revenue_and_balance(field: str) -> None:
    request = make_request(DEFAULT, MIXED, 40)
    c = model.run(request)
    at = {t: checks_with(request, scenario=tampered(c.scenario, field, t)) for t in (1, 2)}
    assert at[1]["identical_before_first_effect"].value == 1.0  # t = 1 < s_min = 2
    assert at[2]["identical_before_first_effect"].value == 0.0  # t = 2 = s_min


def test_c1_passes_a_correct_tax_only_run() -> None:
    # Tax change at s = 3: revenue and balance move at t = 3, Y and C only at t = 4
    # (C_t uses T_{t-1}). A check comparing Y-type series up to s + 1 or revenue past s
    # would fail this correct run.
    s = 3
    request = make_request(DEFAULT, ((T, 7.0, s, 0.5),), 20)
    c = model.run(request)
    assert c.scenario.tax_revenue[s] != c.baseline.tax_revenue[s]
    assert c.scenario.budget_balance[s] != c.baseline.budget_balance[s]
    assert c.scenario.output[s] == c.baseline.output[s]
    assert c.scenario.output[s + 1] != c.baseline.output[s + 1]
    assert c.scenario.consumption[s + 1] != c.baseline.consumption[s + 1]
    check = by_id(c.checks)["identical_before_first_effect"]
    assert (check.value, check.passed) == (0.0, True)


# --- C2-C4 thresholds (check 2) -------------------------------------------------------------

THRESHOLDS = {
    "steady_state_residual": "STEADY_STATE_RESIDUAL_THRESHOLD",
    "deviation_consistency": "DEVIATION_CONSISTENCY_THRESHOLD",
    "expenditure_identity": "EXPENDITURE_IDENTITY_THRESHOLD",
}


@pytest.mark.parametrize(("check_id", "name"), THRESHOLDS.items())
def test_threshold_is_a_named_constant_with_its_derivation_in_a_comment(
    check_id: str, name: str
) -> None:
    value = getattr(model, name)
    assert isinstance(value, float)
    assert 0.0 < value < float("inf")
    assert by_id(model.run(MultiplierRequest()).checks)[check_id].threshold == value
    lines = inspect.getsource(model).splitlines()
    (row,) = [i for i, line in enumerate(lines) if re.match(rf"{name}\s*(:[^=]*)?=", line)]
    assert row > 0
    assert lines[row - 1].lstrip().startswith("#"), f"{name} needs a derivation"


# C2 and C4 are single evaluations of a few terms of size |Y| (at most ~16 u relative to
# Y* for C2 by the hand count: delta_b <= 6 u, w_hat's gamma_5 plus the division, two
# roundings in the residual; C4 a dozen roundings of terms within a small factor of |Y| on
# this grid). 1e-12 is about 50 times both counts: a threshold above it could not detect a
# real error of the size the check exists for, so it is a ceiling, not the expected value.
CEILING = 1e-12


@pytest.mark.parametrize(
    "name", ["STEADY_STATE_RESIDUAL_THRESHOLD", "EXPENDITURE_IDENTITY_THRESHOLD"]
)
def test_single_evaluation_thresholds_are_not_loose(name: str) -> None:
    assert getattr(model, name) <= CEILING


def test_worst_value_on_the_slice_1_grid_is_below_each_threshold() -> None:
    worst = dict.fromkeys(THRESHOLDS, 0.0)
    failed = []
    for p, shocks, horizon in CASES:
        checks = by_id(model.run(make_request(p, shocks, horizon)).checks)
        for check_id in THRESHOLDS:
            worst[check_id] = max(worst[check_id], checks[check_id].value)
            if checks[check_id].passed is not True:
                failed.append((p, shocks, horizon, check_id))
        assert checks["identical_before_first_effect"].passed is True, (p, shocks, horizon)
    assert not failed, failed
    for check_id, name in THRESHOLDS.items():
        assert worst[check_id] <= getattr(model, name), (check_id, worst[check_id])


# --- C2 steady_state_residual: what it measures ---------------------------------------------


def test_c2_detects_a_wrong_steady_state_and_reports_its_size() -> None:
    # Y' = Y*(1 + eps): A + b Y' - Y' = A - w Y*(1 + eps) = -w Y* eps exactly when Y* = A / w,
    # so the relative residual is w eps / (1 + eps). With eps = 1e-8 the float rounding of
    # the true Y* (<= ~16 u = 2e-15 relative) is 4e-7 of w eps (w = 0.46): rel 1e-5.
    request = make_request(DEFAULT, S_PERM_G, 40)
    y_star = model.run(request).steady_state
    eps = 1e-8
    check = checks_with(request, steady_state=y_star * (1 + eps))["steady_state_residual"]
    w = float(exact_w(DEFAULT))
    assert check.value == rel_approx(w * eps / (1 + eps), rel=1e-5)
    assert check.passed is False


# --- C3 deviation_consistency: verdicts against the plan's bound ----------------------------

C3_CASES = [
    (DEFAULT, S_MIX4, 400),
    ((0.95, 0.0, 0.0), S_CANCEL, 400),
    ((0.95, 0.6, 0.1), S_TAX, 40),
]


def plan_c3_bound(p: Params, shocks: Shocks, horizon: int, gap: np.ndarray) -> np.ndarray:
    """Twice the plan's C3 bound: E^L,base + E^L,scen + E^D + u |Y^scen - Y^base| (each of
    the first three is already twice its first-order value in the slice-1 helpers)."""
    base = np.array(level_bound(p, (), horizon))
    scen = np.array(level_bound(p, shocks, horizon))
    dev = np.array(deviation_bound(p, shocks, horizon))
    total: np.ndarray = base + scen + dev + 2 * U * np.abs(gap)
    return total


@pytest.mark.parametrize(("p", "shocks", "horizon"), C3_CASES)
def test_c3_accepts_any_error_within_the_plan_bound(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # The true |(Y^scen - Y^base) - dY| is at most the first-order bound F = B / 2. Moving
    # dY by B / 2 more keeps it within B (twice first order), which the check must accept.
    request = make_request(p, shocks, horizon)
    c = model.run(request)
    gap = np.asarray(c.scenario.output) - np.asarray(c.baseline.output)
    moved = np.asarray(c.deviation) + plan_c3_bound(p, shocks, horizon, gap) / 2
    assert checks_with(request, deviation=moved)["deviation_consistency"].passed is True


@pytest.mark.parametrize(("p", "shocks", "horizon"), C3_CASES)
def test_c3_rejects_a_deviation_off_by_a_millionth_of_output(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # 1e-6 |Y_H| is ~1e7 times the plan's bound relative to Y (~1e-13 at H = 400).
    request = make_request(p, shocks, horizon)
    c = model.run(request)
    moved = np.array(c.deviation, dtype=np.float64, copy=True)
    moved[horizon] += 1e-6 * abs(float(c.baseline.output[horizon]))
    assert checks_with(request, deviation=moved)["deviation_consistency"].passed is False


# --- C4 expenditure_identity: what it measures ----------------------------------------------


@pytest.mark.parametrize("which", ["baseline", "scenario"])
def test_c4_detects_a_broken_identity_and_reports_its_relative_size(which: str) -> None:
    # Adding 1e-9 |Y_t| to C_t makes |Y - (C + I + G + X - M)| / |Y| = 1e-9 at t, against a
    # true residual of a few u (<= 1e-14 on this run): rel 1e-4 covers it 100 times over.
    request = make_request(DEFAULT, S_PERM_G, 40)
    c = model.run(request)
    paths = getattr(c, which)
    t = 12
    cons = np.array(paths.consumption, dtype=np.float64, copy=True)
    cons[t] += 1e-9 * abs(float(paths.output[t]))
    check = checks_with(request, **{which: dataclasses.replace(paths, consumption=cons)})
    assert check["expenditure_identity"].value == rel_approx(1e-9, rel=1e-4)
    assert check["expenditure_identity"].passed is False


def _tiny_output_run() -> tuple[MultiplierRequest, Any]:
    """A one-off private-demand shock at period 10 sized so that Y_10 is about 1e-6."""
    y_star = model.run(make_request(DEFAULT, (), 40)).steady_state
    request = make_request(DEFAULT, ((P, 1e-6 - y_star, 10, 0.0),), 40)
    c = model.run(request)
    assert 0.0 < c.scenario.output[10] < 1e-5
    return request, c


def test_c4_passes_the_honest_run_with_one_tiny_output_period() -> None:
    _, c = _tiny_output_run()
    assert by_id(c.checks)["expenditure_identity"].passed is True


def test_c4_judges_each_period_by_its_own_conditioning() -> None:
    # Review finding: one period with tiny Y (kappa_10 ~ 1e9) must not loosen the check at
    # t = 3, where kappa_3 < 4 and the true residual is at most 3.2e-14 relative. A planted
    # relative error of 1e-8 in C_3 is 3e5 times that bound, so it must fail.
    request, c = _tiny_output_run()
    t = 3
    cons = np.array(c.scenario.consumption, dtype=np.float64, copy=True)
    cons[t] += 1e-8 * abs(float(c.scenario.output[t]))
    check = checks_with(request, scenario=dataclasses.replace(c.scenario, consumption=cons))
    assert check["expenditure_identity"].passed is False


# --- rounds (plan D6): the first shock's rounds, from its first effect, inside the horizon ---


@pytest.mark.parametrize(
    ("shocks", "horizon", "count"),
    [
        # Round j falls in period e + j, e = s for spending and demand, s + 1 for a tax change
        # (E3's lag), so min(H - e, 30) + 1 rounds fit in periods 0..H.
        (((G, 10.0, 3, 0.0),), 10, 8),
        (((T, 10.0, 3, 0.0),), 10, 7),
        (((T, 10.0, 3, 0.0), (G, 5.0, 1, 0.0)), 10, 7),  # the first shock only
        (((T, 10.0, 9, 0.0),), 10, 1),  # its effect is the last period, H
        (((G, 10.0, 2, 0.0),), 100, 31),
    ],
)
def test_rounds_start_at_the_first_shocks_first_effect(
    shocks: Shocks, horizon: int, count: int
) -> None:
    c = model.run(make_request(DEFAULT, shocks, horizon))
    assert c.rounds.shape == (count,)
    if count:
        kind, size = shocks[0][0], shocks[0][1]
        impact = -DEFAULT[0] * size if kind == T else size
        # Round 0 is the impact dA itself: one product (c size) at most, so rel 2u.
        assert c.rounds[0] == rel_approx(impact, rel=2 * U)


# --- C5 distance_to_long_run (informational) ------------------------------------------------


def test_c5_reports_the_remaining_share_b_to_the_n_plus_1() -> None:
    # R4: dY_H = a(1 - b^(H-s+1)) / w and dY* = a / w, so |dY_H - dY*| / |dY*| = b^(H-s+1)
    # exactly. H = 20, s = 5: b^16 = 0.54^16 = 5.3e-5; the float errors (~1e-14 relative to
    # a / w) are ~2e-10 of that, so rel 1e-8.
    c = model.run(make_request(DEFAULT, S_PERM_G, 20))
    check = by_id(c.checks)["distance_to_long_run"]
    assert check.value == rel_approx(float(exact_b(DEFAULT) ** 16), rel=1e-8)
    assert (check.threshold, check.passed, check.kind) == (None, None, "informational")


@pytest.mark.parametrize("shocks", [S_TAX, S_ONE_OFF])
def test_c5_says_so_when_no_shock_is_permanent(shocks: Shocks) -> None:
    check = by_id(model.run(make_request(DEFAULT, shocks, 40)).checks)["distance_to_long_run"]
    assert check.passed is None
    assert check.threshold is None
    assert "no permanent shock" in check.note.lower()


# --- Domain: Y_t <= 0 (plan D2; check 3) ----------------------------------------------------


def first_non_positive_period(
    p: Params, auto: tuple[float, ...], shocks: Shocks, horizon: int
) -> int | None:
    """Exact rational iteration of Y_t = A_t + b Y_{t-1} from Y* (spending shocks only)."""
    c, tau, m = (Fraction(x) for x in p)
    cbar, ibar, gbar, xbar, tbar = (Fraction(x) for x in auto)
    a0 = cbar + ibar + gbar + xbar - c * tbar
    b, w = c * (1 - tau) - m, (1 - c) * (1 - tau) + tau + m
    y = a0 / w
    for t in range(1, horizon + 1):
        da = sum(
            (Fraction(a) * Fraction(r) ** (t - s) for k, a, s, r in shocks if t >= s),
            Fraction(0),
        )
        y = a0 + da + b * y
        if y <= 0:
            return t
    return None


D10_AUTO = (50.0, 150.0, 200.0, 0.0, 0.0)


@pytest.mark.parametrize(
    ("p", "shocks", "period"),
    [
        # Y* = 400 / 0.46 = 869.6; G falls by 450 from t = 3: Y = 419.6, 176.6, 45.3, -25.5.
        (DEFAULT, ((G, -450.0, 3, 1.0),), 6),
        # A huge cut: Y_5 = 400 - 1e4 + 0.54 * 869.6 < 0 at once.
        (DEFAULT, ((G, -1e4, 5, 1.0),), 5),
        # b = 0, Y* = A = 400: G falls by exactly 400, so Y_1 = 0 exactly (<= 0 counts).
        ((0.0, 0.0, 0.0), ((G, -400.0, 1, 1.0),), 1),
    ],
)
def test_scenario_with_non_positive_output_is_a_domain_error_naming_the_period(
    p: Params, shocks: Shocks, period: int
) -> None:
    assert first_non_positive_period(p, D10_AUTO, shocks, 20) == period  # the reference
    with pytest.raises(ModelDomainError) as info:
        model.run(make_request(p, shocks, 20, D10_AUTO))
    message = str(info.value)
    assert "period" in message.lower()
    assert re.search(rf"(?<![\d.]){period}(?![\d.])", message), message
