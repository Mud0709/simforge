"""Tests for the backtest engine (roadmap 6.1 Slice 1; plan docs/plans/ROADMAP_6_1_PLAN.md).

Every expected value comes from a reference independent of the engine: hand computations in
exact rational arithmetic (``fractions.Fraction``), brute-force definitions (an O(m^2)
drawdown, a plain loop recomputing signals on every prefix), closed forms (the buy-and-hold
benchmark) or invariants (sign symmetry, power-of-two scaling, annualisation). The engine's
own output is used only as the input to a reference, never as the expected value.

EPS is the float64 unit roundoff convention used across SimForge (2^-52, machine epsilon).
"""

from __future__ import annotations

import csv
import math
from collections.abc import Sequence
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest

from simforge.quant.backtest.engine import (
    Backtest,
    BuyAndHold,
    Direction,
    FloatArray,
    MaCrossover,
    MeanReversion,
    Momentum,
    SignalArray,
    SignalFn,
    Strategy,
    benchmark,
    break_even,
    first_signal,
    max_drawdown,
    metrics,
    positions,
    run,
    signals,
    truncation_invariant,
)

EPS = 2.0**-52
SAMPLES = Path(__file__).resolve().parents[3] / "src/simforge/quant/profiling/samples"
DIRECTIONS: tuple[Direction, Direction] = ("long_short", "long_only")
STRATEGIES: tuple[Strategy, ...] = (
    BuyAndHold(),
    MaCrossover(fast=2, slow=3),
    MaCrossover(fast=5, slow=20),
    Momentum(lookback=1),
    Momentum(lookback=10),
    MeanReversion(window=5, entry=0.25),
    MeanReversion(window=20, entry=1.0),
)


# ---------------------------------------------------------------------------------------------
# Independent references
# ---------------------------------------------------------------------------------------------


def arr(xs: Sequence[float | int | Fraction]) -> FloatArray:
    return np.array([float(x) for x in xs], dtype=np.float64)


def hand_backtest(
    prices: Sequence[Fraction], held: dict[int, int], start: int, c: Fraction
) -> tuple[list[int], list[Fraction], list[Fraction], list[Fraction]]:
    """The plan's D2-D3 accounting, in exact rationals, for an explicit position schedule.

    ``held[t]`` is the position held over (t-1, t]; ``held[start - 1]`` is the position before
    the span (0: entry from flat). Returns turnover, gross, net and equity (equity[0] = 1)."""
    tau: list[int] = []
    gross: list[Fraction] = []
    net: list[Fraction] = []
    equity = [Fraction(1)]
    for t in range(start, len(prices)):
        trade = abs(held[t] - held[t - 1])
        g = held[t] * (prices[t] / prices[t - 1] - 1)
        r = (1 - c * trade) * (1 + g) - 1
        tau.append(trade)
        gross.append(g)
        net.append(r)
        equity.append(equity[-1] * (1 + r))
    return tau, gross, net, equity


def brute_drawdown(equity: Sequence[float]) -> float:
    """max_t (1 - E_t / max_{s <= t} E_s) by the O(m^2) definition (the peak by a plain loop)."""
    worst = 0.0
    for t in range(len(equity)):
        peak = equity[0]
        for s in range(t + 1):
            if equity[s] > peak:
                peak = equity[s]
        worst = max(worst, 1.0 - equity[t] / peak)
    return worst


def prefix_mismatches(fn: SignalFn, prices: FloatArray, ts: range) -> list[int]:
    """Every t where fn(prices[: t + 1]) differs from fn(prices)[: t + 1] (a plain loop)."""
    full = fn(prices)
    return [t for t in ts if not np.array_equal(fn(prices[: t + 1]), full[: t + 1])]


def random_prices(seed: int, n: int, start: float = 100.0, vol: float = 0.01) -> FloatArray:
    rng = np.random.default_rng(seed)
    return start * np.exp(np.cumsum(rng.normal(0.0, vol, n)))


def load_sample(name: str) -> FloatArray | None:
    path = SAMPLES / f"{name}.csv"
    if not path.exists():
        return None
    with path.open(newline="") as fh:
        return arr([float(row["price"]) for row in csv.DictReader(fh)])


def leaky_centred_ma(prices: FloatArray) -> SignalArray:
    """A signal that looks ahead: sign(P_t - mean of P_{t-3}..P_{t+3}) (a centred average)."""
    n = len(prices)
    out = np.zeros(n, dtype=np.int8)
    for t in range(n):
        window = prices[max(0, t - 3) : t + 4]
        out[t] = int(np.sign(prices[t] - window.mean()))
    return out


# ---------------------------------------------------------------------------------------------
# Hand example (reference 1): P = 10, 11, 12, 11, 10, 11, 12; momentum L = 1, long_short, c = 1 %
# ---------------------------------------------------------------------------------------------

HAND_P = [Fraction(p) for p in (10, 11, 12, 11, 10, 11, 12)]
HAND_C = Fraction(1, 100)
# s_t = sign(P_t - P_{t-1}), s_0 = 0 (undefined before f = 1).
HAND_S = [0, 1, 1, -1, -1, 1, 1]
# w_0 = 0, w_t = s_{t-1}.
HAND_W = [0, 0, 1, 1, -1, -1, 1]
# Span t = f + 2 .. n - 1 = 3 .. 6 (m = 4); the position over (t-1, t] is w_{t-1}.
HAND_TAU = [1, 0, 2, 0]  # |w_{t-1} - w_{t-2}|: entry long, hold, long -> short, hold
HAND_GROSS = [Fraction(-1, 12), Fraction(-1, 11), Fraction(-1, 10), Fraction(-1, 11)]
# 1 + R = (1 - c tau)(1 + g): 99/100 * 11/12, 10/11, 98/100 * 9/10, 10/11.
HAND_FACTORS = [Fraction(363, 400), Fraction(10, 11), Fraction(441, 500), Fraction(10, 11)]
HAND_EQUITY = [Fraction(1), Fraction(363, 400), Fraction(33, 40), Fraction(14553, 20000)]
HAND_EQUITY.append(Fraction(1323, 2000))


def test_hand_example_fractions() -> None:
    # The literals above were worked by hand; the generic rational accounting must agree.
    held = {t: HAND_W[t - 1] for t in range(3, 7)} | {2: HAND_W[1]}
    tau, gross, net, equity = hand_backtest(HAND_P, held, 3, HAND_C)
    assert tau == HAND_TAU
    assert gross == HAND_GROSS
    assert [1 + r for r in net] == HAND_FACTORS
    assert equity == HAND_EQUITY

    p = arr(HAND_P)
    strategy = Momentum(lookback=1)
    assert first_signal(strategy) == 1
    s = signals(p, strategy, "long_short")
    assert s.dtype == np.int8
    assert s.tolist() == HAND_S
    assert positions(s).tolist() == HAND_W

    bt = run(p, strategy, "long_short", float(HAND_C))
    assert bt.start == 3
    assert bt.ruined_at is None
    assert bt.positions.tolist() == HAND_W
    assert bt.turnover.tolist() == [float(x) for x in HAND_TAU]  # small integers: exact
    # Per period at most ~6 roundings (one division, one subtraction, c*tau, 1 - c*tau, the
    # product, the final - 1), each bounded by EPS*(1 + |g|): 8 EPS*(1 + |g|) is a safe bound.
    for got, want in zip(bt.gross, HAND_GROSS, strict=True):
        assert abs(got - float(want)) <= 8 * EPS * (1 + abs(float(want)))
    for got, want in zip(bt.net, [f - 1 for f in HAND_FACTORS], strict=True):
        assert abs(got - float(want)) <= 8 * EPS * (1 + abs(float(want)))
    # Equity is a product of m factors with <= ~8 roundings each: relative 8(m + 1) EPS.
    assert len(bt.equity) == 5
    for got, want in zip(bt.equity, HAND_EQUITY, strict=True):
        assert abs(got - float(want)) <= 8 * 5 * EPS * float(want)


def test_no_delay_differs() -> None:
    # Same prices and rule without the one-bar delay: the position over (t-1, t] is s_t (it
    # trades on the close it is computed from), entry from flat. By hand: every period wins.
    held = {t: HAND_S[t] for t in range(3, 7)} | {2: 0}
    tau, gross, _, equity = hand_backtest(HAND_P, held, 3, HAND_C)
    assert tau == [1, 0, 2, 0]
    assert gross == [Fraction(1, 12), Fraction(1, 11), Fraction(1, 10), Fraction(1, 11)]
    # 99/100 * 13/12 * 12/11 * 98/100 * 11/10 * 12/11 = 39*12*49*12 / (400*500).
    no_delay_end = Fraction(39 * 12 * 49 * 12, 400 * 500)
    assert equity[-1] == no_delay_end
    assert no_delay_end != HAND_EQUITY[-1]

    bt = run(arr(HAND_P), Momentum(lookback=1), "long_short", float(HAND_C))
    end = bt.equity[-1]
    # The engine matches the delayed value (relative 40 EPS as above) and is nowhere near the
    # look-ahead value (they differ by a factor > 2).
    assert abs(end - float(HAND_EQUITY[-1])) <= 40 * EPS * float(HAND_EQUITY[-1])
    assert abs(end - float(no_delay_end)) > 0.5


def test_first_signal_and_positions() -> None:
    assert first_signal(BuyAndHold()) == 0
    assert first_signal(MaCrossover(fast=3, slow=7)) == 6
    assert first_signal(Momentum(lookback=4)) == 4
    assert first_signal(MeanReversion(window=9, entry=1.0)) == 8
    s = np.array([1, -1, 0, 1, 1], dtype=np.int8)
    assert positions(s).tolist() == [0, 1, -1, 0, 1]


# ---------------------------------------------------------------------------------------------
# Hand signals for the moving-average crossover and mean reversion
# ---------------------------------------------------------------------------------------------


def test_ma_crossover_hand_signals() -> None:
    # fast 2, slow 3 on 1, 2, 3, 2, 1, 1, 1, 1 (f = 2):
    # t=2: 5/2 - 2 = 1/2 -> +1; t=3: 5/2 - 7/3 = 1/6 -> +1; t=4: 3/2 - 2 -> -1;
    # t=5: 1 - 4/3 -> -1; t=6, 7: 1 - 1 = 0 -> 0 (an exact tie). The band 4*3*EPS*3 ~ 8e-15 is
    # far below every nonzero difference here.
    p = arr([1, 2, 3, 2, 1, 1, 1, 1])
    strategy = MaCrossover(fast=2, slow=3)
    assert signals(p, strategy, "long_short").tolist() == [0, 0, 1, 1, -1, -1, 0, 0]
    assert signals(p, strategy, "long_only").tolist() == [0, 0, 1, 1, 0, 0, 0, 0]


def test_ma_crossover_tie_band_is_narrow() -> None:
    # A real but small crossing must not be swallowed by the band: on 1, 1, 1, 1, 1 + 1e-9 the
    # difference at t = 4 is 1e-9/2 - 1e-9/3 ~ 1.7e-10, while the band is
    # 4*3*EPS*max(P) ~ 2.7e-15. Before it, every difference is a rounding-level tie (0).
    p = arr([1, 1, 1, 1, 1 + 1e-9])
    assert signals(p, MaCrossover(fast=2, slow=3), "long_short").tolist() == [0, 0, 0, 0, 1]
    q = arr([1, 1, 1, 1, 1 - 1e-9])
    assert signals(q, MaCrossover(fast=2, slow=3), "long_short").tolist() == [0, 0, 0, 0, -1]


MR_P = [10, 11, 9, 10, 10, 14, 6, 10, 10, 10]


def hand_mean_reversion(prices: Sequence[int], w: int, k: Fraction) -> list[int]:
    """s_t from z_t = (P_t - mean)/sd (ddof 1) over the window ending at t, exactly: compare
    the sign of P_t - mean and (P_t - mean)^2 / var against k^2 in rationals."""
    out = [0] * len(prices)
    for t in range(w - 1, len(prices)):
        win = [Fraction(x) for x in prices[t - w + 1 : t + 1]]
        mean = sum(win) / w
        var = sum((x - mean) ** 2 for x in win) / (w - 1)
        dev = win[-1] - mean
        if var == 0 or dev == 0:
            continue
        if dev * dev / var >= k * k:
            out[t] = -1 if dev > 0 else 1
    return out


@pytest.mark.parametrize(
    ("entry", "expected"),
    [
        # t=5: window 11,9,10,10,14: mean 10.8, var 3.7, z = 3.2/sqrt(3.7) = 1.66 -> -1.
        # t=6: window 9,10,10,14,6: mean 9.8, var 8.2, z = -3.8/sqrt(8.2) = -1.33 -> +1.
        # t=4, 7, 8, 9: P_t equals the window mean, z = 0 -> 0.
        (1.0, [0, 0, 0, 0, 0, -1, 1, 0, 0, 0]),
        (1.5, [0, 0, 0, 0, 0, -1, 0, 0, 0, 0]),
        (2.0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    ],
)
def test_mean_reversion_hand_signals(entry: float, expected: list[int]) -> None:
    assert hand_mean_reversion(MR_P, 5, Fraction(entry)) == expected
    p = arr(MR_P)
    strategy = MeanReversion(window=5, entry=entry)
    assert signals(p, strategy, "long_short").tolist() == expected
    assert signals(p, strategy, "long_only").tolist() == [max(x, 0) for x in expected]


def test_momentum_matches_exact_comparisons() -> None:
    # Momentum is defined by exact comparisons, so a plain loop is an exact reference.
    p = random_prices(11, 300)
    p[50:60] = p[49]  # ties give 0
    for lookback in (1, 3, 25):
        want = [0] * len(p)
        for t in range(lookback, len(p)):
            d = p[t] - p[t - lookback]
            want[t] = 1 if p[t] > p[t - lookback] else (-1 if d < 0 else 0)
        got = signals(p, Momentum(lookback=lookback), "long_short")
        assert got.tolist() == want
        got_lo = signals(p, Momentum(lookback=lookback), "long_only")
        assert got_lo.tolist() == [max(x, 0) for x in want]


def test_buy_and_hold_ignores_direction() -> None:
    p = random_prices(12, 50)
    for direction in DIRECTIONS:
        assert signals(p, BuyAndHold(), direction).tolist() == [1] * 50


# ---------------------------------------------------------------------------------------------
# Break-even cost (reference 2, superseded by "Review changes")
# ---------------------------------------------------------------------------------------------

# Momentum L = 1, long_only on P = 10, 11, 12, 13, 12, 13, 14, 15: s = 0,1,1,1,0,1,1,1,
# w = 0,0,1,1,1,0,1,1; span t = 3..7 (m = 5).
BE_P = [Fraction(p) for p in (10, 11, 12, 13, 12, 13, 14, 15)]
BE_W = [0, 0, 1, 1, 1, 0, 1, 1]
BE_TAU = [1, 0, 0, 1, 1]  # entry at close 2, exit at close 5, re-entry at close 6
BE_GROSS = [Fraction(1, 12), Fraction(-1, 13), Fraction(1, 12), Fraction(0), Fraction(1, 14)]
# sum g = 1/6 - 1/13 + 1/14 = 44/273; sum tau (1 + g) = 13/12 + 1 + 15/14 = 265/84.
BE_CSTAR = Fraction(176, 3445)  # (44/273) / (265/84) ~ 0.0511 = 511 bps
# The same shape at the 100 level: sum g = 2/102 - 1/103 + 1/104,
# sum tau (1 + g) = 103/102 + 1 + 105/104.
BE100_P = [Fraction(p) for p in (100, 101, 102, 103, 102, 103, 104, 105)]
BE100_CSTAR = Fraction(10661, 1649545)  # ~ 0.00646 = 64.6 bps


def test_break_even_fractions() -> None:
    held = {t: BE_W[t - 1] for t in range(3, 8)} | {2: BE_W[1]}
    tau, gross, _, _ = hand_backtest(BE_P, held, 3, Fraction(0))
    assert tau == BE_TAU
    assert gross == BE_GROSS
    assert sum(gross) == Fraction(44, 273)
    assert sum(t * (1 + g) for t, g in zip(tau, gross, strict=True)) == Fraction(265, 84)
    assert sum(gross) / Fraction(265, 84) == BE_CSTAR
    # At c = c*, mean(R) = 0 exactly; just off it, the sign follows.
    for c, sign in ((BE_CSTAR, 0), (BE_CSTAR - Fraction(1, 10**6), 1), (BE_CSTAR * 2, -1)):
        _, _, net, _ = hand_backtest(BE_P, held, 3, c)
        total = sum(net)
        assert (total > 0) - (total < 0) == sign

    # 511 bps lies above the model's 500 bps cost range: the engine reports "above_range".
    bt = run(arr(BE_P), Momentum(lookback=1), "long_only", 0.0)
    assert bt.positions.tolist() == BE_W
    value, status = break_even(bt.gross, bt.turnover)
    assert (value, status) == (None, "above_range")

    # The 100-level series has c* inside the range, so the engine's value can be checked.
    held100 = {t: BE_W[t - 1] for t in range(3, 8)} | {2: BE_W[1]}
    tau100, gross100, _, _ = hand_backtest(BE100_P, held100, 3, Fraction(0))
    ref = sum(gross100) / sum(t * (1 + g) for t, g in zip(tau100, gross100, strict=True))
    assert ref == BE100_CSTAR
    _, _, net_at, _ = hand_backtest(BE100_P, held100, 3, BE100_CSTAR)
    assert sum(net_at) == 0
    bt100 = run(arr(BE100_P), Momentum(lookback=1), "long_only", 0.0)
    value, status = break_even(bt100.gross, bt100.turnover)
    assert status == "value"
    assert value is not None
    # mean(g) sums 5 terms with partial cancellation (sum |g| / |sum g| ~ 3); each g carries
    # <= 2 EPS relative, each sum m EPS, the quotient one more: 16 m EPS * 3 is generous.
    m = 5
    assert abs(value - float(ref)) <= 16 * m * EPS * 3 * float(ref)


def test_break_even_statuses() -> None:
    # No trades: turnover all zero.
    value, status = break_even(arr([0.01, -0.02, 0.0]), arr([0, 0, 0]))
    assert (value, status) == (None, "no_trades")
    # Loses before costs: the hand example's gross returns are all negative.
    value, status = break_even(arr(HAND_GROSS), arr(HAND_TAU))
    assert (value, status) == (None, "loses_before_costs")
    # mean(g) = 0 exactly also loses before costs (mean(g) <= 0).
    value, status = break_even(arr([0.5, -0.5]), arr([1, 0]))
    assert (value, status) == (None, "loses_before_costs")


def exact_cstar(prices: FloatArray, w: Sequence[int], start: int) -> Fraction:
    """c* in exact rationals from the float prices (each float is an exact rational)."""
    p = [Fraction(x) for x in prices.tolist()]
    held = {t: int(w[t - 1]) for t in range(start - 1, len(p))}
    tau, gross, _, _ = hand_backtest(p, held, start, Fraction(0))
    paid = sum((t * (1 + g) for t, g in zip(tau, gross, strict=True)), Fraction(0))
    return sum(gross, Fraction(0)) / paid


def test_break_even_floats() -> None:
    # At q = 1 and c = float(c*), |mean(R)| <= 4 EPS max(1 + |g|) (plan, "Review changes").
    cases: list[tuple[FloatArray, Strategy, Direction]] = [
        (arr(BE100_P), Momentum(lookback=1), "long_only"),
    ]
    trend = 100 * np.exp(np.cumsum(np.random.default_rng(31).normal(0.003, 0.01, 400)))
    cases.append((trend, Momentum(lookback=5), "long_only"))
    for p, strategy, direction in cases:
        free = run(p, strategy, direction, 0.0)
        cstar = exact_cstar(p, free.positions.tolist(), free.start)
        assert 0 < cstar <= Fraction(5, 100), "fixture: c* must be inside the cost range"
        bt = run(p, strategy, direction, float(cstar))
        m = len(bt.net)
        mean_r = math.fsum(bt.net.tolist()) / m
        mean_abs = math.fsum(abs(x) for x in bt.net.tolist()) / m
        # Each 1 + R_t = (1 - c tau)(1 + g) carries about 3 roundings relative to its size (about
        # 1, not |R_t|: R_t = (1 + R_t) - 1 cancels), and rounding c* to a float moves each term
        # by at most EPS c tau (1 + g); so each R_t is off by at most 4 EPS (1 + |g_t|), and so
        # is their mean (fsum). The plan's first draft scaled this by mean|R|, which ignored the
        # cancellation (measured 6.7e-17 against that bound of 5.7e-18).
        bound = 4 * EPS * max(1 + abs(g) for g in bt.gross.tolist())
        assert abs(mean_r) <= bound, (mean_r, bound, m, mean_abs)
        assert metrics(bt, 1.0).break_even_status == "value"


# ---------------------------------------------------------------------------------------------
# Benchmark closed form (reference 3)
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("seed", [1, 2, 3])
@pytest.mark.parametrize("f", [0, 1, 19, 99])
@pytest.mark.parametrize("cost", [0.0, 0.001, 0.05])
def test_benchmark_closed_form(seed: int, f: int, cost: float) -> None:
    p = random_prices(seed, 400, start=50.0, vol=0.03)
    bt = benchmark(p, f, cost)
    m = len(p) - f - 2
    assert bt.start == f + 2
    assert len(bt.net) == m
    assert bt.ruined_at is None
    # One entry at close f + 1, never traded again.
    assert bt.turnover.tolist() == [1.0] + [0.0] * (m - 1)
    exact = (1 - Fraction(cost)) * Fraction(float(p[-1])) / Fraction(float(p[f + 1]))
    # Higham's gamma_{4m+3}: m products of factors carrying a few roundings each, plus the
    # cost term (plan "Review changes": measured worst 1.8 m EPS).
    k = 4 * m + 3
    gamma = k * EPS / (1 - k * EPS)
    assert abs(bt.equity[-1] - float(exact)) <= gamma * float(exact)


# ---------------------------------------------------------------------------------------------
# Truncation invariance (reference 4)
# ---------------------------------------------------------------------------------------------


def truncation_series() -> list[tuple[str, FloatArray]]:
    out = [(f"random{seed}", random_prices(seed, 300, vol=0.02)) for seed in (101, 102, 103)]
    for name in ("random_walk_prices", "momentum_prices", "mean_reverting_prices"):
        sample = load_sample(name)
        if sample is not None:
            out.append((name, sample))
    return out


@pytest.mark.parametrize(("name", "prices"), truncation_series())
def test_truncation_exhaustive(name: str, prices: FloatArray) -> None:
    # Every t from the first defined signal on: the signals of P[: t + 1] equal the prefix of
    # the full signals, bit for bit (np.array_equal). Shorter prefixes hold no defined signal.
    for strategy in STRATEGIES:
        for direction in DIRECTIONS:

            def fn(x: FloatArray, s: Strategy = strategy, d: Direction = direction) -> SignalArray:
                return signals(x, s, d)

            ts = range(first_signal(strategy), len(prices))
            bad = prefix_mismatches(fn, prices, ts)
            assert bad == [], f"{name} {strategy} {direction}: first mismatches {bad[:5]}"
            # Positions are a pure shift of the signals, so they truncate too.
            full_w = positions(fn(prices))
            for t in ts[:: max(1, len(ts) // 7)]:
                assert np.array_equal(positions(fn(prices[: t + 1])), full_w[: t + 1])
            cuts = [ts[0], ts[len(ts) // 2], ts[-1]]
            assert truncation_invariant(fn, prices, cuts) is True


def test_leaky_fixture_fails() -> None:
    p = random_prices(7, 200, vol=0.02)
    cuts = list(range(20, 199, 15))
    # Sanity of the fixture by the plain loop: it really does look ahead.
    assert prefix_mismatches(leaky_centred_ma, p, range(20, 199, 15)) != []
    assert truncation_invariant(leaky_centred_ma, p, cuts) is False

    def honest(x: FloatArray) -> SignalArray:
        return signals(x, Momentum(lookback=3), "long_short")

    assert truncation_invariant(honest, p, cuts) is True


# ---------------------------------------------------------------------------------------------
# Constant prices (reference 5) and extreme scales
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("level", [123.456, 0.1, 1 / 3, 1.7e308])
def test_constant_prices_trade_once(level: float) -> None:
    p = np.full(80, level, dtype=np.float64)
    for strategy in STRATEGIES:
        for direction in DIRECTIONS:
            s = signals(p, strategy, direction)
            if isinstance(strategy, BuyAndHold):
                assert s.tolist() == [1] * 80
            else:
                # Momentum: exact equality gives 0; the tie band and the sd rule absorb the
                # rounding of window means of equal values.
                assert not s.any(), f"{level} {strategy} {direction}"
            bt = run(p, strategy, direction, 0.001)
            assert int(np.count_nonzero(bt.turnover)) <= 1
            assert np.all(np.isfinite(bt.net))
            assert np.all(np.isfinite(bt.equity))
            assert metrics(bt, 252.0).trades <= 1


def test_extreme_scales() -> None:
    # Multiplying by a power of two is exact (no rounding), so a scale-free engine must give
    # identical signals and returns at ~1e200 (2^664) and ~1e-170 (2^-565) as at ~1. Without
    # the plan's pow2 scaling the squares overflow or the sd underflows to 0.
    rng = np.random.default_rng(55)
    base = np.exp(np.cumsum(rng.normal(0.0, 0.02, 300)))
    for factor in (2.0**664, 2.0**-565):
        scaled = base * factor
        assert np.array_equal(scaled / factor, base), "fixture: the scaling must be exact"
        for strategy in STRATEGIES:
            for direction in DIRECTIONS:
                assert np.array_equal(
                    signals(scaled, strategy, direction), signals(base, strategy, direction)
                ), f"{factor} {strategy} {direction}"
                a = run(base, strategy, direction, 0.001)
                b = run(scaled, strategy, direction, 0.001)
                assert np.array_equal(a.positions, b.positions)
                assert np.array_equal(a.net, b.net)
    # The varying series does produce signals (so the comparison above is not vacuous).
    assert signals(base, MeanReversion(window=20, entry=1.0), "long_short").any()
    assert signals(base, MaCrossover(fast=5, slow=20), "long_short").any()


# ---------------------------------------------------------------------------------------------
# Drawdown (reference 6)
# ---------------------------------------------------------------------------------------------


def test_drawdown_brute_force() -> None:
    # Hand: peak 1.2 then 0.6: 1 - 0.6/1.2 = 0.5, exactly representable after rounding.
    assert max_drawdown(arr([1.0, 0.9, 1.2, 0.6, 1.3])) == 0.5
    # The running maximum starts at equity[0] = 1, so a first loss counts.
    first_loss = arr([1.0, 0.8, 0.9])
    assert max_drawdown(first_loss) == brute_drawdown(first_loss.tolist())
    assert max_drawdown(arr([1.0, 1.1, 1.2])) == 0.0
    rng = np.random.default_rng(2024)
    for _ in range(40):
        m = int(rng.integers(1, 120))
        e = np.concatenate([[1.0], np.cumprod(1 + rng.normal(0.0, 0.03, m))])
        # Exact equality: both evaluate 1 - E_t / peak with the same floats (max is exact).
        assert max_drawdown(e) == brute_drawdown(e.tolist())
    # Through the engine: the metric is the drawdown of the run's own equity path.
    p = random_prices(8, 300, vol=0.02)
    bt = run(p, Momentum(lookback=5), "long_short", 0.002)
    assert metrics(bt, 252.0).max_drawdown == brute_drawdown(bt.equity.tolist())


# ---------------------------------------------------------------------------------------------
# Sign symmetry (reference 7)
# ---------------------------------------------------------------------------------------------


def strictly_reversed(p: FloatArray, q: FloatArray) -> bool:
    """Every pair ordered strictly in p is ordered strictly the other way in q."""
    order = np.argsort(p, kind="stable")
    ps, qs = p[order], q[order]
    for i in range(len(ps) - 1):
        if ps[i] < ps[i + 1] and not qs[i] > qs[i + 1]:
            return False
        if ps[i] == ps[i + 1] and qs[i] != qs[i + 1]:
            return False
    return True


def test_sign_symmetry() -> None:
    rng = np.random.default_rng(77)
    integer_prices = rng.integers(50, 500, 300).astype(np.float64)  # ties included
    walk = random_prices(78, 300, vol=0.02)
    for p in (integer_prices, walk):
        q = 1.0 / p
        assert strictly_reversed(p, q), "fixture: 1/P must reverse the order of P strictly"
        for lookback in (1, 2, 10, 50):
            strategy = Momentum(lookback=lookback)
            s_p = signals(p, strategy, "long_short")
            s_q = signals(q, strategy, "long_short")
            assert np.array_equal(s_q, -s_p)
            bt_p = run(p, strategy, "long_short", 0.001)
            bt_q = run(q, strategy, "long_short", 0.001)
            assert np.array_equal(bt_q.positions, -bt_p.positions)
            # A short through a large rise ruins a run (plan D6) at a point that differs between
            # P and 1/P, so turnover is compared up to the earlier ruin.
            k = min(len(bt_p.turnover), len(bt_q.turnover))
            assert np.array_equal(bt_q.turnover[:k], bt_p.turnover[:k])


# ---------------------------------------------------------------------------------------------
# Annualisation (reference 8)
# ---------------------------------------------------------------------------------------------


def per_period_reference(bt: Backtest) -> dict[str, float]:
    """Per-period metrics from the run's R, tau and w, computed exactly in rationals."""
    r = [Fraction(x) for x in bt.net.tolist()]
    m = len(r)
    mean = sum(r) / m
    var = sum((x - mean) ** 2 for x in r) / (m - 1)
    sd = math.sqrt(var)
    end = Fraction(1)
    for x in r:
        end *= 1 + x
    held = bt.positions[bt.start - 1 : bt.start - 1 + m].tolist()
    exposed = [i for i in range(m) if held[i] != 0]
    return {
        "total_return": float(end - 1),
        "annual_return": float(end) ** (1 / m) - 1,
        "volatility": sd,
        "sharpe": float(mean) / sd,
        "turnover": float(sum(Fraction(x) for x in bt.turnover.tolist()) / m),
        "exposure": len(exposed) / m,
        "hit_rate": sum(1 for i in exposed if r[i] > 0) / len(exposed),
        "trades": float(sum(1 for x in bt.turnover.tolist() if x > 0)),
        "periods": float(m),
    }


def test_annualisation() -> None:
    p = random_prices(9, 500, vol=0.015)
    bt = run(p, MaCrossover(fast=5, slow=20), "long_short", 0.001)
    ref = per_period_reference(bt)
    m = int(ref["periods"])
    one = metrics(bt, 1.0)
    assert one.periods == m
    assert one.trades == ref["trades"]
    assert one.exposure == ref["exposure"]
    assert one.hit_rate == ref["hit_rate"]
    # Floating sums of m terms carry at most about m EPS * sum|x| of rounding; 8 m EPS relative
    # covers the summations, the square root and the divisions. The mean of R can be small
    # beside its terms, so the Sharpe also gets an absolute floor: the rounding of the mean
    # (8 m EPS * max|R|) divided by sd.
    scale = float(np.max(np.abs(bt.net)))
    tol = 8 * m * EPS
    assert abs(one.total_return - ref["total_return"]) <= tol * (1 + abs(ref["total_return"]))
    assert one.annual_return is not None
    assert abs(one.annual_return - ref["annual_return"]) <= tol
    assert abs(one.volatility - ref["volatility"]) <= tol * ref["volatility"]
    assert one.sharpe is not None
    assert abs(one.sharpe - ref["sharpe"]) <= tol * (abs(ref["sharpe"]) + scale / ref["volatility"])
    assert abs(one.turnover - ref["turnover"]) <= tol * ref["turnover"]

    q = 252.0
    many = metrics(bt, q)
    # Scaling by sqrt(q) adds one rounding to each side and the root itself one: 4 EPS.
    root = math.sqrt(q)
    assert many.sharpe is not None
    assert abs(many.sharpe - one.sharpe * root) <= 4 * EPS * abs(one.sharpe * root)
    assert abs(many.volatility - one.volatility * root) <= 4 * EPS * one.volatility * root
    assert abs(many.turnover - one.turnover * q) <= 4 * EPS * one.turnover * q
    # Geometric annualisation E^{q/m} - 1, against the rational end value. E carries at most
    # ~8 m EPS relative error, which the power q/m turns into ~8 q EPS; 4 EPS more for pow.
    assert many.annual_return is not None
    want = (1 + ref["total_return"]) ** (q / m) - 1
    assert abs(many.annual_return - want) <= (8 * q * EPS + 4 * EPS) * (1 + abs(want))
    # Quantities that do not depend on q are unchanged.
    assert many.total_return == one.total_return
    assert many.max_drawdown == one.max_drawdown
    assert (many.exposure, many.hit_rate, many.trades) == (one.exposure, one.hit_rate, one.trades)
    assert (many.break_even, many.break_even_status) == (one.break_even, one.break_even_status)


def test_sharpe_none_without_spread() -> None:
    # Flat strategy on constant prices: every R is 0, sd(R) = 0, Sharpe is None.
    bt = run(np.full(60, 50.0), Momentum(lookback=1), "long_short", 0.001)
    out = metrics(bt, 252.0)
    assert out.sharpe is None
    assert out.hit_rate is None  # no exposure
    assert out.exposure == 0.0
    assert out.break_even_status == "no_trades"


# ---------------------------------------------------------------------------------------------
# Ruin (D6)
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(("jump", "label"), [(14.0, "exact doubling"), (15.0, "more than double")])
def test_ruin_hand_example(jump: float, label: str) -> None:
    # Momentum L = 1, long_short on 10, 9, 8, 7, jump, ...: s_1..s_3 = -1, so w_3 = -1 is the
    # position over (3, 4]. t = 3: g = -(7/8 - 1) = 1/8, E = (1 - c) 9/8 (entry from flat).
    # t = 4: 1 + g = 1 - (jump/7 - 1) = 2 - jump/7 <= 0: ruin at t = 4, equity 0 from there.
    p = arr([10, 9, 8, 7, jump, jump + 1, jump + 2, jump + 3, jump + 4])
    c = 0.01
    bt = run(p, Momentum(lookback=1), "long_short", c)
    assert bt.start == 3
    assert bt.ruined_at == 4, label
    assert len(bt.net) == 2  # the span is cut at the ruin period, which is included
    assert len(bt.equity) == 3
    assert abs(bt.equity[1] - (1 - c) * 9 / 8) <= 8 * 2 * EPS  # two factors, a few roundings
    assert bt.equity[-1] == 0.0
    out = metrics(bt, 1.0)
    assert out.max_drawdown == 1.0
    assert out.total_return == -1.0
    assert out.break_even is None  # review 2026-12-11: no break-even for a ruined run
    assert out.break_even_status == "ruined"
    # Long-only cannot ruin (prices > 0).
    assert run(p, Momentum(lookback=1), "long_only", c).ruined_at is None
