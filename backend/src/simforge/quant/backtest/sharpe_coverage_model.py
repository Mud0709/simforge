"""Coverage of Sharpe-ratio intervals, model ``quant.backtest.walk_forward.coverage`` (6.2)."""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.backtest import sharpe_coverage as cov
from simforge.quant.backtest.schemas import SharpeCoverageRequest, SharpeCoverageRow
from simforge.quant.stats.coverage import binomial_band
from simforge.quant.stats.first_intervals import FirstIntervals

MODEL_INFO = ModelInfo(
    id="quant.backtest.walk_forward.coverage",
    version="1.1.0",
    name="Coverage of Sharpe-ratio intervals",
    description="Simulates many return series with a known Sharpe ratio and counts how often "
    "each 95 % interval (Lo, Mertens, stationary bootstrap) contains it.",
)

# Timed on the cloud CPU (SCIENTIFIC_VALIDATION): about 0.35 s per 10^7 values without the
# bootstrap, about 2 s per 5 x 10^7 resampled values with it.
WORK_LIMIT = 20_000_000  # replications x n (unreachable within the schema's 5,000 x 2,000)
BOOTSTRAP_LIMIT = 50_000_000  # replications x bootstrap replications x n

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="meaning",
        statement="Coverage is the share of simulated series whose interval contained the "
        "true Sharpe ratio; a 95 % interval should catch about 95 in 100. It describes the "
        "method over many series, not one backtest.",
    ),
    Assumption(
        id="limits",
        statement="No row has an exact finite-n coverage. Each row states its large-n limit "
        "(delta method): 95 % for Lo on i.i.d. normal returns and for Mertens on any i.i.d. "
        "returns with a finite fourth moment; below 95 % for both with autocorrelated returns "
        "(about 85 %), and for Lo with fat tails unless the true Sharpe ratio is 0; about 95 % "
        "for the bootstrap only as its block length grows. Measured coverage is observed.",
    ),
    Assumption(
        id="scenarios",
        statement="Returns have SD 1 and mean equal to the chosen Sharpe ratio. Student-t has "
        "5 degrees of freedom (kurtosis 9). The AR(1) has phi = 0.3 and starts from its "
        "stationary distribution.",
    ),
]

METHOD_NOTE = (
    "Seeded PCG64 draws in chunks of at most 10⁶ values; the AR(1) by a linear filter. Lo and "
    "Mertens intervals for all replications at once; each bootstrap from its own seed, drawn "
    "after all the returns. The band is the binomial 99.9 % range around 95 %."
)


@dataclass(frozen=True, slots=True)
class SharpeCoverageComputation:
    request: SharpeCoverageRequest
    rows: list[SharpeCoverageRow]
    block: int | None
    first: list[FirstIntervals]
    checks: list[ValidationCheck]
    elapsed_ms: float


def _charge(limit: int, units: int, what: str) -> None:
    try:
        WorkBudget(limit).charge(units)
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"this run is charged {err.total:,} values ({what}), above the limit of "
            f"{err.limit:,}: lower replications or n"
        ) from err


def run(request: SharpeCoverageRequest) -> SharpeCoverageComputation:
    start = time.perf_counter()
    _charge(WORK_LIMIT, request.replications * request.n, "replications x n")
    reps = request.bootstrap_reps if request.bootstrap else None
    if reps is not None:
        _charge(
            BOOTSTRAP_LIMIT,
            request.replications * reps * request.n,
            "replications x bootstrap replications x n",
        )
    counts = cov.simulate(
        request.scenario, request.sharpe, request.n, request.replications, reps, request.seed
    )
    band = binomial_band(0.95, request.replications)
    rows: list[SharpeCoverageRow] = []
    stated = cov.limits(request.scenario, request.sharpe)
    for key, hits in counts.hits.items():
        nominal, limit, note = stated[key]
        rows.append(
            SharpeCoverageRow(
                row=key,
                hits=hits,
                coverage=hits / request.replications,
                limit_is_nominal=nominal,
                limit=limit,
                limit_note=note,
                label="approximate" if key == "bootstrap" else "asymptotic",
                band_low=band[0] if nominal else None,
                band_high=band[1] if nominal else None,
            )
        )
    return SharpeCoverageComputation(
        request=request,
        rows=rows,
        block=counts.block,
        first=counts.first,
        checks=_checks(request, rows),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(request: SharpeCoverageRequest, rows: list[SharpeCoverageRow]) -> list[ValidationCheck]:
    over = sum(max(0, r.hits - request.replications) for r in rows)
    checks = [
        ValidationCheck(
            id="counts_bounded",
            label="Hits never exceed the replications",
            value=float(over),
            threshold=0.0,
            passed=over == 0,
            kind="exact_identity",
            note="Each simulated series' interval either contains the truth or not.",
        )
    ]
    for r in rows:
        if r.band_low is None or r.band_high is None:
            continue
        inside = r.band_low <= r.coverage <= r.band_high
        checks.append(
            ValidationCheck(
                id=f"{r.row}_near_nominal",
                label=f"{r.row}: coverage against the 99.9 % band around 95 %",
                value=r.coverage,
                threshold=None,
                passed=None,
                kind="informational",
                note=f"Band {r.band_low:.4f} to {r.band_high:.4f}: "
                + ("inside. " if inside else "outside. ")
                + "95 % is only the large-n limit, so a miss at small n is expected, not an "
                "error.",
            )
        )
    return checks
