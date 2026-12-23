"""Out-of-sample validation: holdout and walk-forward choice of a rule's settings (plan 6.2).

A backtest that picks its settings on the same data it reports grades its own exam. Here the
settings are chosen on a *train* window only (best in-sample Sharpe ratio) and judged on the
*test* window that follows; the test windows join into one out-of-sample path.

Periods t are the 6.1 engine's: period t is (t-1, t], earned by position w_{t-1}. Folds are
half-open period ranges [start, end). Every configuration's positions are computed once on the
whole series by the causal 6.1 engine, so a window of them never uses a later price (checked
per run by ``selection_no_future``).
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.quant.backtest import engine
from simforge.quant.backtest.engine import Backtest, Direction, SignalArray, Strategy
from simforge.quant.series.numerics import EPS

FloatArray = npt.NDArray[np.float64]
GridArray = npt.NDArray[np.int8]

MIN_WINDOW = 20  # periods in a train or a full test window
MAX_FOLDS = 100


@dataclass(frozen=True, slots=True)
class Fold:
    train_start: int
    train_end: int
    test_start: int
    test_end: int


def span_start(configs: Sequence[Strategy]) -> int:
    """S = max first signal + 2: the common first period of every configuration."""
    return max(engine.first_signal(c) for c in configs) + 2


def holdout(start: int, n: int, ratio: float) -> list[Fold]:
    if not 0.5 <= ratio <= 0.9:
        raise ValueError(f"the train share must be 0.5 to 0.9, got {ratio}")
    m = n - start
    if m <= 0:
        raise ValueError(
            f"a holdout needs at least {MIN_WINDOW} train and {MIN_WINDOW} test periods, but the "
            "series ends before the longest window has its first signal: use a longer series or "
            "shorter windows"
        )
    k = math.floor(ratio * m)
    if k < MIN_WINDOW or m - k < MIN_WINDOW:
        raise ValueError(
            f"a holdout needs at least {MIN_WINDOW} train and {MIN_WINDOW} test periods; "
            f"{m} periods with share {ratio} give {k} and {m - k}"
        )
    return [Fold(start, start + k, start + k, n)]


def walk_forward(start: int, n: int, train: int, test: int, anchored: bool) -> list[Fold]:
    """Test windows of ``test`` periods stepping by ``test``; the last is cut at the series end
    (kept whatever its length). Rolling trains on the last ``train`` periods; anchored on
    everything since ``start``."""
    if train < MIN_WINDOW or test < MIN_WINDOW:
        raise ValueError(f"train and test windows need at least {MIN_WINDOW} periods")
    if start + train + test > n:
        raise ValueError(
            f"{n - start} periods leave no full test window after a {train}-period train window"
        )
    folds = []
    t = start + train
    while t < n:
        folds.append(Fold(start if anchored else t - train, t, t, min(t + test, n)))
        t += test
    if len(folds) > MAX_FOLDS:
        raise ValueError(f"{len(folds)} folds; at most {MAX_FOLDS} (lengthen the test window)")
    return folds


def positions_grid(
    prices: FloatArray, configs: Sequence[Strategy], direction: Direction
) -> GridArray:
    cache: engine.WindowCache = {}
    grid = np.empty((len(configs), len(prices)), dtype=np.int8)
    for i, c in enumerate(configs):
        grid[i] = engine.positions(engine.signals(prices, c, direction, cache))
    return grid


def _sharpe(r: FloatArray) -> float | None:
    """mean / SD (ddof 1), None when constant to rounding; no ruin check (the caller's)."""
    mean = float(np.add.reduce(r)) / len(r)
    d = r - mean
    sd = math.sqrt(float(np.add.reduce(d * d)) / (len(r) - 1))
    if sd <= 8.0 * EPS * max(-float(r.min()), float(r.max())):
        return None
    return mean / sd


def sharpe_or_none(r: FloatArray) -> float | None:
    """Per-period mean / SD (ddof 1); None for fewer than 2 returns, a ruin (R <= -1) inside,
    or returns constant to rounding (SD <= 8 eps max|R|, is_constant's threshold)."""
    if len(r) < 2 or float(r.min()) <= -1.0:
        return None
    return _sharpe(r)


@dataclass(frozen=True, slots=True)
class Selection:
    chosen: list[int]
    train_sharpe: FloatArray  # (configurations, folds); NaN where undefined


def select(
    prices: FloatArray, grid: GridArray, cost: float, folds: list[Fold], start: int
) -> Selection:
    """Each fold's best in-sample Sharpe ratio (train periods only); ties to the first
    configuration; a configuration with an undefined Sharpe ratio is chosen only if all are
    (then the first).

    Returns are per period and not cut at ruin, so each train window judges a rule as if it
    started there: a rule ruined in an earlier window can still be chosen in a later rolling
    window (its ruin is not inside that window). Values equal ``sharpe_or_none`` exactly."""
    table = np.full((len(grid), len(folds)), np.nan)
    spans = [(f.train_start - start, f.train_end - start) for f in folds]
    for c in range(len(grid)):
        r = engine.period_returns(prices, grid[c], start, cost)
        ruins = np.concatenate([[0], np.cumsum(r <= -1.0)])  # exact integer counts
        for i, (a, b) in enumerate(spans):
            if b - a < 2 or ruins[b] != ruins[a]:
                continue
            v = _sharpe(r[a:b])  # = sharpe_or_none here: ruin and length checked above
            if v is not None:
                table[c, i] = v
    chosen = [
        int(np.argmax(np.where(np.isnan(col), -np.inf, col))) if not np.all(np.isnan(col)) else 0
        for col in table.T
    ]
    return Selection(chosen, table)


def joined_positions(grid: GridArray, chosen: list[int], folds: list[Fold]) -> SignalArray:
    """w[t-1] = the chosen configuration's w[t-1] for every test period t; 0 elsewhere, so the
    path starts flat (w[T1-2] = 0) and a switch at a boundary is charged like any trade."""
    w = np.zeros(grid.shape[1], dtype=np.int8)
    for c, f in zip(chosen, folds, strict=True):
        w[f.test_start - 1 : f.test_end - 1] = grid[c, f.test_start - 1 : f.test_end - 1]
    return w


@dataclass(frozen=True, slots=True)
class WalkForwardResult:
    folds: list[Fold]
    selection: Selection
    positions: SignalArray
    oos: Backtest
    benchmark: Backtest
    fold_oos_sharpe: list[float | None]
    grid: GridArray  # every configuration's positions (for the per-run checks)


def run(
    prices: FloatArray,
    configs: Sequence[Strategy],
    direction: Direction,
    cost: float,
    folds: list[Fold],
    start: int,
) -> WalkForwardResult:
    grid = positions_grid(prices, configs, direction)
    sel = select(prices, grid, cost, folds, start)
    w = joined_positions(grid, sel.chosen, folds)
    f0 = folds[0].test_start - 2
    oos = engine._evaluate(prices, w, f0, cost)
    bench = engine.benchmark(prices, f0, cost)
    per_fold: list[float | None] = []
    for f in folds:
        a, b = f.test_start - oos.start, f.test_end - oos.start
        per_fold.append(sharpe_or_none(oos.net[a:b]) if b <= len(oos.net) else None)
    return WalkForwardResult(folds, sel, w, oos, bench, per_fold, grid)


def selection_no_future(
    prices: FloatArray,
    configs: Sequence[Strategy],
    direction: Direction,
    cost: float,
    folds: list[Fold],
    start: int,
    which: Sequence[int],
    base: Selection,
) -> bool:
    """Recompute each checked fold's selection on the prices up to its train end only (every
    later price removed): the choice and the train Sharpe column must equal ``base`` (exact).
    Removing the later prices catches any use of them, including an order-free statistic such
    as their maximum. The engine scales by a power of two (exact), so a different scale on the
    shorter series changes no comparison."""
    for i in which:
        t = folds[i].train_end
        p = np.array(prices[:t], dtype=np.float64)
        got = select(p, positions_grid(p, configs, direction), cost, [folds[i]], start)
        if got.chosen[0] != base.chosen[i]:
            return False
        if not np.array_equal(got.train_sharpe[:, 0], base.train_sharpe[:, i], equal_nan=True):
            return False
    return True
