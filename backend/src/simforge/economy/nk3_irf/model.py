"""Orchestrates one impulse-response study (roadmap 3.4, plan D1-D5): one economy.nk3 run of a
unit library shock, then the metrics. Pure computation: no HTTP, no database.

Rounding bounds are economy.nk3's (``nk3.path_bounds``, plan "Tolerances" of 3.3), extended to
the rate and unemployment as in 3.3's replay rules, and used at twice their first-order value.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3 import model as nk3
from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3.schemas import Nk3Request, Nk3Shock
from simforge.economy.nk3_irf import library, study
from simforge.economy.nk3_irf.schemas import ImpulseRequest, ImpulseSummary, SeriesMetrics
from simforge.economy.shocks import FloatArray, shock_path

MODEL_INFO = ModelInfo(
    id="economy.nk3.impulse_responses",
    version="1.0.0",
    name="Shock library and impulse responses (New Keynesian model)",
    description="How the output gap, inflation, the real rate and unemployment respond to one "
    "unit of a named demand, fiscal, monetary or cost-push shock, with the peak, half-life, "
    "cumulative response and the sacrifice ratio.",
)

SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")
UNITS: dict[str, str] = {
    **{k: v for k, v in nk3.UNITS.items() if k not in ("shock_size", "start_period")},
    "shock_size": "1 unit: a log point (demand, fiscal) or a percentage point (monetary, "
    "cost-push)",
    "lag": "periods after the shock starts",
    "cumulative": "units of the series times periods",
    "sacrifice_ratio": "log points of output gap times periods per percentage point of inflation",
    "half_life": "periods",
}

ASSUMPTIONS: list[Assumption] = [
    *nk3.ASSUMPTIONS,
    Assumption(
        id="unit_shock",
        statement="One unit of the shock starts at period 1 from the steady state. The model is "
        "linear, so a shock of size A gives A times these responses, and two shocks give the "
        "sum of their responses.",
    ),
    Assumption(
        id="sacrifice_ratio_window",
        statement="The sacrifice ratio is measured from inflation's peak to its trough after the "
        "shock. The standard measure is output lost per point of permanent disinflation "
        "(Ball 1994, from memory, not verified in this session); the peak-to-trough window is "
        "this model's adaptation.",
    ),
]

EQUATIONS: list[Equation] = [
    *nk3.EQUATIONS,
    Equation(id="M1", text="j* = argmax_j |y_j - y_∞|",
             meaning="Peak: the lag of the largest distance from the long-run value (earliest "
             "on ties), measured within the horizon."),
    Equation(id="M2",
             text="half-life = min{j ≥ j* : |y_k - y_∞| ≤ ½|y_{j*} - y_∞| for all k ≥ j} - j*",
             meaning="Half-life measured within the horizon; the asymptotic decay rate "
             "ln 2/(-ln r), r = max(ρ(A), ρ), is a property of the parameters."),
    Equation(id="M3", text="Σ_{j=0}^{H-1} y_j",
             meaning="Cumulative response, measured within the horizon."),
    Equation(id="M4",
             text="SR = (-Σ_{t∈(p,q]} x_t)/(π̃_p - π̃_q) = 1/κ when no cost-push acts after p",
             meaning="Sacrifice ratio from inflation's peak p to its trough q; the Phillips "
             "curve telescopes to π̃_q - π̃_p = κ·Σx + Σs, so it is 1/κ in this model whatever "
             "the policy rule."),
]  # fmt: skip

METHOD_NOTE = (
    "The responses are the economy.nk3 run of one unit shock (its paths at periods 1..H, "
    "reported at lags 0..H-1), with its per-run checks. Peak, half-life and cumulative response "
    "are read off the computed paths, measured within the horizon; the asymptotic half-life is "
    "a closed formula in the eigenvalues. The sacrifice ratio is reported only when the output "
    "lost and the inflation removed are each above twice their rounding bounds."
)

PROVED_NOTE = (
    "proved: SR = 1/κ here. The Phillips curve telescopes over the disinflation, so the output "
    "given up per point of inflation removed is 1/κ whatever the policy rule; the rule sets how "
    "fast it is paid, not how much (a property of this backward-looking model)."
)


@dataclass(frozen=True, slots=True)
class ImpulseComputation:
    shock: Nk3Shock
    irf: study.Irf
    summary: ImpulseSummary
    sacrifice_ratio_note: str
    checks: list[ValidationCheck]
    elapsed_ms: float


def nk3_request(request: ImpulseRequest) -> Nk3Request:
    kind, profile = library.unit_shock(request.preset, request.persistence)
    return Nk3Request(
        parameters=request.parameters,
        shocks=[Nk3Shock(kind=kind, profile=profile)],
        horizon=request.horizon,
        save_experiment=False,
    )


def series_bounds(req: Nk3Request, x: FloatArray, pi: FloatArray) -> dict[str, FloatArray]:
    """First-order per-period bounds of x, π̃, r̃, ũ (periods 0..H), as 3.3's replay rules:
    E^r_t = φ_π E^π + φ_x E^x + γ_3(φ_π|π̃| + φ_x|x| + |m|) + γ_n|m| + 4μ,
    E^u_t = (E^x + γ_1|x|)/β + μ (one shock, so no extra summing roundings)."""
    e = nk3.to_economy(req.parameters)
    e_x, e_pi = nk3.path_bounds(req, x, pi)
    shocks = [(s.kind, s.profile) for s in req.shocks]
    m = sum(
        (shock_path(p, req.horizon) for k, p in shocks if k == sim.MONETARY),
        np.zeros(req.horizon + 1),
    )
    n = np.maximum(np.arange(req.horizon + 1) - 1, 0).astype(np.float64)
    gamma_n = n * nk3.U / (1 - n * nk3.U)
    live = (np.arange(req.horizon + 1) >= 1).astype(np.float64)
    e_r = (
        e.phi_pi * e_pi
        + e.phi_x * e_x
        + nk3._gamma(3) * (e.phi_pi * np.abs(pi) + e.phi_x * np.abs(x) + np.abs(m))
        + gamma_n * np.abs(m)
        + 4 * nk3.MU * live
    )
    e_u = (e_x + nk3._gamma(1) * np.abs(x)) / e.beta + nk3.MU * live
    return {"output_gap": e_x, "inflation_gap": e_pi, "rate_gap": e_r, "unemployment_gap": e_u}


def _metrics(y: FloatArray, y_inf: float) -> SeriesMetrics:
    pk = study.peak(y, y_inf)
    hl = study.half_life(y, y_inf)
    return SeriesMetrics(
        steady_state=y_inf,
        peak_lag=pk.lag,
        peak_value=pk.value,
        half_life=hl.lags,
        half_life_reason=hl.reason,
        cumulative=study.cumulative(y),
    )


def run(request: ImpulseRequest) -> ImpulseComputation:
    start = time.perf_counter()
    req = nk3_request(request)
    base = nk3.run(req)  # refuses unstable parameters (3.3 D4)
    e = base.economy
    irf = study.impulse_responses(e, request.preset, request.persistence, request.horizon)
    bounds = series_bounds(req, base.output_gap, base.inflation_gap)
    infs = {
        "output_gap": 0.0,
        "inflation_gap": irf.steady_state_inflation_gap,
        "rate_gap": irf.steady_state_rate_gap,
        "unemployment_gap": 0.0,
    }
    metrics = {k: _metrics(getattr(irf, k), infs[k]) for k in SERIES}
    sr = study.sacrifice_ratio(
        irf.output_gap,
        irf.inflation_gap,
        2.0 * bounds["output_gap"][1:],
        2.0 * bounds["inflation_gap"][1:],
    )
    if sr.value is None:
        note = f"Sacrifice ratio not reported: {sr.reason}."
    elif request.preset == "cost_push.persistent":
        note = (
            "The cost-push shock still acts after inflation peaks, so the ratio differs from "
            "1/κ by the shock's own push on inflation (the telescoped Phillips curve)."
        )
    else:
        note = PROVED_NOTE
    summary = ImpulseSummary(
        **metrics,
        asymptotic_half_life=study.asymptotic_half_life(e, request.preset, request.persistence),
        sacrifice_ratio=sr.value,
        sacrifice_ratio_peak_lag=sr.peak_lag if sr.value is not None else None,
        sacrifice_ratio_trough_lag=sr.trough_lag if sr.value is not None else None,
        sacrifice_ratio_reason=sr.reason,
    )
    return ImpulseComputation(
        shock=req.shocks[0],
        irf=irf,
        summary=summary,
        sacrifice_ratio_note=note,
        checks=base.checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def asymptotic_tolerance(e: sim.Nk3Economy, preset: str, persistence: float | None) -> float:
    """First-order bound of ln 2/(-ln r): |d/dr| = ln 2 / (r ln² r) times r's error (the
    eigenvalue bound of 3.3, or 0 when r is the exact input ρ), plus γ_4 of the value."""
    value = study.asymptotic_half_life(e, preset, persistence)
    if value is None:
        return 0.0
    radius = max(abs(v) for v in sim.eigenvalues(e))
    rho = library.persistence_of(preset, persistence)
    r = radius if rho == 1.0 else max(radius, rho)
    t, _, _ = sim.coefficients(e)
    kap, ax = (e.kappa * e.a) * e.phi_pi, e.a * e.phi_x
    r_err = (
        0.0
        if r == rho and rho > radius
        else 2 * nk3._gamma(10) * (abs(t) + math.sqrt(t * t + 4 * ax))
        + 2 * nk3._gamma(3) * (1 + kap + ax)
    )
    return math.log(2.0) / (r * math.log(r) ** 2) * r_err + nk3._gamma(4) * value
