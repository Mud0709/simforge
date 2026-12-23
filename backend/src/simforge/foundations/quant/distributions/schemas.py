"""Request and response of IB module Q3, binomial and normal distributions (Maths AA 4.8-4.9)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer


class DistributionsInputs(KitInputs):
    kind: Literal["binomial", "normal"] = Field(
        default="binomial", description="Counting successes, or measuring something."
    )
    trials: int = Field(
        default=10, ge=1, le=1000, description="n, the number of trials in each try (binomial)."
    )
    chance: Num = Field(
        default=0.5, ge=0, le=1, description="p, the chance of success in one trial (binomial)."
    )
    least: int = Field(default=4, ge=0, le=1000, description="Count from this many successes.")
    most: int = Field(default=6, ge=0, le=1000, description="Count up to this many successes.")
    mean: Num = Field(default=170.0, ge=-1e6, le=1e6, description="The mean μ (normal).")
    spread: Num = Field(
        default=8.0, ge=1e-3, le=1e6, description="The standard deviation σ (normal)."
    )
    low: Num = Field(default=162.0, ge=-1e7, le=1e7, description="Count values from here (normal).")
    high: Num = Field(default=178.0, ge=-1e7, le=1e7, description="Count values up to here.")
    share_below: Num = Field(
        default=0.9,
        ge=1e-6,
        le=0.999999,
        description="Find the value with this share of the values below it (normal).",
    )
    tries: int = Field(
        default=1000,
        ge=10,
        le=100_000,
        description="How many times to try: each try is one set of n trials, or one measurement.",
    )
    seed: int = Field(
        default=1, ge=0, le=MAX_SEED, description="Picks the luck: the same seed repeats it."
    )

    @model_validator(mode="after")
    def _range_makes_sense(self) -> Self:
        if self.kind == "binomial":
            if self.least > self.most:
                raise ValueError(
                    f"the range runs from {self.least} to {self.most} successes; the first number "
                    "can't be larger than the second"
                )
            if self.most > self.trials:
                raise ValueError(
                    f"{self.trials} trials can't give {self.most} successes; lower the end of the "
                    "range or raise the number of trials"
                )
        elif self.low >= self.high:
            raise ValueError(
                f"the range runs from {self.low:g} to {self.high:g}; the first number must be "
                "smaller than the second"
            )
        return self


class DistributionsRequest(DistributionsInputs):
    save_experiment: bool = True


class DistributionsResult(StrictModel):
    probability: float = Field(description="Exact chance that one try lands in the range.")
    landed: int = Field(description="How many tries landed in the range.")
    share: float = Field(description="landed / tries.")
    band_low: float = Field(
        description="With this many tries, the share is between band_low and band_high at least "
        "95% of the time."
    )
    band_high: float
    mean: float = Field(description="Exact mean of one try: np, or μ.")
    variance: float = Field(description="Exact variance: np(1 − p), or σ².")
    standard_deviation: float
    sample_mean: float
    sample_standard_deviation: float = Field(
        description="Of these tries, dividing by the number of tries."
    )
    z_low: float | None = Field(description="(low − μ)/σ; null for the binomial distribution.")
    z_high: float | None
    value_below: float | None = Field(
        description="The value with the chosen share below it; null for the binomial distribution."
    )
    bar_edges: list[float] = Field(
        description="The bars' edges in order: one more than there are bars."
    )
    exact_bars: list[float] = Field(description="Exact chance of each bar.")
    in_range: list[bool] | None = Field(
        description="Whether each bar is in the range; null when bars and range don't line up."
    )
    film_tries: list[int] = Field(description="Numbers of tries at which the film stops.")
    film_bars: list[list[int]] = Field(
        description="How many tries are in each bar after each of those numbers of tries."
    )


class DistributionsSummary(StrictModel):
    kind: str
    probability: float
    landed: int
    share: float
    sample_mean: float
    sample_standard_deviation: float


class DistributionsResponse(KitResponse):
    parameters: DistributionsInputs
    result: DistributionsResult
    summary: DistributionsSummary
