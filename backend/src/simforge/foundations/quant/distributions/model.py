"""One run of IB module Q3: tries drawn by chance beside the exact probabilities.

The probabilities come from the distributions' own formulas; only the tries are random. Every
band and statistical check uses an exact law (a sum of independent binomials is binomial, and so
is a count of hits), so none of them relies on a large number of tries.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import itertools
import math

import numpy as np
from scipy.stats import binom, chi2, norm

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.distributions.schemas import (
    DistributionsInputs,
    DistributionsResult,
    DistributionsSummary,
)

FALSE_ALARM = 1e-6
STEPS = 60  # stops of the film, and points of the graph of the share
BARS_PER_SD = 4
EDGE = 1e-9  # leave out binomial bars rarer than this, unless a try landed there

MODEL_INFO = ModelInfo(
    id="quant.foundations.distributions",
    version="1.0.0",
    name="Binomial and normal distributions (IB Foundations)",
    description="Random tries from a binomial or normal distribution beside its exact "
    "probabilities.",
)
UNITS = {"probability": "none", "values": "successes, or the measurement's own unit"}
ASSUMPTIONS = [
    Assumption(
        id="independent",
        statement="Tries don't affect each other, and neither do the trials inside one try. The "
        "chance of success never changes.",
    ),
    Assumption(
        id="random",
        statement="The luck comes from a computer's random-number generator (NumPy's PCG64). The "
        "same seed gives the same luck.",
    ),
]
EQUATIONS = [
    Equation(
        id="binomial",
        text="P(X = k) = C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ, mean np, variance np(1 − p)",
        meaning="The chance of exactly k successes in n trials.",
    ),
    Equation(
        id="normal",
        text="z = (x − μ)/σ",
        meaning="How many standard deviations x is from the mean. Every normal distribution has "
        "the same chances in terms of z.",
    ),
]
METHOD_NOTE = (
    "The chances are exact up to rounding. The tries are random. The 95% band comes from the "
    "binomial distribution of the number of hits, for each number of tries separately: over a "
    "whole run the share can leave it now and then."
)


def _between(z0: float, z1: float) -> float:
    """P(z0 ≤ Z ≤ z1), from the tail on the side where the range lies, so small chances keep
    their digits."""
    if z0 > 0:
        return float(norm.sf(z0) - norm.sf(z1))
    return float(norm.cdf(z1) - norm.cdf(z0))


def _statistical(
    check_id: str, label: str, value: float, lo: float, hi: float, note: str
) -> ValidationCheck:
    return ValidationCheck(
        id=check_id,
        label=label,
        value=max(lo - value, value - hi, 0.0),
        threshold=0.0,
        passed=lo <= value <= hi,
        kind="statistical_test",
        note=f"{note} Expected between {lo:.6g} and {hi:.6g}, and it is {value:.6g}. Correct code "
        "fails this about once in a million runs. The value is how far outside it lies.",
    )


def _count_limits(n: int, p: float) -> tuple[float, float]:
    """The central range of Binomial(n, p) that a run leaves with chance at most FALSE_ALARM."""
    return float(binom.ppf(FALSE_ALARM / 2, n, p)), float(binom.isf(FALSE_ALARM / 2, n, p))


def run(r: DistributionsInputs) -> KitRun[DistributionsResult, DistributionsSummary]:
    start = clock()
    rng = np.random.default_rng(r.seed)
    if r.kind == "binomial":
        n, p = r.trials, r.chance
        tries = rng.binomial(n, p, r.tries).astype(float)
        ks = np.arange(n + 1)
        pmf = binom.pmf(ks, n, p)
        probability = min(1.0, math.fsum(pmf[r.least : r.most + 1]))
        mean, variance = n * p, n * p * (1 - p)
        hits = (tries >= r.least) & (tries <= r.most)
        seen = np.flatnonzero(pmf >= EDGE)
        first = int(min(seen[0], tries.min()))
        last = int(max(seen[-1], tries.max()))
        edges = np.arange(first, last + 2) - 0.5
        exact = pmf[first : last + 1]
        in_range: list[bool] | None = [r.least <= k <= r.most for k in range(first, last + 1)]
        z_low = z_high = value_below = None
        total = float(tries.sum())
        lo, hi = _count_limits(n * r.tries, p)
        by_formula = float(binom.cdf(r.most, n, p) - binom.cdf(r.least - 1, n, p))
        checks = [
            check(
                "two_ways",
                "The chance of the range, added up and from the running total",
                probability,
                by_formula,
                1.0,
                "Adding P(X = k) against the difference of two cumulative probabilities.",
                allowance=1e-12,
            ),
            check(
                "mean_np",
                "Σ k·P(X = k) = np",
                math.fsum(ks * pmf),
                mean,
                max(mean, 1e-300),
                "The mean from its definition.",
                allowance=1e-11,
            )
            if mean > 0
            else check("mean_np", "Σ k·P(X = k) = np", 0.0, 0.0, 1.0, "Nothing ever succeeds."),
            _statistical(
                "all_successes",
                "Successes in all the tries together",
                total,
                lo,
                hi,
                "All the trials together are one large binomial experiment.",
            ),
        ]
    else:
        z = rng.standard_normal(r.tries)
        tries = r.mean + r.spread * z
        z_low, z_high = (r.low - r.mean) / r.spread, (r.high - r.mean) / r.spread
        probability = _between(z_low, z_high)
        mean, variance = r.mean, r.spread**2
        hits = (tries >= r.low) & (tries <= r.high)
        first = math.floor(min(-4.0, z.min()) * BARS_PER_SD)
        last = math.ceil(max(4.0, z.max()) * BARS_PER_SD)
        z_edges = np.arange(first, last + 1) / BARS_PER_SD
        edges = r.mean + r.spread * z_edges
        exact = np.array([_between(a, b) for a, b in itertools.pairwise(z_edges)])
        in_range = None
        value_below = r.mean + r.spread * float(norm.ppf(r.share_below))
        z_mean = float(z.mean()) * math.sqrt(r.tries)
        far = float(norm.isf(FALSE_ALARM / 2))
        squares = float(z @ z)
        checks = [
            check(
                "two_ways",
                "The chance of the range, from the error function",
                probability,
                (math.erf(z_high / math.sqrt(2)) - math.erf(z_low / math.sqrt(2))) / 2,
                1.0,
                "Two libraries' versions of the area under the curve.",
                allowance=1e-12,
            ),
            check(
                "inverse",
                "The share below the value found",
                float(norm.cdf((value_below - r.mean) / r.spread)),
                r.share_below,
                1.0 + abs(r.mean) / r.spread,
                "Turning the share into a value and back.",
                allowance=1e-12,
            ),
            _statistical(
                "average",
                "The average of the tries, in standard deviations of an average",
                z_mean,
                -far,
                far,
                "An average of normal values is normal, with standard deviation σ/√(tries).",
            ),
            _statistical(
                "squares",
                "The spread of the tries",
                squares,
                float(chi2.ppf(FALSE_ALARM / 2, r.tries)),
                float(chi2.isf(FALSE_ALARM / 2, r.tries)),
                "The sum of z² follows the chi-squared distribution.",
            ),
        ]
    landed = int(hits.sum())
    lo, hi = _count_limits(r.tries, probability)
    checks.append(
        _statistical(
            "hits",
            "How many tries landed in the range",
            landed,
            lo,
            hi,
            "The number of hits is binomial: each try is a hit with the exact chance.",
        )
    )

    # The same stops for the film and for the graph of the share: about evenly spread in ratio.
    stops = np.unique(np.round(np.geomspace(1, r.tries, STEPS)).astype(int))
    bar_of = np.clip(np.searchsorted(edges, tries, side="right") - 1, 0, len(edges) - 2)
    film = [np.bincount(bar_of[:s], minlength=len(edges) - 1).tolist() for s in stops]
    shares = np.cumsum(hits)[stops - 1] / stops
    band_low = binom.ppf(0.025, stops, probability) / stops
    band_high = binom.isf(0.025, stops, probability) / stops

    seen_shares = np.array(film[-1]) / r.tries
    middles = (edges[:-1] + edges[1:]) / 2
    at = stops.astype(float).tolist()
    lines = [
        Line(id="tries", label="Your tries", x=middles.tolist(), y=seen_shares.tolist()),
        Line(id="exact", label="Exact chance", x=middles.tolist(), y=exact.tolist()),
        Line(id="share", label="Share in the range so far", x=at, y=shares.tolist()),
        Line(id="chance", label="Exact chance of the range", x=[1.0, at[-1]], y=[probability] * 2),
        Line(id="band_high", label="Top of the 95% band", x=at, y=band_high.tolist()),
        Line(id="band_low", label="Bottom of the 95% band", x=at, y=band_low.tolist()),
    ]
    result = DistributionsResult(
        probability=probability,
        landed=landed,
        share=landed / r.tries,
        band_low=float(band_low[-1]),
        band_high=float(band_high[-1]),
        mean=mean,
        variance=variance,
        standard_deviation=math.sqrt(variance),
        sample_mean=float(tries.mean()),
        sample_standard_deviation=float(tries.std()),
        z_low=z_low,
        z_high=z_high,
        value_below=value_below,
        bar_edges=edges.tolist(),
        exact_bars=exact.tolist(),
        in_range=in_range,
        film_tries=stops.tolist(),
        film_bars=film,
    )
    summary = DistributionsSummary(
        kind=r.kind,
        probability=probability,
        landed=landed,
        share=result.share,
        sample_mean=result.sample_mean,
        sample_standard_deviation=result.sample_standard_deviation,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
