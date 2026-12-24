"""The overfitting dashboard as a model, ``quant.backtest.overfit`` (roadmap 6.3-6.4).

One rule, a grid of its settings, one holdout split: every setting's in-sample Sharpe ratio
(train periods) beside its out-of-sample Sharpe ratio (test periods), N tried, how the
in-sample best decays out of sample, the best Sharpe ratio N useless settings would show, a
permutation null of the best in-sample Sharpe ratio that reruns the whole search on shuffled
returns, and the probabilistic and deflated Sharpe ratios of the best.
Plan: docs/plans/ROADMAP_6_3_PLAN.md.
"""

from __future__ import annotations

import math
import time
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.backtest import engine as eng
from simforge.quant.backtest import overfit as of
from simforge.quant.backtest import uncertainty as unc
from simforge.quant.backtest import walk_forward as wf
from simforge.quant.backtest.model import (
    _end,
    load_prices,
    periods_per_year,
    to_engine,
)
from simforge.quant.backtest.schemas import (
    BestSetting,
    DeflatedSharpe,
    Degradation,
    NoiseGuide,
    OverfitRequest,
    OverfitResolved,
    OverfitSettings,
    PermutationNull,
    SettingRow,
    StrategySpec,
)
from simforge.quant.backtest.walk_forward_model import (
    SIGNAL_LIMIT,
    _annual,
    _charge,
    configurations,
    distinct_windows,
)
from simforge.quant.data.clean import show
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.series.schemas import SeriesColumn

CHECKED_SHUFFLES = 10  # null_in_sample_only reruns this many shuffles on the cut series
# The null reruns the search B (+ checked) times on the in-sample prices (T of them). Cost per
# shuffle, in units of about a nanosecond on the cloud CPU (fitted 2026-12-11 from timed runs):
# each distinct window w costs T x (WINDOW_WEIGHT x (w + 1) + WINDOW_FIXED) for its window
# statistics (mean reversion needs a mean, an SD and a max per window, with a large fixed part
# per period; MA crossover a mean, plus a max for the slow window; momentum none), and each
# setting SETTING_PER_PERIOD x T + SETTING_OVERHEAD for its signals, returns and Sharpe ratio.
# The limit is set from timed worst cases (test_backtest_limits.py) so that an accepted request
# stays under 4 s.
WINDOW_WEIGHT = {"ma_crossover": 2, "momentum": 0, "mean_reversion": 5}
WINDOW_FIXED = {"ma_crossover": 20, "momentum": 0, "mean_reversion": 110}
SETTING_PER_PERIOD = 35
SETTING_OVERHEAD = 50_000
NULL_LIMIT = 3_000_000_000


def null_units(kind: str, settings: int, train_end: int, windows: list[int], shuffles: int) -> int:
    per_period = sum(WINDOW_WEIGHT[kind] * (w + 1) + WINDOW_FIXED[kind] for w in windows)
    per_shuffle = train_end * per_period + settings * (
        SETTING_PER_PERIOD * train_end + SETTING_OVERHEAD
    )
    return shuffles * per_shuffle


MODEL_INFO = ModelInfo(
    id="quant.backtest.overfit",
    version="1.0.0",
    name="Overfitting dashboard",
    description="Runs every setting of a rule on in-sample and out-of-sample periods, shows "
    "how the in-sample best decays, and asks how good the best would look on noise: a "
    "permutation null and the deflated Sharpe ratio.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="as_6_1",
        statement="Everything in the single backtest holds: time order, gaps refused, a "
        "one-bar delay, proportional costs, no borrowing fees, risk-free rate 0.",
    ),
    Assumption(
        id="conventions",
        statement="In-sample Sharpe ratios are the Out of sample page's training scores over the "
        "common span (a setting with the longest window enters in the span's first period "
        "and pays for it; "
        "the others are already positioned); out-of-sample ones start flat and pay to enter, "
        "as if that setting had been chosen. Ties for the best go to the first in the grid's "
        "order.",
    ),
    Assumption(
        id="null",
        statement="The shuffle keeps the in-sample returns and destroys their order (trends, "
        "mean reversion and volatility clustering alike). Its p-value is valid when the "
        "returns are exchangeable; a small p says the search exploits the order of the "
        "returns, not that the strategy is profitable.",
    ),
    Assumption(
        id="deflated",
        statement="PSR and DSR are asymptotic and assume independent returns. DSR deflates by "
        "the best Sharpe ratio expected from N independent useless trials; a grid's settings "
        "are correlated, so it is conservative. Neither is a p-value or the probability of "
        "profit.",
    ),
]

METHOD_NOTE = (
    "Every setting's positions are computed once on the whole series by the causal 6.1 "
    "engine; in-sample Sharpe ratios use the train periods only. The null rebuilds the prices "
    "up to the train end from their returns in B random orders (one seeded PCG64 stream) and "
    "reruns the whole search on each. E[max of N normals] is a numerical quadrature."
)


@dataclass(frozen=True, slots=True)
class OverfitComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: OverfitSettings
    resolved: OverfitResolved
    configurations: list[StrategySpec]
    rows: list[SettingRow]
    best: BestSetting
    degradation: Degradation
    noise: NoiseGuide
    null: PermutationNull
    deflated: DeflatedSharpe
    notes: list[str]
    checks: list[ValidationCheck]
    elapsed_ms: float


def best_in_sample(
    prices: eng.FloatArray,
    configs: Sequence[eng.Strategy],
    direction: eng.Direction,
    cost: float,
    start: int,
) -> float | None:
    """The whole search on ``prices`` (which end at the train end): every setting's in-sample
    per-period Sharpe ratio over periods start..len - 1, and the largest; None if all are
    undefined."""
    t = len(prices)
    grid = wf.positions_grid(prices, configs, direction)
    sel = wf.select(prices, grid, cost, [wf.Fold(start, t, t, t)], start)
    col = sel.train_sharpe[:, 0]
    return None if bool(np.all(np.isnan(col))) else float(np.nanmax(col))


def out_of_sample_sharpe(
    prices: eng.FloatArray, w: eng.SignalArray, test_start: int, cost: float
) -> float | None:
    """One setting alone over the test periods, from flat at test_start - 2 (pays to enter):
    6.2's joined-path convention with a single choice."""
    alone = np.zeros(len(w), dtype=np.int8)
    alone[test_start - 1 : len(w) - 1] = w[test_start - 1 : len(w) - 1]
    return wf.sharpe_or_none(eng.period_returns(prices, alone, test_start, cost))


def _ranks(values: list[float | None]) -> list[int | None]:
    """1 + the number of defined values strictly above (ties share the better rank)."""
    defined = np.array([v for v in values if v is not None], dtype=np.float64)
    return [None if v is None else 1 + int(np.count_nonzero(defined > v)) for v in values]


def run(request: OverfitRequest) -> OverfitComputation:
    t0 = time.perf_counter()
    loaded = load_prices(request)
    series, prices = loaded.series, loaded.prices
    n = len(prices)
    specs = configurations(request.grid)
    configs = [to_engine(s) for s in specs]
    start = wf.span_start(configs)
    q, q_source = periods_per_year(request.periods_per_year, series.dates)
    try:
        fold = wf.holdout(start, n, request.train_share)[0]
    except ValueError as err:
        raise DatasetError(
            f"{n} prices, of which {max(n - start, 0)} periods are open to every setting in "
            f"the grid (the longest window needs the first {start - 2} prices): {err}."
        ) from err
    t_end = fold.train_end
    window_work = sum(w + 1 for w in distinct_windows(request.grid))
    _charge(
        SIGNAL_LIMIT,
        n * window_work * 2,
        "the signals",
        "use a shorter series, fewer or shorter windows",
    )
    # Ranking costs settings x 2n <= 400 x 2 x 50,000 = 40M values, under 6.2's 200M limit
    # for any accepted request, so it is not charged separately.
    shuffles = request.null_reps + min(request.null_reps, CHECKED_SHUFFLES)
    _charge(
        NULL_LIMIT,
        null_units(
            request.grid.kind, len(configs), t_end, distinct_windows(request.grid), shuffles
        ),
        "the shuffled reruns of the search",
        "lower the shuffles, use fewer settings or a shorter series",
    )

    cost = request.cost_bps / 1e4
    grid = wf.positions_grid(prices, configs, request.direction)
    sel = wf.select(prices, grid, cost, [fold], start)
    ins = sel.train_sharpe[:, 0]
    best = sel.chosen[0]
    in_s = [None if math.isnan(v) else float(v) for v in ins]
    out_s = [out_of_sample_sharpe(prices, grid[c], fold.test_start, cost) for c in range(len(grid))]
    rows = [
        SettingRow(
            index=c,
            in_sample_sharpe=_annual(a, q),
            out_of_sample_sharpe=_annual(b, q),
            in_sample_rank=ra,
            out_of_sample_rank=rb,
        )
        for c, (a, b, ra, rb) in enumerate(
            zip(in_s, out_s, _ranks(in_s), _ranks(out_s), strict=True)
        )
    ]
    all_undefined = all(v is None for v in in_s)
    b_in, b_out = in_s[best], out_s[best]
    best_row = BestSetting(
        index=best,
        in_sample_sharpe=_annual(b_in, q),
        out_of_sample_sharpe=_annual(b_out, q),
        difference=None if b_in is None or b_out is None else (b_out - b_in) * math.sqrt(q),
        out_of_sample_rank=None if all_undefined else rows[best].out_of_sample_rank,
        ranked=sum(v is not None for v in out_s),
    )
    pairs = [(a, b) for a, b in zip(in_s, out_s, strict=True) if a is not None and b is not None]
    rho = (
        None
        if all_undefined
        else of.spearman(
            np.array([a for a, _ in pairs], dtype=np.float64),
            np.array([b for _, b in pairs], dtype=np.float64),
        )
    )
    trials = len(configs)
    train_periods = t_end - start
    emax = of.expected_max_normal(trials)
    noise = NoiseGuide(
        trials=trials,
        expected_max=emax,
        expected_max_approx=of.expected_max_approx(trials),
        expected_best_sharpe=emax / math.sqrt(train_periods) * math.sqrt(q),
    )

    def search(p: eng.FloatArray) -> float | None:
        return best_in_sample(p, configs, request.direction, cost, start)

    try:
        null = of.permutation_null(prices, t_end, search, request.null_reps, request.seed)
    except of.RebuildOverflowError as err:
        raise DatasetError(
            f"The prices of {show(request.column)!r} move by factors too large to represent: "
            "rebuilding the prices from shuffled returns leaves the range of a double (about "
            "1e-308 to 1e308). Check the column for errors."
        ) from err
    null_out = PermutationNull(
        reps=request.null_reps,
        seed=request.seed,
        observed=None if all_undefined else _annual(null.observed, q),
        values=[float(v) * math.sqrt(q) for v in null.values],
        undefined=null.undefined,
        exceed=null.exceed,
        p_value=None if all_undefined else null.p_value,
    )
    deflated = _deflated(prices, grid[best], start, t_end, cost, ins, q, all_undefined)
    checks = _checks(prices, configs, request, cost, start, fold, sel, null)
    notes = _notes(request, trials, best_row, rho, null_out, deflated, noise, q)
    return OverfitComputation(
        dataset=loaded.identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=loaded.n_rows,
        column=SeriesColumn(index=series.position, name=request.column),
        time_column=None
        if series.time_position is None or request.time_column is None
        else SeriesColumn(index=series.time_position, name=request.time_column),
        settings=OverfitSettings(
            grid=request.grid,
            train_share=request.train_share,
            direction=request.direction,
            cost_bps=request.cost_bps,
            periods_per_year=request.periods_per_year,
            null_reps=request.null_reps,
            seed=request.seed,
        ),
        resolved=OverfitResolved(
            n=n,
            trials=trials,
            span_start=start,
            train_end=t_end,
            train_periods=train_periods,
            test_periods=n - t_end,
            periods_per_year=q,
            periods_per_year_source=q_source,
            start=_end(start - 1, series.source_rows, series.dates),
            split=_end(t_end - 1, series.source_rows, series.dates),
            end=_end(n - 1, series.source_rows, series.dates),
        ),
        configurations=specs,
        rows=rows,
        best=best_row,
        degradation=Degradation(rank_correlation=rho, pairs=len(pairs)),
        noise=noise,
        null=null_out,
        deflated=deflated,
        notes=notes,
        checks=checks,
        elapsed_ms=(time.perf_counter() - t0) * 1e3,
    )


def _deflated(
    prices: eng.FloatArray,
    w: eng.SignalArray,
    start: int,
    t_end: int,
    cost: float,
    ins: eng.FloatArray,
    q: int,
    all_undefined: bool,
) -> DeflatedSharpe:
    """PSR(0) and DSR of the best setting's in-sample returns (biased sample moments)."""
    r = eng.period_returns(prices, w, start, cost)[: t_end - start]
    trials = len(ins)
    variance = of.trial_variance(ins)
    mo = None if all_undefined or float(r.min()) <= -1.0 else unc.moments(r)
    if mo is None:
        d = of.dsr(0.0, 2, 0.0, 3.0, trials, variance)  # for E[max] and SR0 only
        return DeflatedSharpe(
            periods=len(r),
            sharpe=None,
            skew=None,
            kurtosis=None,
            psr=None,
            trials=trials,
            variance=variance,
            expected_max=d.expected_max,
            expected_max_approx=d.expected_max_approx,
            benchmark=d.benchmark,
            benchmark_annual=_annual(d.benchmark, q),
            dsr=None,
        )
    d = of.dsr(mo.sharpe, mo.n, mo.skew, mo.kurt, trials, variance)
    return DeflatedSharpe(
        periods=mo.n,
        sharpe=mo.sharpe,
        skew=mo.skew,
        kurtosis=mo.kurt,
        psr=of.psr(mo.sharpe, 0.0, mo.n, mo.skew, mo.kurt),
        trials=trials,
        variance=variance,
        expected_max=d.expected_max,
        expected_max_approx=d.expected_max_approx,
        benchmark=d.benchmark,
        benchmark_annual=_annual(d.benchmark, q),
        dsr=d.dsr,
    )


def _checks(
    prices: eng.FloatArray,
    configs: list[eng.Strategy],
    request: OverfitRequest,
    cost: float,
    start: int,
    fold: wf.Fold,
    sel: wf.Selection,
    null: of.NullResult,
) -> list[ValidationCheck]:
    clean = wf.selection_no_future(
        prices, configs, request.direction, cost, [fold], start, [0], sel
    )
    k = min(request.null_reps, CHECKED_SHUFFLES)
    cut = np.array(prices[: fold.train_end], dtype=np.float64)
    again = of.permutation_null(
        cut,
        fold.train_end,
        lambda p: best_in_sample(p, configs, request.direction, cost, start),
        k,
        request.seed,
    )
    same_null = again.observed == null.observed and np.array_equal(
        again.trace, null.trace[:k], equal_nan=True
    )
    return [
        ValidationCheck(
            id="selection_in_sample_only",
            label="Removing every price after the train window changes no in-sample result",
            value=0.0 if clean else 1.0,
            threshold=0.0,
            passed=clean,
            kind="exact_identity",
            note="The series cut at the train end, every setting's signals recomputed: the "
            "best setting and every in-sample Sharpe ratio compared exactly.",
        ),
        ValidationCheck(
            id="null_in_sample_only",
            label="The shuffles use only in-sample prices",
            value=0.0 if same_null else 1.0,
            threshold=0.0,
            passed=same_null,
            kind="exact_identity",
            note=f"The observed value and the first {k} shuffles rerun on the series cut at "
            "the train end with the same seed, compared exactly. The shuffles see only the "
            "in-sample prices by construction (the null cuts the series first); this guards "
            "that cut.",
        ),
        ValidationCheck(
            id="null_seeded",
            label="The shuffles are seeded",
            value=float(request.seed),
            threshold=None,
            passed=None,
            kind="informational",
            note=f"B = {request.null_reps} shuffles, seed {request.seed}: the same seed gives "
            "the same null on the same NumPy.",
        ),
    ]


def _fmt(x: float | None, digits: int = 2) -> str:
    return "undefined" if x is None else f"{x:.{digits}f}"


def _notes(
    request: OverfitRequest,
    trials: int,
    best: BestSetting,
    rho: float | None,
    null: PermutationNull,
    deflated: DeflatedSharpe,
    noise: NoiseGuide,
    q: int,
) -> list[str]:
    notes = [
        f"{trials} setting(s) tried. Annualised Sharpe ratios use {q} periods a year; PSR and "
        "DSR are computed per period.",
        f"The in-sample best scored {_fmt(best.in_sample_sharpe)} in-sample and "
        f"{_fmt(best.out_of_sample_sharpe)} out of sample. On noise, the best of {trials} "
        f"independent settings would score about {noise.expected_best_sharpe:.2f} on average "
        "(an upper guide: neighbouring settings are correlated).",
    ]
    if rho is not None:
        notes.append(
            f"Rank correlation of in- and out-of-sample Sharpe ratios: {rho:.2f} (observed, one "
            "series: one draw; a negative value is the classic sign of overfitting)."
        )
    if null.p_value is not None:
        notes.append(
            f"Shuffle p-value {null.p_value:.3f} ({null.exceed} of {null.reps} shuffles at or "
            "above the observed best). It accounts for every setting tried, because each "
            "shuffle reruns the whole search."
        )
    if null.undefined:
        notes.append(
            f"{null.undefined} shuffle(s) had no defined Sharpe ratio in any setting; they "
            "count as below the observed value."
        )
    if deflated.dsr is not None:
        notes.append(
            f"DSR {deflated.dsr:.3f}: how confidently the best's Sharpe ratio clears "
            f"{_fmt(deflated.benchmark_annual)} a year, the best expected from {trials} "
            "useless independent tries (0.95 is the usual bar; asymptotic, i.i.d. returns; not "
            "a p-value)."
        )
    if request.direction == "long_short":
        notes.append(
            "Long/short: a shuffle can ruin a short setting; a ruined setting has no Sharpe "
            "ratio in that shuffle."
        )
    return notes
