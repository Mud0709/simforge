"""One run of IB module E12: unemployment against inflation, in the short and the long run."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.phillips.schemas import (
    PhillipsInputs,
    PhillipsResult,
    PhillipsSummary,
    Point,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.phillips",
    version="1.0.0",
    name="The Phillips curve (IB Foundations)",
    description="Inflation against unemployment: a trade-off in the short run that is gone once "
    "people expect the new inflation.",
)
UNITS = {"unemployment": "%", "inflation": "% a year"}
ASSUMPTIONS = [
    Assumption(
        id="made_up", statement="The numbers are made up, and the curve is a straight line."
    ),
    Assumption(
        id="last_year",
        statement="People expect the inflation they last saw. If they saw a policy coming, "
        "inflation would rise with less gain in jobs, or none.",
    ),
    Assumption(
        id="natural_fixed",
        statement="The natural rate stays the same. Training or labour laws could change it; more "
        "spending can't.",
    ),
    Assumption(
        id="once",
        statement="The rise in costs comes once and people see that, so it adds to inflation for "
        "a while and not for ever.",
    ),
]
EQUATIONS = [
    Equation(
        id="srpc",
        text="π = πe − b(u − uₙ) + cost push",
        meaning="The short-run curve: below the natural rate uₙ, prices rise faster than expected.",
    ),
    Equation(
        id="lrpc",
        text="u = uₙ",
        meaning="The long-run curve is vertical: when π = πe, unemployment is at its natural rate.",
    ),
]
METHOD_NOTE = "Exact for this straight-line curve, rounded only in the last digits."
YEARS = 6


def run(r: PhillipsInputs) -> KitRun[PhillipsResult, PhillipsSummary]:
    start = clock()
    demand = r.event == "demand"
    now = r.unemployment_wanted if demand else r.unemployment_cost
    push = 0.0 if demand else r.cost_push
    pull = -r.slope * (now - r.natural)  # points above what people expect
    short = r.expected_inflation + pull + push
    long = short if demand else r.expected_inflation
    held = [r.expected_inflation + n * pull for n in range(YEARS + 1)] if demand else []
    result = PhillipsResult(
        before=Point(unemployment=r.natural, inflation=r.expected_inflation),
        short=Point(unemployment=now, inflation=short),
        long=Point(unemployment=r.natural, inflation=long),
        held=held,
    )

    def curve(at_natural: float) -> list[float]:
        return [at_natural - r.slope * (u - r.natural) for u in across]

    far = max(1.3 * max(r.natural, now), 1.0)
    across = [0.0, far]
    shifted = curve(long if demand else r.expected_inflation + push)
    first = curve(r.expected_inflation)
    size = max(abs(r.expected_inflation), abs(pull), push, 1.0)
    on_line = first[0] + (first[1] - first[0]) * now / far + push
    checks = [
        check(
            "on_curve",
            "The new point lies on the drawn curve",
            on_line,
            short,
            size + r.slope * far,
            "Read off the line between its two ends.",
        )
    ]
    if demand:
        # Year by year, each year's surprise becomes the next year's expectation.
        expected = r.expected_inflation
        for _ in range(YEARS):
            expected = expected + pull
        checks.append(
            check(
                "year_by_year",
                "Adding up year by year gives the inflation of the last year",
                expected,
                held[-1],
                YEARS * size,
                "Six yearly steps against one multiplication.",
            )
        )
    low = min(0.0, *first, *shifted)
    high = max(*first, *shifted, r.expected_inflation + 1)
    years = [float(n) for n in range(len(held))]
    lines = [
        Line(id="lrpc", label="Long run (LRPC)", x=[r.natural] * 2, y=[low, high]),
        Line(id="srpc", label="Short run before (SRPC₁)", x=across, y=first),
        Line(id="srpc_after", label="Short run after (SRPC₂)", x=across, y=shifted),
        Line(id="before", label="Before", x=[r.natural], y=[r.expected_inflation]),
        Line(id="short", label="Just after", x=[now], y=[short]),
        Line(id="long", label="Later", x=[r.natural], y=[long]),
    ]
    if demand:
        lines += [
            Line(id="held", label="Unemployment kept there", x=years, y=held),
            Line(
                id="let_go",
                label="Unemployment let go back",
                x=years,
                y=[r.expected_inflation] + [short] * YEARS,
            ),
        ]
    summary = PhillipsSummary(
        event=r.event,
        unemployment_short=now,
        inflation_before=r.expected_inflation,
        inflation_short=short,
        inflation_long=long,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
