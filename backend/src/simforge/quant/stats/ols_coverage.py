"""Coverage of the OLS slope intervals by simulation (roadmap 5.4).

Simple regression y = 1 + 2x + e on a fixed design: x is drawn once per run from a
log-normal(0, 0.5) (skewed, so a few rows have high leverage) and sorted; then `replications`
error vectors are drawn and every interval for the slope is checked for containing 2.
Scenarios: ``equal`` (e ~ N(0, 1): the classical interval is exact) and ``unequal``
(e ~ N(0, x²): the spread grows with x, breaking the equal-variance assumption on purpose).

Vectorised: with the fixed design, the slope is a·y for a = row 2 of R⁻¹Qᵀ (never (XᵀX)⁻¹), the
residuals are y - Q(Qᵀy), and every HC variance is Σ aᵢ² ωᵢ. HC0, HC2 and HC3 are summed in one
order and HC1 is HC0 · √(n/(n - 2)), so on every draw HC0 <= HC1 and HC0 <= HC2 <= HC3 hold
exactly in floating point too (rounding is monotone): the intervals are nested.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from scipy import linalg, stats

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.stats.first_intervals import FirstIntervals, first_intervals

Scenario = Literal["equal", "unequal"]
METHODS = ("classical", "HC0", "HC1", "HC2", "HC3")
TRUE_SLOPE = 2.0
TRUE_INTERCEPT = 1.0
DESIGN_SIGMA = 0.5
# Values per drawn array, bounding memory (about 8 MB per array).
CHUNK_VALUES = 1_000_000
SHOWN_METHODS = ("classical", "HC3")  # drawn one by one: the usual interval and the robust one
FloatArray = npt.NDArray[np.float64]


@dataclass(frozen=True)
class OlsCoverageResult:
    hits: dict[str, int]
    max_leverage: float
    x_min: float
    x_max: float
    slope_mean: float
    slope_sd: float
    first: list[FirstIntervals]


def design(n: int, rng: np.random.Generator) -> FloatArray:
    return np.sort(rng.lognormal(0.0, DESIGN_SIGMA, n))


def simulate(
    n: int, replications: int, confidence: float, scenario: Scenario, seed: int
) -> OlsCoverageResult:
    rng = np.random.default_rng(seed)  # PCG64(SeedSequence(seed)); the design is drawn first
    x = design(n, rng)
    xd = np.column_stack([np.ones(n), x])
    q, r = linalg.qr(xd, mode="economic")
    a = linalg.solve_triangular(r, q.T)[1]  # slope = a · y
    a2 = a * a
    h = np.sum(q * q, axis=1)
    w2 = 1.0 / (1.0 - h)
    w3 = w2 * w2
    df = n - 2
    tq = float(stats.t.ppf(0.5 + confidence / 2, df))
    hc1 = math.sqrt(n / df)
    spread = x if scenario == "unequal" else np.ones(n)
    mean_y = TRUE_INTERCEPT + TRUE_SLOPE * x

    chunk = max(1, CHUNK_VALUES // n)
    hits = dict.fromkeys(METHODS, 0)
    total = squares = 0.0
    done = 0
    first: list[FirstIntervals] = []
    while done < replications:
        stop_if_cancelled()
        m = min(chunk, replications - done)
        y = mean_y + rng.standard_normal((m, n)) * spread
        slope = y @ a
        e = y - (y @ q) @ q.T
        e2 = e * e
        s2 = np.sum(e2, axis=1) / df
        miss = np.abs(slope - TRUE_SLOPE)
        se = {
            "classical": np.sqrt(s2 * float(np.sum(a2))),
            "HC0": np.sqrt(np.sum(e2 * a2, axis=1)),
            "HC2": np.sqrt(np.sum(e2 * a2 * w2, axis=1)),
            "HC3": np.sqrt(np.sum(e2 * a2 * w3, axis=1)),
        }
        se["HC1"] = se["HC0"] * hc1
        for method in METHODS:
            half = tq * se[method]
            inside = miss <= half
            hits[method] += int(np.sum(inside))
            if done == 0 and method in SHOWN_METHODS:
                first.append(
                    first_intervals(method, TRUE_SLOPE, slope - half, slope + half, inside)
                )
        shifted = slope - TRUE_SLOPE  # shifted sums: the mean is near 2, so no cancellation
        total += math.fsum(shifted.tolist())
        squares += math.fsum((shifted * shifted).tolist())
        done += m

    shift = total / replications
    mean = TRUE_SLOPE + shift
    var = max(0.0, (squares - replications * shift * shift) / (replications - 1))
    return OlsCoverageResult(
        hits=hits,
        max_leverage=float(np.max(h)),
        x_min=float(x[0]),
        x_max=float(x[-1]),
        slope_mean=mean,
        slope_sd=math.sqrt(var),
        first=first,
    )
