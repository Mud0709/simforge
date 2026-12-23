"""The backtest engine as a model, ``quant.backtest.run`` (roadmap 6.1).

Loads one price column in time order with 5.5's loader (gaps refused, never bridged), runs one
strategy from a fixed menu with a one-bar delay and proportional costs, and reports point
metrics beside buy-and-hold over the same span. Plan: docs/plans/ROADMAP_6_1_PLAN.md.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.backtest import engine as eng
from simforge.quant.backtest.schemas import (
    BacktestMetrics,
    BacktestPlot,
    BacktestRequest,
    BacktestResolved,
    BacktestSettings,
    BuyAndHoldSpec,
    MaCrossoverSpec,
    MomentumSpec,
    OverfitRequest,
    Ruin,
    SpanEnd,
    StrategySpec,
    WalkForwardRequest,
)
from simforge.quant.data.clean import show
from simforge.quant.data.explore import every_kth
from simforge.quant.data.explore_model import iso
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.series.load import Series, load_series
from simforge.quant.series.numerics import EPS
from simforge.quant.series.schemas import SeriesColumn

FloatArray = npt.NDArray[np.float64]
IntArray = npt.NDArray[np.int64]
PpySource = Literal["given", "dates"]
PLOT_CAP = 2000
MIN_PERIODS = 30
# No real price moves a trillion-fold in one period. Beyond it the variance, kurtosis and compounded
# equity of the returns overflow one after another, so the prices are refused as they are read.
MAX_PRICE_RATIO = 1e12
CUTS = 5  # truncation cut points per run (plan D8)
MICROS_PER_DAY = 86_400_000_000
# Work units: n x (largest window + 1) x (1 + CUTS) (plan D9). Every accepted request fits: the
# data layer caps n at 50,000 and the schemas cap windows at 1000; the limit is that worst case,
# measured at about 1.5 s with the upload on the cloud CPU (SCIENTIFIC_VALIDATION).
WORK_LIMIT = 50_000 * 1001 * (1 + CUTS)

MODEL_INFO = ModelInfo(
    id="quant.backtest.run",
    version="1.0.0",
    name="Backtest of one strategy",
    description="Replays one trading rule on one price series in time order, with a one-bar "
    "delay and proportional costs, and reports point metrics beside buy-and-hold over the "
    "same span.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="order",
        statement="The rows are equally spaced in time, in date order (or the file's order "
        "without a date column). Missing values, rows without a date and repeated dates are "
        "refused, never bridged. The prices are taken as tradable closes; if the column is not "
        "adjusted for dividends and splits, those show up as price moves.",
    ),
    Assumption(
        id="delay",
        statement="A signal uses prices up to and including the close of day t and is traded "
        "at the close of day t + 1, so it first earns the return from t + 1 to t + 2. Trading "
        "at the close you have just seen would be slightly optimistic.",
    ),
    Assumption(
        id="costs",
        statement="Each unit traded costs the stated basis points of equity, paid at the trade "
        "(commission plus half the bid-ask spread). There is no market impact, no slippage "
        "beyond that, no borrowing fee for shorts and no interest on cash; the risk-free rate "
        "is 0.",
    ),
    Assumption(
        id="sharpe",
        statement="Metrics are point estimates from one path. Annualising the Sharpe ratio and "
        "the volatility by sqrt(q) assumes the period returns are uncorrelated (Lo 2002).",
    ),
]

METHOD_NOTE = (
    "Signals use window statistics computed one window at a time on the prices scaled by an "
    "exact power of two, so a signal never depends on later prices (checked per run by "
    "recomputing on truncated series). Equity compounds (1 - c·τ)(1 + w·r) each period. "
    "Tested against hand-worked fractions, brute-force definitions and a deliberately leaky "
    "strategy that the truncation check catches."
)


@dataclass(frozen=True, slots=True)
class BacktestComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: BacktestSettings
    resolved: BacktestResolved
    strategy: BacktestMetrics
    benchmark: BacktestMetrics
    ruined: Ruin | None
    plot: BacktestPlot
    notes: list[str]
    checks: list[ValidationCheck]
    elapsed_ms: float


def to_engine(spec: StrategySpec) -> eng.Strategy:
    if isinstance(spec, BuyAndHoldSpec):
        return eng.BuyAndHold()
    if isinstance(spec, MaCrossoverSpec):
        return eng.MaCrossover(spec.fast, spec.slow)
    if isinstance(spec, MomentumSpec):
        return eng.Momentum(spec.lookback)
    return eng.MeanReversion(spec.window, spec.entry)


def largest_window(spec: StrategySpec) -> int:
    if isinstance(spec, BuyAndHoldSpec):
        return 1
    if isinstance(spec, MaCrossoverSpec):
        return spec.slow
    if isinstance(spec, MomentumSpec):
        return spec.lookback
    return spec.window


def suggest_periods_per_year(dates: IntArray) -> int:
    """From the median spacing: half a day to a day and a half gives 252 if at least 95 % of
    the dates are Monday-Friday (a trading calendar), else 365; otherwise round(365.25 / median
    days), so hourly data give about 8,766. Fewer than two dates have no spacing: 1, a
    placeholder, because such a series is refused later for being too short."""
    if len(dates) < 2:
        return 1
    gaps = np.diff(dates)
    median_days = float(np.median(gaps)) / MICROS_PER_DAY
    if 0.5 <= median_days <= 1.5:
        weekday = (dates // MICROS_PER_DAY + 3) % 7  # 1970-01-01 was a Thursday: Monday = 0
        return 252 if np.mean(weekday < 5) >= 0.95 else 365
    if median_days <= 0.0:
        return 1  # unreachable: load_series refuses repeated dates
    return max(1, min(100_000, round(365.25 / median_days)))


def _metrics(m: eng.Metrics) -> BacktestMetrics:
    def finite(x: float | None) -> float | None:
        return x if x is not None and math.isfinite(x) else None

    return BacktestMetrics(
        periods=m.periods,
        total_return=m.total_return,
        annual_return=finite(m.annual_return),
        volatility=m.volatility,
        sharpe=finite(m.sharpe),
        max_drawdown=m.max_drawdown,
        turnover=m.turnover,
        exposure=m.exposure,
        hit_rate=m.hit_rate,
        trades=m.trades,
        break_even_bps=None if m.break_even is None else m.break_even * 1e4,
        break_even_status=m.break_even_status,
    )


def cut_points(f: int, n: int) -> list[int]:
    """CUTS positions spread evenly over f + 1 .. n - 2 (repeats removed)."""
    lo, hi = f + 1, n - 2
    return sorted({lo + i * (hi - lo) // (CUTS - 1) for i in range(CUTS)})


def _checks(
    prices: FloatArray,
    strategy: eng.Strategy,
    request: BacktestRequest,
    bt: eng.Backtest,
    bench: eng.Backtest,
    cost: float,
    f: int,
) -> list[ValidationCheck]:
    def sig(p: FloatArray) -> eng.SignalArray:
        return eng.signals(p, strategy, request.direction)

    cuts = cut_points(f, len(prices))
    full = sig(prices)
    wrong = sum(int(not np.array_equal(sig(prices[: c + 1]), full[: c + 1])) for c in cuts)
    keep = len(bt.net) - (1 if bt.ruined_at is not None else 0)
    g, tau, r = bt.gross[:keep], bt.turnover[:keep], bt.net[:keep]
    gap = np.abs((1.0 + r) - (1.0 - cost * tau) * (1.0 + g)) / (4.0 * EPS * (1.0 + np.abs(g)))
    worst = float(np.max(gap)) if keep else 0.0
    m = len(bench.net)
    exact = (1.0 - cost) * (prices[-1] / prices[f + 1])  # finite: the equity was checked
    rel = abs(float(bench.equity[-1]) - exact) / exact
    k = 4 * m + 3
    gamma = k * EPS / (1.0 - k * EPS)
    return [
        ValidationCheck(
            id="no_look_ahead",
            label="Signals on the series cut after a close equal the full run's up to that close",
            value=float(wrong),
            threshold=0.0,
            passed=wrong == 0,
            kind="exact_identity",
            note=f"Recomputed on the prices up to {len(cuts)} closes spread over the span "
            f"({', '.join(str(c) for c in cuts)}) and compared exactly. Counted: cuts that differ.",
        ),
        ValidationCheck(
            id="cost_identity",
            label="Each period: 1 + R = (1 - c·τ)(1 + g)",
            value=worst,
            threshold=1.0,
            passed=worst <= 1.0,
            kind="numerical_diagnostic",
            note="A consistency check of the bookkeeping (the engine's own formula, recomputed). "
            "Value: the worst gap in units of 4·eps·(1 + |g|), a bound on rounding.",
        ),
        ValidationCheck(
            id="benchmark_closed_form",
            label="Buy-and-hold equity equals (1 - c)·P_end / P_start",
            value=rel,
            threshold=gamma,
            passed=rel <= gamma,
            kind="numerical_diagnostic",
            note="Relative error against the closed form; threshold gamma(4m + 3) = (4m + 3)eps / "
            "(1 - (4m + 3)eps) for m compounded periods.",
        ),
    ]


def _plot(
    prices: FloatArray,
    rows: IntArray,
    dates: IntArray | None,
    bt: eng.Backtest,
    bench: eng.Backtest,
) -> BacktestPlot:
    n = len(prices)
    first = bt.start - 1  # equity index 0 is the close of period f + 1
    span = np.arange(first, n)
    equity = np.zeros(len(span))
    equity[: len(bt.equity)] = bt.equity
    peak = np.maximum.accumulate(equity)
    with np.errstate(divide="ignore", invalid="ignore"):
        drawdown = np.where(peak > 0.0, 1.0 - equity / peak, 0.0)
    shown, k = every_kth(np.ones(len(span), dtype=bool), PLOT_CAP)
    changes = np.flatnonzero(np.diff(bt.positions[first:]) != 0) + 1
    pick = sorted(set(shown.tolist()) | set(changes.tolist()))
    thinned = len(pick) > PLOT_CAP
    if thinned:
        pick = shown.tolist()
    idx = [first + i for i in pick]
    held = bt.positions.copy()
    if bt.ruined_at is not None:
        held[bt.ruined_at :] = 0  # nothing is held after ruin
    return BacktestPlot(
        thinned=thinned,
        k=k,
        cap=PLOT_CAP,
        positions=idx,
        source_rows=[int(rows[i]) for i in idx],
        dates=None if dates is None else [iso(int(dates[i])) for i in idx],
        price=[float(prices[i]) for i in idx],
        equity=[float(equity[i]) for i in pick],
        benchmark=[float(bench.equity[i]) for i in pick],
        drawdown=[float(drawdown[i]) for i in pick],
        position=[int(held[i]) for i in idx],
    )


def _end(t: int, rows: IntArray, dates: IntArray | None) -> SpanEnd:
    return SpanEnd(
        period=t, source_row=int(rows[t]), date=None if dates is None else iso(int(dates[t]))
    )


@dataclass(frozen=True, slots=True)
class LoadedPrices:
    identity: DatasetIdentity
    n_rows: int
    series: Series
    prices: FloatArray


def load_prices(
    request: BacktestRequest | WalkForwardRequest | OverfitRequest,
) -> LoadedPrices:
    """5.5's loader (gaps refused), then every price must be above 0."""
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    series = load_series(table, request.column, request.time_column)
    prices = series.values
    bad = np.flatnonzero(~(prices > 0.0))
    if len(bad):
        raise DatasetError(
            f"A backtest needs prices above 0, but {len(bad)} value(s) of "
            f"{show(request.column)!r} are 0 or below (first: data row "
            f"{int(series.source_rows[bad[0]])}). Returns are not prices: use a price or index "
            "level column."
        )
    with np.errstate(over="ignore", under="ignore"):
        ratio = prices[1:] / prices[:-1]
    wild = np.flatnonzero(~((ratio >= 1.0 / MAX_PRICE_RATIO) & (ratio <= MAX_PRICE_RATIO)))
    if len(wild):
        raise DatasetError(
            f"The prices of {show(request.column)!r} move by factors too large to represent in "
            f"the statistics: between data rows {int(series.source_rows[wild[0]])} and "
            f"{int(series.source_rows[wild[0] + 1])} the price changes more than "
            f"{MAX_PRICE_RATIO:g}-fold in one period. Check the column for errors."
        )
    return LoadedPrices(identity, len(table.rows), series, prices)


def periods_per_year(given: int | None, dates: IntArray | None) -> tuple[int, PpySource]:
    if given is not None:
        return given, "given"
    if dates is not None:
        return suggest_periods_per_year(dates), "dates"
    raise DatasetError(
        "Without a date column the number of periods per year cannot be suggested: give "
        "periods_per_year (252 for trading days, 52 for weeks, 12 for months)."
    )


def overflow_error(name: str) -> DatasetError:
    return DatasetError(
        f"The prices of {name!r} move by factors too large to represent: the compounded equity "
        "leaves the range of a double (about 1e-308 to 1e308). Check the column for errors."
    )


def check_equity(bt: eng.Backtest, name: str) -> None:
    """Refuse a path whose equity overflows, or underflows: without a ruin every factor is above
    0, so equity below the normal range is a rounding artefact, not a total loss."""
    if not np.all(np.isfinite(bt.equity)) or (
        bt.ruined_at is None and float(np.min(bt.equity)) < np.finfo(np.float64).tiny
    ):
        raise overflow_error(name)


def run(request: BacktestRequest) -> BacktestComputation:
    start = time.perf_counter()
    loaded = load_prices(request)
    identity, series, prices = loaded.identity, loaded.series, loaded.prices
    name = show(request.column)
    strategy = to_engine(request.strategy)
    f = eng.first_signal(strategy)
    n = len(prices)
    m = n - f - 2
    if m < MIN_PERIODS:
        raise DatasetError(
            f"Only {max(m, 0)} period(s) can be evaluated ({n} prices, the first signal at "
            f"position {f}, then one period of delay): at least {MIN_PERIODS} are needed. Use a "
            "longer series or shorter windows."
        )
    q, source = periods_per_year(request.periods_per_year, series.dates)
    try:
        WorkBudget(WORK_LIMIT).charge(n * (largest_window(request.strategy) + 1) * (1 + CUTS))
    except WorkBudgetExceededError as err:  # unreachable within the schema and data limits
        raise DatasetError(
            f"This backtest needs about {err.total:,} work units, above the limit of "
            f"{err.limit:,}: use a shorter series or smaller windows."
        ) from err

    cost = request.cost_bps / 1e4
    bt = eng.run(prices, strategy, request.direction, cost)
    bench = eng.benchmark(prices, f, cost)
    check_equity(bt, name)
    check_equity(bench, name)
    notes: list[str] = []
    ruined: Ruin | None = None
    if bt.ruined_at is not None:
        t = bt.ruined_at
        ruined = Ruin(
            period=t,
            source_row=int(series.source_rows[t]),
            date=None if series.dates is None else iso(int(series.dates[t])),
        )
        notes.append(
            "The strategy was ruined: a short position lost everything when the price at least "
            f"doubled in one period (position {t}). Equity is 0 from there; metrics stop there."
        )
    if isinstance(request.strategy, BuyAndHoldSpec):
        notes.append("Buy-and-hold is also the benchmark, so both columns agree.")
    elif request.direction == "long_only":
        notes.append("Long only: a short signal means no position.")
    if request.time_column is None:
        notes.append("No date column: the file's row order is taken as the time order.")
    sm, bm = eng.metrics(bt, q), eng.metrics(bench, q)
    plot = _plot(prices, series.source_rows, series.dates, bt, bench)
    if plot.thinned:
        notes.append(
            f"The chart shows only every k-th close (k = {plot.k}): the position changes too "
            f"often to show every change within {PLOT_CAP:,} points. The metrics use every "
            "period."
        )
    if sm.sharpe is None:
        notes.append(
            "Every period return is the same (to rounding), so the Sharpe ratio is not defined."
        )

    return BacktestComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=loaded.n_rows,
        column=SeriesColumn(index=series.position, name=request.column),
        time_column=None
        if series.time_position is None or request.time_column is None
        else SeriesColumn(index=series.time_position, name=request.time_column),
        settings=BacktestSettings(
            strategy=request.strategy,
            direction=request.direction,
            cost_bps=request.cost_bps,
            periods_per_year=request.periods_per_year,
        ),
        resolved=BacktestResolved(
            n=n,
            first_signal=f,
            periods=m,
            periods_per_year=q,
            periods_per_year_source=source,
            start=_end(f + 1, series.source_rows, series.dates),
            end=_end(n - 1, series.source_rows, series.dates),
        ),
        strategy=_metrics(sm),
        benchmark=_metrics(bm),
        ruined=ruined,
        plot=plot,
        notes=notes,
        checks=_checks(prices, strategy, request, bt, bench, cost, f),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
