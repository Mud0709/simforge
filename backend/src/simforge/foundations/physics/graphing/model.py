"""One run of IB module P11, part 2: a graph with error bars (IB Physics Tool 3, graphing).

Pure computation: no HTTP, no database. The least-squares line (an extension), the exact
steepest and shallowest lines through every error bar (the IB maximum and minimum gradient
lines), the gradient and intercept uncertainties, a labelled by-eye fallback when no straight
line fits, and the per-run checks (plan D10-D12, docs/plans/TRACK_A_P11_PLAN.md).
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.graphing import core
from simforge.foundations.physics.graphing.schemas import GraphingInputs, GraphingOut, Line

MODEL_INFO = ModelInfo(
    id="physics.foundations.graphing",
    version="1.0.0",
    name="IB Foundations: graphs with error bars",
    description="Data points with error bars: the steepest and shallowest straight lines "
    "through every bar (the maximum and minimum gradient lines), the gradient and intercept "
    "with their uncertainties, and the least-squares line for comparison.",
)

UNITS: dict[str, str] = {
    "x": "the unit of x (the presets name theirs)",
    "y": "the unit of y",
    "gradient": "unit of y per unit of x",
    "intercept": "unit of y",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="y_bars_only",
        statement="Only y has uncertainty bars. IB graphs often need bars on both axes; this "
        "version handles y bars only.",
    ),
    Assumption(
        id="bar_reading",
        statement="A line fits a point when it passes anywhere through its bar y ± Δy.",
    ),
]

RESIDUAL_ULPS = 64.0  # least-squares identities hold to n·64 units in the last place


@dataclass(frozen=True)
class GraphingComputation:
    result: GraphingOut
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def residual_check(x: np.ndarray, y: np.ndarray, r: np.ndarray) -> ValidationCheck:
    scale = float(np.max(np.abs(y))) + float(np.max(np.abs(r))) or 1.0
    dx = x - x.mean()
    spread = float(np.max(np.abs(dx)))
    value = max(abs(float(r.sum())), abs(float(np.dot(dx, r))) / spread) / scale
    threshold = RESIDUAL_ULPS * x.size * float(np.finfo(float).eps)
    return ValidationCheck(
        id="least_squares_residuals",
        label="Least-squares residuals add to 0 and are uncorrelated with x",
        value=value,
        threshold=threshold,
        passed=value <= threshold,
        kind="numerical_diagnostic",
        note="The least-squares line makes Σr = 0 and Σ(x − x̄)r = 0 exactly; the value is the "
        "larger of the two relative to the size of y, against 64n units in the last place.",
    )


def lines_check(
    x: np.ndarray, y: np.ndarray, dy: np.ndarray, lines: list[tuple[float, float]]
) -> ValidationCheck:
    label = "The maximum and minimum gradient lines pass through every bar"
    if not lines:
        return ValidationCheck(
            id="extreme_lines_fit",
            label=label,
            value=0.0,
            threshold=None,
            passed=None,
            kind="informational",
            note="No straight line passes through every bar, so there are no such lines here; "
            "the page shows the by-eye fallback instead.",
        )
    worst = 0.0
    for m, c in lines:
        ratio = core.excess(x, y, dy, m, c) / core.tolerances(x, y, dy, m, c)
        worst = max(worst, float(ratio.max()))
    return ValidationCheck(
        id="extreme_lines_fit",
        label=label,
        value=worst,
        threshold=1.0,
        passed=worst <= 1.0,
        kind="exact_identity",
        note="Each line is checked against every bar. The value is the largest overshoot as a "
        "fraction of the rounding allowance (10⁻⁹ of the size of the numbers); at most 1 passes.",
    )


def order_check(
    m_min: float | None, m_ls: float, m_max: float | None, ls_fits: bool
) -> ValidationCheck:
    label = "When the least-squares line fits every bar, its gradient lies between the extremes"
    if not ls_fits or m_min is None or m_max is None:
        return ValidationCheck(
            id="least_squares_between",
            label=label,
            value=0.0,
            threshold=None,
            passed=None,
            kind="informational",
            note="The least-squares line misses at least one bar here, so it need not lie "
            "between the maximum and minimum gradients.",
        )
    allowance = core.ALLOWANCE * max(abs(m_min), abs(m_max), abs(m_ls), 1e-300)
    value = max(m_min - m_ls, m_ls - m_max, 0.0)
    return ValidationCheck(
        id="least_squares_between",
        label=label,
        value=value,
        threshold=allowance,
        passed=value <= allowance,
        kind="numerical_diagnostic",
        note="A line through every bar is one of the feasible lines, so its gradient is between "
        "the steepest and the shallowest. The value is how far outside it lies.",
    )


def run(inputs: GraphingInputs) -> GraphingComputation:
    started = time.perf_counter()
    x = np.array([p.x for p in inputs.points])
    y = np.array([p.y for p in inputs.points])
    dy = np.array([p.delta_y for p in inputs.points])

    ls = core.least_squares(x, y)
    ls_fits = core.passes_all(x, y, dy, ls.gradient, ls.intercept)
    extremes = core.extreme_lines(x, y, dy)
    max_line: Line | None
    min_line: Line | None
    fb_max: Line | None
    fb_min: Line | None
    if extremes is not None:
        (m_hi, c_hi), (m_lo, c_lo) = extremes
        max_line, min_line = (
            Line(gradient=m_hi, intercept=c_hi),
            Line(gradient=m_lo, intercept=c_lo),
        )
        fb_max = fb_min = None
    else:
        (m_hi, c_hi), (m_lo, c_lo) = core.fallback_lines(x, y, dy)
        max_line = min_line = None
        fb_max, fb_min = Line(gradient=m_hi, intercept=c_hi), Line(gradient=m_lo, intercept=c_lo)
    dm = (m_hi - m_lo) / 2.0
    dm_gap = max(abs(m_hi - ls.gradient), abs(ls.gradient - m_lo))
    dc = abs(c_hi - c_lo) / 2.0

    checks = [
        residual_check(x, y, ls.residuals),
        lines_check(x, y, dy, [(m_hi, c_hi), (m_lo, c_lo)] if extremes is not None else []),
        order_check(
            m_lo if extremes is not None else None,
            ls.gradient,
            m_hi if extremes is not None else None,
            ls_fits,
        ),
    ]
    result = GraphingOut(
        n_points=x.size,
        least_squares=Line(gradient=ls.gradient, intercept=ls.intercept),
        gradient_se=ls.gradient_se,
        intercept_se=ls.intercept_se,
        line_fits_all=extremes is not None,
        max_line=max_line,
        min_line=min_line,
        fallback_max=fb_max,
        fallback_min=fb_min,
        gradient_uncertainty=dm,
        gradient_uncertainty_largest_gap=dm_gap,
        intercept_uncertainty=dc,
        ls_fits_all=ls_fits,
    )
    notes = [
        "The maximum and minimum gradient lines are found exactly (the steepest and shallowest "
        "lines through every bar); drawing them by eye can give a somewhat different range.",
        "Δm = (m_max − m_min)/2 and the largest-gap rule max(|m_max − m|, |m − m_min|) are both "
        "conventions; the IB guide does not fix one.",
        "The intercept uncertainty grows the further x = 0 is from the data, and means "
        "something only if x = 0 is physically meaningful.",
        "The least-squares line is an extension: it is not in the IB guide.",
    ]
    if extremes is None:
        notes.insert(
            0,
            "No straight line passes through every error bar: the data or the uncertainties are "
            "inconsistent with a straight line. The lines shown are the by-eye fallback through "
            "opposite ends of the first and last bars.",
        )
    summary: dict[str, Any] = {
        "n_points": int(x.size),
        "gradient": ls.gradient,
        "intercept": ls.intercept,
        "max_gradient": m_hi,
        "min_gradient": m_lo,
        "gradient_uncertainty": dm,
        "intercept_uncertainty": dc,
        "line_fits_all": extremes is not None,
    }
    return GraphingComputation(
        result=result,
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - started) * 1000.0,
    )
