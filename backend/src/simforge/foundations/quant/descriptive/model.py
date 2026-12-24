"""Orchestrates one Q1 run: exact statistics, both conventions, the transformation, checks.

Pure computation: no HTTP, no database. Rounding: u = 2^-53 is the unit roundoff. A
statistic computed exactly and rounded once is within u (relative) of the exact value; a
standard deviation, sqrt(fl(variance)) rounded, is within 1.5u (first order).
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from fractions import Fraction

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.quant.descriptive import statistics as st
from simforge.foundations.quant.descriptive.schemas import (
    DescriptiveRequest,
    GroupedData,
    IbConventions,
    InterpolatedConventions,
    TransformStats,
)

MODEL_INFO = ModelInfo(
    id="quant.foundations.descriptive",
    version="1.0.0",
    name="Describing data the IB way (IB Foundations Q1)",
    description="Mean, median, mode, quartiles, standard deviation, outliers and a box plot "
    "for one data set, with the IB's conventions beside the interpolated quartiles and the "
    "sample standard deviation, and the effect of a transformation y = a x + b.",
)

UNITS: dict[str, str] = {
    "values": "the data's own unit",
    "mean": "the data's unit",
    "median": "the data's unit",
    "quartiles": "the data's unit",
    "standard_deviation": "the data's unit",
    "variance": "the data's unit squared",
    "scale": "dimensionless",
    "shift": "the data's unit",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="ib_quartiles",
        statement="IB quartiles: Q1 and Q3 are the medians of the lower and upper halves of "
        "the ordered data; when n is odd the median belongs to neither half. This is the "
        "rule of the TI-84 and Casio calculators. Other rules exist; the interpolated "
        "('type 7') quartiles are shown beside it for comparison.",
    ),
    Assumption(
        id="population_sd",
        statement="The data are treated as the whole population: sigma divides the sum of "
        "squared deviations by n. The sample standard deviation s (dividing by n - 1) is "
        "shown for comparison.",
    ),
    Assumption(
        id="outlier_rule",
        statement="An outlier is a value more than 1.5 x IQR below Q1 or above Q3, using the "
        "IB quartiles. A value exactly on a fence is not an outlier.",
    ),
    Assumption(
        id="mode",
        statement="A mode is a value that occurs most often, by exact equality of the values "
        "as entered. If every value occurs once, there is no mode.",
    ),
    Assumption(
        id="values_as_entered",
        statement="Values are used exactly as written, as decimals (0.1 is exactly one tenth, "
        "as on a calculator), with no rounding to significant figures first. Up to 15 "
        "significant digits are kept as typed.",
    ),
    Assumption(
        id="classes",
        statement="The grouped table, histogram and cumulative frequency graph use classes of "
        "equal width; a value on a boundary goes in the upper class. Estimates from the table "
        "treat the values in a class as spread evenly through it, so they are approximate even "
        "though the statistics above are exact.",
    ),
]

METHOD_NOTE = (
    "Every statistic is computed exactly in rational arithmetic (each value as the decimal "
    "it was written as) "
    "and rounded once to double precision, so it is within one rounding of the exact value. "
    "Standard deviations are square roots of the rounded variances (within 1.5 roundings). "
    "The transformed statistics are recomputed from the transformed data y = a x + b; the "
    "predicted ones apply the rules to the original statistics. Both are exact before "
    "rounding, so they agree to the last digit when the rules hold."
)

U = 2.0**-53


@dataclass(frozen=True, slots=True)
class DescriptiveComputation:
    n: int
    sorted_values: list[float]
    mean: float
    median: float
    modes: list[float]
    mode_count: int
    min: float
    max: float
    range: float
    ib: IbConventions
    interpolated: InterpolatedConventions
    grouped: GroupedData
    transformed: TransformStats
    predicted: TransformStats
    checks: list[ValidationCheck]
    elapsed_ms: float


def _sd(variance: Fraction) -> float:
    return math.sqrt(float(variance))


def _ib(s: st.ExactSummary) -> IbConventions:
    low, high = s.whiskers()
    return IbConventions(
        q1=float(s.ib_q1),
        q3=float(s.ib_q3),
        iqr=float(s.ib_iqr),
        variance=float(s.population_variance),
        standard_deviation=_sd(s.population_variance),
        lower_fence=float(s.lower_fence),
        upper_fence=float(s.upper_fence),
        outliers=[float(x) for x in s.outliers()],
        whisker_low=float(low),
        whisker_high=float(high),
    )


def _stats(
    mean: Fraction, median: Fraction, q1: Fraction, q3: Fraction, var: Fraction
) -> TransformStats:
    return TransformStats(
        mean=float(mean),
        median=float(median),
        q1=float(q1),
        q3=float(q3),
        iqr=float(q3 - q1),
        standard_deviation=_sd(var),
    )


def _grouped(g: st.Grouped) -> GroupedData:
    most = max(g.frequencies)
    return GroupedData(
        class_width=float(g.width),
        boundaries=[float(b) for b in g.boundaries],
        midpoints=[float(m) for m in g.midpoints],
        frequencies=g.frequencies,
        cumulative=g.cumulative,
        modal_classes=[k for k, f in enumerate(g.frequencies) if f == most],
        estimated_mean=float(g.mean),
        estimated_median=float(g.read_off(Fraction(1, 2))),
        estimated_q1=float(g.read_off(Fraction(1, 4))),
        estimated_q3=float(g.read_off(Fraction(3, 4))),
    )


def _grouped_check(g: st.Grouped, s: st.ExactSummary) -> ValidationCheck:
    # QD-C7: every value is within w/2 of its class midpoint, so the two means are too.
    gap = abs(g.mean - s.mean)
    return ValidationCheck(
        id="grouped_mean",
        label="Mean from the grouped table is within half a class width of the mean",
        value=float(gap),
        threshold=float(g.width / 2),
        passed=gap <= g.width / 2,
        kind="exact_identity",
        note="A theorem: no value is further than half a class width from its class midpoint. "
        "Exact comparison of rational numbers.",
    )


def per_run_checks(
    xs: list[float], s: st.ExactSummary, t: st.ExactSummary, a: Fraction, b: Fraction
) -> list[ValidationCheck]:
    mean, sigma = float(s.mean), _sd(s.population_variance)
    # The float cross-checks use the doubles; the exact statistics use the decimals each
    # double stands for, which differ from them by at most u|x| each (the data perturbation).
    scale = max(abs(x) for x in xs)
    mean_abs = math.fsum(abs(x) for x in xs) / len(xs)

    # QD-C1 (mean_fsum): an independent float mean, math.fsum (correctly rounded sum) / n,
    # is within
    # (2u + u^2)|mean| of the doubles' exact mean, which is within u mean|x| of the decimals'
    # mean; the reported mean is within u|mean|. First order 3u|mean| + u mean|x|; twice.
    fsum_mean = math.fsum(xs) / len(xs)
    c1 = abs(fsum_mean - mean)

    # QD-C2 (sigma_two_pass): an independent float two-pass sigma (fsum mean, rounded
    # deviations, fsum of squares).
    # Its variance is (sigma^2 + e^2)(1 + 5u) with e = |mean - fsum mean| <= 2u|mean|, so its
    # sigma is within 3.5u sigma + e of the doubles' exact sigma, which is within u max|x| of
    # the decimals' (sigma is 1-Lipschitz in the largest change of a value); the reported
    # sigma is within 1.5u sigma. First order 5u sigma + 2u|mean| + u max|x|; twice that.
    two_pass = math.sqrt(math.fsum((x - fsum_mean) ** 2 for x in xs) / len(xs))
    c2 = abs(two_pass - sigma)

    # QD-C3 (interpolated_quartiles_numpy): NumPy's own interpolated percentile (method
    # "linear", the same type 7 rule, written
    # independently). Its lerp a + (b - a) g rounds three times, each at most u * 2M with
    # M = max |x|; ours is within u|q|, and the decimals move a quartile (a weighted average
    # of two values) by at most u M. First order 8u M (the b - a term counts 2M); twice.
    np_q = np.percentile(np.asarray(xs, dtype=np.float64), [25.0, 75.0], method="linear")
    c3 = max(abs(float(np_q[0]) - float(s.interp_q1)), abs(float(np_q[1]) - float(s.interp_q3)))

    # QD-C5 (transform_location), QD-C6 (transform_spread): the transformation rules hold
    # exactly for the recomputed statistics. With a < 0
    # the order reverses, so the new Q1 comes from the old Q3. Exact rational comparisons.
    lo_q, hi_q = (s.ib_q1, s.ib_q3) if a >= 0 else (s.ib_q3, s.ib_q1)
    centre_gaps = [
        t.mean - (a * s.mean + b),
        t.median - (a * s.median + b),
        t.ib_q1 - (a * lo_q + b),
        t.ib_q3 - (a * hi_q + b),
    ]
    spread_gaps = [
        t.population_variance - a * a * s.population_variance,
        t.ib_iqr - abs(a) * s.ib_iqr,
    ]
    c4 = float(max(abs(g) for g in centre_gaps))
    c5 = float(max(abs(g) for g in spread_gaps))

    # Every nonzero |x| >= 1e-100 (schemas.py), so these thresholds and the variances are
    # normal numbers: no underflow weakens a bound.
    t1 = 6 * U * abs(mean) + 2 * U * mean_abs
    t2 = 10 * U * sigma + 4 * U * abs(mean) + 2 * U * scale
    t3 = 16 * U * scale
    # QD-C4 (five_number_order).
    ordered = s.min <= s.ib_q1 <= s.median <= s.ib_q3 <= s.max
    ordered = ordered and s.min <= s.interp_q1 <= s.median <= s.interp_q3 <= s.max
    return [
        ValidationCheck(
            id="mean_fsum",
            label="Mean: independent float sum (fsum / n) against the exact mean",
            value=c1,
            threshold=t1,
            passed=c1 <= t1,
            kind="numerical_diagnostic",
            note="Allowed: twice the first-order bound 3u|mean| + u mean|x|.",
        ),
        ValidationCheck(
            id="sigma_two_pass",
            label="sigma: independent two-pass float calculation against the exact value",
            value=c2,
            threshold=t2,
            passed=c2 <= t2,
            kind="numerical_diagnostic",
            note="Allowed: twice the first-order bound 5u sigma + 2u|mean| + u max|x| (the "
            "float mean's error adds to the spread).",
        ),
        ValidationCheck(
            id="interpolated_quartiles_numpy",
            label="Interpolated quartiles: NumPy's percentile against the exact values",
            value=c3,
            threshold=t3,
            passed=c3 <= t3,
            kind="numerical_diagnostic",
            note="Allowed: twice the first-order bound 8u max|x| of NumPy's interpolation.",
        ),
        ValidationCheck(
            id="five_number_order",
            label="min <= Q1 <= median <= Q3 <= max, for both quartile rules",
            value=0.0 if ordered else 1.0,
            threshold=0.0,
            passed=ordered,
            kind="exact_identity",
            note="Exact comparison of rational numbers.",
        ),
        ValidationCheck(
            id="transform_location",
            label="y = a x + b: mean, median, Q1, Q3 move to a(statistic) + b",
            value=c4,
            threshold=0.0,
            passed=c4 == 0.0,
            kind="exact_identity",
            note="Largest exact gap between the recomputed and the predicted value; checks "
            "the code, not the data (the rule is a theorem).",
        ),
        ValidationCheck(
            id="transform_spread",
            label="y = a x + b: variance scales by a^2, IQR by |a|; b changes neither",
            value=c5,
            threshold=0.0,
            passed=c5 == 0.0,
            kind="exact_identity",
            note="Largest exact gap; sigma scales by |a| because the variance scales by a^2.",
        ),
    ]


def run(request: DescriptiveRequest) -> DescriptiveComputation:
    start = time.perf_counter()
    xs = request.values
    exact = [st.as_decimal(x) for x in xs]
    s = st.summarise(exact)
    a, b = st.as_decimal(request.scale), st.as_decimal(request.shift)
    t = st.summarise(st.transform(exact, a, b))
    lo_q, hi_q = (s.ib_q1, s.ib_q3) if a >= 0 else (s.ib_q3, s.ib_q1)
    modes = st.modes(exact)
    width = request.class_width
    g = st.group(exact, None if width is None else st.as_decimal(width))
    checks = [*per_run_checks(xs, s, t, a, b), _grouped_check(g, s)]
    return DescriptiveComputation(
        n=s.n,
        sorted_values=[float(x) for x in s.sorted_values],
        mean=float(s.mean),
        median=float(s.median),
        modes=[float(m) for m in modes],
        mode_count=exact.count(modes[0]) if modes else 1,
        min=float(s.min),
        max=float(s.max),
        range=float(s.max - s.min),
        ib=_ib(s),
        interpolated=InterpolatedConventions(
            q1=float(s.interp_q1),
            q3=float(s.interp_q3),
            iqr=float(s.interp_iqr),
            variance=float(s.sample_variance),
            standard_deviation=_sd(s.sample_variance),
        ),
        grouped=_grouped(g),
        transformed=_stats(t.mean, t.median, t.ib_q1, t.ib_q3, t.population_variance),
        predicted=_stats(
            a * s.mean + b,
            a * s.median + b,
            a * lo_q + b,
            a * hi_q + b,
            a * a * s.population_variance,
        ),
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1000.0,
    )
