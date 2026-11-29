"""Orchestrates one AD-AS run: the gap and price paths, diagram data, summary, diagnostics.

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

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.ad_as import simulation as sim
from simforge.economy.ad_as.schemas import AdAsParameters, AdAsRequest, AdAsSummary
from simforge.economy.equations import Equation
from simforge.economy.shocks import FloatArray, shock_path

MODEL_INFO = ModelInfo(
    id="economy.ad_as",
    version="1.0.0",
    name="AD-AS, short and long run (adaptive price expectations)",
    description="Output gap and price level respond to demand, fiscal, monetary and cost-push "
    "shocks; prices adjust as expectations catch up, and output returns to potential (LRAS).",
)

LOG_POINTS = "log points from the starting steady state (approximately percent for small changes)"
UNITS: dict[str, str] = {
    "eta": "dimensionless (log points of output per log point of real balances)",
    "kappa": "dimensionless (log points of price per log point of output gap)",
    "shock_size": "log points (approximately percent for small changes)",
    "persistence": "fraction of the shock still present next period",
    "start_period": "period",
    "horizon": "periods",
    "output_gap": LOG_POINTS,
    "price": LOG_POINTS,
    "inflation": "log points per period (approximately percent per period for small changes)",
    "ad_position": LOG_POINTS,
    "sras_position": LOG_POINTS,
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="naive_expectations",
        statement="Price expectations are naive (adaptive): firms expect this period's price "
        "level to equal last period's, p^e_t = p_{t-1}. This is an assumption, not a result; "
        "with forward-looking expectations prices would adjust faster.",
    ),
    Assumption(
        id="shock_timing",
        statement="Timing: a shock acts from its start period; within a period AD and SRAS "
        "hold together (the price level and output are set at once), and expectations were "
        "formed at the end of the period before. Period 0 is the starting steady state.",
    ),
    Assumption(
        id="log_point_approximation",
        statement="The model is linear in log points measured from the starting steady state. "
        "Reading the results as percentage changes of levels is an approximation, good for "
        "small changes: 100 log points is a factor e (about +172%), not +100%.",
    ),
    Assumption(
        id="potential_output_fixed",
        statement="Potential output is fixed (LRAS at x = 0): shocks move demand, money or "
        "costs, never the economy's capacity to produce.",
    ),
    Assumption(
        id="demand_and_fiscal_alike",
        statement="Demand and fiscal shocks enter identically (both shift d_t one for one); "
        "the label only records the cause. A monetary shock shifts the money supply m_t.",
    ),
    Assumption(
        id="cost_push_as_inflation_impulse",
        statement="A cost-push shock s_t adds to this period's inflation, not a one-off level "
        "shift of SRAS: a persistent one is an impulse every period it lasts (persistence at "
        "most 0.9).",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(id="E1", text="x_t = d_t + η(m_t - p_t)",
             meaning="Aggregate demand: output rises with demand shifts and real money balances."),
    Equation(id="E2", text="p_t = pᵉ_t + κx_t + s_t",
             meaning="Short-run aggregate supply: prices rise above expectations when output "
             "is above potential, or with a cost-push shock."),
    Equation(id="E3", text="pᵉ_t = p_{t-1}",
             meaning="Naive expectations, an assumption: firms expect last period's price."),
    Equation(id="E4", text="x = 0",
             meaning="Long-run aggregate supply: in the long run output is at potential."),
    Equation(id="E5", text="p_t = φ·p_{t-1} + (1 - φ)(m_t + d_t/η) + φ·s_t,  φ = 1/(1 + ηκ)",
             meaning="Substituting AD into SRAS: each period prices close a share 1 - φ of the "
             "gap to the long-run level."),
    Equation(id="E6", text="p* = m + d/η",
             meaning="The long-run price level, where AD meets LRAS (x = 0)."),
    Equation(id="E7", text="e_t = size·ρ^(t - s) for t ≥ s, 0 before s",  # noqa: RUF001 (Greek rho)
             meaning="A shock starts at period s and keeps a share ρ each period."),  # noqa: RUF001
]  # fmt: skip

METHOD_NOTE = (
    "Paths come from iterating two contracting recurrences, p_t = φ(p_{t-1} + κd_t + κηm_t + "
    "s_t) and x_t = φ(x_{t-1} + Δd_t + ηΔm_t - ηs_t), from x_0 = p_0 = 0: there is no "
    "discretisation error, so they equal the structural AD and SRAS solve up to rounding. "
    "Inflation is one subtraction of consecutive prices. φ, the half-life, the long-run Δp* "
    "and the impact split are closed formulas evaluated in floating point (up to rounding); "
    "the paths reach Δp* only as t → ∞."
)

U = 2.0**-53
MU = 2.0**-1074  # smallest subnormal: the absolute error of one operation under underflow


def _gamma(k: int) -> float:
    return k * U / (1 - k * U)


# C2: value = max_t |r^AD_t| / B^AD_t, r^AD_t = x_t - fl(d_t + eta (m_t - p_t)), with B^AD_t the
# plan's first-order bound E^x_t + eta E^p_t + gamma_(n+3) (K^d_t + eta K^m_t) + gamma_4 sigma_t
# + 4 v mu (the float paths' errors carried through AD, d and m as sums of up to 4 shock paths
# of n products, the 4 roundings of evaluating the residual, sigma_t = |d_t| + eta |m_t| +
# eta |p_t| + |x_t| bounding every partial sum, and 4 operations' absolute underflow error mu
# amplified at most by v = max(1, eta, kappa, eta kappa)), n = t - s_min. Each period is judged
# against its own B_t. Twice the first-order bound (second-order margin, n u H << 1):
AD_RESIDUAL_THRESHOLD = 2.0
# C3: value = max_t |r^S_t| / B^S_t, r^S_t = p_t - p_(t-1) - kappa x_t - s_t, with B^S_t =
# E^p_t + E^p_(t-1) + kappa E^x_t + gamma_n K^s_t + gamma_4 (|p_t| + |p_(t-1)| + kappa |x_t| +
# |s_t|) + 5 v mu (the same terms for SRAS: 4 roundings in the residual, 5 operations' mu).
# Twice the first-order bound:
SRAS_RESIDUAL_THRESHOLD = 2.0
# C4's note counts periods until lambda^n falls below this.
CONVERGED_SHARE = 1e-6


@dataclass(frozen=True, slots=True)
class AdAsComputation:
    economy: sim.AdAsEconomy
    output_gap: FloatArray
    price: FloatArray
    inflation: FloatArray
    ad_position: FloatArray
    sras_position: FloatArray
    summary: AdAsSummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def to_economy(p: AdAsParameters) -> sim.AdAsEconomy:
    return sim.AdAsEconomy(eta=p.eta, kappa=p.kappa)


def _engine_shocks(request: AdAsRequest) -> list[sim.Shock]:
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


def _path_bound(k: FloatArray, phi: float, s_min: int, extra: int, c0: int, v: float) -> FloatArray:
    """First-order E_t = gamma_(3n+extra) phi S_t + delta_phi T_t + v (c0 + 4n) mu Z_t, 0 before
    s_min (E_0 = 0: exact zero start), S_t = sum_j phi^j K_(t-j), T_t = sum_j (j + 1) phi^j
    K_(t-j), Z_t = sum_j phi^j, delta_phi = gamma_3 phi (plan, "Tolerances"). extra, c0: 8, 21
    for x (n path, 2 for De, 1 coefficient, 3 summing, 2 per step) and 7, 13 for p."""
    out = np.zeros(len(k))
    s_sum = t_sum = z_sum = 0.0
    d_phi = _gamma(3) * phi
    for t in range(s_min, len(k)):
        n = t - s_min
        t_sum = k[t] + phi * (t_sum + s_sum)
        s_sum = k[t] + phi * s_sum
        z_sum = 1.0 + phi * z_sum
        out[t] = _gamma(3 * n + extra) * phi * s_sum + d_phi * t_sum + v * (c0 + 4 * n) * MU * z_sum
    return out


def path_bounds(request: AdAsRequest) -> tuple[FloatArray, FloatArray]:
    """The first-order rounding bounds E^x_t and E^p_t on the gap and price paths."""
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon
    s_min = min((pr.start_period for _, pr in shocks), default=horizon + 1)
    phi = sim.convergence_factor(e)
    v = max(1.0, e.eta, e.kappa, e.eta * e.kappa)
    k_p = np.abs(sim.price_components(e, shocks, horizon)).sum(axis=0)
    k_x = np.abs(sim.gap_components(e, shocks, horizon)).sum(axis=0)
    return _path_bound(k_x, phi, s_min, 8, 21, v), _path_bound(k_p, phi, s_min, 7, 13, v)


def _ratio(residual: FloatArray, bound: FloatArray) -> tuple[float, int]:
    """max |r_t| / B_t over periods with B_t > 0, and the count of nonzero r_t where B_t = 0."""
    judged = bound > 0
    worst = float(np.max(np.abs(residual[judged]) / bound[judged], initial=0.0))
    return worst, int(np.count_nonzero(residual[~judged]))


def _distance_note(lam: float, shocks: Sequence[sim.Shock], elapsed: int) -> str:
    n = math.ceil(math.log(CONVERGED_SHARE) / math.log(lam))
    note = (
        f"max(|x_H|, |p_H - Δp*|) in log points. The remaining response decays roughly "
        f"like λ^n (an estimate), "
        f"λ = max(φ, the largest persistence below 1) = {lam:.4g}: λ^n falls below "
        f"{CONVERGED_SHARE:g} after n = {n} periods from the first shock, about "
        f"{max(0, n - elapsed)} more after the horizon."
    )
    if not shocks:
        return "No shock: the paths stay at the start. " + note
    if all(p.persistence < 1.0 for _, p in shocks):
        return "All shocks temporary: prices return to the start (Δp* = 0). " + note
    return note


def per_run_checks(
    request: AdAsRequest, output_gap: FloatArray, price: FloatArray, inflation: FloatArray
) -> list[ValidationCheck]:
    """The checks reported with every run, computed only from the arguments."""
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon
    x, p, pi = (np.asarray(a, dtype=np.float64) for a in (output_gap, price, inflation))
    s_min = min((pr.start_period for _, pr in shocks), default=horizon + 1)

    # C1: before the first shock every value is a product of exact zeros (D5).
    mismatches = sum(int(np.count_nonzero(a[:s_min])) for a in (x, p, pi))

    # C2, C3: each period against its own bound.
    eta, kappa = e.eta, e.kappa
    phi = sim.convergence_factor(e)
    v = max(1.0, eta, kappa, eta * kappa)
    e_x, e_p = path_bounds(request)
    dr = _drivers(shocks, horizon)
    n = np.maximum(np.arange(horizon + 1) - s_min, 0)
    live = np.arange(horizon + 1) >= s_min
    gam = np.vectorize(_gamma, otypes=[float])

    r_ad = x - (dr["d"] + eta * (dr["m"] - p))
    sigma = np.abs(dr["d"]) + eta * np.abs(dr["m"]) + eta * np.abs(p) + np.abs(x)
    b_ad = e_x + eta * e_p + gam(n + 3) * (dr["kd"] + eta * dr["km"]) + _gamma(4) * sigma
    b_ad = np.where(live, b_ad + 4 * v * MU, 0.0)
    ad, ad_zero = _ratio(r_ad, b_ad)

    p_prev = np.concatenate(([0.0], p[:-1]))
    e_p_prev = np.concatenate(([0.0], e_p[:-1]))
    r_s = ((p - p_prev) - kappa * x) - dr["s"]
    sigma_s = np.abs(p) + np.abs(p_prev) + kappa * np.abs(x) + np.abs(dr["s"])
    b_s = e_p + e_p_prev + kappa * e_x + gam(n) * dr["ks"] + _gamma(4) * sigma_s
    b_s = np.where(live, b_s + 5 * v * MU, 0.0)
    # Period 0 has no p_(-1); its price is C1's business.
    sras, sras_zero = _ratio(r_s[1:], b_s[1:])

    # C4.
    long_run = sim.long_run_price_change(e, shocks)
    distance = max(abs(float(x[-1])), abs(float(p[-1]) - long_run))
    lam = max([phi] + [pr.persistence for _, pr in shocks if pr.persistence < 1.0])

    def zero_note(count: int) -> str:
        return (
            f" Before the first shock (t < {s_min}) the bound is 0 and the residual must be 0: "
            f"{count} periods are not, so the check fails."
            if count
            else ""
        )

    return [
        ValidationCheck(
            id="identical_before_first_effect",
            label="Paths at the start before the first shock",
            value=float(mismatches),
            threshold=0.0,
            passed=mismatches == 0,
            kind="exact_identity",
            note=f"Entries of x, p and π that are not 0 for t < {s_min}. Every value there is "
            "computed from exact zeros, so it must be 0 bit for bit.",
        ),
        ValidationCheck(
            id="ad_residual",
            label="AD holds: x = d + η(m - p)",
            value=ad,
            threshold=AD_RESIDUAL_THRESHOLD,
            passed=ad <= AD_RESIDUAL_THRESHOLD and ad_zero == 0,
            kind="numerical_diagnostic",
            note="max over t of |x_t - (d_t + η(m_t - p_t))| divided by that period's derived "
            "rounding bound (including an absolute term for underflow): at most 2 (twice the "
            "first-order bound) when the paths are computed correctly." + zero_note(ad_zero),
        ),
        ValidationCheck(
            id="sras_residual",
            label="SRAS holds: p = p_(t-1) + κx + s",
            value=sras,
            threshold=SRAS_RESIDUAL_THRESHOLD,
            passed=sras <= SRAS_RESIDUAL_THRESHOLD and sras_zero == 0,
            kind="numerical_diagnostic",
            note="max over t of |p_t - p_(t-1) - κx_t - s_t| divided by that period's derived "
            "rounding bound (including an absolute term for underflow): at most 2 (twice the "
            "first-order bound) when the paths are computed correctly." + zero_note(sras_zero),
        ),
        ValidationCheck(
            id="distance_to_long_run",
            label="Final distance from the long run",
            value=distance,
            threshold=None,
            passed=None,
            kind="informational",
            note=_distance_note(lam, shocks, horizon - min(s_min, horizon)),
        ),
    ]


def _summary(
    e: sim.AdAsEconomy, shocks: Sequence[sim.Shock], x: FloatArray, p: FloatArray
) -> AdAsSummary:
    impact_x, impact_p = sim.impact(e, shocks[0]) if shocks else (0.0, 0.0)
    return AdAsSummary(
        convergence_factor=sim.convergence_factor(e),
        adjustment_half_life=sim.half_life(e),
        long_run_price_change=sim.long_run_price_change(e, shocks),
        impact_output_gap=impact_x,
        impact_price_change=impact_p,
        final_output_gap=float(x[-1]),
        final_price_change=float(p[-1]),
    )


def run(request: AdAsRequest) -> AdAsComputation:
    start = time.perf_counter()
    e = to_economy(request.parameters)
    shocks = _engine_shocks(request)
    horizon = request.horizon

    x = sim.simulate_gap(e, shocks, horizon)
    p = sim.simulate_price(e, shocks, horizon)
    inflation = np.concatenate(([0.0], p[1:] - p[:-1]))
    dr = _drivers(shocks, horizon)
    return AdAsComputation(
        economy=e,
        output_gap=x,
        price=p,
        inflation=inflation,
        ad_position=dr["m"] + dr["d"] / e.eta,
        sras_position=np.concatenate(([0.0], p[:-1] + dr["s"][1:])),
        summary=_summary(e, shocks, x, p),
        checks=per_run_checks(request, x, p, inflation),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
