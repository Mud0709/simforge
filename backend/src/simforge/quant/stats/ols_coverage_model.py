"""Coverage of the OLS slope intervals, model ``quant.stats.ols.coverage`` (roadmap 5.4)."""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.stats.coverage import binomial_band
from simforge.quant.stats.ols_coverage import METHODS, OlsCoverageResult, simulate
from simforge.quant.stats.schemas import OlsCoverageCount, OlsCoverageRequest

MODEL_INFO = ModelInfo(
    id="quant.stats.ols.coverage",
    version="1.0.0",
    name="Coverage of regression intervals",
    description="Simulates many samples from a line with a known slope and counts how often "
    "the classical and robust (HC0-HC3) intervals for the slope contain it.",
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
        id="design",
        statement="y = 1 + 2x + e with x drawn once per run from a log-normal(0, 0.5) and kept "
        "fixed: one drawn design, so another seed gives another design and other counts.",
    ),
    Assumption(
        id="scenarios",
        statement="equal: errors N(0, 1), so the classical interval is exact and should land "
        "in the band. unequal: errors N(0, x²); the classical interval usually under-covers, "
        "and how close each robust interval comes to the nominal level is observed, not derived.",
    ),
    Assumption(
        id="nested",
        statement="On every sample the HC0 interval lies inside the HC1 and HC2 intervals, and "
        "HC2's inside HC3's (their weights only grow), so their counts are ordered: proved.",
    ),
]

METHOD_NOTE = (
    "The design's QR gives the slope as a·y; residuals y - Q(Qᵀy); classical and HC0-HC3 "
    "standard errors from the residuals and leverages; an interval is a hit when it contains "
    "the true slope 2. The band is the exact binomial 99.9 % range around the nominal level."
)


@dataclass(frozen=True, slots=True)
class OlsCoverageComputation:
    request: OlsCoverageRequest
    result: OlsCoverageResult
    counts: list[OlsCoverageCount]
    band: tuple[float, float]
    checks: list[ValidationCheck]
    elapsed_ms: float


def run(request: OlsCoverageRequest) -> OlsCoverageComputation:
    start = time.perf_counter()
    try:
        WorkBudget(WORK_LIMIT).charge(request.replications * request.n)
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"this run needs {err.total} draws (replications x n), above the limit of "
            f"{err.limit}: lower replications or n"
        ) from err
    res = simulate(
        request.n, request.replications, request.confidence, request.scenario, request.seed
    )
    counts = [
        OlsCoverageCount(
            method=m,
            hits=res.hits[m],
            coverage=res.hits[m] / request.replications,
        )
        for m in METHODS
    ]
    band = binomial_band(request.confidence, request.replications)
    return OlsCoverageComputation(
        request=request,
        result=res,
        counts=counts,
        band=band,
        checks=_checks(request, res, band),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(
    req: OlsCoverageRequest, res: OlsCoverageResult, band: tuple[float, float]
) -> list[ValidationCheck]:
    h = res.hits
    disorder = int(h["HC0"] > h["HC1"]) + int(h["HC0"] > h["HC2"]) + int(h["HC2"] > h["HC3"])
    over = sum(max(0, v - req.replications) for v in h.values())
    checks = [
        ValidationCheck(
            id="counts_bounded",
            label="Hits never exceed the replications",
            value=float(over),
            threshold=0.0,
            passed=over == 0,
            kind="exact_identity",
            note="Each sample's interval either contains the true slope or not.",
        ),
        ValidationCheck(
            id="nested_counts",
            label="HC0 <= HC1, HC0 <= HC2 <= HC3",
            value=float(disorder),
            threshold=0.0,
            passed=disorder == 0,
            kind="exact_identity",
            note="The intervals are nested on every sample, so the counts must be ordered.",
        ),
    ]
    if req.scenario == "equal":
        coverage = h["classical"] / req.replications
        inside = band[0] <= coverage <= band[1]
        checks.append(
            ValidationCheck(
                id="classical_matches_nominal",
                label="The classical (exact) interval lands in the 99.9 % band",
                value=coverage,
                threshold=None,
                passed=None,
                kind="statistical_test",
                note=f"Band {band[0]:.4f} to {band[1]:.4f}: "
                + ("inside. " if inside else "outside. ")
                + "With equal variances the classical interval is exact, so this comparison is "
                "expected to miss about 1 run in 1,000 even when everything is right.",
            )
        )
    return checks
