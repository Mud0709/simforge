"""STL decomposition (Cleveland et al. 1990) by statsmodels, additive (roadmap 5.5).

Seasonal window 7; trend and low-pass windows by statsmodels' rules; every smoother evaluated
every ceil(window/10) points and interpolated between (Cleveland et al.'s advice), which keeps
a 1,000-point period at n = 50,000 under 2 s even with robust weights (measured in the plan)."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.quant.series.numerics import pow2_scale

FloatArray = npt.NDArray[np.float64]
SEASONAL = 7
MAX_PERIOD = 1000


@dataclass(frozen=True)
class Decomposition:
    trend: FloatArray
    seasonal: FloatArray
    remainder: FloatArray
    trend_window: int
    low_pass_window: int
    gap: float  # max |T + S + R - x| / max |x|, on the scaled values (before un-scaling)


def windows(period: int) -> tuple[int, int]:
    """statsmodels' default trend and low-pass windows (odd)."""
    trend = math.ceil(1.5 * period / (1 - 1.5 / SEASONAL))
    trend += trend % 2 == 0
    low = period + 1
    low += low % 2 == 0
    return trend, low


def stl(x: FloatArray, period: int, robust: bool) -> Decomposition:
    from statsmodels.tsa.seasonal import STL  # slow to load, and few runs need it

    trend_w, low_w = windows(period)
    scale = pow2_scale(x)
    fit = STL(
        x * scale,
        period=period,
        seasonal=SEASONAL,
        trend=trend_w,
        low_pass=low_w,
        robust=robust,
        seasonal_jump=math.ceil(SEASONAL / 10),
        trend_jump=math.ceil(trend_w / 10),
        low_pass_jump=math.ceil(low_w / 10),
    ).fit()
    xs = x * scale
    parts = np.asarray(fit.trend) + np.asarray(fit.seasonal) + np.asarray(fit.resid)
    gap = float(np.max(np.abs(parts - xs))) / float(np.max(np.abs(xs)))
    with np.errstate(over="ignore"):
        return Decomposition(
            np.asarray(fit.trend) / scale,
            np.asarray(fit.seasonal) / scale,
            np.asarray(fit.resid) / scale,
            trend_w,
            low_w,
            gap,
        )
