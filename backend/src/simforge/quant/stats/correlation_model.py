"""Correlation matrix of a cleaned table, model ``quant.stats.correlation`` (roadmap 5.3).

Loads the 5.1 cleaned table, then for every pair of chosen numeric columns uses the rows where
both values are valid (pairwise complete) for Pearson's r and Spearman's r_s, a p-value for
"no correlation" and a Fisher z interval, each labelled by what it assumes.
"""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.data.explore_model import choose_columns
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.stats.correlation import (
    CLIP_LIMIT,
    EPS,
    EXACT_SPEARMAN_MAX_N,
    P_FLOOR,
    Coefficient,
    fisher_interval,
    has_ties,
    pearson,
    spearman,
    spearman_exact_pvalue,
    t_pvalue,
)
from simforge.quant.stats.schemas import (
    CorrelationColumn,
    CorrelationRequest,
    Estimate,
    PairResult,
    PLabel,
)

MODEL_INFO = ModelInfo(
    id="quant.stats.correlation",
    version="1.0.0",
    name="Correlation",
    description="Pearson and Spearman correlation for every pair of up to 8 numeric columns of "
    "a cleaned table, with confidence intervals and p-values, each labelled by its assumptions.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="independent_rows",
        statement="Every p-value and interval assumes the rows are independent. Rows in time "
        "order usually are not (each value resembles the last), which makes p-values too small "
        "and intervals too narrow; the time-series tools of step 5.5 handle such data.",
    ),
    Assumption(
        id="pairwise_complete",
        statement="Each pair uses the rows where both values are valid, so n can differ "
        "between pairs; means and ranks are computed on those rows only.",
    ),
    Assumption(
        id="straight_line",
        statement="Pearson's r measures straight-line association only, Spearman's r_s any "
        "steadily increasing or decreasing one. Neither says which variable causes the other.",
    ),
    Assumption(
        id="pearson_labels",
        statement="Pearson's p-value is exact if the pair is bivariate normal (not checked) "
        "and there is no correlation; its Fisher z interval is approximate even then.",
    ),
    Assumption(
        id="spearman_labels",
        statement="Spearman's p-value is exact (every ordering counted) for at most 9 rows "
        "without ties, otherwise approximate (Student's t on the ranks). Its interval uses "
        "Bonett and Wright's variance (1 + r_s²/2)/(n - 3), approximate, supported by them for "
        "|r_s| up to 0.9.",
    ),
]

METHOD_NOTE = (
    "r = Sxy / (√Sxx √Syy) after exact power-of-two scaling and two-pass centring, sums "
    "correctly rounded; r_s is r of the average ranks. p from t = r √((n - 2)/((1 - r)(1 + r))) "
    "on n - 2 degrees of freedom; intervals tanh(atanh r ± z √(v/(n - 3))). Tested against "
    "NIST StRD (Norris), exact rational arithmetic and exact null distributions."
)


def many_tests_note(n_pairs: int) -> str:
    expected = 0.05 * n_pairs
    return (
        f"{n_pairs} pairs are tested. If no pair were correlated, on average {expected:.2g} of "
        "them would still show p < 0.05 by chance. No correction for many tests is applied."
    )


@dataclass(frozen=True, slots=True)
class CorrelationComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    confidence: float
    positions: list[int]
    columns: list[CorrelationColumn]
    pairs: list[PairResult]
    largest_excess: float
    clipped: int
    checks: list[ValidationCheck]
    elapsed_ms: float


def _p(p: float | None) -> tuple[float | None, float | None]:
    if p is not None and p < P_FLOOR:
        return None, P_FLOOR
    return p, None


def _estimate(
    coef: Coefficient,
    n: int,
    confidence: float,
    spearman_ranks_untied: bool | None,
) -> Estimate:
    r = coef.value
    notes: list[str] = []
    is_spearman = spearman_ranks_untied is not None
    label: PLabel = "exact_if_bivariate_normal"
    if is_spearman:
        label = (
            "exact_permutation"
            if spearman_ranks_untied and n <= EXACT_SPEARMAN_MAX_N
            else "approximate"
        )
    if r is None:
        notes.append(
            "Fewer than 3 rows with both values, or a column that does not vary: no coefficient."
        )
        return Estimate(
            value=None,
            interval_low=None,
            interval_high=None,
            p_value=None,
            p_label=label,
            clipped=False,
            notes=notes,
        )
    factor = 1.0 + r * r / 2.0 if is_spearman else 1.0
    interval = fisher_interval(r, n, confidence, factor)
    if label == "exact_permutation":
        p: float | None = spearman_exact_pvalue(r, n)
    else:
        p = t_pvalue(r, n)
    if abs(r) == 1.0:
        notes.append(
            "A perfect fit in the sample: the interval method breaks down (shown as a single "
            "point)"
            + ("." if label == "exact_permutation" else " and the t p-value is not defined.")
        )
    if interval is None:
        notes.append("Fewer than 4 rows: no interval.")
    if is_spearman and abs(r) > 0.9:
        notes.append("Bonett and Wright support their interval for |r_s| up to 0.9 only.")
    p_value, p_below = _p(p)
    return Estimate(
        value=r,
        interval_low=None if interval is None else interval[0],
        interval_high=None if interval is None else interval[1],
        p_value=p_value,
        p_below=p_below,
        p_label=label,
        clipped=coef.clipped,
        notes=notes,
    )


def run(request: CorrelationRequest) -> CorrelationComputation:
    start = time.perf_counter()
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    positions = choose_columns(table, request.columns)
    if len(positions) < 2:
        raise DatasetError("Correlation needs at least two numeric columns.")
    names = [table.header[i] for i in positions]
    data = [table.numeric(name) for name in names]
    columns = [
        CorrelationColumn(index=pos, name=name, valid_count=int(valid.sum()))
        for pos, name, (_, valid) in zip(positions, names, data, strict=True)
    ]
    pairs: list[PairResult] = []
    largest_excess, clipped = 0.0, 0
    for a in range(len(data)):
        for b in range(a + 1, len(data)):
            both = data[a][1] & data[b][1]
            x, y = data[a][0][both], data[b][0][both]
            n = int(both.sum())
            rp, rs = pearson(x, y), spearman(x, y)
            for c in (rp, rs):
                largest_excess = max(largest_excess, c.excess)
                clipped += c.clipped
            untied = not (has_ties(x) or has_ties(y))
            pairs.append(
                PairResult(
                    a=a,
                    b=b,
                    n=n,
                    pearson=_estimate(rp, n, request.confidence, None),
                    spearman=_estimate(rs, n, request.confidence, untied),
                )
            )
    checks = _checks(pairs, largest_excess, clipped)
    return CorrelationComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=len(table.rows),
        confidence=request.confidence,
        positions=positions,
        columns=columns,
        pairs=pairs,
        largest_excess=largest_excess,
        clipped=clipped,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(pairs: list[PairResult], largest_excess: float, clipped: int) -> list[ValidationCheck]:
    outside = 0
    for p in pairs:
        for e in (p.pearson, p.spearman):
            if e.value is None or e.interval_low is None or e.interval_high is None:
                continue
            ok = -1.0 <= e.interval_low <= e.value <= e.interval_high <= 1.0
            outside += not ok
    return [
        ValidationCheck(
            id="coefficients_within_rounding",
            label="No coefficient passed ±1 by more than 4ε before clipping",
            value=largest_excess / EPS,
            threshold=CLIP_LIMIT / EPS,
            passed=largest_excess <= CLIP_LIMIT,
            kind="numerical_diagnostic",
            note=f"Largest excess {largest_excess / EPS:.2g}ε; {clipped} value(s) within "
            "rounding of ±1 (or beyond it) set to ±1. "
            "Cauchy-Schwarz holds exactly for the centred values, so only rounding can do this.",
        ),
        ValidationCheck(
            id="intervals_contain_estimates",
            label="Each interval contains its estimate and lies within [-1, 1]",
            value=float(outside),
            threshold=0.0,
            passed=outside == 0,
            kind="exact_identity",
            note="tanh is increasing and bounded by 1, so this holds by construction; a "
            "failure would mean a bug.",
        ),
    ]
