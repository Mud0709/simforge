"""Descriptive statistics of one data set, computed exactly (pure, no I/O).

Each value is read as the decimal number it was written as (``as_decimal``), so 0.1 means
exactly one tenth, as on a calculator, not the nearest double. ``fractions.Fraction`` holds
those decimals without error, and sums, means, quartiles and variances of rationals are
rational. Each statistic is computed exactly and rounded once, at the end, by the caller.
The one exception is a standard deviation, a square root, which ``model.py`` takes of the
rounded variance.
"""

from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass
from fractions import Fraction
from itertools import accumulate

OUTLIER_FACTOR = Fraction(3, 2)  # the IB's 1.5 x IQR rule


@dataclass(frozen=True, slots=True)
class ExactSummary:
    """Exact statistics of a data set of n >= 2 values."""

    n: int
    sorted_values: list[Fraction]
    mean: Fraction
    median: Fraction
    min: Fraction
    max: Fraction
    #: IB quartiles: medians of the lower and upper halves (the median excluded when n is odd).
    ib_q1: Fraction
    ib_q3: Fraction
    #: Interpolated ("type 7") quartiles: x[h] by linear interpolation, h = (n - 1) p.
    interp_q1: Fraction
    interp_q3: Fraction
    #: Sum of squared deviations from the mean.
    sum_squares: Fraction

    @property
    def ib_iqr(self) -> Fraction:
        return self.ib_q3 - self.ib_q1

    @property
    def interp_iqr(self) -> Fraction:
        return self.interp_q3 - self.interp_q1

    @property
    def population_variance(self) -> Fraction:  # sigma^2, the IB's variance
        return self.sum_squares / self.n

    @property
    def sample_variance(self) -> Fraction:  # s^2
        return self.sum_squares / (self.n - 1)

    @property
    def lower_fence(self) -> Fraction:
        return self.ib_q1 - OUTLIER_FACTOR * self.ib_iqr

    @property
    def upper_fence(self) -> Fraction:
        return self.ib_q3 + OUTLIER_FACTOR * self.ib_iqr

    def outliers(self) -> list[Fraction]:
        """Values strictly beyond a fence; a value exactly on a fence is not an outlier."""
        lo, hi = self.lower_fence, self.upper_fence
        return [x for x in self.sorted_values if x < lo or x > hi]

    def whiskers(self) -> tuple[Fraction, Fraction]:
        """The smallest and largest values that are not outliers (box-plot whisker ends)."""
        lo, hi = self.lower_fence, self.upper_fence
        inside = [x for x in self.sorted_values if lo <= x <= hi]
        # The median lies between the fences, so at least one value is inside.
        return inside[0], inside[-1]


def as_decimal(x: float) -> Fraction:
    """The shortest decimal that rounds to ``x`` (Python's repr), as an exact fraction.

    A JSON number of up to 15 significant digits arrives as the double nearest to it, and
    the shortest decimal naming that double is the number as written. Reading it back as a
    decimal keeps 0.1 + 0.2 = 0.3 exact, so a value on an outlier fence in decimal arithmetic
    is on the fence here too.
    """
    return Fraction(repr(x))


def median_of_sorted(xs: list[Fraction]) -> Fraction:
    n = len(xs)
    if n == 0:
        raise ValueError("the median needs at least one value")
    m = n // 2
    return xs[m] if n % 2 else (xs[m - 1] + xs[m]) / 2


def ib_halves(xs: list[Fraction]) -> tuple[list[Fraction], list[Fraction]]:
    """Lower and upper halves of sorted values; with an odd count the median is in neither."""
    n = len(xs)
    return xs[: n // 2], xs[(n + 1) // 2 :]


def interpolated_quantile(xs: list[Fraction], p: Fraction) -> Fraction:
    """Hyndman and Fan's type 7, exactly: h = (n - 1) p, x[floor h] + (h - floor h) * step."""
    h = (len(xs) - 1) * p
    j = math.floor(h)
    g = h - j
    if g == 0:
        return xs[j]
    return xs[j] + g * (xs[j + 1] - xs[j])


def summarise(values: list[Fraction]) -> ExactSummary:
    if len(values) < 2:
        raise ValueError("a data set needs at least two values")
    xs = sorted(values)
    n = len(xs)
    mean = sum(xs, Fraction(0)) / n
    lower, upper = ib_halves(xs)
    return ExactSummary(
        n=n,
        sorted_values=xs,
        mean=mean,
        median=median_of_sorted(xs),
        min=xs[0],
        max=xs[-1],
        ib_q1=median_of_sorted(lower),
        ib_q3=median_of_sorted(upper),
        interp_q1=interpolated_quantile(xs, Fraction(1, 4)),
        interp_q3=interpolated_quantile(xs, Fraction(3, 4)),
        sum_squares=sum(((x - mean) ** 2 for x in xs), Fraction(0)),
    )


def modes(values: list[Fraction]) -> list[Fraction]:
    """The most frequent values, ascending; empty when every value occurs exactly once."""
    counts = Counter(values)
    top = max(counts.values())
    if top == 1:
        return []
    return sorted(v for v, c in counts.items() if c == top)


@dataclass(frozen=True, slots=True)
class Grouped:
    """Equal classes [start + kw, start + (k + 1)w) and how many values fall in each."""

    width: Fraction
    boundaries: list[Fraction]
    frequencies: list[int]

    @property
    def midpoints(self) -> list[Fraction]:
        return [b + self.width / 2 for b in self.boundaries[:-1]]

    @property
    def cumulative(self) -> list[int]:
        return [0, *accumulate(self.frequencies)]

    @property
    def mean(self) -> Fraction:
        pairs = zip(self.frequencies, self.midpoints, strict=True)
        return sum((f * m for f, m in pairs), Fraction(0)) / sum(self.frequencies)

    def read_off(self, p: Fraction) -> Fraction:
        """The value where the straight-line cumulative frequency graph reaches p of n.

        Where the graph is flat at that height (empty classes), the middle of the flat part.
        """
        target = p * sum(self.frequencies)
        c = self.cumulative
        if target in c:
            level = [b for b, k in zip(self.boundaries, c, strict=True) if k == target]
            return (level[0] + level[-1]) / 2
        k = next(i for i, below in enumerate(c) if below > target) - 1
        return self.boundaries[k] + self.width * (target - c[k]) / self.frequencies[k]


def round_width(spread: Fraction) -> Fraction:
    """The smallest of 1, 2, 5 x 10^k that cuts ``spread`` into at most 8 widths."""
    if spread == 0:
        return Fraction(1)
    k = math.floor(math.log10(spread / 8)) - 1  # one below, so rounding in log10 cannot matter
    while True:
        for m in (1, 2, 5):
            width = m * Fraction(10) ** k
            if 8 * width >= spread:
                return width
        k += 1


def group(xs: list[Fraction], width: Fraction | None = None) -> Grouped:
    """Sorts values into classes that start at a multiple of the width."""
    low, high = min(xs), max(xs)
    w = round_width(high - low) if width is None else width
    first = math.floor(low / w)
    frequencies = [0] * (math.floor(high / w) - first + 1)
    for x in xs:
        frequencies[math.floor(x / w) - first] += 1
    boundaries = [(first + k) * w for k in range(len(frequencies) + 1)]
    return Grouped(width=w, boundaries=boundaries, frequencies=frequencies)


def transform(values: list[Fraction], scale: Fraction, shift: Fraction) -> list[Fraction]:
    """y = a x + b, exactly."""
    return [scale * x + shift for x in values]
