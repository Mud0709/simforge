"""Coverage of the correlation intervals, model ``quant.stats.correlation.coverage`` (5.3)."""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.stats.coverage import (
    CoverageResult,
    binomial_band,
    exact_fisher_coverage,
    simulate,
    spearman_target,
)
from simforge.quant.stats.schemas import CoverageCount, CoverageRequest

MODEL_INFO = ModelInfo(
    id="quant.stats.correlation.coverage",
    version="1.0.0",
    name="Coverage of correlation intervals",
    description="Simulates many samples with a known correlation and counts how often the "
    "Pearson and Spearman intervals contain it, beside the exact coverage under normality.",
)

WORK_LIMIT = 20_000_000  # replications x n: the largest accepted request (20,000 x 1,000)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="meaning_of_95",
        statement="A 95 % interval describes the method over many samples: about 95 in 100 of "
        "its intervals contain the true value. It is not the chance that one particular "
        "interval contains it.",
    ),
    Assumption(
        id="scenarios",
        statement="normal: pairs from a bivariate normal law, the assumption behind the "
        "labels. t3: a bivariate t with 3 degrees of freedom and the same correlation, heavy "
        "tails that break that assumption on purpose; its shortfall is observed, not derived.",
    ),
    Assumption(
        id="targets",
        statement="Pearson's interval is counted against rho; Spearman's against its own true "
        "value under normality, (6/π) asin(rho/2). Under t3 Spearman is not counted (no closed "
        "form).",
    ),
    Assumption(
        id="seeded",
        statement="Samples come from PCG64 seeded with the stated seed: the same seed gives the "
        "same counts on any machine with the same NumPy.",
    ),
]

METHOD_NOTE = (
    "Each sample is drawn, its r and r_s computed and its intervals built as the correlation "
    "model does; hits are counted. The exact Fisher coverage integrates Hotelling's exact "
    "density of r. Bands are exact binomial 99.9 % ranges."
)


@dataclass(frozen=True, slots=True)
class CoverageComputation:
    request: CoverageRequest
    result: CoverageResult
    pearson: CoverageCount
    spearman: CoverageCount | None
    exact: float | None
    checks: list[ValidationCheck]
    elapsed_ms: float


def _count(target: float, hits: int, mean: float, sd: float, req: CoverageRequest) -> CoverageCount:
    lo, hi = binomial_band(req.confidence, req.replications)
    return CoverageCount(
        target=target,
        hits=hits,
        coverage=hits / req.replications,
        nominal_band_low=lo,
        nominal_band_high=hi,
        mean_estimate=mean,
        sd_estimate=sd,
    )


def run(request: CoverageRequest) -> CoverageComputation:
    start = time.perf_counter()
    try:
        WorkBudget(WORK_LIMIT).charge(request.replications * request.n)
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"this run needs {err.total} draws (replications x n), above the limit of "
            f"{err.limit}: lower replications or n"
        ) from err
    res = simulate(
        request.rho,
        request.n,
        request.replications,
        request.confidence,
        request.scenario,
        request.seed,
    )
    pearson = _count(request.rho, res.pearson_hits, res.pearson_mean, res.pearson_sd, request)
    spearman = None
    if res.spearman_hits is not None:
        assert res.spearman_mean is not None
        assert res.spearman_sd is not None
        spearman = _count(
            spearman_target(request.rho),
            res.spearman_hits,
            res.spearman_mean,
            res.spearman_sd,
            request,
        )
    exact = (
        exact_fisher_coverage(request.rho, request.n, request.confidence)
        if request.scenario == "normal"
        else None
    )
    checks = _checks(request, res, exact)
    return CoverageComputation(
        request=request,
        result=res,
        pearson=pearson,
        spearman=spearman,
        exact=exact,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(
    req: CoverageRequest, res: CoverageResult, exact: float | None
) -> list[ValidationCheck]:
    checks = [
        ValidationCheck(
            id="counts_bounded",
            label="Hits never exceed the replications",
            value=float(max(res.pearson_hits, res.spearman_hits or 0)),
            threshold=float(req.replications),
            passed=max(res.pearson_hits, res.spearman_hits or 0) <= req.replications,
            kind="exact_identity",
            note="A count of samples cannot exceed the number of samples.",
        )
    ]
    if exact is not None:
        lo, hi = binomial_band(exact, req.replications)
        share = res.pearson_hits / req.replications
        checks.append(
            ValidationCheck(
                id="pearson_matches_exact",
                label="Simulated Pearson coverage within the 99.9 % band of the exact coverage",
                value=share,
                threshold=None,
                passed=None,
                kind="statistical_test",
                note=f"Exact coverage {exact:.5f}; a correct simulation lands in "
                f"[{lo:.4f}, {hi:.4f}] 999 times in 1,000, so landing outside "
                f"({'it did' if not lo <= share <= hi else 'it did not'}) is expected about "
                "1 run in 1,000 even when everything is right. Shown for information.",
            )
        )
    return checks
