"""One run of IB module Q2: Pearson's r and both least-squares lines, from exact sums."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math
from collections.abc import Sequence
from fractions import Fraction

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.quant.regression.schemas import (
    FittedLine,
    FoundationsRegressionInputs,
    FoundationsRegressionResult,
    FoundationsRegressionSummary,
)

MODEL_INFO = ModelInfo(
    id="quant.foundations.regression",
    version="1.0.0",
    name="Correlation and regression (IB Foundations)",
    description="Pearson's r and the least-squares lines of y on x and of x on y.",
)
UNITS = {"x": "the data's own", "y": "the data's own", "r": "none"}
ASSUMPTIONS = [
    Assumption(
        id="straight",
        statement="The link between x and y is a straight line plus scatter. r says nothing about "
        "a curved link, so look at the graph first.",
    ),
    Assumption(
        id="not_cause",
        statement="Correlation is not causation: x and y can move together because of something "
        "else.",
    ),
    Assumption(
        id="range",
        statement="A prediction is only as good as the data near it. Outside the range of the data "
        "nothing shows that the line carries on.",
    ),
]
EQUATIONS = [
    Equation(
        id="r",
        text="r = Sxy / √(Sxx Syy)",
        meaning="Sxy adds up (x − mean x)(y − mean y); Sxx and Syy add up the squares.",
    ),
    Equation(
        id="y_on_x",
        text="y = ax + b, a = Sxy / Sxx, b = mean y − a × mean x",
        meaning="The line with the smallest total of squared vertical distances. It predicts y.",
    ),
    Equation(
        id="x_on_y",
        text="x = cy + d, c = Sxy / Syy, d = mean x − c × mean y",
        meaning="The same for horizontal distances. It predicts x.",
    ),
]
METHOD_NOTE = (
    "The sums are worked out as exact fractions from the numbers as you typed them. Only the final "
    "values are rounded."
)


def _fit(known: Sequence[Fraction], wanted: Sequence[Fraction]) -> tuple[Fraction, Fraction]:
    """Gradient and intercept of the least-squares line that predicts ``wanted``."""
    n = len(known)
    mean_k, mean_w = sum(known, Fraction(0)) / n, sum(wanted, Fraction(0)) / n
    s_kw = sum(((k - mean_k) * (w - mean_w) for k, w in zip(known, wanted, strict=True)), 0)
    s_kk = sum(((k - mean_k) ** 2 for k in known), 0)
    gradient = Fraction(s_kw) / s_kk
    return gradient, mean_w - gradient * mean_k


def _rounded(line: tuple[Fraction, Fraction]) -> FittedLine:
    return FittedLine(gradient=float(line[0]), intercept=float(line[1]))


def run(
    r: FoundationsRegressionInputs,
) -> KitRun[FoundationsRegressionResult, FoundationsRegressionSummary]:
    start = clock()
    xs, ys = r.exact()
    n = len(xs)
    mean_x, mean_y = sum(xs, Fraction(0)) / n, sum(ys, Fraction(0)) / n
    y_on_x = _fit(xs, ys)
    level = len(set(ys)) == 1
    x_on_y = None if level else _fit(ys, xs)
    # The product of the two gradients is r², exactly.
    squared = None if x_on_y is None else y_on_x[0] * x_on_y[0]
    corr = None if squared is None else math.copysign(math.sqrt(squared), y_on_x[0])

    used = y_on_x if r.predict == "y" else x_on_y
    assert used is not None  # refused by the inputs' own validation
    known, wanted = (xs, ys) if r.predict == "y" else (ys, xs)
    at = Fraction(repr(r.known))
    prediction = used[0] * at + used[1]
    misses = [w - (used[0] * k + used[1]) for k, w in zip(known, wanted, strict=True)]
    typical_miss = math.sqrt(sum((m * m for m in misses), Fraction(0)) / n)

    result = FoundationsRegressionResult(
        n=n,
        mean_x=float(mean_x),
        mean_y=float(mean_y),
        r=corr,
        r_squared=None if squared is None else float(squared),
        y_on_x=_rounded(y_on_x),
        x_on_y=None if x_on_y is None else _rounded(x_on_y),
        prediction=float(prediction),
        inside_data=min(known) <= at <= max(known),
        known_low=float(min(known)),
        known_high=float(max(known)),
        typical_miss=typical_miss,
    )

    # The checks work in ordinary floats from the rounded gradient and intercept.
    a, b = (float(v) for v in used)
    ks, ws = (r.x, r.y) if r.predict == "y" else (r.y, r.x)
    left = [w - (a * k + b) for k, w in zip(ks, ws, strict=True)]
    size = [abs(w) + abs(a * k) + abs(b) for k, w in zip(ks, ws, strict=True)]
    checks = [
        check(
            "misses_cancel",
            "The points' distances above and below the line add up to 0",
            math.fsum(left),
            0.0,
            math.fsum(size),
            "True only for the least-squares line.",
        ),
        check(
            "misses_unrelated",
            "What the line misses has no link left with the known quantity",
            math.fsum(m * k for m, k in zip(left, ks, strict=True)),
            0.0,
            math.fsum(s * abs(k) for s, k in zip(size, ks, strict=True)),
            "Together with the check above this pins down the gradient and the intercept.",
        ),
    ]
    if corr is not None and x_on_y is not None:
        fx, fy = float(mean_x), float(mean_y)
        dx, dy = [x - fx for x in r.x], [y - fy for y in r.y]
        root = math.sqrt(math.fsum(d * d for d in dx)) * math.sqrt(math.fsum(d * d for d in dy))
        # Taking a mean away loses digits when the data are large and close together.
        lost = max(max(map(abs, vs)) / max(map(abs, ds)) for vs, ds in ((r.x, dx), (r.y, dy)))
        checks.append(
            check(
                "r_from_floats",
                "r from the formula, in ordinary decimals",
                math.fsum(p * q for p, q in zip(dx, dy, strict=True)) / root,
                corr,
                lost,
                "A second route to r that shares no step with the exact one.",
            )
        )

    lines = [Line(id="points", label="The data", x=r.x, y=r.y)]
    end = [min(*known, at), max(*known, at)]
    drawn = [float(used[0] * v + used[1]) for v in end]
    ends = [float(v) for v in end]
    if r.predict == "y":
        lines.append(Line(id="y_on_x", label="Line for predicting y", x=ends, y=drawn))
    else:
        lines.append(Line(id="x_on_y", label="Line for predicting x", x=drawn, y=ends))
    if x_on_y is not None and corr is not None:
        # The other line, over the range of its own known quantity.
        other, over = (x_on_y, ys) if r.predict == "y" else (y_on_x, xs)
        span = [min(over), max(over)]
        found = [float(other[0] * v + other[1]) for v in span]
        ranged = [float(v) for v in span]
        lines.append(
            Line(id="x_on_y", label="Line for predicting x", x=found, y=ranged)
            if r.predict == "y"
            else Line(id="y_on_x", label="Line for predicting y", x=ranged, y=found)
        )
    lines.append(Line(id="mean", label="Mean point", x=[float(mean_x)], y=[float(mean_y)]))
    spot = (r.known, float(prediction)) if r.predict == "y" else (float(prediction), r.known)
    lines.append(Line(id="prediction", label="Prediction", x=[spot[0]], y=[spot[1]]))

    notes = []
    if level:
        notes.append("Every y is the same, so r is undefined: its formula divides by 0.")
    summary = FoundationsRegressionSummary(
        predict=r.predict,
        r=corr,
        gradient=a,
        intercept=b,
        prediction=float(prediction),
        inside_data=result.inside_data,
    )
    return KitRun(result, summary, lines, checks, clock() - start, notes)
