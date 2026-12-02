"""Schools of thought: three fixed parameter sets of the NK model (roadmap 3.5, slice 1).

The study traces one library shock (3.4's presets) under three named sets of the 3.3 equations,
Keynesian, Monetarist and New Classical, with one common policy rule (plan D3: phi_pi = 0.5,
phi_x = 0, beta = 2); the sets differ only in a and kappa.

Evidence kinds, kept separate (plan "Reference formulas"):

* **Orchestration (S1)** - each set's series, summary, note and checks equal a separate 3.4 run
  (``nk3_irf.model.run``) and a separate 3.3 run (``nk3.model.run`` with the unit shock built
  here) bit for bit. Same deterministic code on the same inputs: evidence that the wiring is
  right, not science.
* **Exact references (S2-S4)** - with c = kappa a phi_pi and lambda = 1 - c, closed forms in
  ``Fraction`` of the float parameters (derived on paper, written below), checked to *equal* the
  structural iteration of ``tests/economy/test_nk3.py`` (tolerance 0); the float runs are then
  compared with them within 3.3's per-period bounds at twice (3.4's ``irf_bounds``).
* **Counter-examples** - where the plan restricts a claim (S4 b not for cost-push; S4 c only
  for c in (0, 1]; S4 b is a bound, not an ordering), a case outside the restriction is shown
  to break it, so the page cannot overstate it (S5).

Interface the builder implements (given by the caller, not chosen here):

* ``simforge.economy.nk3_schools.sets``: ``COMMON_PHI_PI``, ``COMMON_PHI_X``, ``COMMON_BETA``;
  frozen dataclass ``SchoolSet(id, name, assumes: tuple[str, ...], policy_views, parameters:
  Nk3Parameters)``; ``SETS`` in D3's order; ``SET_IDS``; ``get(id)`` raising
  ``ModelDomainError`` for an unknown id.
* ``simforge.economy.nk3_schools.model``: ``MODEL_INFO`` (``economy.nk3.schools`` 1.0.0),
  ``FRAMING_NOTE``, ``impulse_request(request, school_set) -> ImpulseRequest``, ``run(request)``
  returning ``.results`` (each ``.school`` and ``.computation``, a 3.4 ``ImpulseComputation``)
  and ``.elapsed_ms``.
"""

from __future__ import annotations

import dataclasses
import itertools
import math
import re
from fractions import Fraction
from typing import Any

import numpy as np
import pytest

from simforge.core.errors import ModelDomainError
from simforge.economy.nk3 import model as nk3_model
from simforge.economy.nk3.schemas import Nk3Parameters, Nk3Request, Nk3Shock
from simforge.economy.nk3_irf import model as irf_model
from simforge.economy.nk3_irf.schemas import ImpulseRequest
from simforge.economy.nk3_schools import model, sets
from simforge.economy.nk3_schools.schemas import SchoolsRequest
from simforge.economy.shocks import ShockProfile
from tests.economy.test_nk3 import (
    Params,
    U,
    decimal_eigenvalues,
    eigen_tol,
    err,
    exact_params,
    gamma,
)
from tests.economy.test_nk3_irf import (
    PRESET_IDS,
    PROVED,
    SERIES,
    arr,
    asymptotic_tol,
    decimal_half_life,
    exact_irf,
    exact_steady,
    irf_bounds,
    kind_of,
    ref_sacrifice,
    reference_metrics,
    rho_of,
    sr_reference,
    steady_tols,
)

H = 40  # 3.4's default horizon; Acceptance 1 is stated at H = 40
# Plan D3's table, written here (never read from the code): (id, a, kappa).
PLAN_SETS: tuple[tuple[str, float, float], ...] = (
    ("keynesian", 0.5, 0.2),
    ("monetarist", 1.5, 0.5),
    ("new_classical", 1.0, 1.5),
)
SET_IDS = tuple(s for s, _, _ in PLAN_SETS)
PHI_PI, PHI_X, OKUN_BETA = 0.5, 0.0, 2.0  # D3: one common rule and Okun coefficient
SET_PARAMS: dict[str, Params] = {s: (a, k, PHI_PI, PHI_X) for s, a, k in PLAN_SETS}
# D3's nominal lambda = 1 - kappa a phi_pi per set (0.95 is nominal: fl(0.2) is not 1/5).
NOMINAL_LAMBDA = {
    "keynesian": Fraction(19, 20),
    "monetarist": Fraction(5, 8),
    "new_classical": Fraction(1, 4),
}
NOMINAL_SR = {"keynesian": 5.0, "monetarist": 2.0, "new_classical": 2 / 3}  # S3: 1/kappa
NON_PERMANENT_KINDS = ("demand", "fiscal", "monetary")  # S4 (b): not cost-push
# A kappa sweep inside the stability region (S4): a = 1, phi_pi = 1/2, phi_x = 0, so
# c = kappa / 2 runs over (0, 1] and every point is stable (0 < c < 2 (1 - a phi_x) = 2).
SWEEP: list[Params] = [(1.0, k, 0.5, 0.0) for k in (0.01, 0.2, 0.5, 1.0, 1.5, 2.0)]
# c = 3/2 in (1, 2): still stable, but lambda = -1/2 alternates (outside S4 c's range).
BEYOND: Params = (1.0, 3.0, 0.5, 0.0)


def plan_parameters(sid: str) -> Nk3Parameters:
    a, kappa, phi_pi, phi_x = SET_PARAMS[sid]
    return Nk3Parameters(a=a, kappa=kappa, phi_pi=phi_pi, phi_x=phi_x, beta=OKUN_BETA)


def c_and_lambda(p: Params) -> tuple[Fraction, Fraction]:
    a, kappa, phi_pi, _ = exact_params(p)
    c = kappa * a * phi_pi
    return c, 1 - c


def schools_run(preset: str, persistence: float | None = None, horizon: int = H) -> Any:
    request = SchoolsRequest(
        preset=preset, persistence=persistence, horizon=horizon, save_experiment=False
    )
    return model.run(request)


def by_id(computation: Any) -> dict[str, Any]:
    return {r.school.id: r.computation for r in computation.results}


# --- The sets (plan D2, D3) ------------------------------------------------------------------


def test_the_common_rule_is_the_plans() -> None:
    assert (sets.COMMON_PHI_PI, sets.COMMON_PHI_X, sets.COMMON_BETA) == (PHI_PI, PHI_X, OKUN_BETA)


def test_the_three_sets_in_historical_order_with_the_plans_values() -> None:
    assert tuple(s.id for s in sets.SETS) == SET_IDS
    assert tuple(sets.SET_IDS) == SET_IDS
    for s in sets.SETS:
        assert s.parameters == plan_parameters(s.id), s.id  # D3's literals, exact
        assert sets.get(s.id) == s


def test_sets_are_frozen_data() -> None:
    s = sets.SETS[0]
    assert dataclasses.is_dataclass(s)
    with pytest.raises(dataclasses.FrozenInstanceError):
        s.id = "changed"  # type: ignore[misc]
    assert isinstance(s.assumes, tuple)


@pytest.mark.parametrize("bad", ["", "Keynesian", "austrian", "keynesian ", "new classical"])
def test_an_unknown_set_is_refused(bad: str) -> None:
    with pytest.raises(ModelDomainError):
        sets.get(bad)


@pytest.mark.parametrize("sid", SET_IDS)
def test_each_set_is_exactly_stable_with_one_real_decay_rate(sid: str) -> None:
    # 3.3's Jury condition 0 < kappa a phi_pi < 2 (1 - a phi_x) in rationals of the floats, and
    # 0 < c <= 1 so lambda = 1 - c is in [0, 1): one real, non-alternating mode (D3).
    p = SET_PARAMS[sid]
    a, _, _, phi_x = exact_params(p)
    c, lam = c_and_lambda(p)
    margin = 2 * (1 - a * phi_x) - c
    assert c > 0
    assert margin > 0, (sid, margin)
    assert 0 <= lam < 1
    # D3's table: monetarist and new classical are dyadic, so lambda is exactly 5/8 and 1/4;
    # keynesian is 1 - fl(0.2)/4, which differs from 19/20 by |fl(0.2) - 1/5|/4 < 2^-55.
    if sid == "keynesian":
        assert 0 < abs(lam - NOMINAL_LAMBDA[sid]) < Fraction(1, 2**55)
    else:
        assert lam == NOMINAL_LAMBDA[sid]


# --- The text (Acceptance 4; plan D3, D4, D5) ------------------------------------------------


def sentences(text: str) -> list[str]:
    return [s for s in re.split(r"[.;:]\s*", text) if s.strip()]


NEGATIONS = re.compile(r"\b(no|not|without|lacks?|absent|missing|cannot)\b", re.IGNORECASE)


def test_every_set_lists_its_assumptions_and_policy_views_marked_not_modelled() -> None:
    for s in sets.SETS:
        assert s.name.strip(), s.id
        assert len(s.assumes) >= 1, s.id
        assert all(isinstance(t, str) and t.strip() for t in s.assumes), s.id
        assert isinstance(s.policy_views, str), s.id
        assert "not modelled" in s.policy_views.lower(), s.id


def test_new_classical_says_backward_looking_and_names_rational_expectations_as_absent() -> None:
    nc = sets.get("new_classical")
    text = " ".join([nc.name, *nc.assumes, nc.policy_views])
    assert "backward-looking expectations" in text.lower()
    named = [s for s in sentences(text) if "rational expectations" in s.lower()]
    assert named, "rational expectations is not named"
    assert any(NEGATIONS.search(s) for s in named), named  # named as absent (D4)


def test_the_framing_note_says_what_follows_if_you_assume_this() -> None:
    note = model.FRAMING_NOTE.lower()
    for phrase in (
        "assumption sets",
        "what follows if you assume this",
        "new keynesian",
        "same policy rule",
        "say nothing about which school is right",
    ):
        assert phrase in note, phrase


def test_model_info() -> None:
    assert (model.MODEL_INFO.id, model.MODEL_INFO.version) == ("economy.nk3.schools", "1.0.0")
    assert model.MODEL_INFO.name.strip()


# --- S1: orchestration, each set equals a separate 3.4 run and a separate 3.3 run -----------


S1_CASES: list[tuple[str, float | None]] = [(pr, None) for pr in PRESET_IDS] + [
    ("demand.persistent", 0.95),
    ("monetary.persistent", 0.0),
    ("cost_push.persistent", 0.9),
]


def nk3_twin(sid: str, preset: str, persistence: float | None, horizon: int = H) -> Any:
    """The 3.3 run of the unit shock (size 1 at period 1, rho of the profile), built here."""
    profile = ShockProfile(size=1.0, start_period=1, persistence=rho_of(preset, persistence))
    request = Nk3Request(
        parameters=plan_parameters(sid),
        shocks=[Nk3Shock(kind=kind_of(preset), profile=profile)],
        horizon=horizon,
        save_experiment=False,
    )
    return nk3_model.run(request)


@pytest.mark.parametrize(("preset", "persistence"), S1_CASES)
def test_s1_each_set_is_a_separate_3_4_run_and_a_separate_3_3_run(
    preset: str, persistence: float | None
) -> None:
    out = schools_run(preset, persistence)
    assert [r.school.id for r in out.results] == list(SET_IDS)  # D6's order, never sorted
    assert math.isfinite(out.elapsed_ms)
    assert out.elapsed_ms >= 0
    for r in out.results:
        sid, got = r.school.id, r.computation
        assert r.school == sets.get(sid)
        # (i) 3.4, run here with the set's parameters: bit for bit (same deterministic code).
        twin = irf_model.run(
            ImpulseRequest(
                parameters=plan_parameters(sid),
                preset=preset,
                persistence=persistence,
                horizon=H,
                save_experiment=False,
            )
        )
        for name in SERIES:
            assert np.array_equal(arr(getattr(got.irf, name)), arr(getattr(twin.irf, name)))
        assert got.summary == twin.summary, sid
        assert got.sacrifice_ratio_note == twin.sacrifice_ratio_note, sid
        assert got.checks == twin.checks, sid
        assert got.shock == twin.shock, sid
        # (ii) 3.3 with the unit shock built here: periods 1..H are lags 0..H-1, exactly.
        base = nk3_twin(sid, preset, persistence)
        for name in SERIES:
            series = arr(getattr(base, name))[1:]
            assert np.array_equal(arr(getattr(got.irf, name)), series), (sid, name)
        assert got.checks == base.checks, sid
        assert got.summary.inflation_gap.steady_state == base.summary.steady_state_inflation_gap
        assert got.summary.rate_gap.steady_state == base.summary.steady_state_rate_gap
        assert all(c.passed is not False for c in got.checks), sid


@pytest.mark.parametrize("sid", SET_IDS)
def test_impulse_request_carries_the_sets_parameters_and_the_study_inputs(sid: str) -> None:
    request = SchoolsRequest(preset="cost_push.persistent", persistence=0.6, horizon=25)
    sub = model.impulse_request(request, sets.get(sid))
    assert isinstance(sub, ImpulseRequest)
    assert sub.parameters == plan_parameters(sid)
    assert (sub.preset, sub.persistence, sub.horizon) == ("cost_push.persistent", 0.6, 25)


# --- S2: closed forms with phi_x = 0 (every set) ---------------------------------------------


def closed_one_off_demand(p: Params, horizon: int = H) -> dict[str, list[Fraction]]:
    """S2: x_0 = 1, pi_0 = kappa; x_j = -a phi_pi kappa lambda^(j-1), pi_j = kappa lambda^j
    (j >= 1); with phi_x = 0 and no monetary term r_j = phi_pi pi_j; Okun u_j = -x_j / beta."""
    a, kappa, phi_pi, _ = exact_params(p)
    _, lam = c_and_lambda(p)
    x = [Fraction(1)] + [-a * phi_pi * kappa * lam ** (j - 1) for j in range(1, horizon)]
    pi = [kappa * lam**j for j in range(horizon)]
    r = [phi_pi * v for v in pi]
    u = [-v / Fraction(OKUN_BETA) for v in x]
    return dict(zip(SERIES, (x, pi, r, u), strict=True))


def closed_one_off_monetary(p: Params, horizon: int = H) -> dict[str, list[Fraction]]:
    """S4 (a), derived on paper the same way: the rate moves at lag 0 (r_0 = 1), output one
    lag later, x_1 = -a; then x_j = a c lambda^(j-2) (j >= 2), pi_0 = 0, pi_j = -kappa a
    lambda^(j-1) (j >= 1) (0^0 = 1 at c = 1)."""
    a, kappa, _, _ = exact_params(p)
    c, lam = c_and_lambda(p)
    x = [Fraction(0), -a] + [a * c * lam ** (j - 2) for j in range(2, horizon)]
    pi = [Fraction(0)] + [-kappa * a * lam ** (j - 1) for j in range(1, horizon)]
    return {"output_gap": x, "inflation_gap": pi}


@pytest.mark.parametrize("p", [*SET_PARAMS.values(), *SWEEP])
def test_s2_closed_forms_equal_the_structural_iteration(p: Params) -> None:
    # Two independent exact references (closed form, structural equations in Fraction) agree
    # exactly, for demand and fiscal (both enter d_t) and the monetary form of S4 (a).
    closed = closed_one_off_demand(p)
    for preset in ("demand.one_off", "fiscal.one_off"):
        ref = exact_irf(p, preset)
        for name in SERIES:
            assert ref[name] == closed[name], (p, preset, name)
    ref = exact_irf(p, "monetary.one_off")
    for name, values in closed_one_off_monetary(p).items():
        assert ref[name] == values, (p, name)


@pytest.mark.parametrize("preset", ["demand.one_off", "fiscal.one_off"])
def test_s2_each_sets_float_irf_matches_the_closed_form(preset: str) -> None:
    out = by_id(schools_run(preset))
    for sid, p in SET_PARAMS.items():
        closed = closed_one_off_demand(p)
        # Twice 3.3's per-period first-order bounds (plan "Tolerances": none new).
        bounds = irf_bounds(p, preset)
        for name in SERIES:
            got = arr(getattr(out[sid].irf, name))
            assert got.shape == (H,)
            bad = [j for j in range(H) if not err(got[j], closed[name][j]) <= bounds[name][j]]
            assert not bad, (sid, name, bad[:3])
        # On impact every operation multiplies zeros or adds 1, so the floats are exact.
        assert arr(out[sid].irf.output_gap)[0] == 1.0
        assert arr(out[sid].irf.inflation_gap)[0] == p[1]


# --- S3: the sacrifice ratio is 1/kappa wherever 3.4 defines it with no cost-push after p ----


def window_sr(
    x: list[Fraction], pi: list[Fraction], p_: int, q_: int
) -> tuple[Fraction, Fraction, Fraction]:
    num = -sum(x[p_ + 1 : q_ + 1], Fraction(0))
    den = pi[p_] - pi[q_]
    return num / den, num, den


def window_tol(
    x: list[Fraction], num: Fraction, den: Fraction, bounds: dict[str, Any], p_: int, q_: int
) -> float:
    """sr_reference's bound (3.4) on a given window: first-order quotient bound |dN|/|D| +
    |N| |dD| / D^2, doubled for second order (dD < D/10 asserted), plus 2u |SR|."""
    eb, pb = bounds["output_gap"], bounds["inflation_gap"]
    d_n = float(np.sum(eb[p_ + 1 : q_ + 1])) + gamma(q_ - p_) * sum(
        abs(float(v)) for v in x[p_ + 1 : q_ + 1]
    )
    d_d = float(pb[p_] + pb[q_]) + U * abs(float(den))
    assert d_d < abs(float(den)) / 10  # first order is valid
    tol = 2 * (d_n / abs(float(den)) + abs(float(num)) * d_d / float(den) ** 2)
    return tol + 2 * U * abs(float(num / den))


# The trough of permanent monetary under new classical (lambda = 1/4) lies on a float plateau
# at H = 40: pi_38 - pi_39 ~ 1e-23 against bounds ~1e-14, so the exact trough lag 39 has no
# margin and the float q may be any lag whose exact pi is within the bounds of the minimum.
# By S3 the ratio is 1/kappa on every window (p, q] anyway. (Reported to the caller.)
NO_TROUGH_MARGIN = {("new_classical", "monetary.permanent")}


@pytest.mark.parametrize("preset", PROVED)
def test_s3_sacrifice_ratio_is_one_over_kappa_for_each_set(preset: str) -> None:
    out = by_id(schools_run(preset))
    for sid, p in SET_PARAMS.items():
        kappa = Fraction(p[1])
        ref = exact_irf(p, preset)
        x, pi = ref["output_gap"], ref["inflation_gap"]
        exact = ref_sacrifice(x, pi)
        assert exact.value == 1 / kappa, (sid, preset)  # S3 in Fraction, tolerance 0
        assert float(1 / kappa) == NOMINAL_SR[sid]  # the plan's 5, 2, 2/3 (rounded to float)
        s = out[sid].summary
        assert s.sacrifice_ratio is not None, (sid, preset, s.sacrifice_ratio_reason)
        assert s.sacrifice_ratio_reason is None
        p_, q_ = s.sacrifice_ratio_peak_lag, s.sacrifice_ratio_trough_lag
        assert p_ is not None
        assert q_ is not None
        assert 0 <= p_ < q_ < H
        sr, num, den = window_sr(x, pi, p_, q_)
        assert sr == 1 / kappa, (sid, preset, p_, q_)  # telescoped PC: any window gives 1/kappa
        bounds = irf_bounds(p, preset)
        assert err(s.sacrifice_ratio, sr) <= window_tol(x, num, den, bounds, p_, q_), sid
        _, _, p_margin, q_margin = sr_reference(p, preset)
        assert p_margin > 0, (sid, preset, "p has no margin")
        assert p_ == exact.peak_lag, (sid, preset)
        if (sid, preset) in NO_TROUGH_MARGIN:
            assert q_margin <= 0  # the documented plateau; a margin here would be news
            low = min(pi[p_ + 1 :])
            pb = bounds["inflation_gap"]
            assert exact.trough_lag is not None
            assert pi[q_] - low <= Fraction(pb[q_]) + Fraction(pb[exact.trough_lag]), (sid, q_)
        else:
            assert q_margin > 0, (sid, preset, "q has no margin")
            assert q_ == exact.trough_lag, (sid, preset)


@pytest.mark.parametrize("preset", ["demand.permanent", "fiscal.permanent"])
def test_s3_no_ratio_for_permanent_demand_under_any_set(preset: str) -> None:
    # With lambda in [0, 1), pi_j = (1 - lambda^(j+1)) / (a phi_pi) rises at every lag, so there
    # is no trough after the peak and 3.4 reports null with a reason.
    out = by_id(schools_run(preset))
    for sid, p in SET_PARAMS.items():
        pi = exact_irf(p, preset)["inflation_gap"]
        assert all(pi[j + 1] > pi[j] for j in range(H - 1)), sid
        s = out[sid].summary
        assert s.sacrifice_ratio is None, sid
        assert isinstance(s.sacrifice_ratio_reason, str)
        assert s.sacrifice_ratio_reason.strip()


# --- 3.4's metrics on the sets (independent Fraction reference, margins asserted) ------------


@pytest.mark.parametrize("preset", PRESET_IDS)
def test_peak_half_life_and_cumulative_of_each_set(preset: str) -> None:
    out = by_id(schools_run(preset))
    for sid, p in SET_PARAMS.items():
        s = out[sid].summary
        for name, m in reference_metrics(p, preset).items():
            got = getattr(s, name)
            # Margins are asserted: a lag without margin is a finding, never loosened.
            assert m.peak_margin > 0, (sid, preset, name)
            assert m.half_life_margin > 0, (sid, preset, name)
            assert got.peak_lag == m.peak_lag, (sid, preset, name)
            assert err(got.peak_value, m.peak_value) <= m.peak_value_tol, (sid, preset, name)
            assert got.half_life == m.half_life, (sid, preset, name)
            assert err(got.cumulative, m.cumulative) <= m.cumulative_tol, (sid, preset, name)
            assert err(got.steady_state, m.steady_state) <= m.steady_tol, (sid, preset, name)


@pytest.mark.parametrize("preset", ["demand.one_off", "monetary.one_off", "cost_push.one_off"])
def test_asymptotic_half_life_is_ln2_over_minus_ln_lambda(preset: str) -> None:
    # phi_x = 0: T = lambda, D = 0, so the eigenvalues are lambda and 0 and r = lambda for a
    # one-off shock; reference in decimal (50 digits), 3.4's bound with 3.3's eigenvalue bound.
    out = by_id(schools_run(preset))
    for sid, p in SET_PARAMS.items():
        radius = max(abs(v) for v in decimal_eigenvalues(p))
        ref = float(decimal_half_life(radius))
        got = out[sid].summary.asymptotic_half_life
        assert got is not None
        assert abs(got - ref) <= asymptotic_tol(ref, float(radius), eigen_tol(p)), sid
    # The plan's risk note: the keynesian asymptotic half-life is ~13.5 periods (ln 2 / -ln 0.95
    # = 13.513...; 0.02 covers the plan's rounding to one decimal).
    radius = max(abs(v) for v in decimal_eigenvalues(SET_PARAMS["keynesian"]))
    assert abs(float(decimal_half_life(radius)) - 13.5) < 0.02


# --- S4 (a): the rate channel ----------------------------------------------------------------


@pytest.mark.parametrize("p", [*SET_PARAMS.values(), *SWEEP, (2.5, 0.3, 0.5, 0.0)])
def test_s4a_one_lag_after_a_rate_shock_output_is_minus_a_whatever_kappa(p: Params) -> None:
    x = exact_irf(p, "monetary.one_off")["output_gap"]
    assert x[0] == 0
    assert x[1] == -Fraction(p[0])


def test_s4a_keynesian_rate_response_is_a_third_of_the_monetarists() -> None:
    out = by_id(schools_run("monetary.one_off"))
    xs = {sid: arr(out[sid].irf.output_gap) for sid in SET_IDS}
    # At lag 1 the engine computes -a * 1 plus products of exact zeros: exact in floats.
    for sid, (a, _, _, _) in SET_PARAMS.items():
        assert xs[sid][0] == 0.0, sid
        assert xs[sid][1] == -a, sid
    assert Fraction(xs["keynesian"][1]) / Fraction(xs["monetarist"][1]) == Fraction(1, 3)


# --- S4 (b): inflation inertia (a bound, not an ordering) ------------------------------------


def kappa_free_bound(p: Params, preset: str, horizon: int = H) -> Fraction:
    """C with sum_{k<H} |x_k| <= C for c in (0, 1], C free of kappa. One-off: demand 1 + (1 -
    lambda^(H-1)) <= 2, monetary a + a c sum lambda^n <= 2a (S2, S4 a). A shock path rho^i is
    the one-off response shifted i lags with weight rho^i (linearity), so C = 2 max(1, a) times
    sum_{i<H} rho^i <= min(H, 1/(1 - rho))."""
    a = Fraction(p[0])
    rho = Fraction(rho_of(preset, None))
    reach = Fraction(horizon) if rho == 1 else min(Fraction(horizon), 1 / (1 - rho))
    return 2 * max(Fraction(1), a) * reach


S4B_PRESETS = [pr for pr in PRESET_IDS if kind_of(pr) in NON_PERMANENT_KINDS]


@pytest.mark.parametrize("p", [*SET_PARAMS.values(), *SWEEP])
@pytest.mark.parametrize("preset", S4B_PRESETS)
def test_s4b_inflation_is_bounded_by_kappa_times_the_output_path(p: Params, preset: str) -> None:
    # Telescoped Phillips curve with s = 0 and pi = 0 before the shock: pi_j = kappa sum_{k<=j}
    # x_k, so |pi_j| <= kappa sum_{k<=j} |x_k| <= kappa C at fixed H (tolerance 0, Fraction).
    kappa = Fraction(p[1])
    ref = exact_irf(p, preset)
    x, pi = ref["output_gap"], ref["inflation_gap"]
    running = Fraction(0)
    for j in range(H):
        running += abs(x[j])
        assert abs(pi[j]) <= kappa * running, (p, preset, j)
    bound = kappa_free_bound(p, preset)
    assert running <= bound, (p, preset)
    assert max(abs(v) for v in pi) <= kappa * bound  # -> 0 as kappa -> 0 at fixed H


def test_s4b_does_not_hold_for_cost_push() -> None:
    # The cost-push term enters pi directly: pi_0 = 1 while x_0 = 0, for every set.
    for p in SET_PARAMS.values():
        ref = exact_irf(p, "cost_push.one_off")
        assert ref["output_gap"][0] == 0
        assert ref["inflation_gap"][0] == 1
        assert abs(ref["inflation_gap"][0]) > Fraction(p[1]) * abs(ref["output_gap"][0])


def test_s4b_is_a_bound_not_a_lag_by_lag_ordering_in_kappa() -> None:
    # pi_j = kappa (1 - kappa a phi_pi)^j falls with kappa once c > 1/(j+1): at lag 5, kappa =
    # 1.5 gives less inflation than kappa = 0.5 (a = 1). So "inflation shrinks with kappa" holds
    # only as the bound kappa C, never as an ordering at every lag (S5).
    low, high = (1.0, 0.5, 0.5, 0.0), (1.0, 1.5, 0.5, 0.0)
    pi_low = exact_irf(low, "demand.one_off")["inflation_gap"]
    pi_high = exact_irf(high, "demand.one_off")["inflation_gap"]
    assert pi_high[0] > pi_low[0]  # on impact pi_0 = kappa
    assert pi_high[5] < pi_low[5]
    # And across the sets (which also differ in a): new classical's larger kappa gives less
    # inflation than the keynesian set at lag 5 of a demand shock.
    k_pi = exact_irf(SET_PARAMS["keynesian"], "demand.one_off")["inflation_gap"]
    nc_pi = exact_irf(SET_PARAMS["new_classical"], "demand.one_off")["inflation_gap"]
    assert nc_pi[5] < k_pi[5]


def test_s4b_permanent_demand_long_run_inflation_does_not_depend_on_kappa() -> None:
    # pi_inf = 1/(a phi_pi) (3.3 R4): the same for every kappa at fixed a and phi_pi.
    values = {exact_steady(p, "demand.permanent")[0] for p in SWEEP}
    assert values == {Fraction(2)}  # a = 1, phi_pi = 1/2
    out = by_id(schools_run("demand.permanent"))
    for sid, p in SET_PARAMS.items():
        pi_s, _ = exact_steady(p, "demand.permanent")
        assert pi_s == 1 / (Fraction(p[0]) * Fraction(PHI_PI))
        tol_pi, _ = steady_tols(p, "demand.permanent")  # 3.3's bound at twice
        assert err(out[sid].summary.inflation_gap.steady_state, pi_s) <= tol_pi, sid


# --- S4 (c): speed of adjustment, and the total output response after impact ----------------


def sorted_by_c(params: list[Params]) -> list[Params]:
    return sorted(params, key=lambda p: c_and_lambda(p)[0])


def test_s4c_the_tail_decays_faster_for_larger_c() -> None:
    # x_j / x_1 = lambda^(j-1) (S2), strictly smaller for larger c in (0, 1] at every j >= 2.
    for group in (sorted_by_c(SWEEP), [SET_PARAMS[s] for s in SET_IDS]):
        cs = [c_and_lambda(p)[0] for p in group]
        assert cs == sorted(cs)
        assert len(set(cs)) == len(cs)
        assert all(0 < c <= 1 for c in cs)
        ratios = []
        for p in group:
            x = exact_irf(p, "demand.one_off")["output_gap"]
            _, lam = c_and_lambda(p)
            r = [abs(x[j] / x[1]) for j in range(1, H)]
            assert r == [lam ** (j - 1) for j in range(1, H)], p
            ratios.append(r)
        for slow, fast in itertools.pairwise(ratios):
            assert all(fast[j] < slow[j] for j in range(1, H - 1))


@pytest.mark.parametrize("p", [*SET_PARAMS.values(), *SWEEP])
def test_s4c_total_output_response_after_impact_is_one_for_every_c(p: Params) -> None:
    # sum_{j=1}^{H-1} |x_j| = c (1 - lambda^(H-1)) / (1 - lambda) = 1 - lambda^(H-1) (finite
    # geometric series), whose limit is exactly 1 for every c in (0, 1].
    _, lam = c_and_lambda(p)
    x = exact_irf(p, "demand.one_off")["output_gap"]
    total = sum((abs(v) for v in x[1:]), Fraction(0))
    assert total == 1 - lam ** (H - 1), p
    assert 0 <= 1 - total <= lam ** (H - 1)
    if lam == 0:
        assert total == 1


def test_s4c_the_total_is_not_one_outside_c_in_0_1() -> None:
    # c = 3/2 (stable, lambda = -1/2 alternates): sum |x_j| = c (1 - |lambda|^(H-1)) /
    # (1 - |lambda|) -> 3, so S4 c's restriction to (0, 1] is needed.
    c, lam = c_and_lambda(BEYOND)
    assert (c, lam) == (Fraction(3, 2), Fraction(-1, 2))
    x = exact_irf(BEYOND, "demand.one_off")["output_gap"]
    total = sum((abs(v) for v in x[1:]), Fraction(0))
    assert total == c * (1 - abs(lam) ** (H - 1)) / (1 - abs(lam))
    assert total > 2


def test_s4c_each_sets_float_total_after_impact_is_within_its_bound_of_the_exact() -> None:
    out = by_id(schools_run("demand.one_off"))
    for sid, p in SET_PARAMS.items():
        _, lam = c_and_lambda(p)
        exact = 1 - lam ** (H - 1)
        x = arr(out[sid].irf.output_gap)
        b = irf_bounds(p, "demand.one_off")["output_gap"]
        got = float(np.sum(np.abs(x[1:])))
        # Each |x_j| is within its 2E bound; summing H - 1 terms adds at most gamma_(H-1) of
        # sum |x_j| (3.4's cumulative rule).
        tol = float(np.sum(b[1:])) + gamma(H - 1) * float(np.sum(np.abs(x[1:])))
        assert err(got, exact) <= tol, sid
