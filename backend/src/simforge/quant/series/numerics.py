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


def is_constant(x: FloatArray) -> bool:
    """SD at most 8·ε·max|x| after careful centring: a spread at rounding level (5.4's 8ε)."""
    xs = x * pow2_scale(x)
    d = centred(xs)
    sd = math.sqrt(math.fsum((d * d).tolist()) / max(len(x) - 1, 1))
    return sd <= 8.0 * EPS * float(np.max(np.abs(xs)))
