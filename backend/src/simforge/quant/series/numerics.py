"""Shared numerics for series: exact power-of-two scaling and careful centring."""

from __future__ import annotations

import math

import numpy as np
import numpy.typing as npt

FloatArray = npt.NDArray[np.float64]
EPS = 2.0**-52


def pow2_scale(x: FloatArray) -> float:
    """A power of two that brings max |x| to [0.5, 1); exact, so ratios do not change.

    The exponent is capped at 1023 (5.2's rule): for subnormal data 2^-e would not be
    representable, and 2^1023 still lifts their squares far above the underflow threshold."""
    biggest = float(np.max(np.abs(x))) if len(x) else 0.0
    if biggest == 0.0:
        return 1.0
    return math.ldexp(1.0, min(1023, -math.frexp(biggest)[1]))


def centred(x: FloatArray) -> FloatArray:
    """x minus its mean, corrected by the mean of the deviations (corrected two-pass)."""
    n = len(x)
    d = x - math.fsum(x.tolist()) / n
    return d - math.fsum(d.tolist()) / n


def rounding_floor(levels: FloatArray, kind: str) -> float:
    """The spread that rounding of the input levels alone can give the analysed series.

    Each level carries about eps·|x| of rounding. A difference inherits it from the levels, not
    from its own (small) size; a return divides it by the previous level; a log turns it into
    about eps absolute. Measured in the review: the differences of 3 + 0.1t and the log returns
    of 3·1.01^t scatter at this level, so judging them by their own size would analyse noise."""
    big = float(np.max(np.abs(levels)))
    if kind == "difference":
        return big
    if kind in ("simple_return", "log_return"):
        return big / float(np.min(np.abs(levels[:-1])))
    if kind == "log":
        return max(1.0, float(np.max(np.abs(np.log(levels)))))
    return big


def is_constant(x: FloatArray, floor: float | None = None) -> bool:
    """SD at most 8·eps·floor after careful centring (5.4's 8 eps): a spread at rounding level.
    ``floor`` defaults to max|x|; for a transformed series pass ``rounding_floor``."""
    scale = pow2_scale(x)
    d = centred(x * scale)
    sd = math.sqrt(math.fsum((d * d).tolist()) / max(len(x) - 1, 1)) / scale
    ref = float(np.max(np.abs(x))) if floor is None else floor
    if not math.isfinite(ref):  # levels spanning beyond the float range plainly vary
        return False
    return sd <= 8.0 * EPS * ref
