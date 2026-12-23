"""Coverage of forecast intervals, model ``quant.series.forecast.coverage`` (roadmap 5.6)."""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.series import forecast_coverage as cov
from simforge.quant.series.schemas import ForecastCoverageRequest, ForecastCoverageRow
from simforge.quant.stats.coverage import binomial_band
from simforge.quant.stats.first_intervals import FirstIntervals

MODEL_INFO = ModelInfo(
    id="quant.series.forecast.coverage",
    version="1.1.0",
    name="Coverage of forecast intervals",
    description="Simulates many series from a random walk or an AR(1) and counts how often "
    "the value h steps ahead lands inside each method's forecast interval.",
)

WORK_LIMIT = 20_000_000  # replications x (n + h + 100) simulated values

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="meaning",
        statement="Coverage is the share of simulated futures that landed inside the interval; "
        "a 95 % interval should catch about 95 in 100. It describes the method over many "
        "series, not one forecast.",
    ),
    Assumption(
        id="exact_rows",
        statement="With the true sigma (random walk) or the true parameters (AR(1)) the "
        "interval is exact. Naive and drift with an estimated sigma on a random walk have "
        "known exact coverage below nominal: 2F_t(z) - 1 on n - 1 and n - 2 degrees of "
        "freedom, because z is used where Student-t would be exact.",
    ),
    Assumption(
        id="observed_rows",
        statement="The fitted AR(1) interval treats its estimates as known, so it tends to "
        "under-cover with short histories: its coverage is observed, not derived.",
    ),
]

METHOD_NOTE = (
    "Seeded PCG64 draws in chunks of at most 10⁶ values; random walks from cumulative sums, the "
    "AR(1) by its recursion after 100 burn-in values; AR(1) fits for all replications at once "
    "in closed form. The band is the exact binomial 99.9 % range around each exact coverage."
)


@dataclass(frozen=True, slots=True)
class ForecastCoverageComputation:
    request: ForecastCoverageRequest
    rows: list[ForecastCoverageRow]
    first: list[FirstIntervals]
    checks: list[ValidationCheck]
    elapsed_ms: float


def run(request: ForecastCoverageRequest) -> ForecastCoverageComputation:
    start = time.perf_counter()
    per = request.n + request.horizon + cov.BURN_IN
    try:
        WorkBudget(WORK_LIMIT).charge(request.replications * per)
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"this run is charged {err.total:,} values (replications x (n + h + 100), the "
            "AR(1) burn-in charged for both scenarios), "
            f"above the limit of {err.limit:,}: lower replications or n"
        ) from err
    res = cov.simulate(
        request.scenario,
        request.n,
        request.horizon,
        request.replications,
        request.level,
        request.seed,
    )
    rows: list[ForecastCoverageRow] = []
    for key in cov.ROWS[request.scenario]:
        exact = cov.exact_coverage(key, request.n, request.level)
        band = None if exact is None else binomial_band(exact, request.replications)
        rows.append(
            ForecastCoverageRow(
                row=key,
                hits=res.hits[key],
                coverage=res.hits[key] / request.replications,
                exact=exact,
                band_low=None if band is None else band[0],
                band_high=None if band is None else band[1],
                label="observed" if exact is None else "exact",
            )
        )
    return ForecastCoverageComputation(
        request=request,
        rows=rows,
        first=res.first,
        checks=_checks(request, rows),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(
    request: ForecastCoverageRequest, rows: list[ForecastCoverageRow]
) -> list[ValidationCheck]:
    over = sum(max(0, r.hits - request.replications) for r in rows)
    checks = [
        ValidationCheck(
            id="counts_bounded",
            label="Hits never exceed the replications",
            value=float(over),
            threshold=0.0,
            passed=over == 0,
            kind="exact_identity",
            note="Each simulated future is either inside an interval or not.",
        )
    ]
    for r in rows:
        if r.exact is None or r.band_low is None or r.band_high is None:
            continue
        inside = r.band_low <= r.coverage <= r.band_high
        checks.append(
            ValidationCheck(
                id=f"{r.row}_matches_exact",
                label=f"{r.row}: coverage lands in the 99.9 % band around its exact value",
                value=r.coverage,
                threshold=None,
                passed=None,
                kind="statistical_test",
                note=f"Exact {r.exact:.4f}, band {r.band_low:.4f} to {r.band_high:.4f}: "
                + ("inside. " if inside else "outside. ")
                + "Expected to miss about 1 run in 1,000 even when everything is right.",
            )
        )
    return checks
