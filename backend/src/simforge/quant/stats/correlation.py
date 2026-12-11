"""Pearson and Spearman correlation, their p-values and Fisher z intervals (roadmap 5.3).

Pure functions on NumPy arrays holding one pair's complete rows (both values valid).

Pearson r = Sxy / (√Sxx · √Syy) on values scaled by a power of two (exact unless the values
span so many orders of magnitude that the smallest underflow) and centred twice (the corrected
two-pass algorithm of 5.2), with sums by ``math.fsum``. Cauchy-Schwarz holds exactly for the
centred doubles, so |r| can pass 1 only through the rounding of the products, the square roots
and the division (about 3ε). Any |r| within 4ε of 1, on either side, is reported as ±1 and
counted as clipped (a perfect fit computed in floating point often lands 1 ulp short); an excess
over 4ε is also set to ±1 and counted, and fails a per-run check.
Spearman r_s is Pearson's r of the ranks, ties given their average rank.
"""

from __future__ import annotations

import functools
import itertools
import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
from scipy import stats

FloatArray = npt.NDArray[np.float64]

EPS = 2.0**-52
CLIP_LIMIT = 4 * EPS
EXACT_SPEARMAN_MAX_N = 9  # n! orderings: 362,880 at n = 9
P_FLOOR = 1e-300  # smaller p-values are reported as "below 1e-300"


@dataclass(frozen=True, slots=True)
class Coefficient:
    value: float | None  # None: fewer than 3 values or a constant variable
    clipped: bool  # rounding took |r| past 1 by at most 4ε and it was set to ±1
    excess: float  # |r| - 1 before clipping, when positive (0 otherwise)


def _scaled_centred(v: FloatArray) -> FloatArray:
    biggest = float(np.max(np.abs(v)))
    scale = math.ldexp(1.0, min(1023, -math.frexp(biggest)[1])) if biggest > 0 else 1.0
    w = v * scale
    w = w - math.fsum(w.tolist()) / len(w)
    return w - math.fsum(w.tolist()) / len(w)


def pearson(x: FloatArray, y: FloatArray) -> Coefficient:
    n = len(x)
    if n < 3:
        return Coefficient(None, False, 0.0)
    a, b = _scaled_centred(x), _scaled_centred(y)
    # Each product is one IEEE multiplication (NumPy's equals Python's); fsum adds them exactly
    # rounded.
    sxx = math.fsum((a * a).tolist())
    syy = math.fsum((b * b).tolist())
    if sxx == 0.0 or syy == 0.0:
        return Coefficient(None, False, 0.0)
    sxy = math.fsum((a * b).tolist())
    r = sxy / (math.sqrt(sxx) * math.sqrt(syy))
    excess = abs(r) - 1.0
    if excess > -CLIP_LIMIT:
        # Within rounding of a perfect fit (either side of 1): indistinguishable from ±1, so it
        # is reported as ±1 and counted, and the perfect-fit rules apply (no t p-value).
        return Coefficient(math.copysign(1.0, r), abs(r) != 1.0, max(excess, 0.0))
    return Coefficient(r, False, 0.0)


def average_ranks(v: FloatArray) -> FloatArray:
    """Ranks 1..n, tied values given the mean of the ranks they span."""
    return np.asarray(stats.rankdata(v, method="average"), dtype=np.float64)


def has_ties(v: FloatArray) -> bool:
    return len(np.unique(v)) != len(v)


def spearman(x: FloatArray, y: FloatArray) -> Coefficient:
    return pearson(average_ranks(x), average_ranks(y))


def t_pvalue(r: float, n: int) -> float | None:
    """Two-sided p for 'no correlation' from t = r √((n - 2)/((1 - r)(1 + r))) on n - 2 df."""
    if n < 3 or abs(r) >= 1.0:
        return None
    t = abs(r) * math.sqrt((n - 2) / ((1.0 - r) * (1.0 + r)))
    return float(min(1.0, 2.0 * stats.t.sf(t, n - 2)))


@functools.cache
def _spearman_null(n: int) -> tuple[npt.NDArray[np.int64], npt.NDArray[np.int64]]:
    """Every attainable Σd² for n untied ranks, with how many orderings give it."""
    base = np.arange(1, n + 1)
    perms = np.array(list(itertools.permutations(range(1, n + 1))), dtype=np.int64)
    d2 = ((perms - base) ** 2).sum(axis=1)
    values, counts = np.unique(d2, return_counts=True)
    return values, counts


def spearman_exact_pvalue(rs: float, n: int) -> float:
    """Two-sided exact p: the share of the n! orderings with |r_s| at least the observed one
    (untied ranks, n <= 9). r_s = 1 - 6Σd²/(n(n² - 1)) takes few values, so the comparison
    allows a few roundings."""
    values, counts = _spearman_null(n)
    rs_all = 1.0 - 6.0 * values / (n * (n * n - 1))
    hit = np.abs(rs_all) >= abs(rs) - 1e-12
    return float(counts[hit].sum() / counts.sum())


def fisher_interval(
    r: float, n: int, confidence: float, variance_factor: float = 1.0
) -> tuple[float, float] | None:
    """tanh(atanh r ± z √(variance_factor / (n - 3))); [r, r] at |r| = 1; None for n < 4.
    variance_factor 1 is Fisher's (Pearson); 1 + r_s²/2 is Bonett and Wright's (Spearman)."""
    if n < 4:
        return None
    if abs(r) >= 1.0:
        return (r, r)
    z = float(stats.norm.ppf(0.5 + confidence / 2))
    half = z * math.sqrt(variance_factor / (n - 3))
    centre = math.atanh(r)
    return (math.tanh(centre - half), math.tanh(centre + half))
