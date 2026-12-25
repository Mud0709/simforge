"""One run of IB module Q7: from a probability back to a value, a mean or a standard deviation."""

# ruff: noqa: RUF001, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from scipy.special import ndtri

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.inverse_normal.schemas import (
    InverseNormalInputs,
    InverseNormalResult,
    InverseNormalSummary,
)

MODEL_INFO = ModelInfo(
    id="quant.foundations.inverse_normal",
    version="1.0.0",
    name="Inverse normal (IB Foundations)",
    description="From a probability of a normal distribution back to the value it belongs to, or "
    "to an unknown mean or standard deviation.",
)
UNITS = {"values": "the unit of the data", "z": "standard deviations", "probability": "0 to 1"}
ASSUMPTIONS = [
    Assumption(
        id="normal",
        statement="The values follow a normal distribution exactly. Real data only come close, "
        "and least so far from the mean.",
    ),
    Assumption(
        id="continuous",
        statement="Single values have no probability of their own, so “below x” and “at most x” "
        "are the same here.",
    ),
]
EQUATIONS = [
    Equation(
        id="z",
        text="z = (x − μ) ÷ σ",
        meaning="How many standard deviations a value lies above the mean.",
    ),
    Equation(
        id="value",
        text="x = μ + zσ",
        meaning="A calculator's invNorm finds z from the probability below x. This turns z into x.",
    ),
    Equation(
        id="two",
        text="x₁ = μ + z₁σ and x₂ = μ + z₂σ",
        meaning="With μ and σ both unknown, two values give two equations.",
    ),
]
METHOD_NOTE = (
    "The z-value comes from a library's inverse normal function (SciPy), good to about 15 figures. "
    "The rest is exact algebra."
)
POINTS = 200
WIDE = 4.0  # standard deviations drawn on each side


def _share_below(z: float) -> float:
    """The normal distribution itself, from Python's own error function."""
    return math.erfc(-z / math.sqrt(2)) / 2


def run(r: InverseNormalInputs) -> KitRun[InverseNormalResult, InverseNormalSummary]:
    start = clock()
    low: float | None = None
    high: float | None = None
    z_1 = None
    mean, spread = r.mean, r.spread
    if r.find == "both":
        below = r.probability_2
        z_1, z = float(ndtri(r.probability_1)), float(ndtri(below))
        spread = (r.value_2 - r.value_1) / (z - z_1)
        mean = r.value_1 - z_1 * spread
        high = r.value_2
    else:
        p = r.probability
        # Worked out from the side that is given, so a small share above keeps its digits.
        if r.side == "below":
            below, z = p, float(ndtri(p))
        elif r.side == "above":
            below, z = 1 - p, -float(ndtri(p))
        else:
            below, z = (1 + p) / 2, -float(ndtri((1 - p) / 2))
        if r.find == "mean":
            mean = r.value - z * spread
        elif r.find == "spread":
            spread = (r.value - mean) / z
        x = mean + z * spread if r.find == "value" else r.value
        if r.side == "above":
            low = x
        else:
            high = x
        if r.side == "middle":
            low = mean - z * spread
    edge = high if high is not None else low
    assert edge is not None
    result = InverseNormalResult(
        mean=mean, spread=spread, below=below, z=z, low=low, high=high, z_1=z_1
    )

    def reach(x: float) -> float:
        return _share_below((x - mean) / spread)

    note = "The distribution worked out forwards again, by another function."
    wanted = (
        (r.probability_2 if r.find == "both" else r.probability)
        if r.side != "above" or r.find == "both"
        else 1 - r.probability
    )
    got = reach(edge) - (reach(low) if r.side == "middle" and low is not None else 0.0)
    # A step of one rounding in x moves the share by that step over σ, times at most 0.4.
    allowance = 1e-12 * (1 + (abs(mean) + abs(edge)) / spread)
    checks = [
        check("back", "The probability comes back", got, wanted, 1.0, note, allowance=allowance)
    ]
    if r.find == "both":
        checks.append(
            check(
                "back_1",
                "So does the first one",
                reach(r.value_1),
                r.probability_1,
                1.0,
                note,
                allowance=allowance,
            )
        )

    grid = [mean + spread * WIDE * (2 * i / POINTS - 1) for i in range(POINTS + 1)]

    def height(x: float) -> float:
        u = (x - mean) / spread
        return math.exp(-u * u / 2) / (spread * math.sqrt(2 * math.pi))

    ends = (low if low is not None else grid[0], high if high is not None else grid[-1])
    inside = [ends[0], *(x for x in grid if ends[0] < x < ends[1]), ends[1]]
    marks = [v for v in (low, high) if v is not None]
    if r.find == "both":
        marks = [r.value_1, r.value_2]
    lines = [
        Line(
            id="share",
            label="The given share",
            x=[inside[0], *inside, inside[-1]],
            y=[0.0, *(height(x) for x in inside), 0.0],
        ),
        Line(id="curve", label="Normal curve", x=grid, y=[height(x) for x in grid]),
        Line(id="edge", label="x", x=marks, y=[height(x) for x in marks]),
        Line(id="centre", label="Mean", x=[mean], y=[height(mean)]),
        Line(id="below", label="Share of the values below", x=grid, y=[reach(x) for x in grid]),
        Line(id="read", label="Where to read it off", x=marks, y=[reach(x) for x in marks]),
    ]
    summary = InverseNormalSummary(find=r.find, mean=mean, spread=spread, z=z, low=low, high=high)
    return KitRun(result, summary, lines, checks, clock() - start)
