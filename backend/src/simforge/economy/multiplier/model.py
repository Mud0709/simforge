"""Orchestrates one multiplier run: baseline and shocked scenario, the response, diagnostics.

Pure computation: no HTTP, no database. The API layer adds run metadata and persistence.
Rounding counts below use u = 2^-53 and gamma_k = k u / (1 - k u) (Higham 2002, section 3.1),
as in the plan's "Tolerances"; every threshold is twice its first-order bound.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.multiplier import simulation as sim
from simforge.economy.multiplier.schemas import (
    MultiplierParameters,
    MultiplierRequest,
    MultiplierSummary,
)
from simforge.economy.shocks import FloatArray, shock_path

MODEL_INFO = ModelInfo(
    id="economy.multiplier",
    version="1.0.0",
    name="Keynesian dynamic multiplier (expenditure lag)",
    description="Output responds round by round to changes in government spending, private "
    "demand or lump-sum tax, in an open economy with proportional tax and imports.",
)

UNITS: dict[str, str] = {
    "mpc": "fraction of disposable income",
    "tax_rate": "fraction of income",
    "import_propensity": "fraction of income",
    "autonomous_consumption": "model units per period",
    "investment": "model units per period",
    "government_spending": "model units per period",
    "exports": "model units per period",
    "lump_sum_tax": "model units per period",
    "shock_size": "model units per period",
    "persistence": "fraction of the shock still present next period",
    "start_period": "period",
    "horizon": "periods",
    "output": "model units per period",
    "consumption": "model units per period",
    "net_exports": "model units per period",
    "tax_revenue": "model units per period",
    "budget_balance": "model units per period (positive = surplus)",
    "multiplier": "dimensionless (output per unit of autonomous spending)",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="expenditure_lag_timing",
        statement="Timing: households spend out of last period's income, C_t = C̄ + "
        "c[(1 - τ)Y_{t-1} - T_{t-1}], and imports follow last period's income, M_t = "
        "mY_{t-1}. A spending change raises output in its own period; a tax change first "
        "moves tax revenue in its period and output one period later.",
    ),
    Assumption(
        id="demand_determined_output",
        statement="Output is set by spending: firms produce whatever is demanded, with spare "
        "capacity and fixed prices, wages and interest rates. There is no crowding out, "
        "inflation or supply limit.",
    ),
    Assumption(
        id="fixed_propensities",
        statement="The propensities c, τ and m and the autonomous spending C̄, Ī, Ḡ, X̄, T̄ "
        "are fixed numbers set outside the model, and nobody anticipates a shock.",
    ),
    Assumption(
        id="private_demand_in_investment",
        statement="A private-demand shock is a change in autonomous private spending; it is "
        "reported inside investment I_t.",
    ),
    Assumption(
        id="steady_state_start",
        statement="Period 0 is the baseline steady state Y* = A / w; every shock starts in "
        "period 1 or later.",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(id="E1", text="Y_t = C_t + I_t + G_t + X - M_t",
             meaning="Output equals spending on domestic output."),
    Equation(id="E2", text="C_t = C̄ + c[(1 - τ)Y_{t-1} - T_{t-1}]",
             meaning="Consumption follows last period's disposable income."),
    Equation(id="E3", text="M_t = m·Y_{t-1}",
             meaning="Imports are a fixed share of last period's income."),
    Equation(id="E4", text="Y_t = A_t + b·Y_{t-1},  b = c(1 - τ) - m",
             meaning="Each period, a share b of last period's income is spent again at home."),
    Equation(id="E5", text="Y* = A / (1 - b),  k = 1 / (1 - b) = 1 / (MPS + MPT + MPM)",
             meaning="The steady state, and the multiplier as one over the leakages."),
    Equation(id="E6", text="e_t = size·ρ^(t - s) for t ≥ s, 0 before s",  # noqa: RUF001 (Greek rho)
             meaning="A shock starts at period s and keeps a share ρ each period."),  # noqa: RUF001
]  # fmt: skip

METHOD_NOTE = (
    "Paths come from iterating the exact recurrence Y_t = A_t + bY_{t-1}: there is no "
    "discretisation error, only floating-point rounding. The response ΔY has its own "
    "recurrence from 0 rather than being a difference of two paths. The multiplier, the tax "
    "multiplier and the long-run ΔY* are exact formulas; the paths reach ΔY* only as t → ∞."
)

U = 2.0**-53


def _gamma(k: int) -> float:
    return k * U / (1 - k * U)


# C2: with Y = fl(A / w_hat), A + b Y - Y = -A theta (|theta| <= u, A <= Y since w <= 1) plus
# (1 - b_hat - w_hat) Y, where |b_hat - b| <= gamma_3 (c(1 - tau) + m) <= 5.7 u (m <= c(1 - tau)
# <= 0.95) and |w_hat - w| <= gamma_5 w <= 5 u; evaluating it adds u b Y and u (A + b Y) <= u Y
# (the last subtraction is exact by Sterbenz). Total <= 12.7 u Y, independent of cancellation
# inside A (A is the float value both sides use). First order 13 u, twice: 26 u = 2.9e-15.
STEADY_STATE_RESIDUAL_THRESHOLD = 26 * U
# C3: value = max_t |(Y^scen_t - Y^base_t) - dY_t| / F_t, with F_t the plan's first-order
# bound E^L,base_t + E^L,scen_t + E^D_t + u |Y^scen_t - Y^base_t| ("Tolerances", evaluated
# in floats from this run; its own rounding is negligible against the margin). Twice F_t:
DEVIATION_CONSISTENCY_THRESHOLD = 2.0
# C4's threshold covers kappa_t = sigma_t / Y_t up to this (derivation below).
COVERED_CONDITIONING = 4.0
# C4: each side of Y_t = C_t + I_t + G_t + (X - M)_t takes at most 35 roundings at t >= 1
# (Y: 5 for A, 8 for up to 4 shock components, 1 to add them, 3 for b_hat, 2 in the step;
# the sum: 5 in C_t, 4 shock additions to T, I, G, 2 for X - M, 3 to add, 1 to subtract), and
# at t = 0 fewer (C2's 13 plus 16). Each is at most u sigma_t, sigma_t = |A|_abs + K_t +
# (c(1 - tau) + m)|Y_{t-1}| + |Y_t| bounding every partial sum, so first order |res_t| <=
# 36 u sigma_t. Relative to Y_t that is 36 u kappa_t, kappa_t = sigma_t / Y_t; without
# cancelling signs kappa <= w + 1.9 + 1 < COVERED_CONDITIONING. Twice: 2 * 36 * 4 u = 3.2e-14
# (a period whose inputs cancel, kappa_t > 4, has its value scaled by 4 / kappa_t instead).
EXPENDITURE_IDENTITY_THRESHOLD = 2 * 36 * COVERED_CONDITIONING * U
# C5's note counts periods until the remaining share falls below this.
CONVERGED_SHARE = 1e-6


@dataclass(frozen=True, slots=True)
class MultiplierPaths:
    """One scenario over periods 0..H (model units per period)."""

    output: FloatArray
    consumption: FloatArray
    investment: FloatArray
    government_spending: FloatArray
    net_exports: FloatArray
    tax_revenue: FloatArray
    budget_balance: FloatArray


@dataclass(frozen=True, slots=True)
class MultiplierComputation:
    economy: sim.MultiplierEconomy
    baseline: MultiplierPaths
    scenario: MultiplierPaths
    deviation: FloatArray
    steady_state: float
    rounds: FloatArray
    summary: MultiplierSummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def to_economy(p: MultiplierParameters) -> sim.MultiplierEconomy:
    return sim.MultiplierEconomy(**p.model_dump())


def _engine_shocks(request: MultiplierRequest) -> list[sim.Shock]:
    return [(s.kind, s.profile) for s in request.shocks]


def _component_abs(e: sim.MultiplierEconomy, shocks: list[sim.Shock], horizon: int) -> FloatArray:
    """K_t = sum_i |component_i,t|: e_t for spending and demand, c e_{t-1} for a tax change."""
    k = np.zeros(horizon + 1)
    for kind, profile in shocks:
        path = np.abs(shock_path(profile, horizon))
        if kind == sim.TAX:
            k[1:] += e.mpc * path[:-1]
        else:
            k += path
    return k


def _abs_autonomous(e: sim.MultiplierEconomy) -> float:
    """|A|_abs = C + I + G + |X| + c |T|."""
    return (
        e.autonomous_consumption
        + e.investment
        + e.government_spending
        + abs(e.exports)
        + e.mpc * abs(e.lump_sum_tax)
    )


def build_paths(
    e: sim.MultiplierEconomy, shocks: list[sim.Shock], output: FloatArray
) -> MultiplierPaths:
    """Components of output from the level path (period -1 taken as the steady state)."""
    horizon = len(output) - 1

    def level(base: float, kind: str) -> FloatArray:
        series = np.full(horizon + 1, base)
        for k, profile in shocks:
            if k == kind:
                series = series + shock_path(profile, horizon)
        return series

    g = level(e.government_spending, "government_spending")
    tax = level(e.lump_sum_tax, sim.TAX)
    y_prev = np.concatenate(([output[0]], output[:-1]))
    t_prev = np.concatenate(([tax[0]], tax[:-1]))
    revenue = e.tax_rate * output + tax
    return MultiplierPaths(
        output=output,
        consumption=e.autonomous_consumption + e.mpc * ((1.0 - e.tax_rate) * y_prev - t_prev),
        investment=level(e.investment, "private_demand"),
        government_spending=g,
        net_exports=e.exports - e.import_propensity * y_prev,
        tax_revenue=revenue,
        budget_balance=revenue - g,
    )


def _level_bound(
    e: sim.MultiplierEconomy, k: FloatArray, output: FloatArray, delta_b: float
) -> FloatArray:
    """First-order E^L_t = b^t E_0 + gamma_{3t+7} sum_{j<t} b^j |A|_abs,t-j
    + delta_b sum_{j<t} b^j |Y_{t-1-j}|, E_0 = gamma_11 |A|_abs / w (plan, "Tolerances")."""
    b, a_abs = sim.spending_propensity(e), _abs_autonomous(e)
    e0 = _gamma(11) * a_abs / sim.withdrawal_rate(e)
    out = np.empty(len(output))
    out[0] = e0
    p_sum = q_sum = 0.0
    for t in range(1, len(output)):
        p_sum = (a_abs + k[t]) + b * p_sum
        q_sum = abs(output[t - 1]) + b * q_sum
        out[t] = b**t * e0 + _gamma(3 * t + 7) * p_sum + delta_b * q_sum
    return out


def _deviation_bound(
    e: sim.MultiplierEconomy, k: FloatArray, s_min: int, delta_b: float
) -> FloatArray:
    """First-order E^D_t = gamma_{3n+7} S_t + delta_b sum_{j=1}^{n} j b^{j-1} K_{t-j},
    n = t - s_min, S_t = sum_{j=0}^{n} b^j K_{t-j}; 0 before s_min (plan, "Tolerances")."""
    b = sim.spending_propensity(e)
    out = np.zeros(len(k))
    s_sum = d_sum = 0.0
    for t in range(s_min, len(k)):
        d_sum = b * d_sum + s_sum
        s_sum = k[t] + b * s_sum
        out[t] = _gamma(3 * (t - s_min) + 7) * s_sum + delta_b * d_sum
    return out


def deviation_bound(request: MultiplierRequest) -> FloatArray:
    """First-order E^D_t of this request's response dY (the bound C3 uses), for replay."""
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    s_min = min((p.start_period for _, p in shocks), default=request.horizon + 1)
    delta_b = _gamma(3) * (e.mpc * (1.0 - e.tax_rate) + e.import_propensity)
    return _deviation_bound(e, _component_abs(e, shocks, request.horizon), s_min, delta_b)


def _remaining_note(remaining: float, b: float) -> str:
    if remaining <= CONVERGED_SHARE or b == 0.0:
        return f"Within {CONVERGED_SHARE:g} of the long-run ΔY* (relative)."
    more = math.ceil(math.log(CONVERGED_SHARE / remaining) / math.log(b))
    return (
        f"The remaining gap shrinks by a factor b = {b:.4g} each period (b^n after n "
        f"periods): about {more} more periods would bring it below {CONVERGED_SHARE:g} "
        "(an estimate for the permanent shocks; transitory ones fade at their own rate)."
    )


def per_run_checks(
    request: MultiplierRequest,
    baseline: MultiplierPaths,
    scenario: MultiplierPaths,
    deviation: FloatArray,
    steady_state: float,
) -> list[ValidationCheck]:
    """The checks reported with every run, computed only from the arguments."""
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon
    b = sim.spending_propensity(e)
    starts = [p.start_period for _, p in shocks]
    effects = [p.start_period + (kind == sim.TAX) for kind, p in shocks]
    s_min = min(starts, default=horizon + 1)
    e_min = min(effects, default=horizon + 1)

    # C1: same code and inputs before the first effect, so bit-identical there (D7).
    mismatches = sum(
        int(np.count_nonzero(getattr(baseline, name)[:end] != getattr(scenario, name)[:end]))
        for name, end in (
            ("output", e_min),
            ("consumption", e_min),
            ("investment", e_min),
            ("government_spending", e_min),
            ("net_exports", e_min),
            ("tax_revenue", s_min),
            ("budget_balance", s_min),
        )
    )

    # C2: the float A and b the engine uses.
    a = float(sim.autonomous_path(e, (), 0)[0])
    residual = abs(a + b * steady_state - steady_state) / steady_state

    # C3.
    delta_b = _gamma(3) * (e.mpc * (1.0 - e.tax_rate) + e.import_propensity)
    k = _component_abs(e, shocks, horizon)
    gap = scenario.output - baseline.output
    bound = (
        _level_bound(e, np.zeros(horizon + 1), baseline.output, delta_b)
        + _level_bound(e, k, scenario.output, delta_b)
        + _deviation_bound(e, k, s_min, delta_b)
        + U * np.abs(gap)
    )
    consistency = float(np.max(np.abs(gap - deviation) / bound))

    # C4.
    a_abs = _abs_autonomous(e)
    induced = e.mpc * (1.0 - e.tax_rate) + e.import_propensity
    identity = 0.0
    for path, comps in ((baseline, np.zeros(horizon + 1)), (scenario, k)):
        y = np.abs(path.output)
        y_prev = np.concatenate(([y[0]], y[:-1]))
        total = path.consumption + path.investment + path.government_spending + path.net_exports
        kappa = (a_abs + comps + induced * y_prev + y) / y
        # Per period, so one ill-conditioned period cannot loosen the check at the others.
        scale = np.minimum(1.0, COVERED_CONDITIONING / kappa)
        identity = max(identity, float(np.max(np.abs(path.output - total) / y * scale)))

    # C5.
    long_run = sim.long_run_deviation(e, shocks)
    final = float(deviation[-1])
    if long_run is None:
        distance = abs(final)
        distance_note = (
            "No permanent shock: the long-run ΔY* is 0, so the value is |ΔY_H| in model units."
        )
    elif long_run == 0.0:
        distance = abs(final)
        distance_note = "The permanent shocks cancel (ΔY* = 0): the value is |ΔY_H| in model units."
    else:
        distance = abs(final - long_run) / abs(long_run)
        distance_note = "|ΔY_H - ΔY*| / |ΔY*|. " + _remaining_note(distance, b)

    return [
        ValidationCheck(
            id="identical_before_first_effect",
            label="Baseline = scenario before the first effect",
            value=float(mismatches),
            threshold=0.0,
            passed=mismatches == 0,
            kind="exact_identity",
            note=f"Entries that differ in Y, C, I, G and X - M for t < {e_min} and in tax "
            f"revenue and the budget balance for t < {s_min}. Both paths come from the same "
            "code, so they must be bit-identical there.",
        ),
        ValidationCheck(
            id="steady_state_residual",
            label="Steady-state residual",
            value=residual,
            threshold=STEADY_STATE_RESIDUAL_THRESHOLD,
            passed=residual <= STEADY_STATE_RESIDUAL_THRESHOLD,
            kind="numerical_diagnostic",
            note="|A + bY* - Y*| / Y*: how exactly the closed-form Y* is a fixed point of the "
            "recurrence in floating point.",
        ),
        ValidationCheck(
            id="deviation_consistency",
            label="Response = scenario - baseline",
            value=consistency,
            threshold=DEVIATION_CONSISTENCY_THRESHOLD,
            passed=consistency <= DEVIATION_CONSISTENCY_THRESHOLD,
            kind="numerical_diagnostic",
            note="max over t of |(Y^scen - Y^base) - ΔY| divided by its derived rounding "
            "bound: at most 2 (twice the first-order bound) when both are computed correctly.",
        ),
        ValidationCheck(
            id="expenditure_identity",
            label="Y = C + I + G + X - M",
            value=identity,
            threshold=EXPENDITURE_IDENTITY_THRESHOLD,
            passed=identity <= EXPENDITURE_IDENTITY_THRESHOLD,
            kind="numerical_diagnostic",
            note="max over both paths and t of |Y - (C + I + G + X - M)| / |Y|, each period "
            "scaled down by 4 / kappa_t when its inputs of opposite sign make Y_t small against "
            "its terms (kappa_t = sigma_t / |Y_t| > 4).",
        ),
        ValidationCheck(
            id="distance_to_long_run",
            label="Final distance from the long-run ΔY*",
            value=distance,
            threshold=None,
            passed=None,
            kind="informational",
            note=distance_note,
        ),
    ]


def _rounds(e: sim.MultiplierEconomy, shocks: list[sim.Shock], horizon: int) -> FloatArray:
    """The first shock's rounds dA b^j, round j in period e + j (e = s, s + 1 for a tax change).

    Only the first shock is shown, whatever the others (D6); j = 0..min(H - e, 30), so every
    round lies in periods 0..H (the request keeps s < H, so e <= H).
    """
    if not shocks:
        return np.zeros(0)
    kind, profile = shocks[0]
    return sim.rounds(e, shocks[0], horizon - profile.start_period - (kind == sim.TAX))


def _summary(
    e: sim.MultiplierEconomy, shocks: list[sim.Shock], deviation: FloatArray
) -> MultiplierSummary:
    horizon = len(deviation) - 1
    w = sim.withdrawal_rate(e)
    impact = None
    if shocks and shocks[0][1].size != 0.0:
        kind, profile = shocks[0]
        effect = profile.start_period + (kind == sim.TAX)
        if effect <= horizon:
            alone = sim.simulate_deviation(e, shocks[:1], horizon)
            impact = float(alone[effect]) / profile.size
    cumulative = None
    if shocks and all(kind == "government_spending" for kind, _ in shocks):
        spent = sum(float(np.sum(shock_path(p, horizon))) for _, p in shocks)
        if spent != 0.0:
            cumulative = float(np.sum(deviation)) / spent
    return MultiplierSummary(
        multiplier=1.0 / w,
        tax_multiplier=-e.mpc / w,
        long_run_deviation=sim.long_run_deviation(e, shocks),
        impact_multiplier=impact,
        cumulative_multiplier=cumulative,
        final_deviation=float(deviation[-1]),
    )


def run(request: MultiplierRequest) -> MultiplierComputation:
    start = time.perf_counter()
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon

    scenario_output = sim.simulate_levels(e, shocks, horizon)
    non_positive = np.flatnonzero(scenario_output <= 0)
    if non_positive.size:
        t = int(non_positive[0])
        raise ModelDomainError(
            f"output falls to {scenario_output[t]:.6g} in period {t}; the model needs "
            "output above 0 in every period: make the negative shocks smaller"
        )
    baseline = build_paths(e, [], sim.simulate_levels(e, [], horizon))
    scenario = build_paths(e, shocks, scenario_output)
    deviation = sim.simulate_deviation(e, shocks, horizon)
    steady_state = sim.steady_state_output(e)

    return MultiplierComputation(
        economy=e,
        baseline=baseline,
        scenario=scenario,
        deviation=deviation,
        steady_state=steady_state,
        rounds=_rounds(e, shocks, horizon),
        summary=_summary(e, shocks, deviation),
        checks=per_run_checks(request, baseline, scenario, deviation, steady_state),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
