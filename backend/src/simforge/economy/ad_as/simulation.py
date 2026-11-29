"""AD-AS, short and long run: the pure engine (roadmap 3.2, plan D1-D6).

No HTTP, no Pydantic models of its own. Plain floats in, NumPy arrays out.

Model (gap form, log points from the baseline steady state x = p = 0)
----------------------------------------------------------------------
AD ``x_t = d_t + eta (m_t - p_t)``, SRAS ``p_t = p^e_t + kappa x_t + s_t`` with expectations
``p^e_t = p_{t-1}`` (an assumption), LRAS ``x = 0``. Demand and fiscal shocks add to d_t,
monetary to m_t, cost-push to s_t, all from their start period.

Numerical notes
---------------
* Two contracting recurrences with ``phi = 1 / (1 + eta kappa)``, from exact zeros:
  ``p_t = phi (p_{t-1} + kappa d_t + kappa eta m_t + s_t)`` and
  ``x_t = phi (x_{t-1} + Dd_t + eta Dm_t - eta s_t)``.
* ``De_t`` is ``e_s`` at the start and ``(rho - 1) e_{t-1}`` after it, never the difference
  of two nearly equal path values.
* The monetary price impact is ``fl(kappa eta) phi a``, never ``(1 - phi) a`` (cancels when
  eta kappa is small).
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from simforge.economy.shocks import FloatArray, ShockProfile, shock_path

DEMAND, FISCAL, MONETARY, COST_PUSH = "demand", "fiscal", "monetary", "cost_push"
Shock = tuple[str, ShockProfile]  # kind: "demand" | "fiscal" | "monetary" | "cost_push"


@dataclass(frozen=True, kw_only=True)
class AdAsEconomy:
    """eta: AD slope in real balances; kappa: SRAS slope (both dimensionless, > 0)."""

    eta: float
    kappa: float


def convergence_factor(e: AdAsEconomy) -> float:
    """phi = 1 / (1 + eta kappa): the share of last period's gap left after one period."""
    return 1.0 / (1.0 + e.eta * e.kappa)


def half_life(e: AdAsEconomy) -> float:
    """ln 2 / ln(1 + eta kappa) periods, by log1p (accurate when eta kappa is small)."""
    return math.log(2.0) / math.log1p(e.eta * e.kappa)


def price_components(e: AdAsEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Row i: shock i's term v_i e_i,t of the price recurrence."""
    out = np.zeros((len(shocks), horizon + 1))
    for i, (kind, profile) in enumerate(shocks):
        path = shock_path(profile, horizon)
        if kind == MONETARY:
            out[i] = (e.kappa * e.eta) * path
        elif kind == COST_PUSH:
            out[i] = path
        else:
            out[i] = e.kappa * path
    return out


def gap_components(e: AdAsEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Row i: shock i's term of the gap recurrence (De, eta De, or -eta e for cost-push)."""
    out = np.zeros((len(shocks), horizon + 1))
    for i, (kind, profile) in enumerate(shocks):
        path = shock_path(profile, horizon)
        if kind == COST_PUSH:
            out[i] = -e.eta * path
            continue
        s = profile.start_period
        de = np.zeros(horizon + 1)
        if s <= horizon:
            de[s] = path[s]
            de[s + 1 :] = (profile.persistence - 1.0) * path[s:-1]
        out[i] = e.eta * de if kind == MONETARY else de
    return out


def _recur(drive: FloatArray, phi: float) -> FloatArray:
    y = np.zeros_like(drive)
    for t in range(1, len(drive)):
        y[t] = phi * (y[t - 1] + drive[t])
    return y


def simulate_price(e: AdAsEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """p_0..p_H from p_0 = 0; ``shocks = []`` is the baseline (all zeros)."""
    return _recur(price_components(e, shocks, horizon).sum(axis=0), convergence_factor(e))


def simulate_gap(e: AdAsEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """x_0..x_H from x_0 = 0; ``shocks = []`` is the baseline (all zeros)."""
    return _recur(gap_components(e, shocks, horizon).sum(axis=0), convergence_factor(e))


def long_run_price_change(e: AdAsEconomy, shocks: Sequence[Shock]) -> float:
    """Dp* = sum of Dd / eta (demand, fiscal) or Dm (monetary) over permanent shocks; else 0."""
    total = 0.0
    for kind, profile in shocks:
        if profile.persistence == 1.0 and kind != COST_PUSH:  # cost-push rho = 1 refused (D4)
            total += profile.size if kind == MONETARY else profile.size / e.eta
    return total


def impact(e: AdAsEconomy, shock: Shock) -> tuple[float, float]:
    """(output gap, price change) in the shock's start period for it alone (R4)."""
    kind, profile = shock
    phi, a = convergence_factor(e), profile.size
    if kind == MONETARY:
        return e.eta * phi * a, (e.kappa * e.eta) * phi * a
    if kind == COST_PUSH:
        return -e.eta * phi * a, phi * a
    return phi * a, e.kappa * phi * a
