"""The backtest engine (roadmap 6.1; plan docs/plans/ROADMAP_6_1_PLAN.md).

Conventions (plan D1-D6 and "Review changes"):
* s_t in {-1, 0, +1} is the signal from prices P_0..P_t only; s_t = 0 before the first index
  ``f`` where the strategy is defined.
* One-bar delay: w_0 = 0 and w_t = s_{t-1}; the position held over (t-1, t] is w_{t-1} and earns
  r_t = P_t/P_{t-1} - 1.
* tau_t = |w_{t-1} - w_{t-2}| (w_{-1} = 0) is the turnover traded at close t-1; costs are paid
  from equity at the trade: 1 + R_t = (1 - c*tau_t)(1 + g_t), g_t = w_{t-1} r_t.
* The evaluated span is t = f + 2 .. n - 1 (m = n - f - 2 periods); equity starts at 1.
* Ruin: if 1 + g_t <= 0, equity is 0 from t on and the span is cut there.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from numpy.lib.stride_tricks import sliding_window_view

from simforge.quant.series.numerics import EPS, is_constant, pow2_scale

FloatArray = npt.NDArray[np.float64]
SignalArray = npt.NDArray[np.int8]
Direction = Literal["long_short", "long_only"]


@dataclass(frozen=True, slots=True)
class BuyAndHold:
    pass


@dataclass(frozen=True, slots=True)
class MaCrossover:
    fast: int
    slow: int


@dataclass(frozen=True, slots=True)
class Momentum:
    lookback: int


@dataclass(frozen=True, slots=True)
class MeanReversion:
    window: int
    entry: float


Strategy = BuyAndHold | MaCrossover | Momentum | MeanReversion
SignalFn = Callable[[FloatArray], SignalArray]
# (window, statistic) -> values. Keyed without the series: never share one across series.
WindowCache = dict[tuple[int, str], FloatArray]
CHUNK = 4096  # windows per block: bounds the (block x window) temporaries (plan review: memory)
MAX_COST = 0.05  # 500 bps, the model's cost range
BreakEvenStatus = Literal["value", "no_trades", "loses_before_costs", "above_range", "ruined"]


def first_signal(strategy: Strategy) -> int:
    """f: the first index t where s_t is defined (0, slow - 1, lookback, window - 1)."""
    if isinstance(strategy, BuyAndHold):
        return 0
    if isinstance(strategy, MaCrossover):
        return strategy.slow - 1
    if isinstance(strategy, Momentum):
        return strategy.lookback
    return strategy.window - 1


def _windows(x: FloatArray, w: int, stat: Callable[[FloatArray], FloatArray]) -> FloatArray:
    """stat over each window of w values, row i = the window ending at i + w - 1.

    Each window is one reduction over its own values, done in blocks of CHUNK windows, so a
    window's result does not depend on how much of the series follows it (bit-exact truncation;
    checked exhaustively in the tests)."""
    if len(x) < w:
        return np.empty(0)
    view = sliding_window_view(x, w)
    out = np.empty(len(view))
    for lo in range(0, len(view), CHUNK):
        out[lo : lo + CHUNK] = stat(view[lo : lo + CHUNK])
    return out


def _mean(block: FloatArray) -> FloatArray:
    return np.asarray(block.mean(axis=1), dtype=np.float64)


def _max_abs(block: FloatArray) -> FloatArray:
    return np.asarray(np.abs(block).max(axis=1), dtype=np.float64)


def _sd(block: FloatArray) -> FloatArray:
    return np.asarray(block.std(axis=1, ddof=1), dtype=np.float64)


def signals(
    prices: FloatArray,
    strategy: Strategy,
    direction: Direction,
    cache: WindowCache | None = None,
) -> SignalArray:
    """s_0..s_{n-1} (int8). long_only maps -1 to 0; buy-and-hold ignores direction.

    Prices are first scaled by an exact power of two (``pow2_scale``): comparisons are
    unchanged, and extreme levels can neither overflow nor underflow the window statistics.
    ``cache`` (for one price series only) reuses window statistics across strategies; the
    values are the same arrays, so the signals are identical bit for bit."""
    n = len(prices)
    stats = {"mean": _mean, "sd": _sd, "max_abs": _max_abs}

    def win(w: int, name: str) -> FloatArray:
        if cache is None:
            return _windows(x, w, stats[name])
        key = (w, name)
        if key not in cache:
            cache[key] = _windows(x, w, stats[name])
        return cache[key]

    s = np.zeros(n, dtype=np.int8)
    if isinstance(strategy, BuyAndHold):
        s[:] = 1
        return s
    x = np.asarray(prices, dtype=np.float64) * pow2_scale(prices)
    f = first_signal(strategy)
    if n > f:
        if isinstance(strategy, MaCrossover):
            fast = win(strategy.fast, "mean")[strategy.slow - strategy.fast :]
            slow = win(strategy.slow, "mean")
            # Tie band: two means of at most `slow` terms each carry about slow·eps·max|x| of
            # rounding; within 4·slow·eps·max the crossing is not distinguishable (plan D1).
            band = 4.0 * strategy.slow * EPS * win(strategy.slow, "max_abs")
            d = fast - slow
            s[f:] = np.where(d > band, 1, np.where(d < -band, -1, 0))
        elif isinstance(strategy, Momentum):
            now, then = x[f:], x[:-f]
            s[f:] = np.where(now > then, 1, np.where(now < then, -1, 0))
        else:
            w = strategy.window
            mean = win(w, "mean")
            sd = win(w, "sd")
            flat = sd <= 8.0 * EPS * win(w, "max_abs")  # is_constant's rule
            with np.errstate(divide="ignore", invalid="ignore"):
                z = (x[f:] - mean) / sd
            s[f:] = np.where(
                flat, 0, np.where(z >= strategy.entry, -1, np.where(z <= -strategy.entry, 1, 0))
            )
    if direction == "long_only":
        s = np.maximum(s, 0).astype(np.int8)
    return s


def positions(s: SignalArray) -> SignalArray:
    """w_0..w_{n-1}: w_0 = 0, w_t = s_{t-1}."""
    w = np.zeros(len(s), dtype=np.int8)
    w[1:] = s[:-1]
    return w


@dataclass(frozen=True, slots=True)
class Backtest:
    start: int  # the first evaluated period, f + 2
    gross: FloatArray  # g_t over the span (length m; cut at ruin)
    turnover: FloatArray  # tau_t over the span
    net: FloatArray  # R_t over the span
    equity: FloatArray  # length m + 1: 1 before the span, then E_t
    positions: SignalArray  # w_0..w_{n-1}
    ruined_at: int | None  # the period t where 1 + g_t <= 0, else None


def _factors(
    prices: FloatArray, w: SignalArray, start: int, cost: float
) -> tuple[FloatArray, FloatArray, FloatArray, FloatArray]:
    """g_t, tau_t, growth 1 + g_t and factor (1 - c tau_t)(1 + g_t) for t = start..n-1."""
    p = np.asarray(prices, dtype=np.float64)
    with np.errstate(over="ignore"):  # an overflow is refused by the model (non-finite)
        ratio = p[start:] / p[start - 1 : -1]  # a_t = P_t / P_{t-1}, one rounding
    n = len(p)
    held = w[start - 1 : n - 1].astype(np.float64)  # w_{t-1}
    before = w[start - 2 : n - 2].astype(np.float64)  # w_{t-2}
    gross = held * (ratio - 1.0)
    # 1 + g_t: the ratio itself when long (one rounding), 1 when flat, 2 - a when short.
    growth = np.where(held == 1.0, ratio, np.where(held == 0.0, 1.0, 1.0 + gross))
    tau = np.abs(held - before)
    return gross, tau, growth, (1.0 - cost * tau) * growth


def period_returns(prices: FloatArray, w: SignalArray, start: int, cost: float) -> FloatArray:
    """Net R_t for t = start..n-1, not cut at ruin: R_t = -1 where 1 + g_t <= 0. Before any
    ruin it equals ``_evaluate(prices, w, start - 2, cost).net`` exactly."""
    _, _, growth, factor = _factors(prices, w, start, cost)
    return np.asarray(np.where(growth <= 0.0, 0.0, factor) - 1.0, dtype=np.float64)


def _evaluate(prices: FloatArray, w: SignalArray, f: int, cost: float) -> Backtest:
    n = len(prices)
    start = f + 2
    if n - start < 1:
        raise ValueError(f"no period to evaluate: n = {n}, first signal at {f}")
    gross, tau, growth, factor = _factors(prices, w, start, cost)
    ruined_at: int | None = None
    bad = np.flatnonzero(growth <= 0.0)
    if len(bad):
        k = int(bad[0])
        ruined_at = start + k
        gross, tau, factor = gross[: k + 1], tau[: k + 1], factor[: k + 1].copy()
        factor[k] = 0.0
    net = factor - 1.0
    with np.errstate(over="ignore", invalid="ignore"):
        equity = np.concatenate([[1.0], np.cumprod(factor)])
    return Backtest(start, gross, tau, net, equity, w, ruined_at)


def run(prices: FloatArray, strategy: Strategy, direction: Direction, cost: float) -> Backtest:
    """Backtest one strategy; ``cost`` is c (a fraction, 0 <= c <= 0.05)."""
    w = positions(signals(prices, strategy, direction))
    return _evaluate(prices, w, first_signal(strategy), cost)


def benchmark(prices: FloatArray, f: int, cost: float) -> Backtest:
    """Buy-and-hold over the span of a strategy with first signal f: w = 1 from close f + 1."""
    s = np.zeros(len(prices), dtype=np.int8)
    s[f:] = 1
    return _evaluate(prices, positions(s), f, cost)


@dataclass(frozen=True, slots=True)
class Metrics:
    periods: int  # m
    total_return: float
    annual_return: float | None  # None if it overflows
    volatility: float
    sharpe: float | None  # None when R is constant to rounding (is_constant: sd <= 8 eps max|R|)
    max_drawdown: float
    turnover: float  # per year
    exposure: float
    hit_rate: float | None  # None without exposure
    trades: int
    break_even: float | None  # c* as a fraction; None unless status is "value"
    break_even_status: BreakEvenStatus


def max_drawdown(equity: FloatArray) -> float:
    """max_t (1 - E_t / max_{s <= t} E_s), the running maximum starting at equity[0]."""
    peak = np.maximum.accumulate(equity)
    with np.errstate(divide="ignore", invalid="ignore"):
        dd = np.where(peak > 0.0, 1.0 - equity / peak, 0.0)
    return float(np.max(dd))


def break_even(gross: FloatArray, turnover: FloatArray) -> tuple[float | None, BreakEvenStatus]:
    """c* = mean(g) / mean(tau (1 + g)); statuses as in ``Metrics``. Above 0.05 (500 bps) the
    status is "above_range".

    With 1 + R = (1 - c tau)(1 + g), R = g - c tau (1 + g), so mean(R) = 0 (and the Sharpe
    ratio is 0) exactly at c = c*."""
    if not np.any(turnover > 0.0):
        return None, "no_trades"
    mean_g = math.fsum(gross.tolist())
    if mean_g <= 0.0:
        return None, "loses_before_costs"
    denom = math.fsum((turnover * (1.0 + gross)).tolist())
    if denom <= 0.0:
        return None, "above_range"
    c = mean_g / denom  # the 1/m factors cancel
    if not c <= MAX_COST:
        return None, "above_range"
    return c, "value"


def metrics(bt: Backtest, periods_per_year: float) -> Metrics:
    q = float(periods_per_year)
    r = bt.net
    m = len(r)
    end = float(bt.equity[-1])
    try:
        annual: float | None = math.pow(end, q / m) - 1.0
    except OverflowError:
        annual = None
    mean = math.fsum(r.tolist()) / m
    sd = float(np.std(r, ddof=1)) if m > 1 else 0.0
    held = bt.positions[bt.start - 1 : bt.start - 1 + m]
    exposed = held != 0
    # A ruined run has no break-even cost: the ruin period's factor is not (1 - c tau)(1 + g).
    value, status = (
        (None, "ruined") if bt.ruined_at is not None else break_even(bt.gross, bt.turnover)
    )
    return Metrics(
        periods=m,
        total_return=end - 1.0,
        annual_return=annual,
        volatility=sd * math.sqrt(q),
        sharpe=None if m < 2 or is_constant(r) else mean / sd * math.sqrt(q),
        max_drawdown=max_drawdown(bt.equity),
        turnover=math.fsum(bt.turnover.tolist()) * q / m,
        exposure=float(np.count_nonzero(exposed)) / m,
        hit_rate=float(np.count_nonzero(exposed & (r > 0.0))) / int(np.count_nonzero(exposed))
        if np.any(exposed)
        else None,
        trades=int(np.count_nonzero(bt.turnover > 0.0)),
        break_even=value,
        break_even_status=status,
    )


def truncation_invariant(signal_fn: SignalFn, prices: FloatArray, cuts: list[int]) -> bool:
    """For each cut, signal_fn(prices[: cut + 1]) equals signal_fn(prices)[: cut + 1] exactly."""
    full = signal_fn(prices)
    return all(np.array_equal(signal_fn(prices[: c + 1]), full[: c + 1]) for c in cuts)
