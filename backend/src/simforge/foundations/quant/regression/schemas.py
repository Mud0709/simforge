"""Request and response of IB module Q2, correlation and regression (Maths AA 4.4, 4.10)."""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

from fractions import Fraction
from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

MIN_PAIRS, MAX_PAIRS = 3, 200
LARGEST = 1e9
SMALLEST = 1e-9  # keeps every exact sum far from the ends of the float range once rounded

HOURS = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
SCORES = [50.0, 47.0, 62.0, 54.0, 68.0, 58.0, 79.0, 70.0]


class FoundationsRegressionInputs(KitInputs):
    x: list[Num] = Field(
        default_factory=lambda: list(HOURS),
        min_length=MIN_PAIRS,
        max_length=MAX_PAIRS,
        description="The first number of every pair, in order.",
    )
    y: list[Num] = Field(
        default_factory=lambda: list(SCORES),
        min_length=MIN_PAIRS,
        max_length=MAX_PAIRS,
        description="The second number of every pair, in the same order.",
    )
    predict: Literal["y", "x"] = Field(
        default="y", description="Which of the two to predict from the other."
    )
    known: Num = Field(
        default=5.5,
        ge=-LARGEST,
        le=LARGEST,
        description="The value you know: of x to predict y, of y to predict x.",
    )

    @model_validator(mode="after")
    def _data_can_be_fitted(self) -> Self:
        if len(self.x) != len(self.y):
            raise ValueError(
                f"there are {len(self.x)} values of x but {len(self.y)} of y; every x needs its y"
            )
        for name, values in (("x", self.x), ("y", self.y), ("the known value", [self.known])):
            for v in values:
                if abs(v) > LARGEST or 0 < abs(v) < SMALLEST:
                    raise ValueError(
                        f"{name} has {v:g}; use 0, or sizes between {SMALLEST:g} and {LARGEST:g} "
                        "(a different unit helps)"
                    )
        if len(set(self.x)) == 1:
            raise ValueError("every x is the same, so there is no line through the points")
        if self.predict == "x" and len(set(self.y)) == 1:
            raise ValueError("every y is the same, so y says nothing about x; predict y instead")
        return self

    def exact(self) -> tuple[list[Fraction], list[Fraction]]:
        """The data as typed: 0.1 is one tenth, not the nearest float."""
        return [Fraction(repr(v)) for v in self.x], [Fraction(repr(v)) for v in self.y]


class FoundationsRegressionRequest(FoundationsRegressionInputs):
    save_experiment: bool = True


class FittedLine(StrictModel):
    """One regression line: the predicted quantity = gradient × the known one + intercept."""

    gradient: float
    intercept: float


class FoundationsRegressionResult(StrictModel):
    n: int
    mean_x: float
    mean_y: float
    r: float | None = Field(description="Pearson's r; null when every y is the same.")
    r_squared: float | None
    y_on_x: FittedLine = Field(description="y = ax + b: predicts y from x.")
    x_on_y: FittedLine | None = Field(
        description="x = cy + d: predicts x from y; null when every y is the same."
    )
    prediction: float
    inside_data: bool = Field(description="Whether the known value lies within the data's range.")
    known_low: float = Field(description="The smallest value of the known quantity in the data.")
    known_high: float
    typical_miss: float = Field(
        description="Root mean square distance of the points from the line used to predict."
    )


class FoundationsRegressionSummary(StrictModel):
    predict: str
    r: float | None
    gradient: float
    intercept: float
    prediction: float
    inside_data: bool


class FoundationsRegressionResponse(KitResponse):
    parameters: FoundationsRegressionInputs
    result: FoundationsRegressionResult
    summary: FoundationsRegressionSummary
