"""How sure is a Sharpe ratio? Standard errors and the stationary bootstrap (plan 6.2, D6-D7).

Everything here is per period; the caller annualises (Sharpe x sqrt(q), mean x q).

- Lo (2002) and Mertens (2002) standard errors are asymptotic and assume independent returns.
- The stationary bootstrap (Politis and Romano 1994) resamples blocks of geometric length with
  mean ``block``, wrapping round the end, so short-range dependence survives inside a block.
  Its percentile intervals are approximate.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import NormalDist

import numpy as np
import numpy.typing as npt

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.series.numerics import EPS, is_constant

FloatArray = npt.NDArray[np.float64]
IndexArray = npt.NDArray[np.int64]

Z95 = NormalDist().inv_cdf(0.975)
CHUNK_VALUES = 1_000_000  # rows per bootstrap chunk = this // n
MAX_CONSTANT_SHARE = 0.01  # above this share of constant resamples, no interval


@dataclass(frozen=True, slots=True)
class Moments:
    n: int
    mean: float
    sd: float  # ddof = 1
    sharpe: float  # mean / sd, per period
    skew: float  # gamma3 = m3 / m2^1.5, population central moments
    kurt: float  # gamma4 = m4 / m2^2, raw (3 for a normal distribution)


def moments(r: FloatArray) -> Moments | None:
    """None for fewer than 4 returns or returns constant to rounding (``is_constant``)."""
    n = len(r)
    if n < 4 or is_constant(r):
        return None
    mean = math.fsum(r.tolist()) / n
    d = r - mean
    m2 = math.fsum((d * d).tolist()) / n
    m3 = math.fsum((d**3).tolist()) / n
    m4 = math.fsum((d**4).tolist()) / n
    sd = math.sqrt(m2 * n / (n - 1))
    return Moments(n, mean, sd, mean / sd, m3 / m2**1.5, m4 / (m2 * m2))


def lo_se(sharpe: float, n: int) -> float:
    return math.sqrt((1.0 + sharpe * sharpe / 2.0) / n)


def mertens_se(sharpe: float, skew: float, kurt: float, n: int) -> float:
    """For sample moments kurt >= 1 + skew^2, so the bracket is >= (1 - skew SR / 2)^2 >= 0;
    the clamp only guards arbitrary inputs."""
    s2 = sharpe * sharpe
    v = 1.0 + s2 / 2.0 - skew * sharpe + (kurt - 3.0) * s2 / 4.0
    return math.sqrt(max(0.0, v) / n)


def normal_interval(estimate: float, se: float, z: float = Z95) -> tuple[float, float]:
    return estimate - z * se, estimate + z * se


def default_block(n: int) -> int:
    """ceil(n^(1/3)) in integers (a stated rule of thumb, not Politis-White). For n < 64 this
    can exceed n/4; the model layer clamps it to D7's range."""
    b = max(1, int(n ** (1.0 / 3.0)))
    while b**3 < n:
        b += 1
    while b > 1 and (b - 1) ** 3 >= n:
        b -= 1
    return b


def bootstrap_indices(n: int, block: float, reps: int, rng: np.random.Generator) -> IndexArray:
    """Stationary-bootstrap indices, shape (reps, n). Draw order: block starts, then the
    "new block" uniforms; with block = 1 every position starts a block, so the indices are the
    starts exactly (i.i.d. uniform)."""
    starts = rng.integers(0, n, size=(reps, n))
    new = rng.random((reps, n)) < 1.0 / block
    new[:, 0] = True
    pos = np.arange(n)
    first = np.maximum.accumulate(np.where(new, pos, 0), axis=1)
    rows = np.arange(reps)[:, None]
    return np.asarray((starts[rows, first] + (pos - first)) % n, dtype=np.int64)


@dataclass(frozen=True, slots=True)
class BootstrapResult:
    reps: int
    block: float
    constant: int  # resamples left out: returns constant to rounding
    sharpe: tuple[float, float] | None
    mean: tuple[float, float] | None
    max_drawdown: tuple[float, float] | None  # illustrative: no coverage evidence


BoolArray = npt.NDArray[np.bool_]


def _row_stats(x: FloatArray) -> tuple[FloatArray, FloatArray, FloatArray, BoolArray]:
    """Per-row mean, Sharpe, max drawdown and the constant flag. The flag uses is_constant's
    threshold (sd <= 8 eps max|x|) with numpy's two-pass SD rather than its scaled fsum; the two
    differ only by rounding, at the threshold itself."""
    mean = x.mean(axis=1)
    sd = x.std(axis=1, ddof=1)
    constant = sd <= 8.0 * EPS * np.max(np.abs(x), axis=1)
    with np.errstate(over="ignore", invalid="ignore"):
        equity = np.cumprod(1.0 + x, axis=1)
        peak = np.maximum(np.maximum.accumulate(equity, axis=1), 1.0)  # E_0 = 1 starts the max
        dd = np.max(1.0 - equity / peak, axis=1)
    # A resample can draw huge moves more often than the series has them, so its equity can
    # overflow although the series' own did not. Those rows are compounded as logarithms.
    big = ~np.all(np.isfinite(equity), axis=1)
    if np.any(big):
        with np.errstate(divide="ignore"):  # a return of -1: log 0 = -inf, a drawdown of 1
            logs = np.cumsum(np.log1p(x[big]), axis=1)
        dd[big] = np.max(
            1.0 - np.exp(logs - np.maximum(np.maximum.accumulate(logs, axis=1), 0.0)), axis=1
        )
    dd = np.maximum(dd, 0.0)
    with np.errstate(divide="ignore", invalid="ignore"):
        sharpe: FloatArray = np.where(constant, 0.0, mean / sd)
    return mean, sharpe, dd, constant


def _interval(v: FloatArray) -> tuple[float, float]:
    lo, hi = np.quantile(v, [0.025, 0.975])
    return float(lo), float(hi)


def bootstrap(r: FloatArray, block: float, reps: int, seed: int) -> BootstrapResult:
    """Percentile (np.quantile, linear) 95 % intervals over the non-constant resamples. Needs
    finite returns >= -1 (a net return below -1 would make equity negative; 6.1's engine never
    produces one: ruin sets the factor to 0)."""
    n = len(r)
    if not np.all(np.isfinite(r)) or np.any(r < -1.0):
        raise ValueError("bootstrap needs finite returns of at least -1")
    if n < 4 or reps < 1 or not 1.0 <= block <= n:
        raise ValueError(f"bootstrap needs n >= 4, reps >= 1 and 1 <= block <= n (n = {n})")
    rng = np.random.default_rng(seed)
    rows = max(1, CHUNK_VALUES // n)
    means: list[FloatArray] = []
    sharpes: list[FloatArray] = []
    dds: list[FloatArray] = []
    flags: list[BoolArray] = []
    done = 0
    while done < reps:
        stop_if_cancelled()
        k = min(rows, reps - done)
        x = r[bootstrap_indices(n, block, k, rng)]
        m, s, d, c = _row_stats(x)
        means.append(m)
        sharpes.append(s)
        dds.append(d)
        flags.append(c)
        done += k
    constant: BoolArray = np.concatenate(flags)
    n_const = int(np.count_nonzero(constant))
    if n_const > MAX_CONSTANT_SHARE * reps:
        return BootstrapResult(reps, block, n_const, None, None, None)
    keep = np.logical_not(constant)
    return BootstrapResult(
        reps,
        block,
        n_const,
        _interval(np.concatenate(sharpes)[keep]),
        _interval(np.concatenate(means)[keep]),
        _interval(np.concatenate(dds)[keep]),
    )
