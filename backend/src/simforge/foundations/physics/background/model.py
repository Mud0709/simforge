"""One run of IB module P15: a count with background in it, or a chain of two decays."""

# ruff: noqa: RUF001, RUF002 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.background.schemas import (
    BackgroundInputs,
    BackgroundResult,
    BackgroundSummary,
    Chain,
    Counting,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.background",
    version="1.0.0",
    name="Background count and decay chains (IB Foundations)",
    description="How background radiation spoils a half-life measurement, and how many daughter "
    "nuclei there are when the daughter decays too.",
)
UNITS = {"time": "min", "rate": "counts/min", "activity": "decays/min", "nuclei": "count"}
ASSUMPTIONS = [
    Assumption(
        id="mean",
        statement="The curves are averages. Decay is random, so real counts scatter about them.",
    ),
    Assumption(id="steady", statement="The background stays the same all the time."),
    Assumption(
        id="share",
        statement="The detector catches the same share of the source's radiation throughout.",
    ),
    Assumption(
        id="one_way",
        statement="In the chain every parent becomes a daughter, and every daughter becomes a "
        "stable nucleus. There are no daughters at the start.",
    ),
]
EQUATIONS = [
    Equation(
        id="corrected",
        text="source = measured − background",
        meaning="Take the background away before looking for the half-life.",
    ),
    Equation(id="decay", text="N = N₀ × (½)^(t/T½)", meaning="The source on its own."),
    Equation(id="constant", text="λ = ln 2 ÷ T½", meaning="Chance of decay per minute."),
    Equation(
        id="daughter",
        text="change in daughters = λ₁N₁ − λ₂N₂",
        meaning="Made by the parent's decays, lost by their own. At the peak the two are equal.",
    ),
]
METHOD_NOTE = "Exact formulas for the averages, rounded only in the last digits."
POINTS = 240


def _made(first: float, second: float, t: float) -> float:
    """(e^(−at) − e^(−bt))/(b − a), written so that equal half-lives need no special case."""
    slow, fast = min(first, second), max(first, second)
    z = (fast - slow) * t
    return t * math.exp(-slow * t) * (-math.expm1(-z) / z if z > 0 else 1.0)


def _twice(first: float, second: float, t: float) -> float:
    """The share of the nuclei that has decayed twice, 1 − e^(−at) − a·_made(a, b, t).

    Early on that is a tiny difference of numbers near 1, so its series is used instead. The first
    term left out is below (a + b)³t³/60 of the answer, under 2 parts in 10¹¹.
    """
    a, b = first * t, second * t
    if a + b < 1e-3:
        return a * b / 2 * (1 - (a + b) / 3 + (a * a + a * b + b * b) / 12)
    return max(0.0, -math.expm1(-a) - first * _made(first, second, t))


def run(r: BackgroundInputs) -> KitRun[BackgroundResult, BackgroundSummary]:
    start = clock()
    if r.kind == "background":
        return _count(r, start)
    return _chain(r, start)


def _count(r: BackgroundInputs, start: float) -> KitRun[BackgroundResult, BackgroundSummary]:
    def source(t: float) -> float:
        return r.source_rate * math.exp2(-t / r.half_life)

    first, now = r.source_rate + r.background_rate, source(r.time) + r.background_rate
    # The measured rate halves when the source has fallen to half of A - b.
    left = (r.source_rate - r.background_rate) / 2 / r.source_rate
    naive = -r.half_life * math.log2(left) if left > 0 else None
    counting = Counting(
        measured_start=first, measured=now, source=source(r.time), naive_half_life=naive
    )
    checks = [
        check(
            "one_half_life",
            "Without the background, the count halves in one half-life",
            source(r.time + r.half_life),
            source(r.time) / 2,
            r.source_rate,
            "From the chosen time on.",
        )
    ]
    if naive is not None:
        checks.append(
            check(
                "looks_halved",
                "The measured count has halved at the time given for it",
                source(naive) + r.background_rate,
                first / 2,
                first,
                "The time put back into the curve.",
            )
        )
    far = max(6 * r.half_life, 1.1 * r.time)
    times = [far * i / POINTS for i in range(POINTS + 1)]
    lines = [
        Line(
            id="measured",
            label="What the detector counts",
            x=times,
            y=[source(t) + r.background_rate for t in times],
        ),
        Line(id="source", label="From the source", x=times, y=[source(t) for t in times]),
        Line(
            id="background",
            label="Background",
            x=[0.0, far],
            y=[r.background_rate, r.background_rate],
        ),
        Line(id="here", label="Your moment", x=[r.time], y=[now]),
    ]
    summary = BackgroundSummary(
        kind=r.kind,
        measured=now,
        source=counting.source,
        daughter_peak_time=None,
        daughter_peak=None,
    )
    return KitRun(
        BackgroundResult(counting=counting, chain=None), summary, lines, checks, clock() - start
    )


def _chain(r: BackgroundInputs, start: float) -> KitRun[BackgroundResult, BackgroundSummary]:
    one, two = math.log(2) / r.half_life, math.log(2) / r.daughter_half_life

    def parent(t: float) -> float:
        return r.nuclei * math.exp(-one * t)

    def daughter(t: float) -> float:
        return r.nuclei * one * _made(one, two, t)

    slow, fast = min(one, two), max(one, two)
    more = (fast - slow) / slow
    peak_time = math.log1p(more) / (fast - slow) if more > 0 else 1 / one
    now = (parent(r.time), daughter(r.time))
    chain = Chain(
        parent=now[0],
        daughter=now[1],
        stable=r.nuclei * _twice(one, two, r.time),
        parent_activity=one * now[0],
        daughter_activity=two * now[1],
        peak_time=peak_time,
        peak=daughter(peak_time),
    )
    half = r.time / 2
    checks = [
        check(
            "peak",
            "At the peak, daughters are made as fast as they decay",
            one * parent(peak_time),
            two * chain.peak,
            one * r.nuclei,
            "The two activities at that time.",
        ),
        check(
            "two_halves",
            "Doing the time in two halves gives the same number of daughters",
            parent(half) * one * _made(one, two, half) + daughter(half) * math.exp(-two * half),
            now[1],
            r.nuclei,
            "The second half starts from the nuclei left after the first.",
        ),
    ]
    far = max(3 * (r.half_life + r.daughter_half_life), 1.1 * r.time)
    times = [far * i / POINTS for i in range(POINTS + 1)]
    if peak_time < 10 * far / POINTS:  # a long look back at an early peak: draw the peak too
        times = sorted({*times, *(peak_time * i / 20 for i in range(1, 101))})
    counts = [(parent(t), daughter(t)) for t in times]
    lines = [
        Line(id="parent", label="Parent", x=times, y=[a for a, _ in counts]),
        Line(id="daughter", label="Daughter", x=times, y=[b for _, b in counts]),
        Line(
            id="stable",
            label="Stable",
            x=times,
            y=[r.nuclei * _twice(one, two, t) for t in times],
        ),
        Line(id="peak", label="Most daughters", x=[peak_time], y=[chain.peak]),
        Line(id="parent_activity", label="Parent", x=times, y=[one * a for a, _ in counts]),
        Line(id="daughter_activity", label="Daughter", x=times, y=[two * b for _, b in counts]),
        Line(id="peak_activity", label="Equal", x=[peak_time], y=[two * chain.peak]),
    ]
    summary = BackgroundSummary(
        kind=r.kind,
        measured=None,
        source=None,
        daughter_peak_time=peak_time,
        daughter_peak=chain.peak,
    )
    return KitRun(
        BackgroundResult(counting=None, chain=chain), summary, lines, checks, clock() - start
    )
