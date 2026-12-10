"""Exploration of the cleaned table, model ``quant.data.explore`` (roadmap 5.2).

Loads the cleaned table with 5.1's loader, then for the chosen numeric columns gives 1.3's
summary, the lag-1 autocorrelation, a scatter-matrix subset and, with a date column, time plots
with gaps. Counts and statistics use every row; only the drawn points are a stated subset.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from datetime import datetime, timedelta

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.data.clean import CleanTable, show
from simforge.quant.data.explore import (
    BoolArray,
    FloatArray,
    IntArray,
    every_kth,
    find_gaps,
    lag1_autocorrelation,
)
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.schemas import (
    MAX_EXPLORE_COLUMNS,
    ExploreColumn,
    ExploreRequest,
    PairCount,
    ScatterSubset,
    TimeGap,
    TimePlot,
)
from simforge.quant.data.table import load_table
from simforge.quant.profiling import statistics as st
from simforge.quant.profiling.model import numeric_summary
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions

MODEL_INFO = ModelInfo(
    id="quant.data.explore",
    version="1.0.0",
    name="Exploration",
    description="Scatter matrix, time plots with gaps, and per-column summaries with the lag-1 "
    "autocorrelation, for numeric columns of a cleaned table.",
)

SCATTER_CAP = 5_000
TIME_CAP = 10_000
_DAY_US = 86_400_000_000
_EPOCH = datetime(1970, 1, 1)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="shown_subset",
        statement="Charts draw at most 5,000 points per scatter panel and 10,000 per time "
        "plot: every k-th complete row, an exact rule with no random draw. Every count, "
        "statistic and gap uses all rows.",
    ),
    Assumption(
        id="lag1_order",
        statement="The lag-1 autocorrelation depends on the order of the rows. It is "
        "computed in time order when a date column is chosen (stable sort, rows without a "
        "valid date left out), otherwise in the cleaned table's order.",
    ),
    Assumption(
        id="lag1_missing",
        statement="A missing value breaks the series: the numerator sums only adjacent pairs "
        "where both values are valid, the denominator every valid value (a convention).",
    ),
    Assumption(
        id="gap_rule",
        statement="A gap is an interval longer than 1.5 times the median interval between "
        "consecutive distinct timestamps. This is a heuristic: daily data without weekends "
        "shows every weekend as a gap.",
    ),
    Assumption(
        id="complete_rows",
        statement="The scatter matrix draws only rows where every chosen column is valid; "
        "each pair of columns also reports how many rows hold both values.",
    ),
]

METHOD_NOTE = (
    "Summaries are the dataset profile's. The lag-1 autocorrelation is r1 = sum (x_t - m)"
    "(x_t+1 - m) / sum (x_t - m)^2 (NIST's definition, the usual biased estimator), summed "
    "with correct rounding after centring; tested against NIST StRD certified values."
)


@dataclass(frozen=True, slots=True)
class ExploreComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    positions: list[int]  # chosen columns as positions in the cleaned table
    time_position: int | None
    columns: list[ExploreColumn]
    scatter: ScatterSubset
    time: TimePlot | None
    checks: list[ValidationCheck]
    elapsed_ms: float


def iso(micros: int) -> str:
    return (_EPOCH + timedelta(microseconds=micros)).isoformat()


def _position(table: CleanTable, name: str) -> int:
    if name not in table.header:
        raise DatasetError(f"There is no column named {show(name)!r} in the cleaned table.")
    return table.header.index(name)


def choose_columns(table: CleanTable, names: list[str]) -> list[int]:
    """Positions of the chosen numeric columns; empty = the first 8 numeric columns."""
    if not names:
        found = [i for i, n in enumerate(table.header) if table.typing(n).type == "numeric"]
        if not found:
            raise DatasetError("The cleaned table has no numeric column to explore.")
        return found[:MAX_EXPLORE_COLUMNS]
    positions = [_position(table, n) for n in names]
    for n in names:
        if table.typing(n).type != "numeric":
            raise DatasetError(f"Column {show(n)!r} is not numeric.")
    return positions


def _time_order(dates: IntArray, valid: BoolArray) -> IntArray:
    """Rows with a valid date, sorted stably by it (ties keep the table's order)."""
    rows = np.flatnonzero(valid).astype(np.int64)
    return rows[np.argsort(dates[rows], kind="stable")]


def _lag1(values: FloatArray, valid: BoolArray, order: IntArray | None) -> tuple[float | None, int]:
    if order is not None:
        values, valid = values[order], valid[order]
    if not valid.any():
        return None, 0
    mean = st.numeric_stats([float(v) for v in values[valid]]).mean
    r = lag1_autocorrelation(values, valid, mean)
    return r.value, r.pairs


def _check(id_: str, label: str, bad: float, note: str) -> ValidationCheck:
    return ValidationCheck(
        id=id_,
        label=label,
        value=bad,
        threshold=0.0,
        passed=bad == 0,
        kind="exact_identity",
        note=note,
    )


def run(request: ExploreRequest) -> ExploreComputation:
    start = time.perf_counter()
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    positions = choose_columns(table, request.columns)
    names = [table.header[i] for i in positions]
    n = len(table.rows)

    order: IntArray | None = None
    dates: IntArray | None = None
    time_position: int | None = None
    if request.time_column is not None:
        time_position = _position(table, request.time_column)
        if table.typing(request.time_column).type != "date":
            raise DatasetError(f"Column {show(request.time_column)!r} is not a date column.")
        dates, date_valid = table.dates(request.time_column)
        order = _time_order(dates, date_valid)

    data = [table.numeric(name) for name in names]
    columns: list[ExploreColumn] = []
    for pos, name, (values, valid) in zip(positions, names, data, strict=True):
        summary = (
            numeric_summary(st.numeric_stats([float(v) for v in values[valid]]))
            if valid.any()
            else None
        )
        lag1, pairs = _lag1(values, valid, order)
        columns.append(
            ExploreColumn(
                index=pos,
                name=name,
                summary=summary,
                lag1=lag1,
                lag1_pairs=pairs,
                lag1_order="table" if order is None else "time",
            )
        )

    complete = np.ones(n, dtype=bool)
    for _, valid in data:
        complete &= valid
    shown, k = every_kth(complete, SCATTER_CAP)
    pair_counts = [
        PairCount(a=a, b=b, complete=int((data[a][1] & data[b][1]).sum()))
        for a in range(len(data))
        for b in range(a + 1, len(data))
    ]
    n_complete = int(complete.sum())
    scatter = ScatterSubset(
        n_complete=n_complete,
        k=k,
        cap=SCATTER_CAP,
        source_rows=[table.source_rows[i] for i in shown],
        values=[[float(v) for v in values[shown]] for values, _ in data],
        pair_counts=pair_counts,
    )

    time_plot: TimePlot | None = None
    if (
        order is not None
        and dates is not None
        and request.time_column is not None
        and time_position is not None
    ):
        sorted_times = dates[order]
        picked, tk = every_kth(np.ones(len(order), dtype=bool), TIME_CAP)
        rows = order[picked]
        gaps = find_gaps(sorted_times)
        time_plot = TimePlot(
            column=request.time_column,
            index=time_position,
            rows_left_out=n - len(order),
            k=tk,
            cap=TIME_CAP,
            times=[iso(int(t)) for t in dates[rows]],
            values=[
                [float(v) if ok else None for v, ok in zip(values[rows], valid[rows], strict=True)]
                for values, valid in data
            ],
            repeated=gaps.repeated,
            median_interval_days=(
                None if gaps.median_interval is None else gaps.median_interval / _DAY_US
            ),
            gaps=[
                TimeGap(start=iso(a), end=iso(b), days=(b - a) / _DAY_US)
                for a, b in zip(gaps.starts, gaps.ends, strict=True)
            ],
            gaps_total=gaps.total,
        )

    checks = _checks(scatter, n_complete, complete, shown, k, data, time_plot, order, n)
    return ExploreComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=n,
        positions=positions,
        time_position=time_position,
        columns=columns,
        scatter=scatter,
        time=time_plot,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def _checks(
    scatter: ScatterSubset,
    n_complete: int,
    complete: BoolArray,
    shown: IntArray,
    k: int,
    data: list[tuple[FloatArray, BoolArray]],
    time_plot: TimePlot | None,
    order: IntArray | None,
    n: int,
) -> list[ValidationCheck]:
    complete_rows = np.flatnonzero(complete)
    rule_ok = (
        k == max(1, math.ceil(n_complete / SCATTER_CAP))
        and len(shown) == math.ceil(n_complete / k)
        and bool(np.array_equal(shown, complete_rows[::k]))
    )
    over = max(
        (
            max(0, p.complete - min(int(data[p.a][1].sum()), int(data[p.b][1].sum())))
            for p in scatter.pair_counts
        ),
        default=0,
    )
    checks = [
        _check(
            "shown_subset_rule",
            "Shown points follow the stated every-k-th-complete-row rule",
            0.0 if rule_ok else 1.0,
            f"{len(shown)} of {n_complete} complete rows shown, k = {k}.",
        ),
        _check(
            "pair_counts_bounded",
            "Each pair's complete count is at most either column's valid count",
            float(over),
            "A row holding both values holds each of them.",
        ),
    ]
    if time_plot is not None and order is not None:
        checks.append(
            _check(
                "time_rows_accounted",
                "Rows in the time order + rows left out = rows",
                float(abs(len(order) + time_plot.rows_left_out - n)),
                f"{len(order)} rows with a valid date, {time_plot.rows_left_out} left out.",
            )
        )
    return checks
