"""Three-equation New Keynesian model: the pure engine (roadmap 3.3, plan D1, D5, D6).

No HTTP, no Pydantic models of its own. Plain floats in, NumPy arrays out.

Model (deviation form, every variable 0 at the steady state, r_0 = 0)
---------------------------------------------------------------------
IS ``x_t = -a r_{t-1} + d_t``, Phillips curve ``pi_t = pi_{t-1} + kappa x_t + s_t``
(expectations ``pi^e_t = pi_{t-1}``, an assumption), Taylor rule ``r_t = phi_pi pi_t +
phi_x x_t + m_t`` (r is the real rate), Okun ``u_t = -x_t / beta``. Demand and fiscal shocks
add to d_t, monetary to m_t, cost-push to s_t, each from its start period.

Numerical notes
---------------
* Two recurrences from exact zeros, with ``T = 1 - kappa a phi_pi - a phi_x``,
  ``D = -a phi_x``, ``q = 1 - kappa a phi_pi``:
  ``x_t = T x_{t-1} - D x_{t-2} + Dd_t - a Dm_{t-1} - a phi_pi s_{t-1}`` and
  ``pi_t = q pi_{t-1} - kappa a phi_x x_{t-1} + kappa (d_t - a m_{t-1}) + s_t``. Every drive
  term of the gap decays, so the gap is not a difference of large terms as the economy
  settles (the structural IS would cancel). That x keeps relative accuracy is observed, not
  proved: it is backed by the E^x rounding-bound test (tests/economy/test_nk3.py).
* ``De_t`` is ``e_s`` at the start and ``(rho - 1) e_{t-1}`` after it, as in 3.2.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from fractions import Fraction

import numpy as np

from simforge.economy.shocks import FloatArray, ShockProfile, shock_path

DEMAND, FISCAL, MONETARY, COST_PUSH = "demand", "fiscal", "monetary", "cost_push"
Shock = tuple[str, ShockProfile]  # kind: "demand" | "fiscal" | "monetary" | "cost_push"


@dataclass(frozen=True, kw_only=True)
class Nk3Economy:
    """a: rate sensitivity of demand; kappa: Phillips-curve slope; phi_pi, phi_x: Taylor-rule
    responses to inflation and the output gap; beta: Okun coefficient (all dimensionless)."""

    a: float
    kappa: float
    phi_pi: float
    phi_x: float
    beta: float


def coefficients(e: Nk3Economy) -> tuple[float, float, float]:
    """(T, D, q): trace and determinant of the state matrix, and the inflation coefficient."""
    kap = (e.kappa * e.a) * e.phi_pi
    ax = e.a * e.phi_x
    return (1.0 - kap) - ax, -ax, 1.0 - kap


def eigenvalues(e: Nk3Economy) -> tuple[float, float]:
    """(lambda_big, lambda_small), both real since D <= 0 (R2); the small one as D / big
    (no cancellation)."""
    t, d, _ = coefficients(e)
    if t == 0.0 and d == 0.0:
        return 0.0, 0.0
    root = math.sqrt(t * t - 4.0 * d)
    big = (t + (root if t >= 0.0 else -root)) / 2.0  # sgn(0) := +1
    return big, d / big


def is_stable_exact(e: Nk3Economy) -> bool:
    """0 < kappa a phi_pi < 2 (1 - a phi_x) (Jury, R2), decided in rationals of the inputs."""
    a, kappa, phi_pi, phi_x = (Fraction(v) for v in (e.a, e.kappa, e.phi_pi, e.phi_x))
    return 0 < kappa * a * phi_pi < 2 * (1 - a * phi_x)


def is_alternating_exact(e: Nk3Economy) -> bool:
    """An eigenvalue is negative: phi_x > 0 (det A < 0) or q = 1 - kappa a phi_pi < 0 (R2),
    decided in rationals of the inputs (a float q can round to 0 near kappa a phi_pi = 1)."""
    a, kappa, phi_pi = (Fraction(v) for v in (e.a, e.kappa, e.phi_pi))
    return e.phi_x > 0.0 or 1 - kappa * a * phi_pi < 0


def _increment(profile: ShockProfile, path: FloatArray) -> FloatArray:
    """De_t: e_s at the start, (rho - 1) e_{t-1} after it, never a difference of paths."""
    s = profile.start_period
    de = np.zeros_like(path)
    if s < len(path):
        de[s] = path[s]
        de[s + 1 :] = (profile.persistence - 1.0) * path[s:-1]
    return de


def _lagged(v: FloatArray) -> FloatArray:
    return np.concatenate(([0.0], v[:-1]))


def gap_components(e: Nk3Economy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Row i: shock i's term of the gap recurrence (Dd_t; -a Dm_{t-1}; -a phi_pi s_{t-1})."""
    out = np.zeros((len(shocks), horizon + 1))
    for i, (kind, profile) in enumerate(shocks):
        path = shock_path(profile, horizon)
        if kind == MONETARY:
            out[i] = -e.a * _lagged(_increment(profile, path))
        elif kind == COST_PUSH:
            out[i] = -(e.a * e.phi_pi) * _lagged(path)
        else:
            out[i] = _increment(profile, path)
    return out


def inflation_components(e: Nk3Economy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Row i: shock i's term of the inflation recurrence (kappa d_t; -kappa a m_{t-1}; s_t)."""
    out = np.zeros((len(shocks), horizon + 1))
    for i, (kind, profile) in enumerate(shocks):
        path = shock_path(profile, horizon)
        if kind == MONETARY:
            out[i] = -(e.kappa * e.a) * _lagged(path)
        elif kind == COST_PUSH:
            out[i] = path
        else:
            out[i] = e.kappa * path
    return out


def simulate_gap(e: Nk3Economy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """x_0..x_H from x_0 = 0; ``shocks = []`` is the baseline (all zeros)."""
    t_, d_, _ = coefficients(e)
    g = gap_components(e, shocks, horizon).sum(axis=0)
    x = np.zeros(horizon + 1)
    for t in range(1, horizon + 1):
        x2 = x[t - 2] if t >= 2 else 0.0
        x[t] = t_ * x[t - 1] - d_ * x2 + g[t]
    return x


def simulate_inflation(e: Nk3Economy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """pi_0..pi_H from pi_0 = 0; ``shocks = []`` is the baseline (all zeros)."""
    _, _, q = coefficients(e)
    kax = (e.kappa * e.a) * e.phi_x
    g = inflation_components(e, shocks, horizon).sum(axis=0)
    x = simulate_gap(e, shocks, horizon)
    pi = np.zeros(horizon + 1)
    for t in range(1, horizon + 1):
        pi[t] = q * pi[t - 1] - kax * x[t - 1] + g[t]
    return pi


def _driver(shocks: Sequence[Shock], kinds: tuple[str, ...], horizon: int) -> FloatArray:
    out = np.zeros(horizon + 1)
    for kind, profile in shocks:
        if kind in kinds:
            out = out + shock_path(profile, horizon)
    return out


def rate(
    e: Nk3Economy, shocks: Sequence[Shock], gap: FloatArray, inflation: FloatArray
) -> FloatArray:
    """r_t = phi_pi pi_t + phi_x x_t + m_t over the periods of ``gap``."""
    x, pi = np.asarray(gap, dtype=np.float64), np.asarray(inflation, dtype=np.float64)
    m = _driver(shocks, (MONETARY,), len(x) - 1)
    return (e.phi_pi * pi + e.phi_x * x) + m


def unemployment(e: Nk3Economy, gap: FloatArray) -> FloatArray:
    """u_t = -x_t / beta (Okun)."""
    return -(np.asarray(gap, dtype=np.float64) / e.beta)


def steady_state(e: Nk3Economy, shocks: Sequence[Shock]) -> tuple[float, float]:
    """(pi*, r*) = ((D_p / a - M_p) / phi_pi, D_p / a) over permanent shocks (R4); 0.0 when
    every shock is temporary (a permanent cost-push is refused by the schema)."""
    d_p = m_p = 0.0
    for kind, profile in shocks:
        if profile.persistence == 1.0:
            if kind == MONETARY:
                m_p += profile.size
            elif kind != COST_PUSH:
                d_p += profile.size
    r_star = d_p / e.a
    return (r_star - m_p) / e.phi_pi, r_star


def impulse_kernel(e: Nk3Economy, horizon: int) -> FloatArray:
    """h_0..h_H of the gap recurrence: h_0 = 1, h_1 = T, h_j = T h_{j-1} - D h_{j-2}."""
    t_, d_, _ = coefficients(e)
    h = np.zeros(horizon + 1)
    h[0] = 1.0
    for j in range(1, horizon + 1):
        h2 = h[j - 2] if j >= 2 else 0.0
        h[j] = t_ * h[j - 1] - d_ * h2
    return h
