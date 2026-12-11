"""Out-of-sample validation as a model, ``quant.backtest.walk_forward`` (roadmap 6.2).

One rule, a grid of its settings, and a split (holdout or walk-forward): each fold chooses the
settings with the best in-sample Sharpe ratio on its train periods and is judged on the test
periods after them; the test windows join into one out-of-sample path, reported beside
buy-and-hold over the same periods, with standard errors and bootstrap intervals for its
Sharpe ratio. Plan: docs/plans/ROADMAP_6_2_PLAN.md.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.backtest import engine as eng
from simforge.quant.backtest import uncertainty as unc
from simforge.quant.backtest import walk_forward as wf
from simforge.quant.backtest.model import (
    _end,
    _metrics,
    _plot,
    load_prices,
    overflow_error,
    periods_per_year,
    to_engine,
)
from simforge.quant.backtest.schemas import (
    BacktestMetrics,
    BacktestPlot,
    BootstrapIntervals,
    FoldRow,
    GridSpec,
    HoldoutSplit,
    MaCrossoverGrid,
    MaCrossoverSpec,
    MeanReversionSpec,
    MomentumGrid,
    MomentumSpec,
    Ruin,
    SharpeUncertainty,
    StrategySpec,
    WalkForwardRequest,
    WalkForwardResolved,
    WalkForwardSettings,
)
from simforge.quant.data.clean import show
from simforge.quant.data.explore_model import iso
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.series.schemas import SeriesColumn

CHECKED_FOLDS = 3  # selection_no_future reruns (first, middle, last fold)
# Work limits, each timed at about a second or less for its worst accepted case on the cloud
# CPU (SCIENTIFIC_VALIDATION), so a request stays under 4 s:
# signals: n x sum over distinct windows of (window + 1) x (1 + checked folds);
SIGNAL_LIMIT = 300_300_000  # 6.1's limit (its worst case: 1.5 s)
# selection: configurations x (n + sum of train lengths) values (the leak check's reruns, at
# most 3 x configurations x n more, are not charged: the timed worst cases include them);
SELECTION_LIMIT = 200_000_000
# bootstrap: replications x out-of-sample periods values.
BOOTSTRAP_LIMIT = 10_000_000

MODEL_INFO = ModelInfo(
    id="quant.backtest.walk_forward",
    version="1.0.0",
    name="Out-of-sample backtest",
    description="Chooses a rule's settings on train periods only and judges them on the "
    "periods after, joining the test windows into one out-of-sample path with intervals for "
    "its Sharpe ratio.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="as_6_1",
        statement="Everything in the single backtest holds: time order, gaps refused, a "
        "one-bar delay, proportional costs, no borrowing fees, risk-free rate 0.",
    ),
    Assumption(
        id="selection",
        statement="In each fold the settings with the best in-sample Sharpe ratio (train "
        "periods only, net of costs) are chosen; ties go to the first in the grid's order. The "
        "out-of-sample path starts flat and pays to enter; a change of settings at a fold "
        "boundary is charged like any trade.",
    ),
    Assumption(
        id="intervals",
        statement="Lo's and Mertens' standard errors are asymptotic and assume independent "
        "returns (Mertens also allows skew and fat tails); with autocorrelated returns they "
        "are too narrow. The stationary bootstrap keeps short-range dependence inside blocks; "
        "its percentile intervals are approximate. The drawdown interval is illustrative only: "
        "there is no coverage evidence for it.",
    ),
    Assumption(
        id="one_path",
        statement="Out-of-sample does not mean future: the same history was used to design "
        "the grid, and a grid with many settings has many chances to look good in-sample.",
    ),
]

METHOD_NOTE = (
    "Every configuration's positions are computed once on the whole series by the causal 6.1 "
    "engine (window statistics shared between configurations); each fold ranks them on its "
    "train periods only. Per run, cutting the series at a fold's train end must leave that "
    "fold's choice and in-sample Sharpe ratios exactly unchanged. The bootstrap draws "
    "block starts, then new-block flags, from one seeded PCG64 stream."
)


@dataclass(frozen=True, slots=True)
class WalkForwardComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: WalkForwardSettings
    resolved: WalkForwardResolved
    configurations: list[StrategySpec]
    folds: list[FoldRow]
    out_of_sample: BacktestMetrics
    benchmark: BacktestMetrics
    uncertainty: SharpeUncertainty
    ruined: Ruin | None
    plot: BacktestPlot
    notes: list[str]
    checks: list[ValidationCheck]
    elapsed_ms: float


def configurations(grid: GridSpec) -> list[StrategySpec]:
    """The grid in the lexicographic order of its parameter tuples (values arrive sorted)."""
    if isinstance(grid, MaCrossoverGrid):
        return [
            MaCrossoverSpec(kind="ma_crossover", fast=f, slow=s)
            for f in grid.fast
            for s in grid.slow
            if f < s
        ]
    if isinstance(grid, MomentumGrid):
        return [MomentumSpec(kind="momentum", lookback=k) for k in grid.lookback]
    return [
        MeanReversionSpec(kind="mean_reversion", window=w, entry=e)
        for w in grid.window
        for e in grid.entry
    ]


def distinct_windows(grid: GridSpec) -> list[int]:
    if isinstance(grid, MaCrossoverGrid):
        return sorted(set(grid.fast) | set(grid.slow))
    if isinstance(grid, MomentumGrid):
        return list(grid.lookback)
    return list(grid.window)


def checked_folds(count: int) -> list[int]:
    return sorted({0, count // 2, count - 1})


def _charge(limit: int, units: int, what: str, advice: str) -> None:
    try:
        WorkBudget(limit).charge(units)
    except WorkBudgetExceededError as err:
        raise DatasetError(
            f"This run needs about {err.total:,} work units for {what}, above the limit of "
            f"{err.limit:,}: {advice}."
        ) from err


def _annual(x: float | None, q: int) -> float | None:
    return None if x is None or not math.isfinite(x) else x * math.sqrt(q)


def _uncertainty(
    r: eng.FloatArray, q: int, reps: int, block: int, seed: int, ruined: bool
) -> SharpeUncertainty:
    """No standard errors or intervals after a ruin: the metrics stop there, and a path that
    lost everything has no sampling distribution worth stating."""
    root = math.sqrt(q)
    mo = None if ruined else unc.moments(r)
    boot = (
        unc.BootstrapResult(reps, float(block), 0, None, None, None)
        if ruined
        else unc.bootstrap(r, float(block), reps, seed)
    )

    def scaled(iv: tuple[float, float] | None, k: float) -> tuple[float, float] | None:
        return None if iv is None else (iv[0] * k, iv[1] * k)

    intervals = BootstrapIntervals(
        reps=reps,
        block=block,
        constant=boot.constant,
        sharpe=scaled(boot.sharpe, root),
        mean_return=scaled(boot.mean, float(q)),
        max_drawdown=boot.max_drawdown,
    )
    if mo is None:
        return SharpeUncertainty(
            sharpe=None,
            mean_return=None,
            skew=None,
            kurtosis=None,
            lo_se=None,
            lo_interval=None,
            mertens_se=None,
            mertens_interval=None,
            bootstrap=intervals,
        )
    sr = mo.sharpe * root
    lo = unc.lo_se(mo.sharpe, mo.n) * root
    me = unc.mertens_se(mo.sharpe, mo.skew, mo.kurt, mo.n) * root
    return SharpeUncertainty(
        sharpe=sr,
        mean_return=mo.mean * q,
        skew=mo.skew,
        kurtosis=mo.kurt,
        lo_se=lo,
        lo_interval=unc.normal_interval(sr, lo),
        mertens_se=me,
        mertens_interval=unc.normal_interval(sr, me),
        bootstrap=intervals,
    )


def _checks(
    prices: eng.FloatArray,
    configs: list[eng.Strategy],
    request: WalkForwardRequest,
    res: wf.WalkForwardResult,
    cost: float,
    start: int,
    block: int,
) -> list[ValidationCheck]:
    which = checked_folds(len(res.folds))
    clean = wf.selection_no_future(
        prices, configs, request.direction, cost, res.folds, start, which, res.selection
    )
    wrong = 0
    for c, f in zip(res.selection.chosen, res.folds, strict=True):
        a, b = f.test_start - 1, f.test_end - 1
        wrong += int(not np.array_equal(res.positions[a:b], res.grid[c, a:b]))
    return [
        ValidationCheck(
            id="selection_no_future",
            label="Removing every price after a train window changes nothing chosen in it",
            value=0.0 if clean else 1.0,
            threshold=0.0,
            passed=clean,
            kind="exact_identity",
            note=f"Checked at fold(s) {', '.join(str(i + 1) for i in which)}: the series cut "
            "at the train end, every setting's signals recomputed, that fold's choice and "
            "in-sample Sharpe ratios compared exactly.",
        ),
        ValidationCheck(
            id="oos_positions_match",
            label="Each test window holds exactly the chosen settings' positions",
            value=float(wrong),
            threshold=0.0,
            passed=wrong == 0,
            kind="exact_identity",
            note="Counted: test windows whose joined positions differ from the chosen "
            "configuration's own. This checks how the windows are joined, not the choice.",
        ),
        ValidationCheck(
            id="bootstrap_seeded",
            label="The bootstrap is seeded",
            value=float(request.seed),
            threshold=None,
            passed=None,
            kind="informational",
            note=f"B = {request.bootstrap_reps} resamples, mean block length {block}, seed "
            f"{request.seed}: the same seed gives the same intervals on the same NumPy.",
        ),
    ]


def run(request: WalkForwardRequest) -> WalkForwardComputation:
    t0 = time.perf_counter()
    loaded = load_prices(request)
    series, prices = loaded.series, loaded.prices
    n = len(prices)
    specs = configurations(request.grid)
    configs = [to_engine(s) for s in specs]
    start = wf.span_start(configs)
    q, q_source = periods_per_year(request.periods_per_year, series.dates)
    split = request.split
    try:
        if isinstance(split, HoldoutSplit):
            folds = wf.holdout(start, n, split.train_share)
        else:
            folds = wf.walk_forward(start, n, split.train, split.test, split.anchored)
    except ValueError as err:
        raise DatasetError(
            f"{n} prices, of which {max(n - start, 0)} periods are open to every setting in "
            f"the grid (the longest window needs the first {start - 2} prices): {err}."
        ) from err
    _charge(
        SIGNAL_LIMIT,
        n * sum(w + 1 for w in distinct_windows(request.grid)) * (1 + CHECKED_FOLDS),
        "the signals",
        "use a shorter series, fewer or shorter windows",
    )
    train_total = sum(f.train_end - f.train_start for f in folds)
    _charge(
        SELECTION_LIMIT,
        len(configs) * (n + train_total),
        "ranking the settings",
        "use fewer settings, fewer folds or a rolling split",
    )
    m = n - folds[0].test_start
    cap = max(1, m // 4)
    if request.block is not None and request.block > cap:
        raise DatasetError(
            f"The mean block length {request.block} is above a quarter of the {m} "
            f"out-of-sample periods ({cap})."
        )
    block = request.block if request.block is not None else min(unc.default_block(m), cap)
    _charge(
        BOOTSTRAP_LIMIT,
        request.bootstrap_reps * m,
        "the bootstrap",
        "lower the bootstrap replications",
    )

    cost = request.cost_bps / 1e4
    res = wf.run(prices, configs, request.direction, cost, folds, start)
    if not (np.all(np.isfinite(res.oos.equity)) and np.all(np.isfinite(res.benchmark.equity))):
        raise overflow_error(show(request.column))
    om, bm = eng.metrics(res.oos, q), eng.metrics(res.benchmark, q)
    rows = [
        FoldRow(
            index=i,
            train_start=f.train_start,
            train_end=f.train_end,
            test_start=f.test_start,
            test_end=f.test_end,
            chosen=c,
            train_sharpe=_annual(float(res.selection.train_sharpe[c, i]), q),
            test_sharpe=_annual(res.fold_oos_sharpe[i], q),
        )
        for i, (c, f) in enumerate(zip(res.selection.chosen, folds, strict=True))
    ]
    notes = _notes(request, res, rows, specs, block, m, om)
    ruined: Ruin | None = None
    if res.oos.ruined_at is not None:
        t = res.oos.ruined_at
        ruined = Ruin(
            period=t,
            source_row=int(series.source_rows[t]),
            date=None if series.dates is None else iso(int(series.dates[t])),
        )
        notes.append(
            "The out-of-sample path was ruined: a short position lost everything when the "
            f"price at least doubled in one period (position {t}). Metrics stop there, and no "
            "standard error or interval is given."
        )
    ruined_flag = res.oos.ruined_at is not None
    sharpe_unc = _uncertainty(
        res.oos.net, q, request.bootstrap_reps, block, request.seed, ruined_flag
    )
    boot = sharpe_unc.bootstrap
    if boot.sharpe is None and boot.constant:
        notes.append(
            f"{boot.constant} of {boot.reps} bootstrap resamples had constant returns (more "
            "than 1 %), so no bootstrap interval is given: the path is flat most of the time."
        )
    f0 = folds[0].test_start - 2
    return WalkForwardComputation(
        dataset=loaded.identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=loaded.n_rows,
        column=SeriesColumn(index=series.position, name=request.column),
        time_column=None
        if series.time_position is None or request.time_column is None
        else SeriesColumn(index=series.time_position, name=request.time_column),
        settings=WalkForwardSettings(
            grid=request.grid,
            split=request.split,
            direction=request.direction,
            cost_bps=request.cost_bps,
            periods_per_year=request.periods_per_year,
            bootstrap_reps=request.bootstrap_reps,
            block=request.block,
            seed=request.seed,
        ),
        resolved=WalkForwardResolved(
            n=n,
            configurations=len(specs),
            span_start=start,
            folds=len(folds),
            periods=len(res.oos.net),
            periods_per_year=q,
            periods_per_year_source=q_source,
            block=block,
            block_source="rule" if request.block is None else "given",
            start=_end(f0 + 1, series.source_rows, series.dates),
            end=_end(n - 1, series.source_rows, series.dates),
        ),
        configurations=specs,
        folds=rows,
        out_of_sample=_metrics(om),
        benchmark=_metrics(bm),
        uncertainty=sharpe_unc,
        ruined=ruined,
        plot=_plot(prices, series.source_rows, series.dates, res.oos, res.benchmark),
        notes=notes,
        checks=_checks(prices, configs, request, res, cost, start, block),
        elapsed_ms=(time.perf_counter() - t0) * 1e3,
    )


def _notes(
    request: WalkForwardRequest,
    res: wf.WalkForwardResult,
    rows: list[FoldRow],
    specs: list[StrategySpec],
    block: int,
    m: int,
    om: eng.Metrics,
) -> list[str]:
    notes: list[str] = []
    distinct = len(set(res.selection.chosen))
    notes.append(
        f"{len(specs)} setting(s) tried in each of {len(rows)} fold(s); {distinct} different "
        "setting(s) chosen. In-sample Sharpe ratios are the winners' own scores, so they are "
        "biased upwards; compare them with the out-of-sample column."
    )
    undefined = int(np.count_nonzero(np.all(np.isnan(res.selection.train_sharpe), axis=0)))
    if undefined:
        notes.append(
            f"In {undefined} fold(s) no setting had a defined in-sample Sharpe ratio (flat or "
            "ruined in every train period); the first setting was used."
        )
    if request.block is None and block < unc.default_block(m):
        notes.append(
            f"The rule-of-thumb block length was cut to a quarter of the periods ({block})."
        )
    if request.direction == "long_only":
        notes.append("Long only: a short signal means no position.")
    if request.time_column is None:
        notes.append("No date column: the file's row order is taken as the time order.")
    if res.oos.ruined_at is None and om.sharpe is None:
        notes.append(
            "Every out-of-sample return is the same (to rounding), so no Sharpe ratio or "
            "interval is defined."
        )
    return notes
