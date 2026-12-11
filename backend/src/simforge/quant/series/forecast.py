"""Forecasting core (roadmap 5.6): the four baselines and an AR(p), with prediction intervals.

Pure functions on a float array y₁..y_T in time order (already on the log scale if asked).
Every method works on y scaled by an exact power of two and scales back, so nothing overflows
for data near the float limits. The baselines and their intervals are FPP3 §5.2 (drift with
T - 1, the exact variance for a normal random walk with drift); the AR is fitted by least squares
through a QR factorisation (never XᵀX). Intervals use normal quantiles with an estimated sigma:
approximate, slightly too narrow for small T (Student-t would be exact for the baselines)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from scipy import linalg, stats

from simforge.quant.series.numerics import EPS, centred, pow2_scale

FloatArray = npt.NDArray[np.float64]
Method = Literal["mean", "naive", "seasonal_naive", "drift", "ar"]
LEVELS = (0.8, 0.95)
Z = {level: float(stats.norm.ppf(0.5 + level / 2)) for level in LEVELS}
MAX_AUTO_ORDER = 12
ROOT_TOLERANCE = 1e-8
PERFECT = 8.0 * EPS  # RSS at or below (8 eps)²·Σy² is an exact fit (5.4's rounding rule)


@dataclass(frozen=True)
class Forecast:
    """Point forecasts and the interval half-width per unit z (the SD of the h-step error)."""

    point: FloatArray  # steps 1..h
    sd: FloatArray  # steps 1..h; the half-width at level L is Z[L]·sd
    sigma: float  # the one-step sigma_hat


def _fsum(x: FloatArray) -> float:
    return math.fsum(x.tolist())


def _sd(residuals: FloatArray, divisor: int) -> float:
    """sqrt(Σe²/divisor) on residuals already near 1 (scaled)."""
    return math.sqrt(_fsum(residuals * residuals) / divisor)


def mean_method(y: FloatArray, h: int) -> Forecast:
    """ȳ; sigma_hat² = Σ(y - ȳ)²/(T - 1); error SD sigma√(1 + 1/T), exact for i.i.d. normal data
    with sigma known (with sigma_hat the z interval is approximate)."""
    t = len(y)
    s = pow2_scale(y)
    ys = y * s
    mean = _fsum(ys) / t
    sigma = _sd(centred(ys), t - 1)
    steps = np.ones(h)
    with np.errstate(over="ignore"):
        return Forecast(steps * mean / s, steps * sigma * math.sqrt(1 + 1 / t) / s, sigma / s)


def naive_method(y: FloatArray, h: int) -> Forecast:
    """y_T; sigma_hat² = Σ(yₜ - yₜ₋₁)²/(T - 1); error SD sigma√h, exact for a random walk."""
    s = pow2_scale(y)
    ys = y * s
    sigma = _sd(ys[1:] - ys[:-1], len(y) - 1)
    j = np.arange(1, h + 1, dtype=np.float64)
    with np.errstate(over="ignore"):
        return Forecast(np.full(h, ys[-1]) / s, sigma * np.sqrt(j) / s, sigma / s)


def seasonal_naive_method(y: FloatArray, h: int, m: int) -> Forecast:
    """y_{T+j-m(k+1)}, k = ⌊(j - 1)/m⌋; sigma_hat² = Σ(yₜ - yₜ₋ₘ)²/(T - m);
    error SD sigma√(k + 1)."""
    t = len(y)
    s = pow2_scale(y)
    ys = y * s
    sigma = _sd(ys[m:] - ys[:-m], t - m)
    j = np.arange(1, h + 1)
    k = (j - 1) // m
    point = ys[t - 1 + j - m * (k + 1)]
    with np.errstate(over="ignore"):
        return Forecast(point / s, sigma * np.sqrt(k + 1.0) / s, sigma / s)


def drift_method(y: FloatArray, h: int) -> Forecast:
    """y_T + j(y_T - y₁)/(T - 1); sigma_hat² = Σ(dₜ - d̄)²/(T - 2) over the increments; error SD
    sigma√(j(1 + j/(T - 1))), exact for a normal random walk with drift (FPP3 prints T)."""
    t = len(y)
    s = pow2_scale(y)
    ys = y * s
    d = ys[1:] - ys[:-1]
    slope = (ys[-1] - ys[0]) / (t - 1)
    sigma = _sd(centred(d), t - 2)
    j = np.arange(1, h + 1, dtype=np.float64)
    with np.errstate(over="ignore"):
        point = (ys[-1] + j * slope) / s
        sd = sigma * np.sqrt(j * (1 + j / (t - 1))) / s
    with np.errstate(over="ignore"):
        return Forecast(point, sd, sigma / s)


# --- AR(p) ---------------------------------------------------------------------------------------


def auto_order_limit(t: int) -> int:
    """P = min(12, ⌊T/10⌋), the largest order the AIC search tries."""
    return min(MAX_AUTO_ORDER, t // 10)


def _design(ys: FloatArray, start: int, p: int) -> FloatArray:
    """Rows t = start..T-1 of [1, y_{t-1}, .., y_{t-p}, y_t] (0-based t; start ≥ p)."""
    n = len(ys) - start
    cols = [np.ones(n)] + [ys[start - i : len(ys) - i] for i in range(1, p + 1)] + [ys[start:]]
    return np.column_stack(cols)


def _r(ys: FloatArray, start: int, p: int) -> FloatArray:
    return linalg.qr(_design(ys, start, p), mode="r", check_finite=False)[0]


def _rank_ok(r: FloatArray, k: int, n: int) -> bool:
    """Columns 0..k (intercept and k lags) are independent to rounding (5.4's rule)."""
    diag = np.abs(np.diag(r)[: k + 1])
    return bool(np.all(diag > max(n, k + 1) * EPS * diag[0]))


@dataclass(frozen=True)
class ArFit:
    order: int
    intercept: float  # on the original scale
    phi: FloatArray
    sigma: float  # √(RSS/(n_eff - p - 1)), original scale
    n_eff: int


def select_order(y: FloatArray, limit: int) -> tuple[int | None, list[float | None]]:
    """AIC = n_eff·ln(RSS/n_eff) + 2(k + 1) for k = 1..limit, every order on the same rows
    (limit..T-1), from one QR of [1, lags, y]: RSS_k = ‖R[k+1:, -1]‖². Rank-deficient orders
    are skipped (None); ties and RSS = 0 go to the smaller order. None if no order is valid.
    A None AIC therefore means rank-deficient or a perfect fit (RSS = 0, AIC -inf): the caller
    only reports that the order was not scored. No order is tried when n_eff <= limit + 1."""
    n = len(y) - limit
    if limit < 1 or n <= limit + 1:
        return None, []
    s = pow2_scale(y)
    ys = y * s
    r = _r(ys, limit, limit)
    aics: list[float | None] = []
    best: int | None = None
    best_aic = math.inf
    for k in range(1, limit + 1):
        if not _rank_ok(r, k, n):
            aics.append(None)
            continue
        rss = math.fsum((r[k + 1 :, -1] ** 2).tolist())
        aic = -math.inf if rss == 0.0 else n * math.log(rss / n) + 2 * (k + 1)
        aics.append(None if not math.isfinite(aic) else aic)
        if aic < best_aic:
            best, best_aic = k, aic
    return best, aics


def fit_ar(y: FloatArray, p: int) -> ArFit | None:
    """Conditional least squares on rows p..T-1 by one QR; None if rank-deficient or if
    n_eff = T - p leaves no degree of freedom for sigma_hat (n_eff <= p + 1)."""
    n = len(y) - p
    if p < 1 or n <= p + 1:
        return None
    s = pow2_scale(y)
    ys = y * s
    r = _r(ys, p, p)
    if not _rank_ok(r, p, n):
        return None
    beta = linalg.solve_triangular(r[: p + 1, : p + 1], r[: p + 1, -1], check_finite=False)
    rss = math.fsum((r[p + 1 :, -1] ** 2).tolist())
    if rss <= PERFECT**2 * _fsum(ys[p:] * ys[p:]):  # 5.4's rule: an exact fit to rounding
        rss = 0.0
    sigma = math.sqrt(rss / (n - p - 1))
    return ArFit(p, float(beta[0]) / s, beta[1:].astype(np.float64), sigma / s, n)


def _dot(a: FloatArray, b: FloatArray) -> float:
    """Σ aᵢbᵢ, letting overflow become inf or nan (mapped to null by the model)."""
    with np.errstate(over="ignore", invalid="ignore"):
        terms = a * b
        if not np.all(np.isfinite(terms)):
            return float(np.sum(terms))
        biggest = float(np.max(np.abs(terms))) if len(terms) else 0.0
        if biggest == 0.0:
            return 0.0
        return biggest * math.fsum((terms / biggest).tolist())


def ar_points(history: FloatArray, intercept: float, phi: FloatArray, h: int) -> FloatArray:
    """ŷ_{T+j} = c + Σ φᵢ ŷ_{T+j-i}, with observed values where j - i ≤ 0. Run on the history
    and c scaled by one power of two (exact), so large data overflow only when the forecasts
    themselves do; an overflowing (explosive) path gives inf or nan, never an error."""
    p = len(phi)
    tail = history[-p:]
    if not math.isfinite(intercept):
        return np.full(h, math.nan)
    s = pow2_scale(np.concatenate([tail, [intercept]]))
    c = intercept * s
    rev = phi[::-1]
    buf = list((tail * s).tolist())
    out = np.empty(h)
    for j in range(h):
        with np.errstate(over="ignore", invalid="ignore"):
            nxt = c + _dot(rev, np.array(buf[-p:]))
        out[j] = nxt
        buf.append(nxt)
    with np.errstate(over="ignore", invalid="ignore"):
        return out / s


def psi_weights(phi: FloatArray, h: int) -> FloatArray:
    """ψ₀ = 1, ψⱼ = Σ_{i ≤ min(j, p)} φᵢ ψⱼ₋ᵢ, for j = 0..h - 1 (inf or nan once they overflow,
    for an explosive AR)."""
    psi = np.zeros(h)
    psi[0] = 1.0
    for j in range(1, h):
        k = min(j, len(phi))
        psi[j] = _dot(phi[:k], psi[j - k : j][::-1])
    return psi


def ar_forecast(y: FloatArray, fit: ArFit, h: int) -> Forecast:
    """Points by recursion; error SD sigma_hat·√(Σ_{j<h} ψⱼ²), the plug-in (φ̂ taken as known)."""
    psi = psi_weights(fit.phi, h)
    with np.errstate(over="ignore", invalid="ignore"):
        sd = fit.sigma * np.sqrt(np.cumsum(psi * psi))
        point = ar_points(y, fit.intercept, fit.phi, h)
    return Forecast(point, sd, fit.sigma)


def largest_root(phi: FloatArray) -> float:
    """Largest |root| of z^p - φ₁z^{p-1} - … - φₚ; < 1 means stationary."""
    coefs = np.concatenate([[1.0], -phi])
    coefs = np.trim_zeros(coefs, "b")
    if len(coefs) <= 1:
        return 0.0
    return float(np.max(np.abs(np.roots(coefs))))


def stationary(phi: FloatArray) -> bool:
    return largest_root(phi) < 1.0 - ROOT_TOLERANCE
