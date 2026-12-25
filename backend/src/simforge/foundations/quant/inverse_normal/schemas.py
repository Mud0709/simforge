"""Request and response of IB module Q7, the inverse normal (Maths AA 4.9 and 4.12)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


def _value(default: float, what: str) -> float:
    field: float = Field(default=default, ge=-1e6, le=1e6, description=what)
    return field


def _chance(default: float, what: str) -> float:
    field: float = Field(default=default, ge=1e-4, le=0.9999, description=what)
    return field


class InverseNormalInputs(KitInputs):
    find: Literal["value", "mean", "spread", "both"] = Field(
        default="value",
        description="What is missing: the value, the mean μ, the standard deviation σ, or both.",
    )
    side: Literal["below", "above", "middle"] = Field(
        default="below",
        description="The probability is for values below x, above x, or in the middle around μ.",
    )
    probability: Num = _chance(0.9, "The given probability.")
    mean: Num = _value(170.0, "The mean μ.")
    spread: Num = Field(default=8.0, ge=1e-3, le=1e6, description="The standard deviation σ.")
    value: Num = _value(180.0, "The value x that the probability belongs to.")
    value_1: Num = _value(160.0, "The first value, x₁.")
    probability_1: Num = _chance(0.1, "P(X < x₁).")
    value_2: Num = _value(185.0, "The second value, x₂.")
    probability_2: Num = _chance(0.95, "P(X < x₂).")

    @model_validator(mode="after")
    def _a_curve_exists(self) -> Self:
        if self.side == "middle" and self.find != "value":
            raise ValueError("the middle around μ only works when you look for the value")
        if self.find == "spread":
            below = self.probability if self.side == "below" else 1 - self.probability
            if below == 0.5:
                raise ValueError(
                    "with half of the values on each side, x is the mean whatever σ is: use "
                    "another probability"
                )
            if self.value == self.mean:
                raise ValueError(
                    "x is the mean, and half of the values are always below it: move x, or change "
                    "the mean"
                )
            if (self.value > self.mean) != (below > 0.5):
                where = "above" if self.value > self.mean else "below"
                part = "more" if self.value > self.mean else "less"
                raise ValueError(
                    f"x is {where} the mean, so {part} than half of the values must be below it: "
                    "change the probability, or move x to the other side of the mean"
                )
        if self.find == "both":
            if self.value_1 == self.value_2 or self.probability_1 == self.probability_2:
                raise ValueError("two different values with two different probabilities are needed")
            if (self.value_1 < self.value_2) != (self.probability_1 < self.probability_2):
                raise ValueError(
                    "the larger value must have the larger probability below it: swap the two "
                    "probabilities"
                )
        return self


class InverseNormalRequest(InverseNormalInputs):
    save_experiment: bool = True


class InverseNormalResult(StrictModel):
    mean: float
    spread: float
    below: float = Field(description="Share of the values below x (below x₂ with two values).")
    z: float = Field(description="How many standard deviations x is above the mean.")
    low: float | None = Field(description="Where the asked range starts; null: no lower end.")
    high: float | None = Field(description="Where it ends; null: no upper end.")
    z_1: float | None = Field(description="z of the first value, when two are given.")


class InverseNormalSummary(StrictModel):
    find: str
    mean: float
    spread: float
    z: float
    low: float | None
    high: float | None


class InverseNormalResponse(KitResponse):
    parameters: InverseNormalInputs
    result: InverseNormalResult
    summary: InverseNormalSummary
