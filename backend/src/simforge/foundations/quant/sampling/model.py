"""One run of IB module Q6: ask some students of a school, and see how far off the answer is.

The school is made up, so the true mean is known and every way of sampling can be judged by it.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.sampling.schemas import (
    Method,
    MethodResult,
    SamplingInputs,
    SamplingResult,
    SamplingSummary,
)

MODEL_INFO = ModelInfo(
    id="quant.foundations.sampling",
    version="1.0.0",
    name="Sampling (IB Foundations)",
    description="Five ways to choose whom to ask in a school of 1000, and how far each one's mean "
    "is from the true one.",
)
UNITS = {"sleep": "hours a night", "students": "count"}
ASSUMPTIONS = [
    Assumption(
        id="made_up",
        statement="The school is made up: 400, 300, 200 and 100 students in four years. The "
        "youngest sleep 9 hours on average.",
    ),
    Assumption(
        id="easy",
        statement="One student in ten is easy to find. A convenience sample takes them first, in "
        "the youngest year. A quota sample takes them first in every year.",
    ),
    Assumption(
        id="answers",
        statement="Everyone who is asked answers, and is honest. In a real survey they may not be.",
    ),
    Assumption(
        id="pseudo_random",
        statement="The luck comes from a pseudo-random generator (NumPy's PCG64); the same seed "
        "gives the same luck. The school itself is always the same.",
    ),
]
EQUATIONS = [
    Equation(id="mean", text="sample mean = Σx ÷ n", meaning="What the survey reports."),
    Equation(
        id="bias",
        text="bias = average of many sample means − true mean",
        meaning="How far a way of sampling leans to one side, whatever the luck.",
    ),
    Equation(
        id="strata",
        text="from each year: n × size of the year ÷ size of the school",
        meaning="A stratified sample copies the make-up of the school.",
    ),
]
METHOD_NOTE = (
    "Simulated: every survey really picks students from the list. The true mean is added up over "
    "all 1000."
)
SIZES = [400, 300, 200, 100]
SCHOOL = sum(SIZES)
STARTS = [0, 400, 700, 900]
YOUNGEST = 9.0
METHODS: tuple[Method, ...] = ("random", "systematic", "stratified", "quota", "convenience")
BINS = 40


def _unit_values() -> np.ndarray:
    """One fixed draw for every student, with mean 0 and spread 1 inside each year.

    Neighbours are a pair, one as far above the mean as the other is below. So the students who
    stand first, and are easy to find, differ from the others only by what the settings give them.
    """
    rng = np.random.default_rng(41)
    halves = [rng.standard_normal(n // 2) for n in SIZES]
    return np.concatenate([np.column_stack([h, -h]).ravel() / h.std(mean=0.0) for h in halves])


UNIT = _unit_values()


def school(r: SamplingInputs) -> np.ndarray:
    """Hours of sleep, by place on the list: youngest year first, the easy to find first in each."""
    hours = []
    for year, (start, size) in enumerate(zip(STARTS, SIZES, strict=True)):
        easy = size // 10
        extra = np.full(size, -r.easy_extra / 9)  # so that the year keeps its mean
        extra[:easy] = r.easy_extra
        unit = UNIT[start : start + size]
        hours.append(YOUNGEST - r.difference * year + r.spread * unit + extra)
    return np.concatenate(hours)


def quotas(n: int) -> list[int]:
    """n split like the years. It comes out whole, because n is a multiple of ten."""
    return [n * size // SCHOOL for size in SIZES]


def pick(method: Method, n: int, rng: np.random.Generator) -> np.ndarray:
    """Places on the list of the students that are asked."""
    if method == "random":
        return np.asarray(rng.choice(SCHOOL, n, replace=False))
    if method == "systematic":
        step = SCHOOL / n
        places = np.floor((rng.random() + np.arange(n)) * step).astype(int)
        return np.asarray(
            np.minimum(places, SCHOOL - 1)
        )  # rounding could reach 1000, once in 10^13 tries
    if method == "convenience":
        return np.arange(n)
    parts = []
    for start, size, count in zip(STARTS, SIZES, quotas(n), strict=True):
        chosen = np.arange(count) if method == "quota" else rng.choice(size, count, replace=False)
        parts.append(start + chosen)
    return np.concatenate(parts)


def _clean(hours: float) -> float:
    """0 for what is only rounding: a millionth of a second of sleep is not a result."""
    return 0.0 if abs(hours) < 1e-9 else hours


def run(r: SamplingInputs) -> KitRun[SamplingResult, SamplingSummary]:
    start = clock()
    hours = school(r)
    true = math.fsum(hours) / SCHOOL
    results: dict[str, MethodResult] = {}
    means: dict[str, np.ndarray] = {}
    first = np.arange(0)
    # Every method has its own stream of luck, so its numbers don't depend on which one is shown.
    streams = np.random.default_rng(r.seed).spawn(len(METHODS))
    for method, rng in zip(METHODS, streams, strict=True):
        picks = [pick(method, r.sample_size, rng) for _ in range(r.repeats)]
        if method == r.method:
            first = np.sort(picks[0])
        means[method] = np.array([hours[p].mean() for p in picks])
        fixed = method in ("quota", "convenience")  # the same students every time
        centre = float(means[method][0] if fixed else means[method].mean())
        results[method] = MethodResult(
            method=method,
            centre=centre,
            lean=_clean(centre - true),
            scatter=0.0 if fixed else _clean(float(means[method].std())),
        )
    chosen = results[r.method]
    groups = np.searchsorted(STARTS, first, side="right") - 1
    sample_mean = math.fsum(hours[first]) / len(first)
    result = SamplingResult(
        true_mean=true,
        group_sizes=SIZES,
        picked=first.tolist(),
        picked_groups=np.bincount(groups, minlength=4).tolist(),
        sample_mean=sample_mean,
        chosen=chosen,
        methods=[results[m] for m in METHODS],
    )
    checks = [
        check(
            "nobody_twice",
            "Every survey asks the chosen number of different students",
            float(len(set(result.picked))),
            float(r.sample_size),
            float(r.sample_size),
            "Counting the different places on the list.",
        ),
        check(
            "true_mean",
            "The years' own means, weighted by their sizes, give the true mean",
            YOUNGEST - r.difference * sum(i * n for i, n in enumerate(SIZES)) / SCHOOL,
            true,
            YOUNGEST + 3 * r.difference + 4 * r.spread + r.easy_extra,
            "By year against student by student.",
        ),
    ]
    seen = np.concatenate([means[r.method], [true]])
    middle, half = true, max(float(np.max(np.abs(seen - true))) * 1.1, 0.1)
    edges = np.linspace(middle - half, middle + half, BINS + 1)
    counts, _ = np.histogram(means[r.method], edges)
    mine = min(int(np.searchsorted(edges, sample_mean, side="right")) - 1, BINS - 1)
    centres = (edges[:-1] + edges[1:]) / 2
    numbers = [float(i + 1) for i in range(len(METHODS))]
    lines = [
        Line(id="surveys", label="Surveys", x=centres.tolist(), y=[float(c) for c in counts]),
        Line(id="true", label="True mean", x=[true, true], y=[0.0, 1.15 * float(counts.max())]),
        Line(id="this", label="Your survey", x=[sample_mean], y=[float(counts[mine])]),
        Line(id="lean", label="Bias", x=numbers, y=[results[m].lean for m in METHODS]),
        Line(id="scatter", label="Scatter", x=numbers, y=[results[m].scatter for m in METHODS]),
    ]
    summary = SamplingSummary(
        method=r.method,
        sample_mean=sample_mean,
        true_mean=true,
        lean=chosen.lean,
        scatter=chosen.scatter,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
