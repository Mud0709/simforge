"""Three-equation NK model: model content, summary, per-run checks and the stability refusal
(roadmap 3.3, slice 2; plan D3, D4, D7-D9).

Evidence kinds, kept separate:

* **Exact references** - paths and summary values are compared with the structural
  equations iterated in ``fractions.Fraction`` and the closed forms of the plan (helpers of
  ``tests/economy/test_nk3.py``), eigenvalues with ``decimal`` at 50 digits; never with the
  code under test.
* **Rounding bounds** - the plan's "Tolerances" (E^x_t, E^pi_t from slice 1's
  ``path_bounds``; B^IS_t and B^PC_t rebuilt here from the plan's formulas) decide what a
  check must accept and what it must reject, each period against its own bound.
* **Planted faults** - each check is fed hand-made perturbations (1 ulp, or a stated multiple
  of the plan's bound) to prove it can fail, and correct runs to prove it does not fail falsely.

Interface the builder must implement (choices where the plan leaves names open):

* ``simforge.economy.nk3.schemas`` (see ``test_nk3_schemas.py``) and ``Nk3Summary`` with
  ``eigenvalues: list[float]`` ([lambda_big, lambda_small] of the engine), floats
  ``spectral_radius``, ``stability_margin`` (2 (1 - a phi_x) - kappa a phi_pi),
  ``alternating_mode: bool`` (an eigenvalue is negative: phi_x > 0 or q < 0),
  ``steady_state_inflation_gap``, ``steady_state_rate_gap`` (R4 over permanent shocks; 0.0
  when all are temporary, the Field description saying so with the word "temporary"),
  ``final_output_gap``, ``final_inflation_gap``, ``final_rate_gap``,
  ``final_unemployment_gap`` (the series at H).
* ``simforge.economy.nk3.model``:
  - ``MODEL_INFO`` (``economy.nk3``, ``1.0.0``); ``UNITS`` (keys at least ``a``, ``kappa``,
    ``phi_pi``, ``phi_x``, ``beta``, ``shock_size``, ``persistence``, ``start_period``,
    ``horizon``, ``output_gap`` ("log point"), ``inflation_gap``, ``rate_gap``,
    ``unemployment_gap`` (each "percentage point")); ``ASSUMPTIONS`` (an id containing
    ``"expectation"``, one containing ``"timing"``, a statement containing "real rate");
    ``EQUATIONS`` (ids ``E1``..``E8``, E3's meaning calls it an assumption, E4's text or
    meaning says "real"); ``METHOD_NOTE`` (contains "up to rounding");
  - thresholds ``IS_RESIDUAL_THRESHOLD`` (C2) and ``PC_RESIDUAL_THRESHOLD`` (C3), both 2.0,
    each preceded by a comment deriving it;
  - ``run(request) -> Nk3Computation`` with float arrays over periods 0..H ``output_gap``,
    ``inflation_gap``, ``rate_gap``, ``unemployment_gap``, and ``summary``, ``checks``; it
    raises ``ModelDomainError`` (before any computation) when kappa a phi_pi >= 2 (1 - a
    phi_x), decided in ``Fraction``, with the plan's D4 message ("unstable: κ·a·φ_π = X is
    not below 2(1 - a·φ_x) = Y; ... Lower φ_π or φ_x (or κ or a)", the plan's minus sign
    allowed), each side written right after its "=";
  - ``per_run_checks(request, output_gap, inflation_gap, rate_gap, unemployment_gap) ->
    list[ValidationCheck]``, computed only from its arguments, ids:
    C1 ``identical_before_first_effect``: entries of the four series not exactly 0 for
    t < s_min (kind ``exact_identity``, threshold 0);
    C2 ``is_residual``: max_t |r^IS_t| / B^IS_t, r^IS_t = x_t - fl(-a r_{t-1} + d_t),
    threshold 2, a nonzero residual where B_t = 0 fails it;
    C3 ``pc_residual``: the same for r^PC_t = pi_t - pi_{t-1} - kappa x_t - s_t and B^PC_t;
    C4 ``steady_state``: value max(|x_H|, |pi_H - pi*|, |r_H - r*|), threshold and
    ``passed`` None, kind ``informational``, its note naming the spectral radius.
  The code's B_t must be the plan's formula with slice 1's counts (k = n + 7, the underflow
  count 4 n + 14 per v_max; ``tests/economy/test_nk3.py``): the planted tests below accept
  any code bound within [0.78, 1.65] of the one rebuilt here.
"""

from __future__ import annotations

import inspect
import math
import re
from collections.abc import Sequence
from decimal import Decimal
from fractions import Fraction
from typing import Any

import numpy as np
import pytest

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import ValidationCheck
from simforge.economy import equations
from simforge.economy.nk3 import model
from simforge.economy.nk3.schemas import Nk3Request, Nk3Summary
from simforge.economy.shocks import ShockProfile, shock_path
from tests.approx import rel_approx
from tests.economy.test_ad_as_schemas import names_number
from tests.economy.test_nk3 import (
    BETA,
    CASES,
    DEFAULT,
    MU,
    NEAR_MINUS_ONE_X,
    NEAR_ONE,
    PARAMS,
    S_CANCEL,
    S_COST,
    S_MIX4,
    S_PERM,
    UNDERFLOW,
    ZERO_TD,
    C,
    D,
    F,
    M,
    Params,
    Shocks,
    decimal_eigenvalues,
    earliest_start,
    eigen_tol,
    err,
    exact_coefficients,
    exact_drivers,
    exact_params,
    exact_path,
    exact_shocks,
    exact_solution,
    exact_steady_state,
    gamma,
    path_bounds,
    rate_bound,
    v_max,
)

CHECK_IDS = {"identical_before_first_effect", "is_residual", "pc_residual", "steady_state"}
SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")
THRESHOLDS = {"is_residual": "IS_RESIDUAL_THRESHOLD", "pc_residual": "PC_RESIDUAL_THRESHOLD"}
TINY = 2.0**-1022  # smallest normal float64
S_DEFAULT: Shocks = ((D, 1.0, 5, 0.8),)  # the page's default shock (D3)


def make_request(
    p: Params = DEFAULT, shocks: Shocks = S_DEFAULT, horizon: int = 40, beta: float = BETA
) -> Nk3Request:
    a, kappa, phi_pi, phi_x = p
    return Nk3Request.model_validate(
        {
            "parameters": {"a": a, "kappa": kappa, "phi_pi": phi_pi, "phi_x": phi_x, "beta": beta},
            "shocks": [
                {"kind": k, "profile": {"size": z, "start_period": s, "persistence": r}}
                for k, z, s, r in shocks
            ],
            "horizon": horizon,
        }
    )


def by_id(checks: Sequence[ValidationCheck]) -> dict[str, ValidationCheck]:
    return {c.id: c for c in checks}


def series(c: Any) -> dict[str, np.ndarray]:
    return {n: np.asarray(getattr(c, n), dtype=np.float64) for n in SERIES}


def checks_with(request: Nk3Request, **override: Any) -> dict[str, ValidationCheck]:
    """Re-run the per-run checks on a computed run, with some arguments replaced."""
    args: dict[str, Any] = series(model.run(request))
    args.update(override)
    return by_id(model.per_run_checks(request, **args))


def bumped(values: Any, t: int, delta: float | None = None) -> np.ndarray:
    """A copy with entry t moved by ``delta``, or by 1 ulp upwards if ``delta`` is None."""
    out = np.array(values, dtype=np.float64, copy=True)
    out[t] = np.nextafter(out[t], np.inf) if delta is None else out[t] + delta
    return out


def float_driver(shocks: Shocks, kinds: tuple[str, ...], horizon: int) -> np.ndarray:
    """d_hat, m_hat or s_hat as the code forms it: shared ``shock_path`` values summed (at
    most two terms of a kind in the planted cases, so the order of the sum cannot matter)."""
    out = np.zeros(horizon + 1)
    for k, z, s, r in shocks:
        if k in kinds:
            out = out + shock_path(ShockProfile(size=z, start_period=s, persistence=r), horizon)
    return out


# --- The plan's C2 and C3 bounds, rebuilt independently (plan, "Tolerances") ----------------


def plan_bounds(
    p: Params, shocks: Shocks, horizon: int, x: np.ndarray, pi: np.ndarray, r: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """First-order B^IS_t and B^PC_t of the plan, 0 for t < s_min (n = t - s_min):

    B^IS_t = E^x_t + a E^r_{t-1} + gamma_{n+3} K^d_t + gamma_3 (|x_t| + a |r_{t-1}| + |d_t|)
             + 4 v mu,
    E^r_t = phi_pi E^pi_t + phi_x E^x_t + gamma_3 (phi_pi |pi_t| + phi_x |x_t| + |m_t|)
            + gamma_n K^m_t (the monetary path's own rounding, which the plan's E^r leaves
            out; 0 in every planted case below, which has no monetary shock),
    B^PC_t = E^pi_t + E^pi_{t-1} + kappa E^x_t + gamma_n K^s_t
             + gamma_4 (|pi_t| + |pi_{t-1}| + kappa |x_t| + |s_t|) + 5 v mu,
    values from the float series (as the code has them), K the sums of the shocks' exact
    path magnitudes of a kind. The mu terms are not load-bearing in the planted tests below,
    which plant in periods far above the subnormal range.
    """
    a, kappa, phi_pi, phi_x = p
    e_x, e_pi = path_bounds(p, shocks, horizon)
    sh = exact_shocks(shocks)
    d, m, s = exact_drivers(sh, horizon)

    def k_of(kinds: tuple[str, ...]) -> list[float]:
        rows = [exact_path(x_, horizon) for x_ in sh if x_[0] in kinds]
        return [float(sum((abs(w[t]) for w in rows), Fraction())) for t in range(horizon + 1)]

    k_d, k_m, k_s = k_of((D, F)), k_of((M,)), k_of((C,))
    s_min, vm = earliest_start(shocks), v_max(p)
    e_r = np.zeros(horizon + 1)
    b_is, b_pc = np.zeros(horizon + 1), np.zeros(horizon + 1)
    for t in range(s_min, horizon + 1):
        n = t - s_min
        mag_r = phi_pi * abs(pi[t]) + phi_x * abs(x[t]) + abs(float(m[t]))
        e_r[t] = phi_pi * e_pi[t] + phi_x * e_x[t] + gamma(3) * mag_r + gamma(n) * k_m[t]
        sigma = abs(x[t]) + a * abs(r[t - 1]) + abs(float(d[t]))
        b_is[t] = e_x[t] + a * e_r[t - 1] + gamma(n + 3) * k_d[t] + gamma(3) * sigma + 4 * vm * MU
        sigma_pc = abs(pi[t]) + abs(pi[t - 1]) + kappa * abs(x[t]) + abs(float(s[t]))
        b_pc[t] = (
            e_pi[t]
            + e_pi[t - 1]
            + kappa * e_x[t]
            + gamma(n) * k_s[t]
            + gamma(4) * sigma_pc
            + 5 * vm * MU
        )
    return b_is, b_pc


# --- Model content (plan D7, D9; check 5) ---------------------------------------------------


def test_model_info() -> None:
    assert (model.MODEL_INFO.id, model.MODEL_INFO.version) == ("economy.nk3", "1.0.0")


def test_equations_e1_to_e8_are_present_each_with_a_one_line_meaning() -> None:
    assert [e.id for e in model.EQUATIONS] == [f"E{i}" for i in range(1, 9)]
    for e in model.EQUATIONS:
        assert isinstance(e, equations.Equation)
        assert e.text.strip()
        assert e.meaning.strip()
        assert "\n" not in e.meaning
    text = {e.id: e.text for e in model.EQUATIONS}
    # Unicode symbols as a person writes them (D9): PC kappa, rule phi, Okun beta, E6 both.
    assert "κ" in text["E2"]
    assert "φ" in text["E4"]
    assert "β" in text["E5"]
    assert "κ" in text["E6"]
    assert "φ" in text["E6"]
    e3 = next(e for e in model.EQUATIONS if e.id == "E3")
    assert "assum" in e3.meaning.lower(), e3.meaning
    e4 = next(e for e in model.EQUATIONS if e.id == "E4")
    assert "real" in (e4.text + " " + e4.meaning).lower(), e4


def test_timing_expectations_and_real_rate_are_labelled_assumptions() -> None:
    # Before deciding 1a, 1b and D9: the lag structure, pi^e_t = pi_{t-1} and "r is the real
    # rate" are assumptions, stated as such, not results.
    ids = [a.id for a in model.ASSUMPTIONS]
    assert any("expectation" in i for i in ids), ids
    assert any("timing" in i for i in ids), ids
    assert any("real rate" in a.statement.lower() for a in model.ASSUMPTIONS)


def test_notes_are_stated() -> None:
    assert equations.ILLUSTRATIVE_NOTE.strip()
    assert "up to rounding" in model.METHOD_NOTE


def test_every_input_and_series_has_a_unit() -> None:
    for name in ("a", "kappa", "phi_pi", "phi_x", "beta", "shock_size", "persistence"):
        assert name in model.UNITS, name
    for name in ("start_period", "horizon"):
        assert name in model.UNITS, name
    assert "log point" in model.UNITS["output_gap"], model.UNITS.get("output_gap")
    for name in ("inflation_gap", "rate_gap", "unemployment_gap"):
        assert "percentage point" in model.UNITS[name], (name, model.UNITS.get(name))


def test_temporary_shocks_label_the_zero_steady_state() -> None:
    # D7: pi* and r* are 0 when every shock is temporary, and the summary says so.
    for name in ("steady_state_inflation_gap", "steady_state_rate_gap"):
        description = Nk3Summary.model_fields[name].description or ""
        assert "temporary" in description, (name, description)


def _user_facing_texts() -> list[str]:
    texts = [model.METHOD_NOTE, *model.UNITS.values()]
    texts += [a.statement for a in model.ASSUMPTIONS]
    texts += [t for e in model.EQUATIONS for t in (e.text, e.meaning)]
    texts += [f.description or "" for f in Nk3Summary.model_fields.values()]
    for p, shocks in ((DEFAULT, S_DEFAULT), (DEFAULT, S_PERM), (NEAR_ONE, S_MIX4), (DEFAULT, ())):
        for c in model.run(make_request(p, shocks, 40)).checks:
            if c.kind != "exact_identity":  # C1 is an exact identity: "exactly" is true there
                texts += [c.label, c.note]
    return texts


def test_no_user_facing_text_calls_a_float_result_exact() -> None:
    # Slice 2 check 5 (the grep for "exactly"): floats are "up to rounding", never exact.
    # The manual reading of `grep -n exactly backend/src/simforge/economy/nk3/` stays with
    # the reviewer; this test covers every string the model reports.
    offenders = [t for t in _user_facing_texts() if "exactly" in t.lower()]
    assert not offenders, offenders


def test_the_default_run_reports_the_four_checks_and_passes() -> None:
    checks = model.run(Nk3Request()).checks
    assert {c.id for c in checks} == CHECK_IDS
    kinds = {c.id: c.kind for c in checks}
    assert kinds["identical_before_first_effect"] == "exact_identity"
    assert kinds["is_residual"] == kinds["pc_residual"] == "numerical_diagnostic"
    assert kinds["steady_state"] == "informational"
    assert all(c.passed is not False for c in checks), [c for c in checks if c.passed is False]


# --- Series and summary (plan D7) -----------------------------------------------------------

RUN_CASES = [
    (DEFAULT, S_DEFAULT, 40),
    (DEFAULT, S_MIX4, 400),
    (NEAR_MINUS_ONE_X, S_CANCEL, 40),
    (NEAR_ONE, S_PERM, 400),
    UNDERFLOW[2],
]


@pytest.mark.parametrize(("p", "shocks", "horizon"), RUN_CASES)
def test_series_match_the_exact_structural_iteration(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # Twice E^x, E^pi (slice 1), E^r (slice 1's rate_bound) and the Okun division bound.
    c = series(model.run(make_request(p, shocks, horizon)))
    x_ref, pi_ref, r_ref, u_ref = exact_solution(p, shocks, horizon)
    e_x, e_pi = path_bounds(p, shocks, horizon)
    e_r = rate_bound(p, shocks, horizon)
    for name in SERIES:
        assert c[name].shape == (horizon + 1,), name
    for t in range(horizon + 1):
        assert err(c["output_gap"][t], x_ref[t]) <= 2 * e_x[t], t
        assert err(c["inflation_gap"][t], pi_ref[t]) <= 2 * e_pi[t], t
        assert err(c["rate_gap"][t], r_ref[t]) <= 2 * e_r[t], t
        tol_u = 2 * (e_x[t] / BETA + 2**-53 * abs(float(x_ref[t])) / BETA + MU)
        assert err(c["unemployment_gap"][t], u_ref[t]) <= tol_u, t


@pytest.mark.parametrize("p", PARAMS)
def test_summary_eigenvalues_radius_and_margin(p: Params) -> None:
    s = model.run(make_request(p, S_DEFAULT, 40)).summary
    ref = decimal_eigenvalues(p)
    tol = eigen_tol(p)  # slice 1's eigenvalue tolerance (already twice the first-order bound)
    assert len(s.eigenvalues) == 2
    for got, want in zip(s.eigenvalues, ref, strict=True):
        assert float(abs(Decimal(got) - want)) <= tol, (p, got, want)
    assert float(abs(Decimal(s.spectral_radius) - max(abs(v) for v in ref))) <= tol
    # margin = 2 (1 - a phi_x) - kappa a phi_pi: 4 roundings (a phi_x, 1 - ., kappa a, its
    # product, the subtraction; the doubling is exact) on terms of magnitude 2 + 2 a phi_x +
    # kappa a phi_pi: within gamma_5 of that, tested at twice.
    a, kappa, phi_pi, phi_x = exact_params(p)
    margin = 2 * (1 - a * phi_x) - kappa * a * phi_pi
    assert margin > 0
    assert err(s.stability_margin, margin) <= 2 * gamma(5) * float(
        2 + 2 * a * phi_x + kappa * a * phi_pi
    )


@pytest.mark.parametrize(
    ("p", "alternating"),
    [
        (DEFAULT, True),  # phi_x > 0: a negative eigenvalue (det A = -a phi_x < 0)
        ((1.0, 0.5, 0.5, 0.0), False),  # phi_x = 0, q = 3/4: eigenvalues 0 and 3/4
        ((2.0, 0.75, 1.0, 0.0), True),  # phi_x = 0, q = -1/2
        (ZERO_TD, False),  # both 0
        (NEAR_ONE, False),  # q ~ 1 - 1e-6
    ],
)
def test_alternating_mode(p: Params, alternating: bool) -> None:
    # Exact decisions on these points (no cancellation: each q is far from 0 or exactly 0).
    _, d_, q = exact_coefficients(p)
    assert (d_ < 0 or q < 0) is alternating  # precondition: the plan's rule, exact
    assert model.run(make_request(p, S_DEFAULT, 40)).summary.alternating_mode is alternating


@pytest.mark.parametrize("p", [DEFAULT, NEAR_MINUS_ONE_X, NEAR_ONE])
@pytest.mark.parametrize("shocks", [S_PERM, S_MIX4, ((M, 5.0, 2, 1.0), (F, 2.0, 3, 1.0))])
def test_summary_steady_state_matches_r4(p: Params, shocks: Shocks) -> None:
    # The same counts as slice 1's steady_state test (gamma_6 and gamma_4, at twice).
    s = model.run(make_request(p, shocks, 40)).summary
    pi_s, r_s = exact_steady_state(p, shocks)
    a, _, phi_pi, _ = exact_params(p)
    dabs = sum((abs(Fraction(z)) for k, z, _, r in shocks if r == 1.0 and k in (D, F)), Fraction())
    mabs = sum((abs(Fraction(z)) for k, z, _, r in shocks if r == 1.0 and k == M), Fraction())
    assert err(s.steady_state_inflation_gap, pi_s) <= 2 * gamma(6) * float(
        (dabs / a + mabs) / phi_pi
    )
    assert err(s.steady_state_rate_gap, r_s) <= 2 * gamma(4) * float(dabs / a)
    if shocks == S_MIX4:  # all temporary
        assert (s.steady_state_inflation_gap, s.steady_state_rate_gap) == (0.0, 0.0)


@pytest.mark.parametrize(("p", "shocks", "horizon"), RUN_CASES)
def test_final_values_are_the_series_at_h(p: Params, shocks: Shocks, horizon: int) -> None:
    c = model.run(make_request(p, shocks, horizon))
    sr = series(c)
    s = c.summary
    assert s.final_output_gap == sr["output_gap"][horizon]
    assert s.final_inflation_gap == sr["inflation_gap"][horizon]
    assert s.final_rate_gap == sr["rate_gap"][horizon]
    assert s.final_unemployment_gap == sr["unemployment_gap"][horizon]


def test_a_run_without_shocks_is_the_baseline() -> None:
    c = model.run(make_request(DEFAULT, (), 40))
    for name, v in series(c).items():
        assert v.shape == (41,), name
        assert not np.any(v), name
    s = c.summary
    assert (s.steady_state_inflation_gap, s.steady_state_rate_gap) == (0.0, 0.0)
    assert (s.final_output_gap, s.final_inflation_gap, s.final_rate_gap) == (0.0, 0.0, 0.0)
    assert s.final_unemployment_gap == 0.0
    assert all(ch.passed is not False for ch in c.checks)


# --- The stability refusal (plan D4; check 3) -----------------------------------------------

_AFTER_EQUALS = re.compile(r"=\s*([-\N{MINUS SIGN}]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)")


def numbers_after_equals(message: str) -> list[float]:
    """The numbers written right after an "=" (the message's "= X" and "= Y")."""
    return [float(v.replace("\N{MINUS SIGN}", "-")) for v in _AFTER_EQUALS.findall(message)]


@pytest.mark.parametrize(
    ("p", "left", "right"),
    [
        ((1.0, 0.5, 2.0, 0.5), 1.0, 1.0),  # phi_pi = 2 with the other defaults: on the boundary
        ((1.0, 0.5, 3.0, 0.5), 1.5, 1.0),  # above it
        ((1.0, 0.5, 0.5, 2.0), 0.25, -2.0),  # phi_x = 2 with a = 1: the right side is negative
        ((1.0, 1.0, 1.5, 0.25), 1.5, 1.5),  # on the boundary with phi_x = 1/4
    ],
)
def test_run_refuses_an_unstable_set_naming_both_sides(
    p: Params, left: float, right: float
) -> None:
    a, kappa, phi_pi, phi_x = exact_params(p)
    assert (kappa * a * phi_pi, 2 * (1 - a * phi_x)) == (Fraction(left), Fraction(right))
    with pytest.raises(ModelDomainError) as info:
        model.run(make_request(p, S_DEFAULT, 40))
    msg = str(info.value)
    found = numbers_after_equals(msg)
    # rel 1e-9: both sides are short decimals here, written to any sensible precision.
    assert any(math.isclose(v, left, rel_tol=1e-9) for v in found), msg
    assert any(math.isclose(v, right, rel_tol=1e-9) for v in found), msg
    assert "φ_π" in msg, msg
    assert "φ_x" in msg, msg
    assert "lower" in msg.lower(), msg


@pytest.mark.parametrize("p", [(1.0, 0.5, 2.0, 0.5), (1.0, 1.0, 1.5, 0.25), (1.0, 1.0, 2.0, 0.0)])
def test_run_accepts_one_ulp_inside_the_boundary(p: Params) -> None:
    inside = (p[0], p[1], float(np.nextafter(p[2], 0.0)), p[3])
    a, kappa, phi_pi, phi_x = exact_params(inside)
    exact_margin = 2 * (1 - a * phi_x) - kappa * a * phi_pi
    assert exact_margin > 0  # precondition: one ulp of phi_pi inside
    c = model.run(make_request(inside, S_DEFAULT, 40))
    assert all(np.all(np.isfinite(v)) for v in series(c).values())
    # The margin is ~1e-16: its float value is within slice 1's margin bound of the exact one.
    bound = 2 * gamma(5) * float(2 + 2 * a * phi_x + kappa * a * phi_pi)
    assert err(c.summary.stability_margin, exact_margin) <= bound


# --- C1 identical_before_first_effect (plan D8; check 1) ------------------------------------


def test_c1_is_zero_on_the_default_run() -> None:
    check = by_id(model.run(Nk3Request()).checks)["identical_before_first_effect"]
    assert (check.value, check.threshold, check.passed) == (0.0, 0.0, True)


@pytest.mark.parametrize("t", [0, 1, 4])
@pytest.mark.parametrize("field", SERIES)
def test_c1_counts_a_one_ulp_change_before_the_first_effect(field: str, t: int) -> None:
    # The default shock starts at s = 5: every series must be exactly 0 on t = 0..4. One ulp
    # up from 0 is the smallest subnormal, 5e-324.
    request = make_request(DEFAULT, S_DEFAULT, 40)
    c = series(model.run(request))
    check = checks_with(request, **{field: bumped(c[field], t)})
    assert check["identical_before_first_effect"].value == 1.0
    assert check["identical_before_first_effect"].passed is False


def test_c1_counts_every_mismatch() -> None:
    request = make_request(DEFAULT, S_DEFAULT, 40)
    c = series(model.run(request))
    moved = {n: bumped(c[n], i) for i, n in enumerate(SERIES)}
    assert checks_with(request, **moved)["identical_before_first_effect"].value == 4.0


@pytest.mark.parametrize("field", SERIES)
def test_c1_ignores_the_first_effect_period(field: str) -> None:
    request = make_request(DEFAULT, S_DEFAULT, 40)
    c = series(model.run(request))
    check = checks_with(request, **{field: bumped(c[field], 5)})
    assert check["identical_before_first_effect"].passed is True


def test_c1_uses_the_earliest_start_of_all_shocks() -> None:
    # S_MIX4 lists starts 2, 4, 6, 8: s_min = 2, so periods 0 and 1 are compared.
    request = make_request(DEFAULT, S_MIX4, 40)
    c = series(model.run(request))
    moved = checks_with(request, inflation_gap=bumped(c["inflation_gap"], 1))
    assert moved["identical_before_first_effect"].value == 1.0
    moved = checks_with(request, inflation_gap=bumped(c["inflation_gap"], 2))
    assert moved["identical_before_first_effect"].passed is True


# --- C2 and C3 (plan D8; check 2) -----------------------------------------------------------


@pytest.mark.parametrize(("check_id", "name"), THRESHOLDS.items())
def test_threshold_is_a_named_constant_with_its_derivation_in_a_comment(
    check_id: str, name: str
) -> None:
    # D8: value = max |r_t| / B_t with B_t first order; "twice" is the threshold.
    value = getattr(model, name)
    assert value == 2.0
    assert by_id(model.run(Nk3Request()).checks)[check_id].threshold == value
    lines = inspect.getsource(model).splitlines()
    (row,) = [i for i, line in enumerate(lines) if re.match(rf"{name}\s*(:[^=]*)?=", line)]
    assert row > 0
    assert lines[row - 1].lstrip().startswith("#"), f"{name} needs a derivation"


def test_worst_value_on_the_slice_1_grid_is_below_two() -> None:
    # Every case of the slice-1 grid (including the underflow cases) passes C1-C3, and the
    # worst C2 and C3 values are below their threshold 2.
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
    # a = phi_pi = 1, kappa = 0.99, phi_x = 0 (q = 0.01), one-off size 5 at period 1, H = 400:
    # the paths decay as ~0.01^n through the subnormal range to 0, where only the absolute
    # underflow term (mu per operation) bounds the residuals (plan, "Tolerances").
    c = series(model.run(make_request(p, shocks, horizon)))
    values = np.abs(np.concatenate([c["output_gap"], c["inflation_gap"]]))
    assert np.any((values > 0) & (values < TINY)), "precondition: the run reaches subnormals"
    checks = by_id(model.run(make_request(p, shocks, horizon)).checks)
    assert checks["is_residual"].passed is True, checks["is_residual"]
    assert checks["pc_residual"].passed is True, checks["pc_residual"]


# Planted residuals. Each case: a run without a monetary shock and a period t with n = t -
# s_min >= 25 (so a code count k = n + c with any c in 2..12 stays inside the window below).
# DEFAULT one-off demand at t = 150 is a late period whose bound is ~1e-11 of the run's largest
# (one global scale would miss it); the default run at t = H; a three-kind run; an
# alternating run near the -1 boundary, where the bounds do not decay.
PLANTS = [
    ((DEFAULT, ((D, 5.0, 1, 0.0),), 400), 150),
    ((DEFAULT, S_DEFAULT, 40), 40),
    ((DEFAULT, ((D, 1.0, 2, 0.8), (C, 0.5, 3, 0.5), (F, -1.0, 8, 1.0)), 60), 30),
    ((NEAR_MINUS_ONE_X, ((D, 1.0, 2, 0.8),), 200), 120),
]


def _planted(
    case: tuple[Params, Shocks, int], t: int, which: str, multiple: float
) -> dict[str, ValidationCheck]:
    """Move x_t so that r^IS_t (which = "is") or r^PC_t ("pc") changes by ``multiple`` B_t.

    x_t enters r^IS_t with coefficient 1 and r^PC_t with -kappa, and no other residual (r^IS
    of t + 1 uses r_t, r^PC of t + 1 uses x_{t+1}), so only period t moves. Why the verdicts
    are forced (B = the plan's first-order bound at t, rebuilt above):
    * precondition, asserted: |honest exact residual of the float series, with the code's own
      d_hat, s_hat| + the code's evaluation error (gamma_3, gamma_4 sigma) <= B / 2;
    * the float x_t + delta is checked to move the residual by multiple B within 5%;
    * multiple 1: |r| <= 1.05 B + B / 2 = 1.55 B, value <= 2 for any code bound >= 0.78 B;
    * multiple 4: |r| >= 3.8 B - B / 2 = 3.3 B, value > 2 for any code bound < 1.65 B.
    """
    p, shocks, horizon = case
    request = make_request(p, shocks, horizon)
    c = series(model.run(request))
    x, pi, r = c["output_gap"], c["inflation_gap"], c["rate_gap"]
    b_is, b_pc = plan_bounds(p, shocks, horizon, x, pi, r)
    a, kappa, _, _ = exact_params(p)
    xt = Fraction(x[t])
    if which == "is":
        d_hat = float_driver(shocks, (D, F), horizon)
        honest = xt - (-a * Fraction(r[t - 1]) + Fraction(d_hat[t]))
        sigma = abs(x[t]) + float(a) * abs(r[t - 1]) + abs(d_hat[t])
        bound, slack, coef = b_is[t], gamma(3) * sigma, Fraction(1)
    else:
        s_hat = float_driver(shocks, (C,), horizon)
        honest = Fraction(pi[t]) - Fraction(pi[t - 1]) - kappa * xt - Fraction(s_hat[t])
        sigma = abs(pi[t]) + abs(pi[t - 1]) + float(kappa) * abs(x[t]) + abs(s_hat[t])
        bound, slack, coef = b_pc[t], gamma(4) * sigma, -kappa
    assert bound > 0
    assert float(abs(honest)) + slack <= bound / 2, "precondition: honest residual is small"
    direction = 1.0 if (honest * coef) >= 0 else -1.0  # grow |r| (0 is grown upwards)
    moved = bumped(x, t, direction * multiple * bound / float(abs(coef)))
    change = float(abs(coef * (Fraction(moved[t]) - xt)))
    assert abs(change - multiple * bound) <= 0.05 * multiple * bound, "precondition: plant size"
    return checks_with(request, output_gap=moved)


def test_the_late_plant_period_has_a_bound_far_below_the_runs_largest() -> None:
    # Precondition of the per-period requirement (3.1 lesson): one global scale would hide it.
    (p, shocks, horizon), t = PLANTS[0]
    c = series(model.run(make_request(p, shocks, horizon)))
    for b in plan_bounds(p, shocks, horizon, c["output_gap"], c["inflation_gap"], c["rate_gap"]):
        assert b[t] < 1e-8 * float(np.max(b))


@pytest.mark.parametrize(("which", "check_id"), [("is", "is_residual"), ("pc", "pc_residual")])
@pytest.mark.parametrize(("case", "t"), PLANTS)
def test_c2_c3_flag_a_plant_of_four_times_the_periods_bound(
    case: tuple[Params, Shocks, int], t: int, which: str, check_id: str
) -> None:
    assert _planted(case, t, which, 4.0)[check_id].passed is False


@pytest.mark.parametrize(("which", "check_id"), [("is", "is_residual"), ("pc", "pc_residual")])
@pytest.mark.parametrize(("case", "t"), PLANTS)
def test_c2_c3_pass_a_plant_of_once_the_periods_bound(
    case: tuple[Params, Shocks, int], t: int, which: str, check_id: str
) -> None:
    assert _planted(case, t, which, 1.0)[check_id].passed is True


@pytest.mark.parametrize("t", [1, 2, 4])
def test_c2_fails_a_nonzero_residual_where_the_bound_is_zero(t: int) -> None:
    # t < s_min = 5: B^IS_t = 0, so the IS residual must be 0 exactly; x_t = 5e-324 breaks it.
    request = make_request(DEFAULT, S_DEFAULT, 40)
    c = series(model.run(request))
    check = checks_with(request, output_gap=bumped(c["output_gap"], t))["is_residual"]
    assert check.passed is False
    assert math.isfinite(check.value)


@pytest.mark.parametrize("t", [1, 2, 4])
def test_c3_fails_a_nonzero_residual_where_the_bound_is_zero(t: int) -> None:
    # pi_t = 5e-324 at t < s_min: r^PC_t = pi_t - pi_{t-1} - kappa x_t - s_t = 5e-324 != 0.
    request = make_request(DEFAULT, S_DEFAULT, 40)
    c = series(model.run(request))
    check = checks_with(request, inflation_gap=bumped(c["inflation_gap"], t))["pc_residual"]
    assert check.passed is False
    assert math.isfinite(check.value)


# --- C4 steady_state (informational) --------------------------------------------------------


@pytest.mark.parametrize("shocks", [S_PERM, S_COST, S_MIX4])
def test_c4_reports_the_distance_to_the_steady_state(shocks: Shocks) -> None:
    # value = max(|x_H|, |pi_H - pi*|, |r_H - r*|) against the exact iteration and R4. The
    # float series differ from the exact ones by at most 2 E_H (slice 1), asserted below to be
    # under 1e-10 of the value, so rel 1e-9 holds with margin.
    p, horizon = DEFAULT, 40
    x, pi, r, _ = exact_solution(p, shocks, horizon)
    pi_s, r_s = exact_steady_state(p, shocks)
    ref = float(max(abs(x[horizon]), abs(pi[horizon] - pi_s), abs(r[horizon] - r_s)))
    e_x, e_pi = path_bounds(p, shocks, horizon)
    e_r = rate_bound(p, shocks, horizon)
    assert ref > 1e-6  # precondition: far from 0
    assert 2 * max(e_x[horizon], e_pi[horizon], e_r[horizon]) <= 1e-10 * ref
    check = by_id(model.run(make_request(p, shocks, horizon)).checks)["steady_state"]
    assert check.value == rel_approx(ref, rel=1e-9)
    assert (check.threshold, check.passed, check.kind) == (None, None, "informational")


@pytest.mark.parametrize("p", [DEFAULT, NEAR_MINUS_ONE_X, NEAR_ONE])
def test_c4_note_names_the_spectral_radius(p: Params) -> None:
    radius = float(max(abs(v) for v in decimal_eigenvalues(p)))
    note = by_id(model.run(make_request(p, S_DEFAULT, 40)).checks)["steady_state"].note
    assert names_number(note, radius), (note, radius)


def test_checks_depend_only_on_their_arguments() -> None:
    # Calling per_run_checks twice on the same inputs gives the same checks, and it does not
    # modify the arrays it is given.
    request = make_request(DEFAULT, S_MIX4, 40)
    c = series(model.run(request))
    before = {n: v.copy() for n, v in c.items()}
    first = model.per_run_checks(request, **c)
    second = model.per_run_checks(request, **c)
    assert first == second
    for n in SERIES:
        assert np.array_equal(c[n], before[n]), n
