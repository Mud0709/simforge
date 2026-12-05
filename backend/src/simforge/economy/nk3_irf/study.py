"""Impulse responses and their metrics (roadmap 3.4, plan D3-D5). Pure: no HTTP, no Pydantic.

The IRF is the economy.nk3 engine run with one unit shock from ``library.unit_shock``,
reported at lags j = t - 1 = 0..H-1. Metrics follow D4; the sacrifice-ratio identity
SR = 1/kappa (D5) is a property of the model in exact arithmetic, tested, not imposed here.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3_irf import library
from simforge.economy.shocks import FloatArray

_U = 2.0**-53  # unit roundoff (Higham 2002, section 2.2)


@dataclass(frozen=True)
class Irf:
    output_gap: FloatArray
    inflation_gap: FloatArray
    rate_gap: FloatArray
    unemployment_gap: FloatArray
    steady_state_inflation_gap: float
    steady_state_rate_gap: float


@dataclass(frozen=True)
class Peak:
    lag: int
    value: float


@dataclass(frozen=True)
class HalfLife:
    lags: int | None
    reason: str | None


@dataclass(frozen=True)
class SacrificeRatio:
    value: float | None
    peak_lag: int | None
    trough_lag: int | None
    reason: str | None


def impulse_responses(
    e: sim.Nk3Economy, preset: str, persistence: float | None, horizon: int
) -> Irf:
    shocks = [library.unit_shock(preset, persistence)]
    x = sim.simulate_gap(e, shocks, horizon)
    pi = sim.simulate_inflation(e, shocks, horizon)
    r = sim.rate(e, shocks, x, pi)
    u = sim.unemployment(e, x)
    pi_star, r_star = sim.steady_state(e, shocks)
    return Irf(x[1:], pi[1:], r[1:], u[1:], pi_star, r_star)


def peak(y: FloatArray, y_inf: float = 0.0) -> Peak:
    """The earliest lag of the largest |y_j - y_inf|, with the signed y there."""
    dev = np.abs(np.asarray(y, dtype=np.float64) - y_inf)
    j = int(np.argmax(dev))  # argmax returns the first maximum: earliest on ties
    return Peak(j, float(y[j]))


def half_life(y: FloatArray, y_inf: float = 0.0) -> HalfLife:
    """Lags after the peak until |y_k - y_inf| <= half the peak deviation for every later k
    within the horizon (D4)."""
    dev = np.abs(np.asarray(y, dtype=np.float64) - y_inf)
    j_star = int(np.argmax(dev))
    big = dev[j_star]
    if big == 0.0:
        return HalfLife(None, "zero peak deviation: the series never leaves its long-run value")
    above = np.nonzero(dev > big / 2.0)[0]
    last_above = int(above[-1])  # j_star itself is above
    if last_above == len(dev) - 1:
        return HalfLife(None, "the horizon ends before the response stays below half its peak")
    return HalfLife(last_above + 1 - j_star, None)


def cumulative(y: FloatArray) -> float:
    return float(np.sum(np.asarray(y, dtype=np.float64)))


def sacrifice_ratio(
    x: FloatArray, pi: FloatArray, x_bound: FloatArray, pi_bound: FloatArray
) -> SacrificeRatio:
    """SR = -sum_{(p,q]} x / (pi_p - pi_q), p the earliest highest pi, q > p the earliest
    lowest pi after it; defined only when the numerator and the denominator each exceed twice
    their error bounds (D4)."""
    pi = np.asarray(pi, dtype=np.float64)
    x = np.asarray(x, dtype=np.float64)
    n = len(pi)
    p = int(np.argmax(pi))
    if p == n - 1:
        return SacrificeRatio(None, p, None, "inflation is still rising at the horizon: no trough")
    q = p + 1 + int(np.argmin(pi[p + 1 :]))
    num = -float(np.sum(x[p + 1 : q + 1]))
    den = float(pi[p] - pi[q])
    # The per-lag bounds, plus the roundings of this function's own sum (q - p - 1 additions)
    # and subtraction (one rounding), as in the plan's quotient bound.
    k = q - p
    num_bound = float(np.sum(x_bound[p + 1 : q + 1])) + k * _U / (1 - k * _U) * float(
        np.sum(np.abs(x[p + 1 : q + 1]))
    )
    den_bound = float(pi_bound[p] + pi_bound[q]) + _U * abs(float(pi[p] - pi[q]))
    if not (num > 2.0 * num_bound and den > 2.0 * den_bound):
        return SacrificeRatio(
            None,
            p,
            q,
            "no clear disinflation within the horizon (output lost or inflation "
            "removed is not above its rounding bound)",
        )
    return SacrificeRatio(num / den, p, q, None)


def asymptotic_half_life(
    e: sim.Nk3Economy, preset: str, persistence: float | None = None
) -> float | None:
    """ln 2 / (-ln r), r = max(rho(A), rho_shock); for a permanent preset r = rho(A), the rate
    at which the deviation from the new steady state decays. None when r = 0, or when the
    float r rounds to 1 next to the stability boundary."""
    radius = max(abs(v) for v in sim.eigenvalues(e))
    rho = library.persistence_of(preset, persistence)
    r = radius if rho == 1.0 else max(radius, rho)
    if r == 0.0 or r >= 1.0:  # r >= 1 only by rounding 1 ulp inside the stability boundary
        return None
    return math.log(2.0) / -math.log(r)
