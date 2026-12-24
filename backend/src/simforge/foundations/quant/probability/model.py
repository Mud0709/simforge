"""One run of IB module Q4: how much a clue B changes the chance of A.

All chances are exact fractions of the decimals typed in, each rounded once at the end.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from fractions import Fraction

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.probability.schemas import (
    Branch,
    ProbabilityInputs,
    ProbabilityResult,
    ProbabilitySummary,
)

MODEL_INFO = ModelInfo(
    id="quant.foundations.probability",
    version="1.0.0",
    name="Conditional probability (IB Foundations)",
    description="The chance of A before and after learning that B happened: from a tree, a table "
    "of counts, or three sources with Bayes' theorem.",
)
UNITS = {"chances": "none (0 to 1)", "people": "people"}
ASSUMPTIONS = [
    Assumption(
        id="chosen_at_random",
        statement="The person or item is picked at random, so everyone is equally likely.",
    ),
    Assumption(
        id="chances_known",
        statement="The chances typed in are taken as exactly right. Real ones, such as how "
        "accurate a test is, are estimates.",
    ),
    Assumption(
        id="not_a_cause",
        statement="A clue that changes the chance of A doesn't have to be its cause.",
    ),
]
EQUATIONS = [
    Equation(
        id="conditional",
        text="P(A|B) = P(A and B) ÷ P(B)",
        meaning="Of all the times B happens, the share in which A happens too.",
    ),
    Equation(
        id="total",
        text="P(B) = P(A)P(B|A) + P(A′)P(B|A′)",
        meaning="B can happen along either branch of the tree.",
    ),
    Equation(
        id="bayes",
        text="P(A₁|B) = P(A₁)P(B|A₁) ÷ [P(A₁)P(B|A₁) + P(A₂)P(B|A₂) + P(A₃)P(B|A₃)]",
        meaning="HL: Bayes' theorem, which turns P(B|A) round into P(A|B).",
    ),
    Equation(
        id="independent",
        text="P(A and B) = P(A)P(B)",
        meaning="True only when A and B are independent: then the clue changes nothing.",
    ),
    Equation(
        id="either",
        text="P(A or B) = P(A) + P(B) − P(A and B)",
        meaning="Adding alone would count those in both twice.",
    ),
]
METHOD_NOTE = (
    "Exact fractions of the decimals as typed, each rounded once at the end. Whether A and B are "
    "independent is decided before any rounding."
)
CROWD = 1000
CURVE = 100


def _split(cells: list[Fraction], crowd: int) -> list[int]:
    """Whole people in the same proportions: round down, then add to the largest remainders."""
    shares = [c * crowd for c in cells]
    counts = [int(s) for s in shares]
    by_remainder = sorted(range(len(cells)), key=lambda i: (counts[i] - shares[i], i))
    for i in by_remainder[: crowd - sum(counts)]:
        counts[i] += 1
    return counts


def run(r: ProbabilityInputs) -> KitRun[ProbabilityResult, ProbabilitySummary]:
    start = clock()
    cells = r.cells()
    p_b = sum((b for b, _ in cells), Fraction(0))
    (a_and_b, a_only), rest = cells[0], cells[1:]
    p_a = a_and_b + a_only
    counted = r.both + r.only_a + r.only_b + r.neither
    crowd = counted if r.kind == "table" and counted <= CROWD else CROWD
    flat = [c for pair in cells for c in pair]
    people = _split(flat, crowd)
    result = ProbabilityResult(
        branches=[
            Branch(
                chance=float(b + n),
                clue_chance=float(b / (b + n)) if b + n else None,
                with_clue=float(b),
                after=float(b / p_b),
            )
            for b, n in cells
        ],
        p_a=float(p_a),
        p_b=float(p_b),
        p_both=float(a_and_b),
        p_either=float(p_a + p_b - a_and_b),
        a_given_b=float(a_and_b / p_b),
        product=float(p_a * p_b),
        independent=a_and_b == p_a * p_b,
        people=[people[i : i + 2] for i in range(0, len(people), 2)],
        crowd=crowd,
        rounded=any(c * crowd != n for c, n in zip(flat, people, strict=True)),
    )

    branches = result.branches
    checks = [
        check(
            "all_branches",
            "The chances of all the branches add up to 1",
            sum(b.chance for b in branches),
            1.0,
            1.0,
            "After rounding.",
        ),
        check(
            "after_clue",
            "They still add up to 1 once the clue is known",
            sum(b.after for b in branches),
            1.0,
            1.0,
            "After rounding.",
        ),
    ]
    a_clue = branches[0].clue_chance
    if a_clue is not None and 0 < p_a < 1:
        # A second route to P(A|B): multiply the odds of A by how much likelier A makes the clue.
        others = float(sum((b for b, _ in rest), Fraction(0)) / (1 - p_a))
        for_a = result.p_a * a_clue
        checks.append(
            check(
                "odds",
                "Working with odds instead gives the same answer",
                result.a_given_b,
                for_a / (for_a + float(1 - p_a) * others),
                1.0,
                "Odds of A before the clue, times how much likelier the clue is when A is true.",
            )
        )
    numbers = [float(i + 1) for i in range(len(branches))]
    lines = [
        Line(id="before", label="Before the clue", x=numbers, y=[b.chance for b in branches]),
        Line(id="after", label="After the clue", x=numbers, y=[b.after for b in branches]),
    ]
    if len(cells) == 2 and all(b + n for b, n in cells):
        given, given_not = (b / (b + n) for b, n in cells)
        grid = [Fraction(i, CURVE) for i in range(CURVE + 1)]
        curve = [
            (p, p * given / (p * given + (1 - p) * given_not))
            for p in grid
            if p * given + (1 - p) * given_not
        ]
        lines += [
            Line(
                id="curve",
                label="P(A|B) for each P(A)",
                x=[float(p) for p, _ in curve],
                y=[float(q) for _, q in curve],
            ),
            Line(id="unchanged", label="If the clue told you nothing", x=[0, 1], y=[0, 1]),
            Line(id="here", label="Your setting", x=[result.p_a], y=[result.a_given_b]),
        ]
    summary = ProbabilitySummary(
        kind=r.kind,
        p_a=result.p_a,
        p_b=result.p_b,
        p_both=result.p_both,
        a_given_b=result.a_given_b,
        independent=result.independent,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
