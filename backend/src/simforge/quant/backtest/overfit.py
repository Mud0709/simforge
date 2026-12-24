"""Overfitting statistics (plan 6.3-6.4): what searching a grid does to the best Sharpe ratio.

Try N settings on noise and the best in-sample Sharpe ratio grows with N although every true
Sharpe ratio is 0. This module holds the pieces that measure it:

* ``expected_max_normal``: E[max of N independent standard normals], by numerical quadrature;
  times the Sharpe estimate's standard error at 0 (1/sqrt(n)) it is the best in-sample Sharpe
  ratio N *independent* useless settings would show on average (an upper guide for a grid,
  whose neighbouring settings are correlated);
* ``spearman``: the rank correlation of in-sample against out-of-sample Sharpe ratios;
* ``permutation_null``: the best in-sample Sharpe ratio after shuffling the order of the
  in-sample returns and rerunning the whole search; the p-value (1 + #null >= observed)/(B + 1)
  is valid when the returns are exchangeable (e.g. i.i.d.);
* ``psr`` and ``dsr``: Bailey and Lopez de Prado's probabilistic (2012) and deflated (2014)
  Sharpe ratios, asymptotic for i.i.d. returns.

Sharpe ratios here are per period; the caller annualises for display.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
from scipy import integrate, special, stats

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.series.numerics import EPS

FloatArray = npt.NDArray[np.float64]

EULER_GAMMA = 0.5772156649015329
QUAD_LIMIT = 12.0  # |x| beyond 12 holds under 1e-30 of the integrand's mass for N <= 10^6
QUAD_TOLERANCE = 1e-10


def expected_max_normal(trials: int) -> float:
    """E[max of ``trials`` independent standard normals] = integral of x N phi(x) Phi(x)^(N-1),
    over [-12, 12] (numerical; the quadrature's error estimate must be under 1e-10)."""
    if trials < 1:
        raise ValueError(f"the number of trials must be at least 1, got {trials}")
    if trials == 1:
        return 0.0

    def f(x: float) -> float:
        return float(
            x
            * trials
            * math.exp(-0.5 * x * x)
            / math.sqrt(2.0 * math.pi)
            * special.ndtr(x) ** (trials - 1)
        )

    value, error = integrate.quad(f, -QUAD_LIMIT, QUAD_LIMIT, epsabs=1e-13, epsrel=1e-12, limit=200)
    if error > QUAD_TOLERANCE:
        raise ArithmeticError(f"quadrature error {error:.1e} above {QUAD_TOLERANCE:.0e}")
    return float(value)


def expected_max_approx(trials: int) -> float | None:
    """Bailey and Lopez de Prado's (2014) approximation (1 - g) Phi^-1(1 - 1/N)
    + g Phi^-1(1 - 1/(N e)), g Euler's constant; None at N = 1 (Phi^-1(0) is -infinity)."""
    if trials < 1:
        raise ValueError(f"the number of trials must be at least 1, got {trials}")
    if trials == 1:
        return None
    return float(
        (1.0 - EULER_GAMMA) * special.ndtri(1.0 - 1.0 / trials)
        + EULER_GAMMA * special.ndtri(1.0 - 1.0 / (trials * math.e))
    )


def spearman(x: FloatArray, y: FloatArray) -> float | None:
    """Spearman's rank correlation (average ranks for ties): the Pearson correlation of the
    ranks. None for fewer than 3 pairs or a constant rank column."""
    if len(x) != len(y):
        raise ValueError("x and y need the same length")
    if not (np.all(np.isfinite(x)) and np.all(np.isfinite(y))):
        raise ValueError("the Sharpe ratios to rank must be finite")
    if len(x) < 3:
        return None
    rx = stats.rankdata(x) - (len(x) + 1) / 2.0  # ranks centred on their exact mean
    ry = stats.rankdata(y) - (len(y) + 1) / 2.0
    sxx = float(np.dot(rx, rx))
    syy = float(np.dot(ry, ry))
    if sxx == 0.0 or syy == 0.0:  # ranks are multiples of 1/2: exact
        return None
    return max(-1.0, min(1.0, float(np.dot(rx, ry)) / math.sqrt(sxx * syy)))


def psr(sharpe: float, benchmark: float, n: int, skew: float, kurt: float) -> float | None:
    """PSR(SR*) = Phi((SR - SR*) sqrt(n - 1) / sqrt(1 - skew SR + (kurt - 1) SR^2 / 4)), per-period
    Sharpe ratios, biased sample skewness and kurtosis (not excess). For sample moments
    kurt >= 1 + skew^2, so the bracket is >= (1 - skew SR / 2)^2 >= 0; None when it is 0 to
    rounding (8 eps of its largest term) or n < 2 (so also for an absurd Sharpe ratio whose
    squared term overflows)."""
    if not all(math.isfinite(v) for v in (sharpe, benchmark, skew, kurt)):
        raise ValueError("PSR needs a finite Sharpe ratio, benchmark, skewness and kurtosis")
    if n < 2:
        return None
    terms = (1.0, -skew * sharpe, (kurt - 1.0) * sharpe * sharpe / 4.0)
    v = math.fsum(terms)
    if v <= 8.0 * EPS * max(abs(t) for t in terms):
        return None
    return float(special.ndtr((sharpe - benchmark) * math.sqrt(n - 1) / math.sqrt(v)))


@dataclass(frozen=True, slots=True)
class Deflated:
    trials: int
    variance: float | None  # V: variance of the trials' per-period Sharpe ratios
    expected_max: float  # E[max_N Z], numerical
    expected_max_approx: float | None  # the paper's approximation
    benchmark: float | None  # SR0 = sqrt(V) E[max_N Z], per period
    dsr: float | None


def dsr(
    sharpe: float, n: int, skew: float, kurt: float, trials: int, variance: float | None
) -> Deflated:
    """DSR = PSR(SR0), SR0 = sqrt(V) E[max_N Z]. N = 1 gives SR0 = 0, so DSR = PSR(0) exactly;
    otherwise V is required (None gives no DSR). V = 0 (every trial scored the same) also gives
    SR0 = 0: identical trials are one trial."""
    emax = expected_max_normal(trials)
    approx = expected_max_approx(trials)
    if trials == 1:
        sr0: float | None = 0.0
    elif variance is None:
        sr0 = None
    else:
        if variance < 0.0 or not math.isfinite(variance):
            raise ValueError(f"the variance must be finite and at least 0, got {variance}")
        sr0 = math.sqrt(variance) * emax
    value = None if sr0 is None else psr(sharpe, sr0, n, skew, kurt)
    return Deflated(trials, variance, emax, approx, sr0, value)


def trial_variance(sharpes: FloatArray) -> float | None:
    """Sample variance (ddof 1) of the defined (finite) Sharpe ratios; None for fewer than 2."""
    v = sharpes[np.isfinite(sharpes)]
    if len(v) < 2:
        return None
    mean = math.fsum(v.tolist()) / len(v)
    return math.fsum(((v - mean) ** 2).tolist()) / (len(v) - 1)


class RebuildOverflowError(ArithmeticError):
    """A shuffled price path left the floating-point range."""


def rebuild(first: float, returns: FloatArray) -> FloatArray:
    """P*_0 = first, P*_t = P*_{t-1} (1 + g_t): one code path for the observed order and every
    shuffle."""
    p = np.empty(len(returns) + 1)
    p[0] = first
    with np.errstate(over="ignore"):  # overflow is reported below as our own error
        p[1:] = first * np.cumprod(1.0 + returns)
    if not np.all(np.isfinite(p)) or float(p.min()) <= 0.0:
        raise RebuildOverflowError("a shuffled price path is not finite and positive")
    return p


@dataclass(frozen=True, slots=True)
class NullResult:
    observed: float | None  # best in-sample per-period Sharpe on the rebuilt prices
    values: FloatArray  # the finite null values, in replication order
    undefined: int  # replications where every Sharpe ratio was undefined (counted as below)
    exceed: int  # #null >= observed
    p_value: float | None
    trace: FloatArray  # every replication's value in order, NaN where undefined


def permutation_null(
    prices: FloatArray,
    train_end: int,
    search: Callable[[FloatArray], float | None],
    reps: int,
    seed: int,
) -> NullResult:
    """Shuffle the simple returns g_1..g_{train_end-1} of ``prices[:train_end]`` (nothing
    later), rebuild the prices from prices[0] and rerun ``search`` (the whole search: signals,
    every setting's in-sample Sharpe ratio, the best) on each shuffle. The observed statistic is
    ``search`` on the same rebuild in the original order. One PCG64 stream from ``seed``; one
    ``permutation(train_end - 1)`` per replication, in order. p = (1 + #null >= observed)/(B + 1)
    (ties count against the strategy, so the test is conservative); None when the observed
    statistic is undefined."""
    if reps < 1:
        raise ValueError(f"the replications must be at least 1, got {reps}")
    if not 3 <= train_end <= len(prices):
        raise ValueError(f"the train end must be 3 to {len(prices)}, got {train_end}")
    p = np.asarray(prices[:train_end], dtype=np.float64)
    g = p[1:] / p[:-1] - 1.0
    observed = search(rebuild(float(p[0]), g))
    rng = np.random.Generator(np.random.PCG64(seed))
    trace = np.empty(reps, dtype=np.float64)
    for b in range(reps):
        stop_if_cancelled()
        s = search(rebuild(float(p[0]), g[rng.permutation(len(g))]))
        trace[b] = math.nan if s is None else s
    arr = trace[~np.isnan(trace)]
    undefined = reps - len(arr)
    if observed is None:
        return NullResult(None, arr, undefined, 0, None, trace)
    exceed = int(np.count_nonzero(arr >= observed))
    return NullResult(observed, arr, undefined, exceed, (1 + exceed) / (reps + 1), trace)
