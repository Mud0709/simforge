"""Request and response schemas of IB module P11, part 2: graphing with uncertainties.

3 to 50 points (x, y ± Δy); y error bars only. No units: the axes are x and y. The bounds are
chosen limits, not physics (plan D9, docs/plans/TRACK_A_P11_PLAN.md).
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput

MAX_VALUE = 1e12  # largest |x|, |y| and Δy (plan D9)
MIN_SPREAD = 1e-9  # x spread at least 1e-9·max|x|: vertices are ill-conditioned below that
MIN_ABS_SPREAD = 1e-100  # and at least 1e-100: Sxx underflows to 0 below about 1e-160


class GraphPoint(FoundationsInput):
    x: float = Field(strict=True, ge=-MAX_VALUE, le=MAX_VALUE, description="x value.")
    y: float = Field(strict=True, ge=-MAX_VALUE, le=MAX_VALUE, description="y value.")
    delta_y: float = Field(
        strict=True,
        gt=0.0,
        le=MAX_VALUE,
        description="Absolute uncertainty Δy: the bar runs y ± Δy.",
    )


class GraphingInputs(FoundationsInput):
    """The run's inputs (echoed in the response; the request adds save_experiment)."""

    points: list[GraphPoint] = Field(
        default_factory=lambda: [
            GraphPoint(x=x, y=y, delta_y=0.3)
            for x, y in ((1.0, 2.1), (2.0, 3.9), (3.0, 6.2), (4.0, 7.8), (5.0, 10.1))
        ],
        min_length=3,
        max_length=50,
        description="The data points, in any order.",
    )

    @model_validator(mode="after")
    def _spread(self) -> GraphingInputs:
        xs = [p.x for p in self.points]
        spread = max(xs) - min(xs)
        size = max(abs(x) for x in xs)
        if spread < MIN_ABS_SPREAD or spread < MIN_SPREAD * size:
            raise ValueError(
                "the x values must not all be the same (or nearly so): a gradient needs at "
                "least two clearly different x values"
            )
        return self


class FoundationsGraphingRequest(GraphingInputs):
    save_experiment: bool = True


def _pts(rows: list[tuple[float, float, float]]) -> list[dict[str, float]]:
    return [{"x": x, "y": y, "delta_y": d} for x, y, d in rows]


PRESETS: dict[str, dict[str, Any]] = {
    "spring_extension": {
        "points": _pts(
            [(1.0, 2.1, 0.3), (2.0, 3.9, 0.3), (3.0, 6.2, 0.3), (4.0, 7.8, 0.3), (5.0, 10.1, 0.3)]
        )
    },
    "no_line_fits": {
        "points": _pts(
            [(1.0, 2.0, 0.1), (2.0, 4.1, 0.1), (3.0, 7.5, 0.1), (4.0, 8.0, 0.1), (5.0, 9.9, 0.1)]
        )
    },
    "pendulum_linearised": {
        # T² against L for T = 2π√(L/g): Δ(T²) = 2(ΔT/T)·T² with ΔT = 0.02 s (power rule).
        "points": _pts(
            [
                (0.20, 0.81, 0.036),
                (0.40, 1.59, 0.050),
                (0.60, 2.43, 0.062),
                (0.80, 3.20, 0.072),
                (1.00, 4.01, 0.080),
            ]
        )
    },
}

PRESET_NOTES: dict[str, str] = {
    "spring_extension": "Load (N) against extension (cm) for a spring: a straight line fits "
    "through every bar (made-up example data).",
    "no_line_fits": "One point sits far from the others with small bars: no straight line "
    "passes through every bar, so the page shows the by-eye fallback (made-up example data).",
    "pendulum_linearised": "A pendulum linearised: T² (s²) against length L (m) is a straight "
    "line through the origin with gradient 4π²/g; Δ(T²) = 2(ΔT/T)·T² from the power rule "
    "(made-up example data).",
}


class Line(StrictModel):
    gradient: float
    intercept: float


class GraphingOut(StrictModel):
    n_points: int
    least_squares: Line = Field(
        description="Ordinary least squares (extension: not in the IB guide)."
    )
    gradient_se: float = Field(
        description="Standard error of the least-squares gradient from the residuals, "
        "√(Σr²/((n − 2)·Sxx)) (extension)."
    )
    intercept_se: float = Field(description="√(Σr²/(n − 2)·(1/n + x̄²/Sxx)) (extension).")
    line_fits_all: bool = Field(
        description="Whether any straight line passes through every error bar."
    )
    max_line: Line | None = Field(
        description="The line through every bar with the largest gradient (None when none fits)."
    )
    min_line: Line | None = Field(
        description="The line through every bar with the smallest gradient."
    )
    fallback_max: Line | None = Field(
        description="When no line fits: the line from the bottom of the first bar to the top of "
        "the last (by x), the usual by-eye construction; None otherwise."
    )
    fallback_min: Line | None = Field(
        description="From the top of the first bar to the bottom of the last."
    )
    gradient_uncertainty: float = Field(
        description="(m_max − m_min)/2, from the exact lines or the fallback."
    )
    gradient_uncertainty_largest_gap: float = Field(
        description="max(|m_max − m_LS|, |m_LS − m_min|): the other convention students meet."
    )
    intercept_uncertainty: float = Field(
        description="|c(max line) − c(min line)|/2: the IB convention."
    )
    ls_fits_all: bool = Field(
        description="Whether the least-squares line passes through every bar."
    )


class FoundationsGraphingResponse(StrictModel):
    model: ModelInfo
    parameters: GraphingInputs = Field(description="The inputs, echoed.")
    units: dict[str, str]
    assumptions: list[Assumption]
    result: GraphingOut
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
