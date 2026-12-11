"""Tests for the overfitting statistics (roadmap 6.3 Slice 1; plan docs/plans/ROADMAP_6_3_PLAN.md).

Every expected value comes from a reference independent of the code under test: closed forms and
Harter's (1961) published table for E[max of N normals], plain-numpy Monte Carlo written here,
hand-computed ranks and p-values, ``scipy.stats`` (spearmanr, norm, binom, skew, kurtosis) and
the worked example of Bailey and Lopez de Prado (2014). Monte Carlo tolerances are stated where
they are used; every seeded run is deterministic, so a tolerance is a width, not a retry budget.
"""

from __future__ import annotations

import contextlib
import itertools
import math
import warnings
from collections.abc import Callable, Iterator, Sequence

import numpy as np
import pytest
from scipy import stats

from simforge.quant.backtest import engine, walk_forward
from simforge.quant.backtest.engine import FloatArray, MaCrossover, Strategy
from simforge.quant.backtest.overfit import (
    RebuildOverflowError,
    dsr,
    expected_max_approx,
    expected_max_normal,
    permutation_null,
    psr,
    rebuild,
    spearman,
    trial_variance,
)

ANY = r"."  # the wording is the implementation's; only a non-empty message is required
Z95 = float(stats.norm.ppf(0.95))  # 1.644854


def band(p: float, reps: int, level: float = 0.999) -> tuple[float, float]:
    """Two-sided binomial acceptance band for a share, exact quantiles (scipy.stats.binom)."""
    lo = stats.binom.ppf((1 - level) / 2, reps, p) / reps
    hi = stats.binom.ppf(1 - (1 - level) / 2, reps, p) / reps
    return float(lo), float(hi)


# ---------------------------------------------------------------------------------------------
# Reference 1: E[max of N standard normals]
# ---------------------------------------------------------------------------------------------


def test_expected_max_closed_forms() -> None:
    # Closed forms: E[max_2] = 1/sqrt(pi), E[max_3] = 3/(2 sqrt(pi)); quadrature error < 1e-10,
    # so 1e-12 is demanded of the value only because quad's real error is far below its bound.
    assert expected_max_normal(1) == 0.0
    assert expected_max_normal(2) == pytest.approx(1 / math.sqrt(math.pi), abs=1e-12)
    assert expected_max_normal(3) == pytest.approx(3 / (2 * math.sqrt(math.pi)), abs=1e-12)


@pytest.mark.parametrize(
    ("n", "harter"), [(4, 1.029375), (5, 1.162964), (10, 1.538753), (100, 2.507594)]
)
def test_expected_max_matches_harter_table(n: int, harter: float) -> None:
    # Harter (1961) tabulates to 6 decimals, so its rounding is at most 5e-7.
    assert expected_max_normal(n) == pytest.approx(harter, abs=5e-7)


def test_expected_max_monte_carlo_n20() -> None:
    rng = np.random.default_rng(20261211)
    reps = 200_000
    best = rng.standard_normal((reps, 20)).max(axis=1)
    se = best.std(ddof=1) / math.sqrt(reps)
    assert abs(best.mean() - expected_max_normal(20)) < 4 * se  # 4 SE: false alarm ~6e-5


def test_expected_max_rejects_below_one_and_is_increasing() -> None:
    for bad in (0, -3):
        with pytest.raises(ValueError, match=ANY):
            expected_max_normal(bad)
        with pytest.raises(ValueError, match=ANY):
            expected_max_approx(bad)
    values = [expected_max_normal(k) for k in range(1, 30)]
    assert all(b > a for a, b in itertools.pairwise(values))


def test_expected_max_approx_none_at_one_and_near_exact_later() -> None:
    assert expected_max_approx(1) is None
    approx = expected_max_approx(100)
    assert approx is not None
    # Phi^-1(0.99) = 2.326348, Phi^-1(1 - 1/(100 e)) from scipy, Euler's constant 0.5772157.
    g = 0.5772156649015329
    ref = (1 - g) * stats.norm.ppf(0.99) + g * stats.norm.ppf(1 - 1 / (100 * math.e))
    assert approx == pytest.approx(float(ref), abs=1e-12)
    # The paper's approximation is accurate to about 0.01 against Harter's 2.507594 at N = 100.
    assert approx == pytest.approx(2.507594, abs=0.03)


# ---------------------------------------------------------------------------------------------
# Reference 2: expected best Sharpe on noise
# ---------------------------------------------------------------------------------------------


def best_sharpe_means(n: int, trials: int, reps: int, seed: int) -> tuple[float, float]:
    """Mean and standard error of the best per-period Sharpe (mean/SD, ddof 1) of ``trials``
    independent i.i.d. N(0,1) series of length n, plain numpy, chunked."""
    rng = np.random.default_rng(seed)
    out = np.empty(reps)
    chunk = 500
    for a in range(0, reps, chunk):
        m = min(chunk, reps - a)
        x = rng.standard_normal((m, trials, n))
        sr = x.mean(axis=2) / x.std(axis=2, ddof=1)
        out[a : a + m] = sr.max(axis=1)
    return float(out.mean()), float(out.std(ddof=1) / math.sqrt(reps))


@pytest.mark.parametrize("trials", [10, 50])
def test_expected_best_sharpe_on_noise(trials: int) -> None:
    n, reps = 250, 20_000
    mean, se = best_sharpe_means(n, trials, reps, seed=600 + trials)
    target = expected_max_normal(trials) / math.sqrt(n)
    # 4 MC standard errors plus 3/n relative: the Sharpe estimate's SD exceeds 1/sqrt(n) by
    # about 1/n relative ((n-1)/(n-3) variance factor), so 3/n is three times the effect.
    assert abs(mean - target) < 4 * se + (3.0 / n) * target


# ---------------------------------------------------------------------------------------------
# Reference 3: Spearman
# ---------------------------------------------------------------------------------------------


def test_spearman_by_hand_without_ties() -> None:
    # x ranks 1..5; y = [10, 30, 20, 50, 40] has ranks [1, 3, 2, 5, 4]; sum d^2 = 0+1+1+1+1 = 4,
    # rho = 1 - 6 * 4 / (5 * 24) = 0.8.
    x = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
    y = np.array([10.0, 30.0, 20.0, 50.0, 40.0])
    assert spearman(x, y) == pytest.approx(0.8, abs=1e-12)


def test_spearman_by_hand_with_ties() -> None:
    # x = [1, 2, 2, 4, 5] -> ranks [1, 2.5, 2.5, 4, 5]; y = [5, 4, 3, 2, 1] -> ranks [5,4,3,2,1].
    # Centre at 3: rx = [-2, -.5, -.5, 1, 2], ry = [2, 1, 0, -1, -2].
    # sum rx ry = -4 -.5 +0 -1 -4 = -9.5; sxx = 4+.25+.25+1+4 = 9.5; syy = 10.
    # rho = -9.5 / sqrt(95).
    x = np.array([1.0, 2.0, 2.0, 4.0, 5.0])
    y = np.array([5.0, 4.0, 3.0, 2.0, 1.0])
    assert spearman(x, y) == pytest.approx(-9.5 / math.sqrt(95.0), abs=1e-12)


def test_spearman_extremes_and_none_cases() -> None:
    x = np.array([3.0, 1.0, 4.0, 1.5, 9.0, 2.6])
    assert spearman(x, x * 7 + 1) == pytest.approx(1.0, abs=1e-15)
    assert spearman(x, -np.exp(x)) == pytest.approx(-1.0, abs=1e-15)
    assert spearman(np.array([1.0, 2.0]), np.array([2.0, 1.0])) is None
    assert spearman(np.array([]), np.array([])) is None
    assert spearman(np.array([1.0, 1.0, 1.0]), np.array([1.0, 2.0, 3.0])) is None
    assert spearman(np.array([1.0, 2.0, 3.0]), np.array([4.0, 4.0, 4.0])) is None
    with pytest.raises(ValueError, match=ANY):
        spearman(np.array([1.0, 2.0, 3.0]), np.array([1.0, 2.0]))


@pytest.mark.parametrize("seed", range(5))
def test_spearman_agrees_with_scipy(seed: int) -> None:
    rng = np.random.default_rng(seed)
    x = rng.normal(size=40)
    y = 0.5 * x + rng.normal(size=40)
    y[:6] = y[0]  # ties
    x[10:14] = x[10]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        expected = float(stats.spearmanr(x, y).statistic)
    assert spearman(x, y) == pytest.approx(expected, abs=1e-12)


# ---------------------------------------------------------------------------------------------
# rebuild
# ---------------------------------------------------------------------------------------------


@contextlib.contextmanager
def quiet() -> Iterator[None]:
    """Silence numpy's overflow RuntimeWarning (pytest turns warnings into errors)."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        yield


def test_rebuild_by_hand_and_overflow() -> None:
    out = rebuild(100.0, np.array([0.1, -0.5, 1.0]))
    assert out == pytest.approx([100.0, 110.0, 55.0, 110.0], abs=1e-12)
    with quiet(), pytest.raises(RebuildOverflowError):
        rebuild(1e300, np.array([1e5, 1e5]))  # 1e300 * 1e10 overflows to inf
    with pytest.raises(RebuildOverflowError):
        rebuild(100.0, np.array([-1.0, 0.5]))  # a price of exactly 0 is not positive


# ---------------------------------------------------------------------------------------------
# permutation_null unit behaviour
# ---------------------------------------------------------------------------------------------


def toy_prices(seed: int = 3, n: int = 60) -> FloatArray:
    rng = np.random.default_rng(seed)
    return 100.0 * np.exp(np.cumsum(rng.normal(0.0, 0.01, n)))


def largest_step_rise(p: FloatArray) -> float | None:
    """A cheap deterministic 'search': the log of the first-to-last price ratio is order-free,
    so use something order-dependent instead: the largest single-step rise."""
    return float(np.max(p[1:] / p[:-1]))


def test_same_seed_identical_and_seed_matters() -> None:
    p = toy_prices()
    a = permutation_null(p, len(p), lambda q: float(q[len(q) // 2]), 30, seed=5)
    b = permutation_null(p, len(p), lambda q: float(q[len(q) // 2]), 30, seed=5)
    c = permutation_null(p, len(p), lambda q: float(q[len(q) // 2]), 30, seed=6)
    assert a.observed == b.observed
    assert np.array_equal(a.values, b.values)
    assert a.p_value == b.p_value
    assert not np.array_equal(a.values, c.values)


def test_observed_is_search_on_rebuilt_prices_in_original_order() -> None:
    p = toy_prices()
    g = p[1:] / p[:-1] - 1.0
    res = permutation_null(p, len(p), largest_step_rise, 10, seed=1)
    assert res.observed == largest_step_rise(rebuild(float(p[0]), g))
    assert res.observed == pytest.approx(largest_step_rise(p), abs=1e-12)


def test_p_value_by_hand_on_tiny_deterministic_search() -> None:
    # Prices 100, 110, 99, 99*1.5: returns g = [0.1, -0.1, 0.5]. The search is the final price,
    # which is P0 * prod(1 + g): permutation-invariant, so every null value equals the observed
    # value up to rounding. Use the first rebuilt price instead: P_1 = 100 (1 + g_perm[0]),
    # which takes the values 110, 90, 150 (each with probability 1/3). Observed = 110.
    # Replicate by hand with the same stream: B draws of rng.permutation(3).
    p = np.array([100.0, 110.0, 99.0, 148.5])
    reps, seed = 40, 11
    res = permutation_null(p, 4, lambda q: float(q[1]), reps, seed)
    rng = np.random.Generator(np.random.PCG64(seed))
    g = np.array([0.1, -0.1, 0.5])
    hand = [100.0 * (1.0 + g[rng.permutation(3)][0]) for _ in range(reps)]
    exceed = sum(v >= 110.0 - 1e-9 for v in hand)
    assert res.observed == pytest.approx(110.0, abs=1e-9)
    assert res.exceed == exceed
    assert res.p_value == (1 + exceed) / (reps + 1)
    assert np.allclose(res.values, hand, atol=1e-9)
    assert res.undefined == 0


def test_observed_none_gives_no_p_and_undefined_are_counted() -> None:
    p = toy_prices()
    none_obs = permutation_null(p, len(p), lambda q: None, 5, seed=0)
    assert none_obs.observed is None
    assert none_obs.p_value is None
    assert none_obs.undefined == 5
    assert len(none_obs.values) == 0
    assert none_obs.exceed == 0

    calls = {"n": 0}

    def sometimes(q: FloatArray) -> float | None:
        calls["n"] += 1
        # The first call is the observed one; null calls alternate undefined / 0.5.
        if calls["n"] == 1:
            return 0.5
        return None if calls["n"] % 2 == 0 else 0.5

    res = permutation_null(p, len(p), sometimes, 6, seed=0)
    assert res.undefined == 3
    assert len(res.values) == 3
    assert res.exceed == 3  # 0.5 >= 0.5 counts (ties count against the strategy)
    assert res.p_value == (1 + 3) / 7  # undefined replications count as below, never exceed


def test_only_prefix_before_train_end_is_used() -> None:
    p = toy_prices(n=80)
    t = 50
    dirty = p.copy()
    dirty[t:] = np.nan
    dirty2 = p.copy()
    dirty2[t:] = 1e300

    def search(q: FloatArray) -> float | None:
        return float(np.max(np.abs(np.diff(np.log(q)))) + q[len(q) // 2])

    clean = permutation_null(p[:t], t, search, 20, seed=9)
    for d in (dirty, dirty2, p):
        res = permutation_null(d, t, search, 20, seed=9)
        assert res.observed == clean.observed
        assert np.array_equal(res.values, clean.values)
        assert res.p_value == clean.p_value


def test_permutation_null_argument_checks_and_overflow() -> None:
    p = toy_prices()
    with pytest.raises(ValueError, match=ANY):
        permutation_null(p, len(p), largest_step_rise, 0, 1)
    with pytest.raises(ValueError, match=ANY):
        permutation_null(p, 2, largest_step_rise, 5, 1)
    with pytest.raises(ValueError, match=ANY):
        permutation_null(p, len(p) + 1, largest_step_rise, 5, 1)
    huge = np.array([1.0, 1e150, 1e300, 1e150, 1e300, 1e150])
    # Returns are 1e150-1, 1e150-1, ...: the observed order itself overflows when rebuilt.
    with quiet(), pytest.raises(RebuildOverflowError):
        permutation_null(huge, len(huge), largest_step_rise, 5, 1)


# ---------------------------------------------------------------------------------------------
# Reference 4: permutation p-value size on i.i.d. noise (MA-crossover grid, 6.2 machinery)
# ---------------------------------------------------------------------------------------------

N_PRICES = 300
B = 99
GRID = [MaCrossover(f, s) for f in (3, 8) for s in (20, 60)]  # 2 x 2: runtime (see tests)


def make_search(configs: Sequence[Strategy]) -> Callable[[FloatArray], float | None]:
    start = walk_forward.span_start(configs)

    def search(prices: FloatArray) -> float | None:
        grid = walk_forward.positions_grid(prices, configs, "long_short")
        end = len(prices)
        fold = walk_forward.Fold(start, end, end, end)
        sel = walk_forward.select(prices, grid, 0.001, [fold], start)
        v = sel.train_sharpe[sel.chosen[0], 0]
        return None if np.isnan(v) else float(v)

    return search


def false_alarm_share(configs: Sequence[Strategy], runs: int, seed: int) -> float:
    search = make_search(configs)
    rng = np.random.default_rng(seed)
    hits = 0
    for r in range(runs):
        prices = 100.0 * np.exp(np.cumsum(rng.normal(0.0, 0.01, N_PRICES)))
        res = permutation_null(prices, len(prices), search, B, seed=1000 + r)
        assert res.p_value is not None
        hits += res.p_value <= 0.05
    return hits / runs


def test_permutation_p_value_size_on_iid_noise() -> None:
    runs = 400
    # Valid by exchangeability: P(p <= 0.05) <= 0.05. Exact binomial one-sided 99.9 % bound
    # for 400 runs: at most binom.ppf(0.999, 400, 0.05)/400 of runs may reject.
    bound = float(stats.binom.ppf(0.999, runs, 0.05)) / runs
    assert false_alarm_share(GRID, runs, seed=424242) <= bound


def test_permutation_p_value_size_with_tied_settings() -> None:
    # Duplicated identical configurations give exactly tied in-sample Sharpe ratios; ties
    # change neither the best value nor validity.
    runs = 200
    bound = float(stats.binom.ppf(0.999, runs, 0.05)) / runs
    assert false_alarm_share(GRID[:2] + GRID[:2], runs, seed=77) <= bound


# ---------------------------------------------------------------------------------------------
# psr and dsr
# ---------------------------------------------------------------------------------------------


def test_psr_published_example_bailey_lopez_de_prado_2014() -> None:
    # Annual SR 2.5, q = 250, n = 1250 daily periods, N = 100 trials, annual V = 0.5 (per period
    # V/q), skew -3, kurtosis 10 (not excess), the paper's E[max] approximation: DSR = 0.9004.
    def value(q: int) -> float:
        approx = expected_max_approx(100)
        assert approx is not None
        sr0 = math.sqrt(0.5 / q) * approx
        out = psr(2.5 / math.sqrt(q), sr0, 1250, -3.0, 10.0)
        assert out is not None
        return out

    assert value(250) == pytest.approx(0.9004, abs=5e-5)  # 4 decimals: half a unit of the last
    assert value(252) == pytest.approx(0.8997, abs=5e-5)  # conventions matter


def test_psr_normal_moments_denominator_is_lo() -> None:
    # skew 0, kurtosis 3: 1 - 0 + 2 SR^2 / 4 = 1 + SR^2 / 2 exactly, so PSR is a plain Phi.
    for sr, bench, n in [(0.1, 0.0, 500), (0.25, 0.05, 60), (-0.3, -0.1, 20)]:
        direct = stats.norm.cdf((sr - bench) * math.sqrt(n - 1) / math.sqrt(1 + sr * sr / 2))
        assert psr(sr, bench, n, 0.0, 3.0) == pytest.approx(float(direct), abs=1e-12)


def test_psr_none_cases() -> None:
    assert psr(0.1, 0.0, 1, 0.0, 3.0) is None
    assert psr(0.1, 0.0, 0, 0.0, 3.0) is None
    # kurt = 1 + skew^2 makes the bracket (1 - skew SR / 2)^2; zero at SR = 2 / skew.
    skew = 0.5
    assert psr(2.0 / skew, 0.0, 100, skew, 1.0 + skew * skew) is None
    # Away from the singularity the value is defined and in [0, 1].
    v = psr(1.0, 0.0, 100, skew, 1.0 + skew * skew)
    assert v is not None
    assert 0.0 <= v <= 1.0


def moments(x: FloatArray) -> tuple[FloatArray, FloatArray, FloatArray]:
    """Per-row Sharpe, biased skewness and (non-excess) kurtosis via scipy."""
    sr = x.mean(axis=-1) / x.std(axis=-1, ddof=1)
    sk = np.asarray(stats.skew(x, axis=-1, bias=True), dtype=np.float64)
    ku = np.asarray(stats.kurtosis(x, axis=-1, fisher=False, bias=True), dtype=np.float64)
    return sr, sk, ku


def test_psr_calibration_on_iid_normal() -> None:
    n, reps, true_sr = 500, 20_000, 0.1
    rng = np.random.default_rng(7)
    x = rng.normal(true_sr, 1.0, size=(reps, n))
    sr, sk, ku = moments(x)
    hits = 0
    for s, a, k in zip(sr, sk, ku, strict=True):
        v = psr(float(s), true_sr, n, float(a), float(k))
        assert v is not None
        hits += v > 0.95
    share = hits / reps
    lo, hi = band(0.05, reps)
    # 99.9 % binomial band widened by 0.5 % for the asymptotic (finite-n) gap.
    assert lo - 0.005 <= share <= hi + 0.005


def best_of_trials(n: int, trials: int, reps: int, seed: int) -> tuple[FloatArray, ...]:
    """For each replication the best of ``trials`` independent N(0,1) series by Sharpe, with
    that series' skewness and kurtosis (biased, non-excess)."""
    rng = np.random.default_rng(seed)
    sr_out, sk_out, ku_out = [], [], []
    chunk = 1000
    for a in range(0, reps, chunk):
        m = min(chunk, reps - a)
        x = rng.standard_normal((m, trials, n))
        i = (x.mean(axis=2) / x.std(axis=2, ddof=1)).argmax(axis=1)
        best = x[np.arange(m), i]  # (m, n): moments only for the winners
        sr, sk, ku = moments(best)
        sr_out.append(sr)
        sk_out.append(sk)
        ku_out.append(ku)
    return np.concatenate(sr_out), np.concatenate(sk_out), np.concatenate(ku_out)


def dsr_positive_share(trials: int, seed: int) -> float:
    n, reps = 500, 20_000
    sr, sk, ku = best_of_trials(n, trials, reps, seed)
    known = dsr(0.0, n, 0.0, 3.0, trials, 1.0 / n)  # carries SR0 for known V = 1/n
    assert known.benchmark is not None
    hits = 0
    for s, a, k in zip(sr, sk, ku, strict=True):
        v = psr(float(s), known.benchmark, n, float(a), float(k))
        assert v is not None
        hits += v > 0.95
    return hits / reps


def test_dsr_false_positive_rate_n1() -> None:
    share = dsr_positive_share(1, seed=81)
    lo, hi = band(0.05, 20_000)
    assert lo - 0.005 <= share <= hi + 0.005


def test_dsr_false_positive_rate_n10_known_variance() -> None:
    # P(DSR > 0.95) = 1 - Phi(E[max_10] + z_0.95)^10 = 0.00725 on N = 10 independent noise trials
    # (the reference is closed-form in scipy's norm.cdf and Harter's E[max_10] = 1.538753).
    target = 1.0 - float(stats.norm.cdf(1.538753 + 1.644854)) ** 10
    assert target == pytest.approx(0.00725, abs=2e-4)
    share = dsr_positive_share(10, seed=82)
    lo, hi = band(target, 20_000)
    assert lo <= share <= hi


def test_dsr_n1_equals_psr_zero_and_requires_variance() -> None:
    d = dsr(0.12, 300, -0.2, 3.5, 1, None)
    assert d.benchmark == 0.0
    assert d.expected_max == 0.0
    assert d.expected_max_approx is None
    assert d.dsr == psr(0.12, 0.0, 300, -0.2, 3.5)
    assert d.dsr is not None
    none = dsr(0.12, 300, -0.2, 3.5, 10, None)
    assert none.dsr is None
    assert none.benchmark is None
    assert none.variance is None
    assert none.expected_max == pytest.approx(1.538753, abs=5e-7)
    some = dsr(0.12, 300, 0.0, 3.0, 10, 0.0004)
    assert some.benchmark == pytest.approx(0.02 * 1.538753, abs=1e-8)
    assert some.benchmark is not None
    assert some.dsr == pytest.approx(
        float(
            stats.norm.cdf((0.12 - some.benchmark) * math.sqrt(299) / math.sqrt(1 + 0.12**2 / 2))
        ),
        abs=1e-12,
    )
    with pytest.raises(ValueError, match=ANY):
        dsr(0.1, 100, 0.0, 3.0, 5, -1.0)
    with pytest.raises(ValueError, match=ANY):
        dsr(0.1, 100, 0.0, 3.0, 5, float("nan"))


def test_trial_variance_by_hand() -> None:
    # values 1, 2, 4: mean 7/3, squared deviations 16/9 + 1/9 + 25/9 = 42/9, /2 = 7/3.
    assert trial_variance(np.array([1.0, 2.0, 4.0])) == pytest.approx(7.0 / 3.0, abs=1e-14)
    # Non-finite entries are dropped (undefined Sharpe ratios).
    assert trial_variance(np.array([1.0, np.nan, 2.0, 4.0, np.inf])) == pytest.approx(
        7.0 / 3.0, abs=1e-14
    )
    assert trial_variance(np.array([1.0, np.nan])) is None
    assert trial_variance(np.array([])) is None
    assert trial_variance(np.array([5.0, 5.0])) == 0.0


def test_engine_import_used() -> None:
    # Guard: the 6.2 machinery the size test relies on is the engine's, not a copy.
    assert engine.first_signal(MaCrossover(2, 20)) == 19


def test_non_finite_inputs_are_refused() -> None:
    """Reject non-finite values at the boundary (studio standard), not a silent 1.0 or NaN."""
    with pytest.raises(ValueError, match="finite"):
        spearman(np.array([1.0, np.nan, 3.0, 4.0]), np.array([1.0, 2.0, 3.0, 4.0]))
    with pytest.raises(ValueError, match="finite"):
        psr(float("nan"), 0.0, 100, 0.0, 3.0)
    with pytest.raises(ValueError, match="finite"):
        psr(0.1, 0.0, 100, float("inf"), 3.0)


def test_dsr_wrapper_equals_psr_at_its_benchmark() -> None:
    """dsr(...).dsr is PSR at SR0 = sqrt(V) E[max_N Z] (hand composition of the two pieces)."""
    d = dsr(0.12, 500, -0.4, 4.5, 25, 0.0021)
    sr0 = math.sqrt(0.0021) * expected_max_normal(25)
    assert d.benchmark == sr0
    assert d.dsr == psr(0.12, sr0, 500, -0.4, 4.5)
