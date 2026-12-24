"""Coverage of forecast intervals by simulation (roadmap 5.6).

Seeded (PCG64). Each replication simulates n + h values, forecasts h steps ahead from the
first n, and counts whether the value h steps ahead lies inside each interval.

* ``random_walk`` (y_t = y_{t-1} + e_t, e ~ N(0, 1), y_1 = e_1): the naive interval with the true
  sigma (exact: nominal coverage), naive with sigma_hat (exact coverage 2F_{t,n-1}(z) - 1, since
  (y_{n+h} - y_n)/(sigma_hat·√h) is Student-t on n - 1 df) and drift with sigma_hat (the true drift
  0 lies inside the drift model, so the coverage is exactly 2F_{t,n-2}(z) - 1).
* ``ar1`` (phi = 0.7, c = 0, sigma = 1, 100 burn-in values): the interval with the true parameters
  (exact: nominal) and the fitted AR(1) plug-in interval (observed: it ignores the uncertainty in
  the estimates).

Vectorised over replications in chunks of at most 10⁶ simulated values; the AR(1) fits are
closed-form least squares (one regressor and an intercept), vectorised over rows."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from scipy import stats

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.stats.first_intervals import SHOWN, FirstIntervals, first_intervals

Scenario = Literal["random_walk", "ar1"]
PHI = 0.7
BURN_IN = 100
CHUNK_VALUES = 1_000_000
ROWS: dict[str, tuple[str, ...]] = {
    "random_walk": ("naive_known_sigma", "naive", "drift"),
    "ar1": ("ar1_known_parameters", "ar1_fitted"),
}
FloatArray = npt.NDArray[np.float64]
BoolArray = npt.NDArray[np.bool_]
# Per row of a method: was the future inside, how far the forecast was above it, the half-width.
Inside = tuple[BoolArray, FloatArray, FloatArray]


def z_value(level: float) -> float:
    return float(stats.norm.ppf(0.5 + level / 2))


def exact_coverage(row: str, n: int, level: float) -> float | None:
    """The coverage a correct derivation gives, or None where it is only observed."""
    z = z_value(level)
    if row in ("naive_known_sigma", "ar1_known_parameters"):
        return level
    if row == "naive":
        return float(2 * stats.t.cdf(z, n - 1) - 1)
    if row == "drift":
        return float(2 * stats.t.cdf(z, n - 2) - 1)
    return None


@dataclass(frozen=True)
class CoverageResult:
    hits: dict[str, int]
    first: list[FirstIntervals]


def _random_walk(
    rng: np.random.Generator, rows: int, n: int, h: int, z: float
) -> dict[str, Inside]:
    walk = np.cumsum(rng.standard_normal((rows, n + h)), axis=1)
    hist, target = walk[:, :n], walk[:, n + h - 1]
    naive_sd, drift_point, drift_sd = naive_drift_forecast(hist, h)
    naive_off = hist[:, -1] - target
    known = np.full(rows, z * math.sqrt(h))
    return {
        "naive_known_sigma": _inside(naive_off, known),
        "naive": _inside(naive_off, z * naive_sd),
        "drift": _inside(drift_point - target, z * drift_sd),
    }


def _inside(off: FloatArray, half: FloatArray) -> Inside:
    return np.abs(off) <= half, off, half


def naive_drift_forecast(hist: FloatArray, h: int) -> tuple[FloatArray, FloatArray, FloatArray]:
    """For each row, the h-step naive error SD and the drift point and error SD, the same
    formulas as ``forecast.naive_method`` and ``forecast.drift_method`` (cross-checked in the
    tests), vectorised over rows."""
    n = hist.shape[1]
    d = hist[:, 1:] - hist[:, :-1]
    sigma_naive = np.sqrt(np.sum(d * d, axis=1) / (n - 1))
    dbar = (hist[:, -1] - hist[:, 0]) / (n - 1)
    dc = d - dbar[:, None]
    sigma_drift = np.sqrt(np.sum(dc * dc, axis=1) / (n - 2))
    return (
        sigma_naive * math.sqrt(h),
        hist[:, -1] + h * dbar,
        sigma_drift * math.sqrt(h * (1 + h / (n - 1))),
    )


def ar1_fit_forecast(hist: FloatArray, h: int) -> tuple[FloatArray, FloatArray]:
    """For each row: least squares of x_t on (1, x_{t-1}) over the n - 1 pairs, then the h-step
    point and plug-in error SD (sigma_hat² = RSS/(n - 3), psi_j = phi_hat^j)."""
    n = hist.shape[1]
    xl, yl = hist[:, :-1], hist[:, 1:]
    xm, ym = xl.mean(axis=1), yl.mean(axis=1)
    xc, yc = xl - xm[:, None], yl - ym[:, None]
    phi = np.sum(xc * yc, axis=1) / np.sum(xc * xc, axis=1)
    c = ym - phi * xm
    resid = yc - phi[:, None] * xc
    sigma = np.sqrt(np.sum(resid * resid, axis=1) / (n - 3))
    point = hist[:, -1].copy()
    var = np.zeros(len(hist))
    psi = np.ones(len(hist))
    for _ in range(h):
        point = c + phi * point
        var += psi * psi
        psi = psi * phi
    return point, sigma * np.sqrt(var)


def _ar1(rng: np.random.Generator, rows: int, n: int, h: int, z: float) -> dict[str, Inside]:
    total = BURN_IN + n + h
    e = rng.standard_normal((rows, total))
    x = np.empty((rows, total))
    x[:, 0] = e[:, 0]
    for t in range(1, total):
        x[:, t] = PHI * x[:, t - 1] + e[:, t]
    hist = x[:, BURN_IN : BURN_IN + n]
    target = x[:, -1]
    last = hist[:, -1]
    known_sd = math.sqrt((1 - PHI ** (2 * h)) / (1 - PHI**2))
    known = _inside(PHI**h * last - target, np.full(rows, z * known_sd))
    point, sd = ar1_fit_forecast(hist, h)
    fitted = _inside(point - target, z * sd)
    return {"ar1_known_parameters": known, "ar1_fitted": fitted}


def simulate(
    scenario: Scenario, n: int, h: int, replications: int, level: float, seed: int
) -> CoverageResult:
    rng = np.random.default_rng(seed)
    z = z_value(level)
    per_row = n + h + (BURN_IN if scenario == "ar1" else 0)
    chunk = max(1, CHUNK_VALUES // per_row)
    hits = dict.fromkeys(ROWS[scenario], 0)
    done = 0
    first: list[FirstIntervals] = []
    while done < replications:
        stop_if_cancelled()
        rows = min(chunk, replications - done)
        out = (_random_walk if scenario == "random_walk" else _ar1)(rng, rows, n, h, z)
        for key, (inside, off, half) in out.items():
            hits[key] += int(np.count_nonzero(inside))
            if done == 0:  # measured from the future that came, so the truth is 0 on every row
                low, high = off[:SHOWN] - half[:SHOWN], off[:SHOWN] + half[:SHOWN]
                first.append(first_intervals(key, 0.0, low, high, inside))
        done += rows
    return CoverageResult(hits, first)
