"""Tests for walk-forward selection (roadmap 6.2 Slice 2; plan docs/plans/ROADMAP_6_2_PLAN.md).

Every expected value comes from a reference independent of the code under test: folds and
joined positions written out by hand, exact rational arithmetic (``fractions.Fraction``) for
hand price series, brute-force loops of the period-return formula and of the Sharpe ratio
written here, and invariants (a shared window cache changes nothing; a holdout equals a
one-fold walk-forward; prices after a training window cannot change its selection). The
module's own output is used only as the input to a reference, never as the expected value.

EPS is the float64 unit roundoff convention used across SimForge (2^-52, machine epsilon).
"""

from __future__ import annotations

import math
import statistics
from collections.abc import Sequence
from fractions import Fraction

import numpy as np
import numpy.typing as npt
import pytest

from simforge.quant.backtest import engine
from simforge.quant.backtest.engine import (
    BuyAndHold,
    Direction,
    FloatArray,
    MaCrossover,
    MeanReversion,
    Momentum,
    Strategy,
)
from simforge.quant.backtest.walk_forward import (
    MAX_FOLDS,
    MIN_WINDOW,
    Fold,
    holdout,
    joined_positions,
    positions_grid,
    run,
    select,
    selection_no_future,
    sharpe_or_none,
    span_start,
    walk_forward,
)

EPS = 2.0**-52
ANY_MESSAGE = r"."  # the wording is the implementation's; only a non-empty message is required
Grid = npt.NDArray[np.int8]


# ---------------------------------------------------------------------------------------------
# Independent references
# ---------------------------------------------------------------------------------------------


def random_prices(seed: int, n: int, start: float = 100.0, vol: float = 0.01) -> FloatArray:
    rng = np.random.default_rng(seed)
    return start * np.exp(np.cumsum(rng.normal(0.0, vol, n)))


def ar_prices(seed: int, n: int, phi: float = 0.3, vol: float = 0.01) -> FloatArray:
    """A log-price whose increments follow AR(1) (some trend persistence for the grid)."""
    rng = np.random.default_rng(seed)
    eps = rng.normal(0.0, vol, n)
    x = np.zeros(n)
    for t in range(1, n):
        x[t] = phi * x[t - 1] + eps[t]
    return 100.0 * np.exp(np.cumsum(x))


def brute_period_returns(
    prices: Sequence[float], w: Sequence[int], start: int, cost: float
) -> list[float]:
    """R_t for t = start..n-1 by a plain loop of the 6.1 formula; -1 at any ruin period."""
    out: list[float] = []
    for t in range(start, len(prices)):
        held, before = int(w[t - 1]), int(w[t - 2])
        growth = 1.0 + held * (prices[t] / prices[t - 1] - 1.0)
        tau = abs(held - before)
        out.append(-1.0 if growth <= 0.0 else (1.0 - cost * tau) * growth - 1.0)
    return out


def brute_sharpe(r: Sequence[float]) -> float | None:
    """Per-period mean / sd (ddof 1) by the statistics module; None on the spec's None cases."""
    r = [float(x) for x in r]
    if len(r) < 2 or any(x <= -1.0 for x in r):
        return None
    sd = statistics.stdev(r)
    if sd <= 8.0 * EPS * max(abs(x) for x in r):
        return None
    return statistics.fmean(r) / sd


def own_grid(prices: FloatArray, configs: Sequence[Strategy], direction: Direction) -> Grid:
    """Positions of every configuration, each from engine.signals WITHOUT a shared cache."""
    return np.array(
        [engine.positions(engine.signals(prices, c, direction)) for c in configs], dtype=np.int8
    )


def close(got: float | None, want: float | None, rel: float) -> bool:
    if got is None or want is None:
        return got is None and want is None
    return math.isclose(got, want, rel_tol=rel, abs_tol=0.0)


# ---------------------------------------------------------------------------------------------
# 1. Folds
# ---------------------------------------------------------------------------------------------


def test_constants() -> None:
    assert MIN_WINDOW == 20
    assert MAX_FOLDS == 100


def test_holdout_by_hand() -> None:
    # M = 100, k = floor(0.7 * 100) = 70.
    assert holdout(5, 105, 0.7) == [Fold(5, 75, 75, 105)]
    # M = 99, k = floor(69.3) = 69 (floor, not round).
    assert holdout(0, 99, 0.7) == [Fold(0, 69, 69, 99)]
    # Ratio bounds are inclusive: M = 200, k = 100 and k = 180 (test 20, the minimum).
    assert holdout(0, 200, 0.5) == [Fold(0, 100, 100, 200)]
    assert holdout(0, 200, 0.9) == [Fold(0, 180, 180, 200)]
    # Exactly 20 and 20 is allowed: M = 40, k = 20.
    assert holdout(3, 43, 0.5) == [Fold(3, 23, 23, 43)]
    # floor(0.9 * 199) = floor(179.1) = 179, M - k = 20: valid.
    assert holdout(0, 199, 0.9) == [Fold(0, 179, 179, 199)]


@pytest.mark.parametrize(
    ("start", "n", "ratio"),
    [
        (0, 200, 0.49),  # ratio below 0.5
        (0, 200, 0.91),  # ratio above 0.9
        (0, 39, 0.5),  # M = 39: k = 19 < 20
        (0, 150, 0.9),  # M = 150: k = 135, M - k = 15 < 20
        (10, 40, 0.7),  # M = 30: k = 21, M - k = 9 < 20
    ],
)
def test_holdout_errors(start: int, n: int, ratio: float) -> None:
    with pytest.raises(ValueError, match=ANY_MESSAGE):
        holdout(start, n, ratio)


def test_walk_forward_rolling_by_hand() -> None:
    # T_i = 3 + 30 + 25 i: 33, 58, 83 (< 100), 108 (stop). The last test window is cut to 17.
    assert walk_forward(3, 100, 30, 25, anchored=False) == [
        Fold(3, 33, 33, 58),
        Fold(28, 58, 58, 83),
        Fold(53, 83, 83, 100),
    ]


def test_walk_forward_anchored_by_hand() -> None:
    assert walk_forward(3, 100, 30, 25, anchored=True) == [
        Fold(3, 33, 33, 58),
        Fold(3, 58, 58, 83),
        Fold(3, 83, 83, 100),
    ]


def test_walk_forward_exact_fit_and_tiny_last_window() -> None:
    # n = start + train + 2 test: exactly two full windows, no cut one.
    assert walk_forward(0, 60, 20, 20, anchored=False) == [
        Fold(0, 20, 20, 40),
        Fold(20, 40, 40, 60),
    ]
    # One period past that: a third window of length 1 is kept.
    assert walk_forward(0, 61, 20, 20, anchored=False)[-1] == Fold(40, 60, 60, 61)


def test_walk_forward_fold_limit() -> None:
    # 20 + 20 * 100: exactly MAX_FOLDS folds.
    assert len(walk_forward(0, 20 + 20 * MAX_FOLDS, 20, 20, anchored=False)) == MAX_FOLDS
    with pytest.raises(ValueError, match=ANY_MESSAGE):
        walk_forward(0, 20 + 20 * MAX_FOLDS + 1, 20, 20, anchored=False)  # 101 folds


@pytest.mark.parametrize(
    ("start", "n", "train", "test"),
    [
        (0, 500, 19, 50),  # train < 20
        (0, 500, 50, 19),  # test < 20
        (5, 74, 30, 40),  # start + train + test = 75 > 74: no full first window
        (0, 39, 20, 20),  # 40 > 39
    ],
)
@pytest.mark.parametrize("anchored", [False, True])
def test_walk_forward_errors(start: int, n: int, train: int, test: int, anchored: bool) -> None:
    with pytest.raises(ValueError, match=ANY_MESSAGE):
        walk_forward(start, n, train, test, anchored=anchored)


# ---------------------------------------------------------------------------------------------
# 2. span_start
# ---------------------------------------------------------------------------------------------


def test_span_start_mixed_grid() -> None:
    # first signals: 10, 19, 29, 0, 4 -> max 29, S = 31.
    configs: list[Strategy] = [
        Momentum(lookback=10),
        MaCrossover(fast=5, slow=20),
        MeanReversion(window=30, entry=1.0),
        BuyAndHold(),
        MaCrossover(fast=2, slow=5),
    ]
    assert span_start(configs) == 31
    assert span_start([Momentum(lookback=7)]) == 9


# ---------------------------------------------------------------------------------------------
# 3. Shared window cache
# ---------------------------------------------------------------------------------------------

CACHE_STRATEGIES: tuple[Strategy, ...] = (
    BuyAndHold(),
    Momentum(lookback=5),
    Momentum(lookback=20),
    MaCrossover(fast=5, slow=20),
    MaCrossover(fast=10, slow=20),  # shares the 20-window mean and max with the one above
    MaCrossover(fast=5, slow=40),  # shares the 5-window mean
    MaCrossover(fast=20, slow=40),  # shares 20 and 40
    MeanReversion(window=20, entry=1.0),  # shares the 20-window mean and max
    MeanReversion(window=20, entry=2.0),  # shares every statistic with the one above
    MeanReversion(window=5, entry=0.5),
)


@pytest.mark.parametrize("seed", [1, 2])
def test_signals_cache_is_bit_identical(seed: int) -> None:
    p = random_prices(seed, 700)
    cache: engine.WindowCache = {}
    for direction in ("long_short", "long_only"):
        for strategy in CACHE_STRATEGIES:
            plain = engine.signals(p, strategy, direction)
            cached = engine.signals(p, strategy, direction, cache=cache)
            assert cached.dtype == plain.dtype == np.int8
            np.testing.assert_array_equal(cached, plain)
    # The second pass reads only from the now-populated cache: still identical.
    for strategy in CACHE_STRATEGIES:
        np.testing.assert_array_equal(
            engine.signals(p, strategy, "long_short", cache=cache),
            engine.signals(p, strategy, "long_short"),
        )
    # A fresh cache per strategy gives the same as one shared cache.
    for strategy in CACHE_STRATEGIES:
        np.testing.assert_array_equal(
            engine.signals(p, strategy, "long_short", cache={}),
            engine.signals(p, strategy, "long_short", cache=cache),
        )


# ---------------------------------------------------------------------------------------------
# 4. period_returns
# ---------------------------------------------------------------------------------------------

# The brute force and the engine may order the roundings of 1 + g_t and of the cost factor
# differently: at most a few roundings of quantities of size 1 + |g|, so 4 eps (1 + |R|) bounds it.


def assert_matches_brute(got: FloatArray, want: list[float]) -> None:
    assert len(got) == len(want)
    for g, r in zip(got.tolist(), want, strict=True):
        if r == -1.0:
            assert g == -1.0
        else:
            assert abs(g - r) <= 4.0 * EPS * (1.0 + abs(r)), (g, r)


@pytest.mark.parametrize("seed", [3, 4, 5])
@pytest.mark.parametrize("cost", [0.0, 0.001, 0.05])
def test_period_returns_brute_force(seed: int, cost: float) -> None:
    rng = np.random.default_rng(seed)
    p = random_prices(seed, 300, vol=0.03)
    w = rng.integers(-1, 2, 300).astype(np.int8)
    w[0] = 0
    for start in (2, 3, 17, 150, 299):
        got = engine.period_returns(p, w, start, cost)
        assert len(got) == 300 - start
        assert_matches_brute(got, brute_period_returns(p.tolist(), w.tolist(), start, cost))
        # No ruin here (|r| <= ~15%): equal to the 6.1 evaluation over the same span, exactly.
        np.testing.assert_array_equal(got, engine._evaluate(p, w, start - 2, cost).net)


def test_period_returns_hand_fractions() -> None:
    # P = 100, 110, 99, 99, 120; w = 0, 1, -1, -1, 0; c = 1/100, from t = 2.
    p = [100, 110, 99, 99, 120]
    w = np.array([0, 1, -1, -1, 0], dtype=np.int8)
    c = Fraction(1, 100)
    fp = [Fraction(x) for x in p]
    expected = []
    for t in range(2, 5):
        held, before = int(w[t - 1]), int(w[t - 2])
        expected.append((1 - c * abs(held - before)) * (1 + held * (fp[t] / fp[t - 1] - 1)) - 1)
    # t=2: long, entered at close 0 -> 1: tau 1: 0.99 * 0.9 - 1
    assert expected[0] == Fraction(99, 100) * Fraction(9, 10) - 1
    got = engine.period_returns(np.array(p, dtype=np.float64), w, 2, 0.01)
    for g, e in zip(got.tolist(), expected, strict=True):
        # a few float roundings of order-1 quantities
        assert abs(Fraction(g) - e) <= 4 * Fraction(EPS)


def test_period_returns_ruin_short_more_than_doubles() -> None:
    # Short from close 1; the price goes 100 -> 250 over (2, 3]: 1 + g_3 = 2 - 2.5 < 0.
    p = np.array([100.0, 100.0, 100.0, 250.0, 240.0, 260.0, 100.0], dtype=np.float64)
    w = np.array([0, -1, -1, -1, -1, 1, 1], dtype=np.int8)
    cost = 0.002
    got = engine.period_returns(p, w, 2, cost)
    assert len(got) == 5  # not cut at ruin
    assert got[1] == -1.0  # t = 3, exactly -1
    assert_matches_brute(got, brute_period_returns(p.tolist(), w.tolist(), 2, cost))
    bt = engine._evaluate(p, w, 0, cost)
    assert bt.ruined_at == 3
    # Before ruin (t = 2) and at ruin (net -1) equal to the 6.1 engine, exactly.
    np.testing.assert_array_equal(got[: len(bt.net)], bt.net)
    # Exactly doubling also ruins a short (1 + g = 0).
    q = np.array([100.0, 100.0, 100.0, 200.0, 210.0], dtype=np.float64)
    assert engine.period_returns(q, w[:5], 2, 0.0)[1] == -1.0


# ---------------------------------------------------------------------------------------------
# 5. sharpe_or_none
# ---------------------------------------------------------------------------------------------


def test_sharpe_hand_values() -> None:
    # mean 0.02, sd sqrt(2) * 0.01 -> sqrt(2); a few roundings in mean and sd: 1e-14 relative.
    assert close(sharpe_or_none(np.array([0.01, 0.03])), math.sqrt(2.0), 1e-14)
    # 1, 2, 3, 4: mean 2.5, sd sqrt(5/3).
    assert close(
        sharpe_or_none(np.array([1.0, 2.0, 3.0, 4.0]) / 100), 2.5 / math.sqrt(5 / 3), 1e-14
    )
    # Negative mean: -0.01, -0.03 -> -sqrt(2).
    assert close(sharpe_or_none(np.array([-0.01, -0.03])), -math.sqrt(2.0), 1e-14)
    # A -0.999 return is not ruin (> -1).
    assert sharpe_or_none(np.array([-0.999, 0.5])) is not None


@pytest.mark.parametrize(
    "r",
    [
        [],
        [0.01],  # len < 2
        [0.0, 0.0, 0.0],  # constant zero (always flat)
        [0.013, 0.013, 0.013, 0.013],  # constant
        [0.1, -1.0, 0.2],  # contains a ruin
        [0.1, 0.2, -1.5],  # below -1
    ],
)
def test_sharpe_none_cases(r: list[float]) -> None:
    assert sharpe_or_none(np.array(r, dtype=np.float64)) is None


# ---------------------------------------------------------------------------------------------
# 6. Selection by hand
# ---------------------------------------------------------------------------------------------

N_HAND = 62
START_HAND = 2


def hand_prices() -> FloatArray:
    """Rising with an alternating wobble: 100 + t + 3 (-1)^t (non-geometric, so returns vary)."""
    return np.array([100.0 + t + 3.0 * (-1) ** t for t in range(N_HAND)], dtype=np.float64)


def rows(*rs: Sequence[int]) -> Grid:
    return np.array([list(r) for r in rs], dtype=np.int8)


LONG = [1] * N_HAND
SHORT = [-1] * N_HAND
FLAT = [0] * N_HAND
# Long only on odd indices: held over (t-1, t] for even t, which are the up-moves of the wobble.
ODD_LONG = [1 if i % 2 == 1 else 0 for i in range(N_HAND)]


def brute_train_sharpe(p: FloatArray, grid: Grid, fold: Fold, cost: float) -> list[float | None]:
    out = []
    for row in grid:
        r = brute_period_returns(p.tolist(), row.tolist(), fold.train_start, cost)
        out.append(brute_sharpe(r[: fold.train_end - fold.train_start]))
    return out


# Sharpe over 30 brute-force returns: the code's mean/sd may sum in another order; 30 terms of
# relative error eps each, against an sd far from zero, stay below 1e-12 relative.
SHARPE_REL = 1e-12


def check_column(got: FloatArray, want: list[float | None]) -> None:
    assert len(got) == len(want)
    for g, w in zip(got.tolist(), want, strict=True):
        if w is None:
            assert math.isnan(g)
        else:
            assert math.isclose(g, w, rel_tol=SHARPE_REL)


def test_select_hand_grid() -> None:
    p = hand_prices()
    folds = holdout(START_HAND, N_HAND, 0.5)  # train [2, 32), test [32, 62)
    assert folds == [Fold(2, 32, 32, 62)]
    grid = rows(LONG, SHORT, ODD_LONG)
    sel = select(p, grid, 0.001, folds, START_HAND)
    want = brute_train_sharpe(p, grid, folds[0], 0.001)
    # By hand: ODD_LONG holds only the +7-ish up-moves (minus costs every other period), long
    # holds up (+7) and down (-5) moves, short is the mirror of long: ODD_LONG > LONG > SHORT.
    assert want[2] is not None
    assert want[0] is not None
    assert want[1] is not None
    assert want[2] > want[0] > 0 > want[1]
    assert sel.chosen == [2]
    assert sel.train_sharpe.shape == (3, 1)
    check_column(sel.train_sharpe[:, 0], want)


def test_select_ties_go_to_first() -> None:
    p = hand_prices()
    folds = holdout(START_HAND, N_HAND, 0.5)
    assert select(p, rows(LONG, LONG, SHORT), 0.001, folds, START_HAND).chosen == [0]
    assert select(p, rows(SHORT, LONG, LONG), 0.001, folds, START_HAND).chosen == [1]
    sel = select(p, rows(SHORT, ODD_LONG, LONG, ODD_LONG), 0.001, folds, START_HAND)
    assert sel.chosen == [1]
    # Identical rows give identical (bit-for-bit) Sharpe values.
    assert sel.train_sharpe[1, 0] == sel.train_sharpe[3, 0]


def test_select_all_invalid_is_zero() -> None:
    p = hand_prices()
    folds = holdout(START_HAND, N_HAND, 0.5)
    sel = select(p, rows(FLAT, FLAT, FLAT), 0.001, folds, START_HAND)
    assert sel.chosen == [0]
    assert np.isnan(sel.train_sharpe).all()


def test_select_constant_never_beats_valid_negative() -> None:
    p = hand_prices()
    folds = holdout(START_HAND, N_HAND, 0.5)
    sel = select(p, rows(FLAT, SHORT), 0.001, folds, START_HAND)
    assert sel.chosen == [1]
    assert math.isnan(sel.train_sharpe[0, 0])
    assert sel.train_sharpe[1, 0] < 0


def test_select_uses_train_periods_only() -> None:
    # Up for the train window, down for the test window (with a wobble so returns vary).
    p = np.array(
        [
            100.0 + t + 2 * (-1) ** t if t < 32 else 131.0 - 2 * (t - 31) + 2 * (-1) ** t
            for t in range(N_HAND)
        ],
        dtype=np.float64,
    )
    folds = holdout(START_HAND, N_HAND, 0.5)
    sel = select(p, rows(SHORT, LONG), 0.0, folds, START_HAND)
    assert sel.chosen == [1]  # long wins in-sample, although it loses out-of-sample
    check_column(sel.train_sharpe[:, 0], brute_train_sharpe(p, rows(SHORT, LONG), folds[0], 0.0))


def test_select_multi_fold_by_brute_force() -> None:
    p = random_prices(11, 200, vol=0.02)
    rng = np.random.default_rng(11)
    grid = rng.integers(-1, 2, (5, 200)).astype(np.int8)
    grid[:, 0] = 0
    folds = walk_forward(2, 200, 40, 30, anchored=False)
    sel = select(p, grid, 0.002, folds, 2)
    assert len(sel.chosen) == len(folds)
    assert sel.train_sharpe.shape == (5, len(folds))
    for i, fold in enumerate(folds):
        want = brute_train_sharpe(p, grid, fold, 0.002)
        check_column(sel.train_sharpe[:, i], want)
        valid = [(s, c) for c, s in enumerate(want) if s is not None]
        best = max(s for s, _ in valid)
        assert sel.chosen[i] == min(c for s, c in valid if s == best)


# ---------------------------------------------------------------------------------------------
# 7. joined_positions
# ---------------------------------------------------------------------------------------------


def test_joined_positions_by_hand() -> None:
    n = 85
    folds = walk_forward(2, n, 20, 20, anchored=False)
    # T = 22, 42, 62, 82 (cut: [82, 85)).
    assert [f.test_start for f in folds] == [22, 42, 62, 82]
    assert folds[-1].test_end == 85
    grid = rows([1] * n, [-1] * n, [0] * n)
    grid = np.vstack([grid, np.array([[(i % 3) - 1 for i in range(n)]], dtype=np.int8)])
    chosen = [0, 1, 3, 0]
    w = joined_positions(grid, chosen, folds)
    assert w.dtype == np.int8
    assert len(w) == n
    want = [0] * n
    for i in range(21, 41):
        want[i] = 1
    for i in range(41, 61):
        want[i] = -1
    for i in range(61, 81):
        want[i] = (i % 3) - 1
    for i in range(81, 84):
        want[i] = 1
    assert w.tolist() == want
    assert w[folds[0].test_start - 2] == 0
    assert w[n - 1] == 0


def test_fold_boundary_is_a_trade() -> None:
    n = 85
    folds = walk_forward(2, n, 20, 20, anchored=False)
    p = np.array([100.0 + t for t in range(n)], dtype=np.float64)
    grid = rows([1] * n, [-1] * n)
    w = joined_positions(grid, [0, 1, 1, 0], folds)
    c = 0.01
    bt = engine._evaluate(p, w, folds[0].test_start - 2, c)
    assert bt.start == 22
    # t = 22: from flat (w_20 = 0) into long (w_21 = 1): entry cost, tau 1.
    assert bt.turnover[0] == 1.0
    want22 = (1 - Fraction(1, 100)) * Fraction(122, 121) - 1
    assert abs(Fraction(bt.net[0]) - want22) <= 4 * Fraction(EPS)  # a few order-1 roundings
    # Inside fold 0: no trade.
    assert bt.turnover[1 : 42 - 22].tolist() == [0.0] * 19
    # t = 42: w_40 = +1 (fold 0) -> w_41 = -1 (fold 1): |new - old| = 2.
    assert bt.turnover[42 - 22] == 2.0
    want42 = (1 - 2 * Fraction(1, 100)) * (2 - Fraction(142, 141)) - 1
    assert abs(Fraction(bt.net[42 - 22]) - want42) <= 4 * Fraction(EPS)
    # t = 62: same configuration in folds 1 and 2: no trade.
    assert bt.turnover[62 - 22] == 0.0
    # t = 82: -1 -> +1 again: 2.
    assert bt.turnover[82 - 22] == 2.0


# ---------------------------------------------------------------------------------------------
# 8. run()
# ---------------------------------------------------------------------------------------------

RUN_CONFIGS: tuple[Strategy, ...] = (
    Momentum(lookback=5),
    Momentum(lookback=10),
    Momentum(lookback=20),
    MaCrossover(fast=5, slow=20),
    MaCrossover(fast=10, slow=40),
    MaCrossover(fast=5, slow=40),
)
COST = 0.001


def run_series() -> FloatArray:
    return ar_prices(21, 600)


@pytest.mark.parametrize("direction", ["long_short", "long_only"])
@pytest.mark.parametrize("anchored", [False, True])
def test_run_positions_benchmark_and_sharpes(direction: Direction, anchored: bool) -> None:
    p = run_series()
    start = span_start(RUN_CONFIGS)
    assert start == 41  # MaCrossover(_, 40): f = 39
    folds = walk_forward(start, 600, 200, 100, anchored=anchored)
    assert [f.test_start for f in folds] == [241, 341, 441, 541]
    res = run(p, RUN_CONFIGS, direction, COST, folds, start)
    grid = own_grid(p, RUN_CONFIGS, direction)
    assert res.folds == folds
    assert len(res.selection.chosen) == len(folds)

    # Selection agrees with a brute-force argmax wherever the best is not a near-tie.
    for i, fold in enumerate(folds):
        want = brute_train_sharpe(p, grid, fold, COST)
        check_column(res.selection.train_sharpe[:, i], want)
        valid = sorted((s for s in want if s is not None), reverse=True)
        if len(valid) >= 2 and valid[0] - valid[1] > 1e-9:
            assert res.selection.chosen[i] == want.index(valid[0])

    # OOS positions in each test window are the chosen configuration's positions exactly.
    w = res.oos.positions
    assert w.tolist() == res.positions.tolist()
    assert w[: folds[0].test_start - 1].tolist() == [0] * (folds[0].test_start - 1)
    for i, fold in enumerate(folds):
        row = grid[res.selection.chosen[i]]
        sl = slice(fold.test_start - 1, fold.test_end - 1)
        np.testing.assert_array_equal(w[sl], row[sl])
    assert w[599] == 0
    assert res.oos.start == folds[0].test_start

    # Benchmark: buy-and-hold from close test_start - 1 with entry cost, by hand.
    t0 = folds[0].test_start
    bench = res.benchmark
    assert bench.start == t0
    want_net = [(1.0 - COST) * p[t0] / p[t0 - 1] - 1.0] + [
        p[t] / p[t - 1] - 1.0 for t in range(t0 + 1, 600)
    ]
    # each R_t is one or two roundings of an order-1 quantity
    np.testing.assert_allclose(bench.net, want_net, rtol=0, atol=4 * EPS)
    # E_end = (1 - c) P_{n-1} / P_{T-1}: the product telescopes; 359 factors accumulate at most
    # ~2 eps each, so 1e-12 relative.
    assert math.isclose(bench.equity[-1], (1 - COST) * p[599] / p[t0 - 1], rel_tol=1e-12)
    assert bench.turnover[0] == 1.0
    assert not bench.turnover[1:].any()

    # Per-fold OOS Sharpe from the OOS net returns (no ruin with ~1% moves).
    assert res.oos.ruined_at is None
    assert len(res.fold_oos_sharpe) == len(folds)
    for i, fold in enumerate(folds):
        r = res.oos.net[fold.test_start - res.oos.start : fold.test_end - res.oos.start]
        assert len(r) == fold.test_end - fold.test_start
        # 59-100 terms summed in another order: well within 1e-10 relative.
        assert close(res.fold_oos_sharpe[i], brute_sharpe(r.tolist()), 1e-10)


def test_holdout_equals_one_walk_forward_fold() -> None:
    p = run_series()
    start = span_start(RUN_CONFIGS)
    ho = holdout(start, 600, 0.7)
    k = ho[0].train_end - start
    wf = walk_forward(start, 600, k, 600 - start - k, anchored=False)
    assert wf == ho
    a = run(p, RUN_CONFIGS, "long_short", COST, ho, start)
    b = run(p, RUN_CONFIGS, "long_short", COST, wf, start)
    assert a.selection.chosen == b.selection.chosen
    np.testing.assert_array_equal(a.selection.train_sharpe, b.selection.train_sharpe)
    np.testing.assert_array_equal(a.positions, b.positions)
    np.testing.assert_array_equal(a.oos.net, b.oos.net)
    np.testing.assert_array_equal(a.benchmark.net, b.benchmark.net)
    assert a.fold_oos_sharpe == b.fold_oos_sharpe
    assert engine.metrics(a.oos, 252.0) == engine.metrics(b.oos, 252.0)


def test_run_fold_sharpe_none_after_ruin() -> None:
    # Wobble 100.5 (even t) / 99.5 (odd t); Momentum(1) is +1 after an up-tick, -1 after a
    # down-tick, so w_70 = s_69 = -1 (short) over (70, 71], where the price triples: ruin at 71.
    n = 120
    p = np.array([100.0 + 0.5 * (-1) ** t for t in range(n)], dtype=np.float64)
    p[71:] *= 3.0
    configs: list[Strategy] = [Momentum(lookback=1)]
    start = span_start(configs)
    folds = walk_forward(start, n, 40, 30, anchored=False)
    assert [(f.test_start, f.test_end) for f in folds] == [(43, 73), (73, 103), (103, 120)]
    res = run(p, configs, "long_short", 0.0, folds, start)
    assert res.oos.ruined_at == 71
    assert res.fold_oos_sharpe == [None, None, None]


# ---------------------------------------------------------------------------------------------
# 9. No future in selection
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("anchored", [False, True])
def test_selection_no_future_vouches(anchored: bool) -> None:
    p = run_series()
    start = span_start(RUN_CONFIGS)
    folds = walk_forward(start, 600, 200, 100, anchored=anchored)
    base = select(p, positions_grid(p, RUN_CONFIGS, "long_short"), COST, folds, start)
    assert selection_no_future(p, RUN_CONFIGS, "long_short", COST, folds, start, [0, 1, 2, 3], base)


def test_selection_no_future_catches_a_look_ahead_grid(monkeypatch: pytest.MonkeyPatch) -> None:
    # A grid that peeks: row 0 holds w_t = sign(P_{t+50} - P_t), so near a train end it uses
    # prices after it; row 1 is flat. The leak check must refuse to vouch for it.
    import simforge.quant.backtest.walk_forward as wf

    def peeking(prices: FloatArray, configs: Sequence[Strategy], direction: Direction):
        g = np.zeros((2, len(prices)), dtype=np.int8)
        g[0, :-50] = np.sign(prices[50:] - prices[:-50]).astype(np.int8)
        return g

    monkeypatch.setattr(wf, "positions_grid", peeking)
    p = run_series()
    start = 2
    folds = walk_forward(start, 600, 200, 100, anchored=False)
    base = select(p, peeking(p, [], "long_short"), COST, folds, start)
    assert not wf.selection_no_future(p, [], "long_short", COST, folds, start, [0], base)


@pytest.mark.parametrize("seed", [31, 32, 33])
def test_selection_independent_of_prices_after_train_end(seed: int) -> None:
    p = run_series()
    start = span_start(RUN_CONFIGS)
    folds = walk_forward(start, 600, 200, 100, anchored=False)
    base = select(p, own_grid(p, RUN_CONFIGS, "long_short"), COST, folds, start)
    rng = np.random.default_rng(seed)
    for i, fold in enumerate(folds):
        q = p.copy()
        q[fold.train_end :] *= rng.uniform(0.5, 1.5, 600 - fold.train_end)
        sel = select(q, own_grid(q, RUN_CONFIGS, "long_short"), COST, [fold], start)
        assert sel.chosen[0] == base.chosen[i]
        np.testing.assert_array_equal(sel.train_sharpe[:, 0], base.train_sharpe[:, i])
