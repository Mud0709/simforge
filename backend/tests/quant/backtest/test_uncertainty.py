"""Tests for the Sharpe uncertainty module (roadmap 6.2 Slice 1; docs/plans/ROADMAP_6_2_PLAN.md).

Independent references: the exact distribution of the Sharpe estimate under i.i.d. normal
returns (noncentral t, ``scipy.stats.nct``), a seeded Monte Carlo of Student-t returns, hand
arithmetic, ``scipy.stats`` moments, a chi-square goodness-of-fit and a brute-force drawdown.

Two groups are labelled INVARIANTS OF THE CODE PATH, not independent results: the draw-order
checks of ``bootstrap_indices`` (they replay the documented order of random draws) and the
recomputation of ``bootstrap`` from one ``bootstrap_indices`` call with the same seed.
"""

from __future__ import annotations

import math

import numpy as np
import pytest
from scipy import stats

from simforge.quant.backtest.uncertainty import (
    Z95,
    BootstrapResult,
    Moments,
    _row_stats,
    bootstrap,
    bootstrap_indices,
    default_block,
    lo_se,
    mertens_se,
    moments,
    normal_interval,
)

EPS = float(np.finfo(np.float64).eps)  # machine epsilon 2^-52


def _exact_sharpe_sd(n: int, sr0: float) -> float:
    """SD of the per-period Sharpe estimate: sqrt(n) * SRhat ~ noncentral t, n - 1 df."""
    return math.sqrt(float(stats.nct(n - 1, math.sqrt(n) * sr0).var()) / n)


# ---------------------------------------------------------------- 1. Lo against the exact SD
@pytest.mark.parametrize("n", [50, 250, 1000])
@pytest.mark.parametrize("sr0", [0.0, 0.1])
def test_lo_se_matches_exact_noncentral_t_sd(n: int, sr0: float) -> None:
    exact = _exact_sharpe_sd(n, sr0)
    # Relative 3/n: Lo is asymptotic; the exact SE differs by O(1/n) relative (about 1/n at SR0=0).
    assert lo_se(sr0, n) == pytest.approx(exact, rel=3.0 / n)


@pytest.mark.parametrize("n", [50, 250, 1000])
def test_noncentral_t_reference_closed_form_at_zero(n: int) -> None:
    closed = math.sqrt((n - 1) / ((n - 3) * n))
    # Both are exact for SR0 = 0; only floating-point rounding of the library separates them.
    assert _exact_sharpe_sd(n, 0.0) == pytest.approx(closed, rel=1e-9)


# ------------------------------------------------------------- 2. Mertens against Lo and MC
@pytest.mark.parametrize("sr", [0.0, 0.05, 0.1, 0.5, -0.3, 2.0])
@pytest.mark.parametrize("n", [10, 250])
def test_mertens_equals_lo_at_normal_moments(sr: float, n: int) -> None:
    # Algebraically identical; allow 4 ulps for the different order of operations.
    assert math.isclose(mertens_se(sr, 0.0, 3.0, n), lo_se(sr, n), rel_tol=4 * EPS, abs_tol=0.0)


def _mc_sharpe_sd(draw, mu: float, sigma: float, n: int, reps: int, seed: int) -> float:
    """SD of the per-period Sharpe estimate over reps samples of mu + sigma * Z, chunked."""
    rng = np.random.default_rng(seed)
    chunk = 5_000
    srs = np.empty(reps)
    for k in range(0, reps, chunk):
        x = mu + sigma * draw(rng, (chunk, n))
        srs[k : k + chunk] = x.mean(axis=1) / x.std(axis=1, ddof=1)
    return float(srs.std(ddof=1))


def _std_laplace(rng: np.random.Generator, size: tuple[int, int]) -> np.ndarray:
    return rng.laplace(0.0, 1.0 / math.sqrt(2.0), size=size)  # Laplace(b) has variance 2b^2


def _std_chi2_5(rng: np.random.Generator, size: tuple[int, int]) -> np.ndarray:
    return (rng.chisquare(5, size=size) - 5.0) / math.sqrt(10.0)  # mean 5, variance 10


# Population moments: Laplace skew 0, kurtosis 6; chi-square(5) skew sqrt(8/5), kurtosis
# 3 + 12/5. Both have every moment finite, so the finite-n gap is O(1/n). (Student-t with
# 5 df was tried first: its 8th moment is infinite and the gap closes far more slowly,
# observed 3.6 % at n = 500, 1.5 % at n = 2,000, 0.3 % at n = 8,000.)
@pytest.mark.parametrize(
    ("draw", "skew", "kurt", "seed"),
    [(_std_laplace, 0.0, 6.0, 20261211), (_std_chi2_5, math.sqrt(8.0 / 5.0), 3.0 + 12.0 / 5.0, 5)],
)
def test_mertens_matches_monte_carlo_and_lo_does_not(
    draw, skew: float, kurt: float, seed: int
) -> None:
    n, reps, sr0 = 500, 100_000, 0.5  # SR 0.5 makes the kurtosis and skew terms large
    mc_sd = _mc_sharpe_sd(draw, sr0, 1.0, n, reps, seed)
    # Monte Carlo SD error is 1/sqrt(2R) relative (4 sigma) plus 3/n for the finite-n gap.
    tol = 4.0 / math.sqrt(2 * reps) + 3.0 / n
    assert mertens_se(sr0, skew, kurt, n) == pytest.approx(mc_sd, rel=tol)
    # Power: Lo's SE (normal moments) is outside the same band, so the test tells them apart.
    assert lo_se(sr0, n) != pytest.approx(mc_sd, rel=tol)


# ----------------------------------------------------------------------- 3. Hand examples
def test_lo_se_by_hand() -> None:
    # SR 0.2, n 100: 1 + 0.04/2 = 1.02
    assert lo_se(0.2, 100) == pytest.approx(math.sqrt(1.02 / 100), rel=1e-14)  # one sqrt


def test_mertens_se_by_hand() -> None:
    # SR 0.2, skew -0.5, kurt 5, n 100: 1 + 0.02 + 0.1 + (5 - 3) * 0.04 / 4 = 1.14
    assert mertens_se(0.2, -0.5, 5.0, 100) == pytest.approx(math.sqrt(1.14 / 100), rel=1e-14)


def test_mertens_se_negative_variance_clamps_to_zero() -> None:
    # SR 2, skew 3, kurt 3: 1 + 2 - 6 = -3 < 0, inconsistent moments, clamped.
    assert mertens_se(2.0, 3.0, 3.0, 100) == 0.0


# --------------------------------------------------------------------------- 4. moments()
def test_moments_match_scipy_and_numpy() -> None:
    rng = np.random.default_rng(7)
    r = rng.normal(0.001, 0.02, size=300) ** 3 * 1e4 + rng.normal(0.0, 0.01, size=300)
    m = moments(r)
    assert isinstance(m, Moments)
    assert m.n == 300
    tol = 1e-12  # float64 sums over 300 terms agree to about 1e-14; 1e-12 leaves margin
    assert m.mean == pytest.approx(float(np.mean(r)), rel=tol)
    assert m.sd == pytest.approx(float(np.std(r, ddof=1)), rel=tol)
    assert m.sharpe == pytest.approx(float(np.mean(r) / np.std(r, ddof=1)), rel=tol)
    assert m.skew == pytest.approx(float(stats.skew(r)), rel=tol)  # biased, population moments
    assert m.kurt == pytest.approx(float(stats.kurtosis(r, fisher=False)), rel=tol)  # raw


def test_moments_none_for_constant_and_short() -> None:
    assert moments(np.full(10, 0.01)) is None
    assert moments(np.zeros(10)) is None
    assert moments(np.array([0.01, 0.02, -0.01])) is None
    assert moments(np.array([])) is None
    assert moments(np.array([0.01, 0.02, -0.01, 0.005])) is not None


# ----------------------------------------------------------- 5. interval and default block
def test_normal_interval_values() -> None:
    assert abs(Z95 - 1.959963984540054) < 1e-12  # known quantile, 16 digits
    lo, hi = normal_interval(1.0, 0.5, z=2.0)
    assert (lo, hi) == (0.0, 2.0)
    lo, hi = normal_interval(0.3, 0.1)
    assert lo == pytest.approx(0.3 - Z95 * 0.1, rel=1e-14)
    assert hi == pytest.approx(0.3 + Z95 * 0.1, rel=1e-14)


@pytest.mark.parametrize(
    ("n", "b"),
    [(1, 1), (2, 2), (8, 2), (9, 3), (27, 3), (28, 4), (64, 4), (65, 5), (1000, 10), (1001, 11)],
)
def test_default_block_values(n: int, b: int) -> None:
    assert default_block(n) == b


def test_default_block_is_smallest_cube_cover() -> None:
    for n in range(1, 5001):
        b = default_block(n)
        assert b**3 >= n > (b - 1) ** 3


# ------------------------------------------------------------------- 6. bootstrap_indices
def test_block_one_indices_equal_iid_draws() -> None:
    # INVARIANT OF THE CODE PATH (documented draw order), not an independent result.
    got = bootstrap_indices(37, 1, 50, np.random.default_rng(5))
    want = np.random.default_rng(5).integers(0, 37, size=(50, 37))
    assert got.shape == (50, 37)
    assert np.array_equal(got, want)


def test_block_one_counts_are_uniform_chi_square() -> None:
    n, reps = 20, 5000
    idx = bootstrap_indices(n, 1, reps, np.random.default_rng(12345))
    counts = np.bincount(idx.ravel(), minlength=n)
    # Fixed seed; false-alarm rate 0.001 for a true uniform (a stated, not tuned, level).
    assert stats.chisquare(counts).pvalue > 0.001


def _replay(n: int, block: float, reps: int, seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Replay the documented draw order: starts, then u; returns (indices, new-block flags)."""
    rng = np.random.default_rng(seed)
    starts = rng.integers(0, n, size=(reps, n))
    u = rng.random((reps, n))
    new = u < 1.0 / block
    new[:, 0] = True
    idx = np.empty((reps, n), dtype=np.int64)
    idx[:, 0] = starts[:, 0]
    for t in range(1, n):
        idx[:, t] = np.where(new[:, t], starts[:, t], (idx[:, t - 1] + 1) % n)
    return idx, new


def test_indices_follow_documented_construction() -> None:
    # INVARIANT OF THE CODE PATH: exact agreement with a plain-loop replay of the stated rule.
    n, reps, seed = 40, 30, 99
    got = bootstrap_indices(n, 4.0, reps, np.random.default_rng(seed))
    want, _ = _replay(n, 4.0, reps, seed)
    assert np.array_equal(got, want)


def test_block_lengths_are_geometric_with_mean_block() -> None:
    # INVARIANT OF THE CODE PATH: block boundaries are read from the replayed uniforms.
    n, reps, seed, block = 2000, 50, 321, 5.0
    got = bootstrap_indices(n, block, reps, np.random.default_rng(seed))
    idx, new = _replay(n, block, reps, seed)
    assert np.array_equal(got, idx)  # ties the replayed boundaries to the code's output
    lengths: list[int] = []
    for row in new:
        starts = np.flatnonzero(row)
        lengths.extend(np.diff(starts).tolist())  # excludes each row's final, cut block
    arr = np.asarray(lengths, dtype=float)
    p = 1.0 / block
    sd = math.sqrt(1.0 - p) / p  # geometric SD
    se = sd / math.sqrt(arr.size)
    # 4 standard errors of the mean; truncation by the series end is negligible at n = 2000.
    assert abs(arr.mean() - block) < 4 * se


def test_wrap_round_increments_by_one_modulo_n() -> None:
    # INVARIANT OF THE CODE PATH: every non-start step is previous + 1 (mod n).
    n, reps, seed, block = 10, 200, 8, 5.0
    got = bootstrap_indices(n, block, reps, np.random.default_rng(seed))
    _, new = _replay(n, block, reps, seed)
    cont = ~new[:, 1:]
    step = (got[:, 1:] - got[:, :-1]) % n
    assert np.all(step[cont] == 1)
    wrapped = cont & (got[:, :-1] == n - 1)
    assert wrapped.any()  # the wrap n - 1 -> 0 actually occurs in this sample
    assert np.all(got[:, 1:][wrapped] == 0)


def test_indices_seed_behaviour() -> None:
    a = bootstrap_indices(30, 3.0, 20, np.random.default_rng(1))
    b = bootstrap_indices(30, 3.0, 20, np.random.default_rng(1))
    c = bootstrap_indices(30, 3.0, 20, np.random.default_rng(2))
    assert np.array_equal(a, b)
    assert not np.array_equal(a, c)
    assert a.min() >= 0
    assert a.max() <= 29


# ---------------------------------------------------------------------------- 7. bootstrap
def _is_constant(x: np.ndarray) -> np.ndarray:
    sd = x.std(axis=1, ddof=1)
    return sd <= 8 * EPS * np.abs(x).max(axis=1)


def _drawdown(x: np.ndarray) -> float:
    """Brute-force maximum drawdown of E = [1, cumprod(1 + x)], one running max in a loop."""
    peak, worst, equity = 1.0, 0.0, 1.0
    for v in x:
        equity *= 1.0 + float(v)
        peak = max(peak, equity)
        worst = max(worst, 1.0 - equity / peak)
    return worst


def _reference(
    r: np.ndarray, block: float, reps: int, seed: int
) -> tuple[int, dict[str, tuple[float, float]]]:
    """Recompute the bootstrap from one bootstrap_indices call (valid when n * reps <= 1e6)."""
    idx = bootstrap_indices(len(r), block, reps, np.random.default_rng(seed))
    x = r[idx]
    ok = ~_is_constant(x)
    xs = x[ok]
    mean = xs.mean(axis=1)
    sharpe = mean / xs.std(axis=1, ddof=1)
    dd = np.array([_drawdown(row) for row in xs])
    out = {
        k: (float(np.quantile(v, 0.025)), float(np.quantile(v, 0.975)))
        for k, v in {"mean": mean, "sharpe": sharpe, "max_drawdown": dd}.items()
    }
    return int((~ok).sum()), out


def _normal_returns(n: int, seed: int) -> np.ndarray:
    return np.random.default_rng(seed).normal(0.001, 0.01, size=n)


def test_bootstrap_matches_by_hand_recomputation() -> None:
    # INVARIANT OF THE CODE PATH (single indices call), with an independent drawdown.
    r = _normal_returns(200, 11)
    res = bootstrap(r, 5.0, 1000, 77)
    assert isinstance(res, BootstrapResult)
    assert (res.reps, res.block) == (1000, 5.0)
    constant, ref = _reference(r, 5.0, 1000, 77)
    assert res.constant == constant == 0
    # Same indices; sums are in a different order only, so rounding stays below 1e-10 relative.
    for name in ("mean", "sharpe", "max_drawdown"):
        got = getattr(res, name)
        assert got is not None
        assert got == pytest.approx(ref[name], rel=1e-10, abs=1e-14)


def test_bootstrap_chunked_matches_sequential_chunk_draws() -> None:
    # INVARIANT OF THE CODE PATH: n * reps > 1e6 so chunks of 1_000_000 // n = 500 rows.
    n, reps, block, seed = 2000, 1200, 8.0, 3
    r = _normal_returns(n, 21)
    rng = np.random.default_rng(seed)
    rows = max(1, 1_000_000 // n)
    sharpes: list[np.ndarray] = []
    for k in range(0, reps, rows):
        x = r[bootstrap_indices(n, block, min(rows, reps - k), rng)]
        sharpes.append(x.mean(axis=1) / x.std(axis=1, ddof=1))
    s = np.concatenate(sharpes)
    res = bootstrap(r, block, reps, seed)
    assert res.sharpe is not None
    want = (float(np.quantile(s, 0.025)), float(np.quantile(s, 0.975)))
    assert res.sharpe == pytest.approx(want, rel=1e-10)  # same draws, summation order only


def test_bootstrap_seed_reproduces_and_intervals_ordered() -> None:
    r = _normal_returns(150, 4)
    a = bootstrap(r, 4.0, 400, 9)
    b = bootstrap(r, 4.0, 400, 9)
    c = bootstrap(r, 4.0, 400, 10)
    assert a == b  # exact equality of every field
    assert a != c
    for iv in (a.sharpe, a.mean, a.max_drawdown):
        assert iv is not None
        assert iv[0] <= iv[1]
    assert a.max_drawdown is not None
    assert 0.0 <= a.max_drawdown[0] <= a.max_drawdown[1] <= 1.0


def test_bootstrap_interval_contains_sample_sharpe() -> None:
    n = 2000
    r = _normal_returns(n, 5)
    res = bootstrap(r, float(default_block(n)), 2000, 1)
    sample_sharpe = float(r.mean() / r.std(ddof=1))
    assert res.sharpe is not None
    # Bootstrap distribution is centred near the sample Sharpe (fixed seed, no coverage claim).
    assert res.sharpe[0] < sample_sharpe < res.sharpe[1]


def test_bootstrap_constant_series_gives_no_intervals() -> None:
    res = bootstrap(np.full(30, 0.01), 3.0, 100, 1)
    assert res.constant == 100
    assert res.sharpe is None
    assert res.mean is None
    assert res.max_drawdown is None


def test_bootstrap_many_constant_resamples_gives_no_intervals() -> None:
    n, reps = 50, 500
    r = np.zeros(n)
    r[0] = 0.01
    idx = bootstrap_indices(n, 1.0, reps, np.random.default_rng(6))
    x = r[idx]
    expected = int((x == x[:, [0]]).all(axis=1).sum())  # rows with no spread
    assert expected > 0.01 * reps  # (49/50)^50 is about 0.36, far above 1 %
    res = bootstrap(r, 1.0, reps, 6)
    assert res.constant == expected
    assert (res.sharpe, res.mean, res.max_drawdown) == (None, None, None)


@pytest.mark.parametrize(
    ("n", "block", "reps"),
    [(3, 1.0, 10), (10, 2.0, 0), (10, 0.5, 10), (10, 0.0, 10), (10, 11.0, 10)],
)
def test_bootstrap_rejects_bad_arguments(n: int, block: float, reps: int) -> None:
    r = np.linspace(-0.01, 0.02, n)
    with pytest.raises(ValueError, match=r".+"):
        bootstrap(r, block, reps, 1)


def test_bootstrap_accepts_block_equal_to_n() -> None:
    r = np.array([0.01, -0.02, 0.03, 0.0, 0.015, -0.005])
    res = bootstrap(r, float(len(r)), 50, 2)
    assert res.reps == 50
    for iv in (res.sharpe, res.mean, res.max_drawdown):
        assert iv is not None
        assert iv[0] <= iv[1]


@pytest.mark.parametrize("bad", [math.inf, -math.inf, math.nan, -1.5])
def test_bootstrap_rejects_non_finite_and_below_minus_one(bad: float) -> None:
    r = np.array([0.01, -0.02, 0.03, 0.0, 0.015, -0.005])
    r[2] = bad
    with pytest.raises(ValueError, match=r".+"):
        bootstrap(r, 2.0, 50, 2)


def test_bootstrap_total_loss_pins_drawdown_at_one() -> None:
    # Every resample of [-1, -1, -1, -1] loses everything at its first period: drawdown 1.
    # (Constant returns, so no Sharpe interval; drawdown still computed per resample.)
    r = np.array([-1.0, 0.01, -1.0, 0.02, -1.0, 0.0, -1.0, 0.03])
    res = bootstrap(r, 1.0, 200, 3)
    assert res.max_drawdown is not None
    # Each resample of 8 draws from 4 total losses misses all of them with prob (1/2)^8 = 0.4 %;
    # the 97.5 % point is therefore exactly 1.
    assert res.max_drawdown[1] == 1.0


def test_percentile_interval_by_hand() -> None:
    # The interval is np.quantile's default (linear) method at 2.5 % and 97.5 %; by hand, on
    # 41 values 0..40 those points are 0.025 * 40 = 1 and 0.975 * 40 = 39.
    from simforge.quant.backtest.uncertainty import _interval

    assert _interval(np.arange(41.0)) == (1.0, 39.0)


def test_drawdown_of_a_path_that_overflows_is_exact() -> None:
    # Up 1e11 forty times (1e440, beyond a double), then a fall by half, then a total loss.
    rise = [1e11 - 1.0] * 40
    x = np.array([[*rise, -0.5, 0.1], [*rise, -0.5, -1.0], [0.0] * 40 + [-0.5, 0.1]])
    _, _, drawdown, _ = _row_stats(x)
    # The logarithms reach about 1013, so the sum of 42 terms is good to about 42 x 1013 eps.
    assert drawdown == pytest.approx([0.5, 1.0, 0.5], rel=1e-11)
