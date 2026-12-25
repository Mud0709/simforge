"""Orchestrates one NK Monte Carlo run (roadmap 3.6, plan D1-D9). Pure computation: no HTTP,
no database. Every Monte Carlo number is an estimate from N paths and a recorded seed; every
"exact" number is the model's Gaussian moment from Σ_t, evaluated in floating point."""

# ruff: noqa: RUF001 (Greek letters are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3 import model as nk3
from simforge.economy.nk3_mc import simulation as mcs
from simforge.economy.nk3_mc.schemas import (
    FinalStats,
    MonteCarloRequest,
    MonteCarloSummary,
    SeriesBands,
)
from simforge.economy.shocks import FloatArray

MODEL_INFO = ModelInfo(
    id="economy.nk3.monte_carlo",
    version="1.0.0",
    name="Monte Carlo with random shocks (New Keynesian model)",
    description="Random AR(1) shocks fed into the NK model from its steady state: N paths from "
    "a recorded seed, fan charts of the gaps, beside the exact Gaussian mean and spread.",
)

GENERATOR = "numpy.random.Generator(PCG64(SeedSequence(seed)))"
DRAW_ORDER = "one call standard_normal((K, H, N)): shock k in request order, then period, then path"
Z90 = 1.6448536269514722  # Φ⁻¹(0.95): the exact 90 % two-sided band
Z_MEAN = 4.8917  # two-sided false alarm <= 1e-6: inverse normal at 1 - 5e-7 is 4.891638, rounded up
ALPHA = 1e-6
QUANTILES = (0.05, 0.25, 0.5, 0.75, 0.95)
N_SAMPLE_PATHS = 5

UNITS: dict[str, str] = {
    **{k: v for k, v in nk3.UNITS.items() if k not in ("shock_size", "start_period")},
    "sigma": "units of the shock's kind per period (log points for demand and fiscal, "
    "percentage points for monetary and cost-push)",
    "period": "periods after the start (the shocks act from period 1)",
    "n_paths": "paths",
    "seed": "integer",
}

ASSUMPTIONS: list[Assumption] = [
    *nk3.ASSUMPTIONS,
    Assumption(
        id="random_shocks",
        statement="Each random shock follows e_t = ρ e_{t-1} + σ η_t with η_t independent "
        "standard normal draws, independent across shocks and periods, starting from e_0 = 0 "
        "at the steady state. There are no deterministic shocks, so the exact mean path is 0.",
    ),
    Assumption(
        id="estimates_and_exact",
        statement="Monte Carlo numbers are estimates from N paths and the recorded seed; they "
        "change with the seed. The exact numbers are the model's Gaussian moments from its "
        "covariance Σ_t, evaluated in floating point. Bands are pointwise: a 90 % band at each "
        "period does not contain 90 % of whole paths.",
    ),
]

EQUATIONS: list[Equation] = [
    *nk3.EQUATIONS,
    Equation(id="MC1", text="e_t = ρ e_{t-1} + σ η_t, η_t ~ N(0, 1), e_0 = 0",
             meaning="An AR(1) random shock; Var e_t = σ²(1 − ρ^{2t})/(1 − ρ²), not yet "
             "its long-run value."),
    Equation(id="MC2", text="Σ_t = M Σ_{t-1} Mᵀ + B Bᵀ, Σ_0 = 0",
             meaning="Exact covariance of (π̃, r̃, shocks); Var x_t = c Σ_{t-1} cᵀ + |b|² "
             "because the IS curve uses last period's rate."),
    Equation(id="MC3", text="exact 90 % band: 0 ± 1.6449 · sd_t",
             meaning="The Gaussian band each period (pointwise), compared with the Monte Carlo "
             "5 % and 95 % quantiles."),
]  # fmt: skip

METHOD_NOTE = (
    "N paths are drawn with the stated generator and seed and iterated through the model's "
    "equations period by period (elementwise arithmetic only). Per period the page shows the "
    "Monte Carlo mean, standard deviation and the 5, 25, 50, 75 and 95 % sample quantiles "
    "(linear interpolation, Hyndman and Fan type 7), beside the exact sd and 90 % band from Σ_t. "
    "The three statistical checks each fail a correct model with probability at most 10⁻⁶ "
    "(together at most 3·10⁻⁶ per run); their bounds come from SciPy's χ² and binomial quantiles."
)


@dataclass(frozen=True, slots=True)
class MonteCarloComputation:
    paths: mcs.Paths
    exact_sd: dict[str, list[float]]
    bands: dict[str, SeriesBands]
    sample_paths: dict[str, list[list[float]]]
    summary: MonteCarloSummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def to_shocks(request: MonteCarloRequest) -> list[mcs.RandomShock]:
    return [mcs.RandomShock(s.kind, s.persistence, s.sigma) for s in request.shocks]


def _bands(y: FloatArray, sd: list[float]) -> SeriesBands:
    q = np.quantile(y, QUANTILES, axis=1)
    cover: list[float | None] = []
    for t, s in enumerate(sd):
        if s == 0.0:
            cover.append(None)
        else:
            inside = np.count_nonzero((y[t] >= -Z90 * s) & (y[t] <= Z90 * s))
            cover.append(int(inside) / y.shape[1])
    return SeriesBands(
        mean=np.mean(y, axis=1).tolist(),
        sd=np.std(y, axis=1, ddof=1).tolist(),
        q05=q[0].tolist(),
        q25=q[1].tolist(),
        q50=q[2].tolist(),
        q75=q[3].tolist(),
        q95=q[4].tolist(),
        exact_sd=sd,
        exact_lower_90=[-Z90 * s for s in sd],
        exact_upper_90=[Z90 * s for s in sd],
        coverage_90=cover,
    )


def _final(y: FloatArray, sd: float) -> FinalStats:
    """Period-H statistics with math.fsum (correctly rounded, order-free: plan D7)."""
    last = [float(v) for v in y]
    n = len(last)
    mean = math.fsum(last) / n
    var = math.fsum((v - mean) ** 2 for v in last) / (n - 1)
    q05, q50, q95 = np.quantile(y, (0.05, 0.5, 0.95)).tolist()
    inside = sum(1 for v in last if -Z90 * sd <= v <= Z90 * sd)
    return FinalStats(
        mc_mean=mean,
        mc_sd=math.sqrt(var),
        mc_q05=q05,
        mc_q50=q50,
        mc_q95=q95,
        exact_sd=sd,
        coverage_90_count=inside,
    )


def statistical_checks(x_final: FinalStats, n: int) -> list[ValidationCheck]:
    """D9 on the output gap at period H; each two-sided at false alarm at most 10⁻⁶."""
    sd = x_final.exact_sd
    z = abs(x_final.mc_mean) / (sd / math.sqrt(n))
    chi = (n - 1) * x_final.mc_sd**2 / sd**2
    from scipy import stats  # slow to load, and only this needs it

    lo, hi = stats.chi2.ppf(ALPHA / 2, n - 1), stats.chi2.ppf(1 - ALPHA / 2, n - 1)
    c_lo, c_hi = stats.binom.ppf(ALPHA / 2, n, 0.9), stats.binom.ppf(1 - ALPHA / 2, n, 0.9)
    count = x_final.coverage_90_count
    chi_dist = max(chi / hi, lo / chi)
    cov_dist = max(count / c_hi, c_lo / count) if count > 0 else math.inf
    note = (
        "Statistical check: a correct model fails it with probability at most 10⁻⁶ (any of the "
        "three at most about 3 times in a million runs). "
    )
    return [
        ValidationCheck(
            id="S-C1",
            label="Final-period mean of x is consistent with the exact mean 0",
            value=z,
            threshold=Z_MEAN,
            passed=z <= Z_MEAN,
            kind="statistical_test",
            note=note + "|mean| divided by the exact sd/√N; pass at or below 4.8917.",
        ),
        ValidationCheck(
            id="S-C2",
            label="Final-period variance of x is consistent with the exact variance",
            value=chi_dist,
            threshold=1.0,
            passed=chi_dist <= 1.0,
            kind="statistical_test",
            note=note + f"(N − 1)s²/σ² = {chi:.6g} against the χ²_{{N−1}} quantiles "
            f"[{lo:.6g}, {hi:.6g}]; the value is the larger of stat/upper and lower/stat.",
        ),
        ValidationCheck(
            id="S-C3",
            label="Final-period coverage of the exact 90 % band for x",
            value=cov_dist,
            threshold=1.0,
            passed=cov_dist <= 1.0,
            kind="statistical_test",
            note=note + f"{count} of {n} paths inside, against the Binomial(N, 0.9) quantiles "
            f"[{c_lo:.0f}, {c_hi:.0f}]; the value is the larger of count/upper and lower/count.",
        ),
    ]


def run(request: MonteCarloRequest) -> MonteCarloComputation:
    start = time.perf_counter()
    e = nk3.to_economy(request.parameters)
    nk3._refuse_unstable(e)  # 3.3 D4
    shocks = to_shocks(request)
    eta = mcs.draws(request.seed, len(shocks), request.horizon, request.n_paths)
    paths = mcs.simulate(e, shocks, eta)
    exact = mcs.exact_sd(e, shocks, request.horizon)
    bands = {k: _bands(getattr(paths, k), exact[k]) for k in mcs.SERIES}
    finals = {k: _final(getattr(paths, k)[-1], exact[k][-1]) for k in mcs.SERIES}
    summary = MonteCarloSummary(**finals, n_paths=request.n_paths)
    sample = {k: getattr(paths, k)[:, :N_SAMPLE_PATHS].T.tolist() for k in mcs.SERIES}
    return MonteCarloComputation(
        paths=paths,
        exact_sd=exact,
        bands=bands,
        sample_paths=sample,
        summary=summary,
        checks=statistical_checks(finals["output_gap"], request.n_paths),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
