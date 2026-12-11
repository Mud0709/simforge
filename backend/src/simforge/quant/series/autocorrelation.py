"""ACF, its bands, the PACF and Ljung-Box (roadmap 5.5).

r_k = sum (x_t - xbar)(x_{t+k} - xbar) / sum (x_t - xbar)^2, the standard biased form (NIST's
lag 1, statsmodels' ``acf``), on values scaled by a power of two and centred by corrected two
passes; each sum is a BLAS dot (error about n·eps relative to the variance)."""

from __future__ import annotations

import math

import numpy as np
import numpy.typing as npt
from scipy import stats

from simforge.quant.series.numerics import centred, pow2_scale

FloatArray = npt.NDArray[np.float64]
MAX_LAGS = 200
Z95 = float(stats.norm.ppf(0.975))


def max_lags(n: int) -> int:
    return min(MAX_LAGS, n // 2 - 1)


def default_lags(n: int) -> int:
    """min(floor(10 log10 n), floor(n/2) - 1) (statsmodels' default, clamped)."""
    return max(1, min(math.floor(10 * math.log10(n)), n // 2 - 1, MAX_LAGS))


def ljung_box_lags(n: int, period: int | None) -> int:
    """h = 10, or 2m with a period m, capped at floor(n/5) and 200, at least 1 (FPP3 §5.4)."""
    h = 10 if period is None else 2 * period
    return max(1, min(h, n // 5, MAX_LAGS))


def acf(x: FloatArray, nlags: int) -> FloatArray:
    """r_0 = 1, r_1..r_nlags."""
    d = centred(x * pow2_scale(x))
    den = float(d @ d)
    out = np.empty(nlags + 1)
    out[0] = 1.0
    for k in range(1, nlags + 1):
        out[k] = float(d[:-k] @ d[k:]) / den
    return out


def white_noise_band(n: int) -> float:
    """1.96/sqrt(n): approximate 95 % band for white noise."""
    return Z95 / math.sqrt(n)


def bartlett_band(r: FloatArray, n: int) -> FloatArray:
    """Bartlett's 95 % band for k = 1..K: 1.96 sqrt((1 + 2 sum_{j<k} r_j^2)/n)."""
    k = len(r) - 1
    sums = np.concatenate([[0.0], np.cumsum(r[1:k] ** 2)])
    return Z95 * np.sqrt((1.0 + 2.0 * sums) / n)


def pacf(r: FloatArray, nlags: int) -> FloatArray:
    """phi_kk for k = 1..nlags by the Durbin-Levinson recursion on the ACF (Yule-Walker)."""
    out = np.empty(nlags)
    prev = np.zeros(0)
    for k in range(1, nlags + 1):
        if k == 1:
            phi = float(r[1])
            cur = np.array([phi])
        else:
            num = float(r[k]) - float(prev @ r[k - 1 : 0 : -1])
            den = 1.0 - float(prev @ r[1:k])
            if den <= 0.0:  # the ACF is not positive definite to rounding: stop, undefined
                out[k - 1 :] = np.nan
                return out
            phi = num / den
            cur = np.empty(k)
            cur[: k - 1] = prev - phi * prev[::-1]
            cur[k - 1] = phi
        out[k - 1] = phi
        prev = cur
    return out


def ljung_box(r: FloatArray, n: int, h: int, fitted: int = 0) -> tuple[float, int, float]:
    """Q = n(n + 2) sum_{k<=h} r_k^2/(n - k), chi-square on h - fitted df (asymptotic)."""
    if len(r) <= h:
        raise ValueError("the ACF must reach lag h")
    k = np.arange(1, h + 1)
    q = n * (n + 2) * math.fsum((r[1 : h + 1] ** 2 / (n - k)).tolist())
    df = h - fitted
    return q, df, float(stats.chi2.sf(q, df))
