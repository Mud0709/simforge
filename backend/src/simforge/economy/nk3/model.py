"""Orchestrates one three-equation NK run: paths, summary, stability refusal, diagnostics.

Pure computation: no HTTP, no database. The API layer adds run metadata and persistence.
Rounding counts use u = 2^-53 and gamma_k = k u / (1 - k u) (Higham 2002, section 3.1), and
mu = 2^-1074, the absolute error of one operation under gradual underflow (Higham 2002,
section 2.1), as in the plan's "Tolerances"; every threshold is twice its first-order bound.
"""

from __future__ import annotations

import math
import time
from collections.abc import Sequence
from dataclasses import dataclass
from fractions import Fraction
from typing import Any

import numpy as np
from numpy.typing import NDArray

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3.schemas import Nk3Parameters, Nk3Request, Nk3Summary
from simforge.economy.shocks import FloatArray, shock_path

MODEL_INFO = ModelInfo(
    id="economy.nk3",
    version="1.0.0",
    name="Three-equation New Keynesian model (IS, Phillips curve, Taylor rule)",
    description="Output gap, inflation, the real interest rate and unemployment respond to "
    "demand, fiscal, monetary and cost-push shocks; a Taylor rule steers inflation back to "
    "target when the policy is stable.",
)

PP = "percentage points"
UNITS: dict[str, str] = {
    "a": "dimensionless (log points of output gap per percentage point of real rate)",
    "kappa": "dimensionless (percentage points of inflation per log point of output gap)",
    "phi_pi": "dimensionless (percentage points of real rate per point of inflation gap)",
    "phi_x": "dimensionless (percentage points of real rate per log point of output gap)",
    "beta": "dimensionless (log points of output gap per percentage point of unemployment)",
    "shock_size": "log points for demand and fiscal shocks, percentage points for monetary "
    "and cost-push shocks",
    "persistence": "fraction of the shock still present next period",
    "start_period": "period",
    "horizon": "periods",
    "output_gap": "log points from potential output (approximately percent)",
    "inflation_gap": f"{PP} per period from the inflation target",
    "rate_gap": f"{PP} per period from the neutral real rate r*",
    "unemployment_gap": f"{PP} from the natural rate of unemployment",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="backward_expectations",
        statement="Inflation expectations are backward-looking: π^e_t = π_{t-1}. This is an "
        "assumption, not a result; with rational (forward-looking) expectations the economy "
        "would respond differently.",
    ),
    Assumption(
        id="policy_timing",
        statement="Timing: demand responds to last period's interest rate (policy acts with a "
        "one-period lag); the central bank sets this period's rate after seeing this period's "
        "inflation and output gap. Each period is solved in order: IS, Phillips curve, rule, "
        "Okun. Period 0 is the steady state.",
    ),
    Assumption(
        id="real_rate_rule",
        statement="r is the real rate the central bank sets (as in the Carlin-Soskice "
        "three-equation model). The nominal rate is i = r + π under backward expectations, so "
        "φ_π > 0 here is the Taylor principle (the nominal rate rises by 1 + φ_π per point of "
        "inflation).",
    ),
    Assumption(
        id="fixed_neutral_rate",
        statement="The neutral real rate r* is fixed: a permanent demand shift is not absorbed "
        "by r*, so it leaves inflation permanently off target (the steady-state inflation gap, "
        "not the Barro-Gordon inflation bias).",
    ),
    Assumption(
        id="deviation_form",
        statement="Every variable is a deviation from its steady state (potential output, the "
        "inflation target, r*, the natural rate of unemployment); the model is linear, which "
        "holds in the model, while its link to real economies is an approximation.",
    ),
    Assumption(
        id="demand_and_fiscal_alike",
        statement="Demand and fiscal shocks enter identically (both shift d_t one for one); "
        "monetary shocks shift the rule (m_t), cost-push shocks add to inflation (s_t) each "
        "period they last (persistence at most 0.9).",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(id="E1", text="x_t = -a·r̃_{t-1} + d_t",
             meaning="IS curve: demand falls when last period's real rate was above neutral."),
    Equation(id="E2", text="π̃_t = π̃ᵉ_t + κ·x_t + s_t",
             meaning="Phillips curve: inflation rises above expectations when output is above "
             "potential, or with a cost-push shock."),
    Equation(id="E3", text="π̃ᵉ_t = π̃_{t-1}",
             meaning="Backward-looking expectations, an assumption: people expect last "
             "period's inflation."),
    Equation(id="E4", text="r̃_t = φ_π·π̃_t + φ_x·x_t + m_t",
             meaning="Taylor rule for the real rate r (nominal i = r + π under E3)."),
    Equation(id="E5", text="ũ_t = -x_t/β",
             meaning="Okun's law: unemployment is above its natural rate when output is "
             "below potential."),
    Equation(id="E6", text="0 < κ·a·φ_π < 2(1 - a·φ_x)",
             meaning="Stability: both eigenvalues inside the unit circle (Jury's conditions)."),
    Equation(id="E7", text="π̃* = (D_p/a - M_p)/φ_π,  r̃* = D_p/a",
             meaning="Steady state with a fixed r*: permanent demand and rule shifts leave "
             "inflation off target (the steady-state inflation gap)."),
    Equation(id="E8", text="e_t = size·ρ^(t - s) for t ≥ s, 0 before s",  # noqa: RUF001 (Greek rho)
             meaning="A shock starts at period s and keeps a share ρ each period."),  # noqa: RUF001
]  # fmt: skip

METHOD_NOTE = (
    "Paths come from iterating two recurrences from x_0 = π̃_0 = 0: the output gap "
    "x_t = T·x_{t-1} - D·x_{t-2} plus shock increments, with T = 1 - κaφ_π - aφ_x and "
    "D = -aφ_x, and the inflation gap π̃_t = q·π̃_{t-1} - κaφ_x·x_{t-1} plus shock terms, "
    "q = 1 - κaφ_π. There is no discretisation error, so they equal the structural equations "
    "solved period by period up to rounding. The rate gap and the unemployment gap follow by "
    "the rule and Okun's law. Eigenvalues, the margin and the steady state are closed "
    "formulas evaluated in floating point (up to rounding); stability is decided in rational "
    "arithmetic of the inputs before the run."
)

U = 2.0**-53
MU = 2.0**-1074  # smallest subnormal: the absolute error of one operation under underflow
K_STEP = 7  # roundings per step beyond the n of the shock paths (counted in path_bounds)


def _gamma(k: int) -> float:
    return k * U / (1 - k * U)


# C2: value = max_t |r^IS_t| / B^IS_t, r^IS_t = x_t - fl(-a r_(t-1) + d_t), with B^IS_t = E^x_t +
# a E^r_(t-1) + gamma_(n+3) K^d_t + gamma_3 (|x_t| + a |r_(t-1)| + |d_t|) + 4 v mu: the float
# paths' bounds carried through IS, E^r_t = phi_pi E^pi_t + phi_x E^x_t + gamma_3 (phi_pi |pi_t|
# + phi_x |x_t| + |m_t|) + gamma_(n+k_m-1) K^m_t (the rule's evaluation; k_m monetary paths of
# n products each, summed with k_m - 1 roundings), d as a sum of up to 4 shock paths of n
# products each, 3 roundings in evaluating the residual, 4 operations' underflow error mu
# amplified at most by v, n = t - s_min. Each period is judged against its own B_t. Twice the
# first-order bound (second-order margin, n u H << 1):
IS_RESIDUAL_THRESHOLD = 2.0
# C3: value = max_t |r^PC_t| / B^PC_t, r^PC_t = pi_t - pi_(t-1) - kappa x_t - s_t, with B^PC_t =
# E^pi_t + E^pi_(t-1) + kappa E^x_t + gamma_(n+k_s-1) K^s_t + gamma_4 (|pi_t| + |pi_(t-1)| +
# kappa |x_t| + |s_t|) + 5 v mu (k_s cost-push paths summed with k_s - 1 roundings, 4 roundings
# in the residual, 5 operations' mu). Twice the first-order bound:
PC_RESIDUAL_THRESHOLD = 2.0
# C4's note counts periods until radius^n max(1, n) and rho^n fall below this.
CONVERGED_SHARE = 1e-6


@dataclass(frozen=True, slots=True)
class Nk3Computation:
    economy: sim.Nk3Economy
    output_gap: FloatArray
    inflation_gap: FloatArray
    rate_gap: FloatArray
    unemployment_gap: FloatArray
    summary: Nk3Summary
    checks: list[ValidationCheck]
    elapsed_ms: float


def to_economy(p: Nk3Parameters) -> sim.Nk3Economy:
    return sim.Nk3Economy(a=p.a, kappa=p.kappa, phi_pi=p.phi_pi, phi_x=p.phi_x, beta=p.beta)


def _engine_shocks(request: Nk3Request) -> list[sim.Shock]:
    return [(s.kind, s.profile) for s in request.shocks]


def _drivers(shocks: Sequence[sim.Shock], horizon: int) -> dict[str, FloatArray]:
    """d_t (demand + fiscal), m_t, s_t as sums of shock paths, and magnitudes K^d, K^m, K^s."""
    out = {name: np.zeros(horizon + 1) for name in ("d", "m", "s", "kd", "km", "ks")}
    for kind, profile in shocks:
        name = {sim.MONETARY: "m", sim.COST_PUSH: "s"}.get(kind, "d")
        path = shock_path(profile, horizon)
        out[name] = out[name] + path
        out["k" + name] = out["k" + name] + np.abs(path)
    return out


def path_bounds(
    request: Nk3Request, x: FloatArray, pi: FloatArray
) -> tuple[FloatArray, FloatArray]:
    """First-order E^x_t and E^pi_t (plan, "Tolerances"), 0 before s_min, n = t - s_min:

    E^x_t = sum_j |h_j| l^x_(t-j), l^x_t = gamma_(n+7) (|T x_(t-1)| + |D x_(t-2)| + K^x_t) +
    delta_T |x_(t-1)| + delta_D |x_(t-2)| + (4n + 14) v mu; E^pi_t = sum_j |q|^j (l^pi_(t-j) +
    kappa a phi_x E^x_(t-1-j)), l^pi likewise with delta_q and gamma_3 kappa a phi_x |x_(t-1)|.
    k = n + 7: a component carries n + 2 roundings (its path, then De or the coefficient
    product), a step sums at most 6 terms (5 additions). 4n + 14 underflow errors: up to 4
    components of n + 3 operations and the 2 recurrence products. K from the float components,
    x and pi the float paths, h_j the float kernel (their own errors are second order).
    """
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon
    s_min = min((pr.start_period for _, pr in shocks), default=horizon + 1)
    t_, d_, q = (abs(c) for c in sim.coefficients(e))
    kap, ax = (e.kappa * e.a) * e.phi_pi, e.a * e.phi_x
    kax = (e.kappa * e.a) * e.phi_x
    d_t, d_d, d_q = _gamma(3) * (1 + kap + ax), _gamma(3) * ax, _gamma(2) * (1 + kap)
    v = max(1.0, e.a, e.kappa, e.kappa * e.a, e.a * e.phi_pi, kax)
    k_x = np.abs(sim.gap_components(e, shocks, horizon)).sum(axis=0)
    k_pi = np.abs(sim.inflation_components(e, shocks, horizon)).sum(axis=0)
    ax1 = np.abs(np.concatenate(([0.0], x[:-1])))
    ax2 = np.abs(np.concatenate(([0.0, 0.0], x[:-2])))[: horizon + 1]
    api1 = np.abs(np.concatenate(([0.0], pi[:-1])))
    n = np.arange(horizon + 1) - s_min
    live = n >= 0
    g = np.where(live, _gamma_array(n + K_STEP), 0.0)
    under = (4 * n + 14) * v * MU
    l_x = g * (t_ * ax1 + d_ * ax2 + k_x) + d_t * ax1 + d_d * ax2 + under
    l_pi = g * (q * api1 + kax * ax1 + k_pi) + d_q * api1 + _gamma(3) * kax * ax1 + under
    l_x, l_pi = np.where(live, l_x, 0.0), np.where(live, l_pi, 0.0)
    h = np.abs(sim.impulse_kernel(e, horizon))
    e_x = np.convolve(h, l_x)[: horizon + 1]
    drive_pi = l_pi.copy()
    drive_pi[1:] += kax * e_x[:-1]
    e_pi = np.convolve(q ** np.arange(horizon + 1, dtype=np.float64), drive_pi)[: horizon + 1]
    return e_x, e_pi


def _gamma_array(k: NDArray[np.integer[Any]]) -> FloatArray:
    """gamma_k elementwise, 0 where k <= 0 (periods before the first shock)."""
    kf = np.maximum(k, 0).astype(np.float64)
    out: FloatArray = kf * U / (1 - kf * U)
    return out


def _ratio(residual: FloatArray, bound: FloatArray) -> tuple[float, int]:
    """max |r_t| / B_t over periods with B_t > 0, and the count of nonzero r_t where B_t = 0."""
    judged = bound > 0
    worst = float(np.max(np.abs(residual[judged]) / bound[judged], initial=0.0))
    return worst, int(np.count_nonzero(residual[~judged]))


def _periods_below(radius: float, rhos: Sequence[float]) -> int | None:
    """Smallest n >= 1 after which radius^n max(1, n) and every rho^n stay below the share;
    None when the float radius rounds to 1 (an accepted run within rounding of the boundary)."""
    c = math.log(CONVERGED_SHARE)
    need = max((math.ceil(c / math.log(r)) if r > 0 else 1 for r in rhos), default=1)
    if radius == 0.0:
        return need
    if radius >= 1.0:
        return None

    def f(m: int) -> float:
        return m * math.log(radius) + math.log(max(1, m))

    lo = max(1, math.ceil(-1 / math.log(radius)))  # f decreases from here on
    if f(lo) < c:  # then it was below from n = 1 (f rises up to lo)
        return max(need, 1)
    hi = 2 * lo
    while f(hi) >= c:
        hi *= 2
    while hi - lo > 1:  # f(lo) >= c > f(hi)
        mid = (lo + hi) // 2
        lo, hi = (mid, hi) if f(mid) >= c else (lo, mid)
    return max(need, hi)


def _steady_note(radius: float, shocks: Sequence[sim.Shock], elapsed: int) -> str:
    rhos = [p.persistence for _, p in shocks if p.persistence < 1.0]
    n = _periods_below(radius, rhos)
    note = (
        f"max(|x_H|, |π̃_H - π̃*|, |r̃_H - r̃*|). The remaining response decays roughly like "
        f"R^n·n and the shocks' persistence^n (an estimate), spectral radius R = {radius:.6g}: "
        + (
            "within rounding of 1, so the decay is too slow to count periods for."
            if n is None
            else f"both fall below {CONVERGED_SHARE:g} after n = {n} periods from the first "
            f"shock, about {max(0, n - elapsed)} more after the horizon."
        )
    )
    if not shocks:
        return "No shock: the paths stay at the steady state. " + note
    if not any(p.persistence == 1.0 for _, p in shocks):
        return "All shocks temporary: the steady state is π̃* = r̃* = 0. " + note
    return note


def per_run_checks(
    request: Nk3Request,
    output_gap: FloatArray,
    inflation_gap: FloatArray,
    rate_gap: FloatArray,
    unemployment_gap: FloatArray,
) -> list[ValidationCheck]:
    """The checks reported with every run, computed only from the arguments."""
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon
    x, pi, r, u = (
        np.asarray(v, dtype=np.float64)
        for v in (output_gap, inflation_gap, rate_gap, unemployment_gap)
    )
    s_min = min((pr.start_period for _, pr in shocks), default=horizon + 1)

    # C1: before the first shock every value is a product of exact zeros (D6).
    mismatches = sum(int(np.count_nonzero(v[:s_min])) for v in (x, pi, r, u))

    # C2, C3: each period against its own bound.
    a, kappa, phi_pi, phi_x = e.a, e.kappa, e.phi_pi, e.phi_x
    v_amp = max(1.0, a, kappa, kappa * a, a * phi_pi, (kappa * a) * phi_x)
    e_x, e_pi = path_bounds(request, x, pi)
    dr = _drivers(shocks, horizon)
    n = np.arange(horizon + 1) - s_min
    live = n >= 0

    def lag(w: FloatArray) -> FloatArray:
        return np.concatenate(([0.0], w[:-1]))

    # Summing k paths of a kind adds k - 1 roundings, whose partial sums are bounded only by
    # K (not by the final |m| or |s|, which can cancel), so K's count is n + k - 1.
    extra_m, extra_s = (
        max(sum(kind == k for k, _ in shocks) - 1, 0) for kind in (sim.MONETARY, sim.COST_PUSH)
    )
    e_r = (
        phi_pi * e_pi
        + phi_x * e_x
        + _gamma(3) * (phi_pi * np.abs(pi) + phi_x * np.abs(x) + np.abs(dr["m"]))
        + _gamma_array(n + extra_m) * dr["km"]
    )
    r1 = lag(r)
    r_is = x - (-a * r1 + dr["d"])
    sigma = np.abs(x) + a * np.abs(r1) + np.abs(dr["d"])
    b_is = e_x + a * lag(e_r) + _gamma_array(n + 3) * dr["kd"] + _gamma(3) * sigma
    b_is = np.where(live, b_is + 4 * v_amp * MU, 0.0)
    is_value, is_zero = _ratio(r_is, b_is)

    pi1 = lag(pi)
    r_pc = ((pi - pi1) - kappa * x) - dr["s"]
    sigma_pc = np.abs(pi) + np.abs(pi1) + kappa * np.abs(x) + np.abs(dr["s"])
    b_pc = (
        e_pi + lag(e_pi) + kappa * e_x + _gamma_array(n + extra_s) * dr["ks"] + _gamma(4) * sigma_pc
    )
    b_pc = np.where(live, b_pc + 5 * v_amp * MU, 0.0)
    pc_value, pc_zero = _ratio(r_pc, b_pc)

    # C4 (informational).
    pi_star, r_star = sim.steady_state(e, shocks)
    distance = max(abs(float(x[-1])), abs(float(pi[-1]) - pi_star), abs(float(r[-1]) - r_star))
    radius = max(abs(lam) for lam in sim.eigenvalues(e))

    def zero_note(count: int) -> str:
        return (
            f" Before the first shock (t < {s_min}) the bound is 0 and the residual must be 0: "
            f"{count} periods are not, so the check fails."
            if count
            else ""
        )

    bound_text = (
        "divided by that period's derived rounding bound (including an absolute term for "
        "underflow): at most 2 (twice the first-order bound) when the paths are computed "
        "correctly."
    )
    return [
        ValidationCheck(
            id="identical_before_first_effect",
            label="Paths at the steady state before the first shock",
            value=float(mismatches),
            threshold=0.0,
            passed=mismatches == 0,
            kind="exact_identity",
            note=f"Entries of x, π̃, r̃ and ũ that are not 0 for t < {s_min}. Every value "
            "there is computed from exact zeros, so it must be 0 bit for bit.",
        ),
        ValidationCheck(
            id="is_residual",
            label="IS holds: x_t = -a·r̃_{t-1} + d_t",
            value=is_value,
            threshold=IS_RESIDUAL_THRESHOLD,
            passed=is_value <= IS_RESIDUAL_THRESHOLD and is_zero == 0,
            kind="numerical_diagnostic",
            note="max over t of |x_t - (-a·r̃_{t-1} + d_t)| " + bound_text + zero_note(is_zero),
        ),
        ValidationCheck(
            id="pc_residual",
            label="Phillips curve holds: π̃_t = π̃_{t-1} + κ·x_t + s_t",
            value=pc_value,
            threshold=PC_RESIDUAL_THRESHOLD,
            passed=pc_value <= PC_RESIDUAL_THRESHOLD and pc_zero == 0,
            kind="numerical_diagnostic",
            note="max over t of |π̃_t - π̃_{t-1} - κ·x_t - s_t| " + bound_text + zero_note(pc_zero),
        ),
        ValidationCheck(
            id="steady_state",
            label="Final distance from the steady state",
            value=distance,
            threshold=None,
            passed=None,
            kind="informational",
            note=_steady_note(radius, shocks, horizon - min(s_min, horizon)),
        ),
    ]


def _refuse_unstable(e: sim.Nk3Economy) -> None:
    """D4: refuse kappa a phi_pi >= 2 (1 - a phi_x), decided in rationals of the inputs."""
    if sim.is_stable_exact(e):
        return
    a, kappa, phi_pi, phi_x = (Fraction(v) for v in (e.a, e.kappa, e.phi_pi, e.phi_x))
    left, right = float(kappa * a * phi_pi), float(2 * (1 - a * phi_x))
    raise ModelDomainError(
        f"unstable: κ·a·φ_π = {left!r} is not below 2(1 - a·φ_x) = {right!r}; the policy rule "
        "overshoots and the oscillation grows. Lower φ_π or φ_x (or κ or a)"
    )


def _summary(
    e: sim.Nk3Economy,
    shocks: Sequence[sim.Shock],
    series: tuple[FloatArray, FloatArray, FloatArray, FloatArray],
) -> Nk3Summary:
    big, small = sim.eigenvalues(e)
    pi_star, r_star = sim.steady_state(e, shocks)
    x, pi, r, u = series
    return Nk3Summary(
        eigenvalues=[big, small],
        spectral_radius=max(abs(big), abs(small)),
        stability_margin=2.0 * (1.0 - e.a * e.phi_x) - (e.kappa * e.a) * e.phi_pi,
        alternating_mode=sim.is_alternating_exact(e),
        steady_state_inflation_gap=pi_star,
        steady_state_rate_gap=r_star,
        final_output_gap=float(x[-1]),
        final_inflation_gap=float(pi[-1]),
        final_rate_gap=float(r[-1]),
        final_unemployment_gap=float(u[-1]),
    )


def run(request: Nk3Request) -> Nk3Computation:
    start = time.perf_counter()
    e = to_economy(request.parameters)
    _refuse_unstable(e)
    shocks = _engine_shocks(request)
    horizon = request.horizon

    x = sim.simulate_gap(e, shocks, horizon)
    pi = sim.simulate_inflation(e, shocks, horizon)
    r = sim.rate(e, shocks, x, pi)
    u = sim.unemployment(e, x)
    if not all(np.all(np.isfinite(v)) for v in (x, pi, r, u)):  # guard only: R6 bounds them
        raise ModelDomainError("the run produced a non-finite value; reduce the shock sizes")
    return Nk3Computation(
        economy=e,
        output_gap=x,
        inflation_gap=pi,
        rate_gap=r,
        unemployment_gap=u,
        summary=_summary(e, shocks, (x, pi, r, u)),
        checks=per_run_checks(request, x, pi, r, u),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
