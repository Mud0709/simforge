"""Exploration helpers for the cleaned table (roadmap 5.2): lag-1 autocorrelation, the shown
subset of rows, and gaps in a time axis. Pure functions on NumPy arrays.

Lag-1 autocorrelation (NIST StRD's definition, the usual biased estimator):

    r1 = sum_t (x_t - m)(x_{t+1} - m) / sum_t (x_t - m)^2

with m the mean of the valid values. With missing values the numerator sums only adjacent pairs
where both values are valid, and the denominator all valid values (a stated convention). It
depends on the order of the rows, so callers say which order they used.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

FloatArray = npt.NDArray[np.float64]
BoolArray = npt.NDArray[np.bool_]
IntArray = npt.NDArray[np.int64]


@dataclass(frozen=True, slots=True)
class Lag1:
    value: float | None  # None: fewer than 3 valid values, no adjacent pairs, or zero variance
    pairs: int


def lag1_autocorrelation(values: FloatArray, valid: BoolArray, mean: float) -> Lag1:
    """r1 of ``values`` in the given order, over adjacent valid pairs, centred on ``mean``."""
    pair_mask = valid[:-1] & valid[1:] if len(values) > 1 else np.zeros(0, dtype=bool)
    pairs = int(pair_mask.sum())
    n_valid = int(valid.sum())
    if n_valid < 3 or pairs == 0:
        return Lag1(None, pairs)
    x = values[valid]
    # Scale by a power of two (exact in binary) so that x - mean and its square cannot overflow
    # for values near the double-precision limit; the ratio r1 does not depend on the scale.
    biggest = max(float(np.max(np.abs(x))), abs(mean))
    # The exponent is capped at 1023: for subnormal data (max |x| <= 2^-1023) 2^-e would not be
    # representable; 2^1023 still lifts their squares far above the underflow threshold.
    scale = math.ldexp(1.0, min(1023, -math.frexp(biggest)[1])) if biggest > 0 else 1.0
    d = (values * scale) - (mean * scale)
    # The mean is a rounded double. For data with a large common offset (NIST NumAcc4: values
    # near 1e7 that differ by 0.1) that rounding is a visible share of each deviation, so the
    # centre is corrected by the mean of the deviations (the corrected two-pass algorithm).
    d = d - math.fsum(float(v) for v in d[valid]) / n_valid
    den = math.fsum(float(v) * float(v) for v in d[valid])
    if den == 0.0:
        return Lag1(None, pairs)
    left = d[:-1][pair_mask]
    right = d[1:][pair_mask]
    num = math.fsum(float(a) * float(b) for a, b in zip(left, right, strict=True))
    return Lag1(num / den, pairs)


def every_kth(complete: BoolArray, cap: int) -> tuple[IntArray, int]:
    """Positions of the shown rows and k: the complete rows at positions 0, k, 2k, ... among
    the complete rows, with k = ceil(n / cap) for n complete rows (k = 1 when n <= cap)."""
    rows = np.flatnonzero(complete).astype(np.int64)
    k = max(1, math.ceil(len(rows) / cap))
    return rows[::k], k


@dataclass(frozen=True, slots=True)
class Gaps:
    starts: list[int]  # microseconds, the timestamp before each gap
    ends: list[int]  # the timestamp after it
    total: int  # all gaps, also those beyond the listed ones
    median_interval: int | None  # microseconds between consecutive distinct timestamps
    repeated: int  # timestamps equal to an earlier one


GAP_FACTOR = 1.5
MAX_GAPS_LISTED = 100


def find_gaps(sorted_times: IntArray, listed: int = MAX_GAPS_LISTED) -> Gaps:
    """Intervals longer than 1.5 x the median interval between consecutive distinct timestamps
    (a heuristic: daily data without weekends shows every weekend)."""
    distinct = np.unique(sorted_times)
    repeated = len(sorted_times) - len(distinct)
    if len(distinct) < 2:
        return Gaps([], [], 0, None, repeated)
    intervals = np.diff(distinct)
    median = float(np.median(intervals))
    hit = np.flatnonzero(intervals > GAP_FACTOR * median)
    shown = hit[:listed]
    return Gaps(
        starts=[int(distinct[i]) for i in shown],
        ends=[int(distinct[i + 1]) for i in shown],
        total=len(hit),
        median_interval=round(median),
        repeated=repeated,
    )
