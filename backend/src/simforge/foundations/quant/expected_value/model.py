"""One run of IB module Q5: what a game of chance is worth, and what happens when you play it."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math
from fractions import Fraction

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.expected_value.schemas import (
    ExpectedValueInputs,
    ExpectedValueResult,
    ExpectedValueSummary,
)
from simforge.foundations.quant.probability.schemas import typed

MODEL_INFO = ModelInfo(
    id="quant.foundations.expected_value",
    version="1.0.0",
    name="Expected value and fair games (IB Foundations)",
    description="A wheel with four prizes: its expected value, whether its price is fair, and the "
    "average of many simulated games.",
)
UNITS = {"money": "$", "chances": "none (0 to 1)"}
ASSUMPTIONS = [
    Assumption(
        id="independent",
        statement="The wheel has no memory: every game has the same chances, whatever came before.",
    ),
    Assumption(
        id="money_only",
        statement="Only the money counts. A person may still like a game that loses money on "
        "average, or avoid one that could cost more than they can spare.",
    ),
    Assumption(
        id="pseudo_random",
        statement="The luck comes from a pseudo-random generator (NumPy's PCG64); the same seed "
        "gives the same luck.",
    ),
]
EQUATIONS = [
    Equation(
        id="expected",
        text="E(X) = Σ x P(X = x)",
        meaning="Each prize times its chance, added up: the average over very many games.",
    ),
    Equation(id="fair", text="E(X) − price = 0", meaning="A fair game: nobody gains on average."),
    Equation(
        id="variance",
        text="Var(X) = E(X²) − [E(X)]²",
        meaning="HL: how much single games differ from the average.",
    ),
]
METHOD_NOTE = (
    "E(X) and the variance are exact fractions of the decimals typed, each rounded once. The "
    "played games are simulated, so their average is an estimate."
)
FIRST, POINTS = 12, 300


def run(r: ExpectedValueInputs) -> KitRun[ExpectedValueResult, ExpectedValueSummary]:
    start = clock()
    prizes = [typed(p) for p in (r.prize_1, r.prize_2, r.prize_3, r.prize_4)]
    three = [typed(c) for c in (r.chance_1, r.chance_2, r.chance_3)]
    chances = [*three, 1 - sum(three, Fraction(0))]
    expected = sum((p * c for p, c in zip(prizes, chances, strict=True)), Fraction(0))
    squares = sum((p * p * c for p, c in zip(prizes, chances, strict=True)), Fraction(0))
    gain = expected - typed(r.price)
    variance = squares - expected * expected
    spread = math.sqrt(variance)

    edges = np.cumsum([float(c) for c in three])
    drawn = np.searchsorted(edges, np.random.default_rng(r.seed).random(r.games), side="right")
    amounts = np.array([float(p) for p in prizes])
    won = np.bincount(drawn, minlength=4)
    running = np.cumsum(amounts[drawn]) / np.arange(1, r.games + 1)
    average = (
        math.fsum(n * a for n, a in zip(won.tolist(), amounts.tolist(), strict=True)) / r.games
    )
    result = ExpectedValueResult(
        chances=[float(c) for c in chances],
        expected=float(expected),
        gain=float(gain),
        fair=gain == 0,
        variance=float(variance),
        spread=spread,
        won=won.tolist(),
        average=average,
        balance=r.games * (average - r.price),
        typical_gap=spread / math.sqrt(r.games),
        first=drawn[:FIRST].tolist(),
    )
    largest = max(1e-300, *amounts.tolist())
    checks = [
        check(
            "count_back",
            "Counting how often each prize came up gives the average of the games",
            float(running[-1]),
            average,
            largest,
            "Adding game by game against counting by prize.",
            allowance=r.games * 2.0**-52,
        ),
        check(
            "variance_two_ways",
            "Adding up squared distances from the average gives the same variance",
            math.fsum(
                float(c) * (float(p) - result.expected) ** 2
                for p, c in zip(prizes, chances, strict=True)
            ),
            result.variance,
            largest * largest,
            "E[(X − E(X))²] against E(X²) − [E(X)]².",
        ),
    ]
    # The first games one by one, then ever further apart.
    at = sorted({round(v) for v in np.geomspace(1, r.games, POINTS)})
    kinds = [1.0, 2.0, 3.0, 4.0]
    lines = [
        Line(
            id="average",
            label="Average prize so far",
            x=[float(n) for n in at],
            y=[float(running[n - 1]) for n in at],
        ),
        Line(
            id="expected", label="Expected value", x=[1.0, float(r.games)], y=[result.expected] * 2
        ),
        Line(id="price", label="Price of a game", x=[1.0, float(r.games)], y=[r.price] * 2),
        Line(id="chance", label="Chance", x=kinds, y=result.chances),
        Line(id="share", label="Share of the games", x=kinds, y=[n / r.games for n in result.won]),
    ]
    summary = ExpectedValueSummary(
        expected=result.expected, gain=result.gain, fair=result.fair, average=average
    )
    return KitRun(result, summary, lines, checks, clock() - start)
