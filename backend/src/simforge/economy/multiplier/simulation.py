"""Keynesian dynamic multiplier: the pure engine (roadmap 3.1, plan D1-D6).

No HTTP, no Pydantic models of its own. Plain floats in, NumPy arrays out.

Model (expenditure lag, an assumption of timing)
------------------------------------------------
``Y_t = C_t + I + G_t + X - M_t``, ``C_t = C + c[(1 - tau) Y_{t-1} - T_{t-1}]``,
``M_t = m Y_{t-1}``, so ``Y_t = A_t + b Y_{t-1}`` with
``A_t = C + I + G_t + X - c T_{t-1}`` and ``b = c(1 - tau) - m``.
Period 0 is the baseline steady state ``Y* = A / w``, ``w = 1 - b``.

Numerical notes
---------------
* ``w`` is the direct sum ``(1 - c)(1 - tau) + tau + m`` of non-negative terms, never
  ``1 - b`` (cancellation when b is near 1).
* Deviations use their own recurrence ``dY_t = dA_t + b dY_{t-1}`` from 0, with ``dA_t``
  summed from the shocks' components, never as a difference of two level paths.
* Shocks add 0.0 to the baseline autonomous spending before their effective period, so a
  scenario is bit-identical to the baseline until its first effect.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from simforge.economy.shocks import FloatArray, ShockProfile, shock_path

TAX = "lump_sum_tax"
Shock = tuple[str, ShockProfile]  # kind: "government_spending" | "lump_sum_tax" | "private_demand"


@dataclass(frozen=True, kw_only=True)
class MultiplierEconomy:
    """Parameters (c, tau, m are fractions; the rest model units per period)."""

    mpc: float
    tax_rate: float
    import_propensity: float
    autonomous_consumption: float
    investment: float
    government_spending: float
    exports: float
    lump_sum_tax: float


def spending_propensity(e: MultiplierEconomy) -> float:
    """b = c(1 - tau) - m: the share of a unit of income re-spent on domestic output."""
    return e.mpc * (1.0 - e.tax_rate) - e.import_propensity


def withdrawal_rate(e: MultiplierEconomy) -> float:
    """w = 1 - b = MPS + MPT + MPM, by the direct sum (no cancellation)."""
    return (1.0 - e.mpc) * (1.0 - e.tax_rate) + e.tax_rate + e.import_propensity


def _baseline_autonomous(e: MultiplierEconomy) -> float:
    return (
        e.autonomous_consumption
        + e.investment
        + e.government_spending
        + e.exports
        - e.mpc * e.lump_sum_tax
    )


def steady_state_output(e: MultiplierEconomy) -> float:
    """Baseline Y* = A / w."""
    return _baseline_autonomous(e) / withdrawal_rate(e)


def _delta_autonomous(e: MultiplierEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """dA_0..dA_H: spending and demand enter at t, a tax change as -c dT_{t-1}."""
    da = np.zeros(horizon + 1)
    for kind, profile in shocks:
        path = shock_path(profile, horizon)
        if kind == TAX:
            da[1:] += -e.mpc * path[:-1]
        else:
            da += path
    return da


def autonomous_path(e: MultiplierEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Scenario A_0..A_H (the baseline value plus the shocks' components)."""
    return _baseline_autonomous(e) + _delta_autonomous(e, shocks, horizon)


def _recur(a: FloatArray, b: float, y0: float) -> FloatArray:
    y = np.empty_like(a)
    y[0] = y0
    for t in range(1, len(a)):
        y[t] = a[t] + b * y[t - 1]
    return y


def simulate_levels(e: MultiplierEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """Y_0..Y_H from Y_0 = baseline Y*; ``shocks = []`` is the baseline."""
    a = autonomous_path(e, shocks, horizon)
    return _recur(a, spending_propensity(e), steady_state_output(e))


def simulate_deviation(e: MultiplierEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """dY_0..dY_H by dY_t = dA_t + b dY_{t-1} from dY = 0."""
    da = _delta_autonomous(e, shocks, horizon)
    return _recur(da, spending_propensity(e), float(da[0]))


def _impact(e: MultiplierEconomy, kind: str, size: float) -> float:
    """A shock's impact on A: size, or -c size for a tax change."""
    return -e.mpc * size if kind == TAX else size


def long_run_deviation(e: MultiplierEconomy, shocks: Sequence[Shock]) -> float | None:
    """Sum of a / w (or -c dT / w) over the permanent shocks; None when none is permanent."""
    w = withdrawal_rate(e)
    terms = [_impact(e, k, p.size) / w for k, p in shocks if p.persistence == 1.0]
    return sum(terms) if terms else None


def rounds(e: MultiplierEconomy, shock: Shock, horizon: int) -> FloatArray:
    """One shock's one-off rounds of spending dA b^j, j = 0..min(horizon, 30).

    Rounds are counted from the shock's first effect, so ``horizon`` is the number of periods
    left after it; ``model._rounds`` picks the first shock and applies the tax lag.
    """
    kind, profile = shock
    b, x = spending_propensity(e), _impact(e, kind, profile.size)
    out = np.empty(min(horizon, 30) + 1)
    for j in range(len(out)):
        out[j] = x
        x *= b
    return out
