"""Request and response of IB module Q6, sampling (Maths AA 4.1)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num
from simforge.foundations.quant.distributions.schemas import MAX_SEED

Method = Literal["random", "systematic", "stratified", "quota", "convenience"]


class SamplingInputs(KitInputs):
    method: Method = Field(default="random", description="How the students are chosen.")
    sample_size: int = Field(
        default=40, ge=10, le=500, multiple_of=10, description="Students asked, in tens."
    )
    difference: Num = Field(
        default=1.0,
        ge=0,
        le=1.5,
        description="How many hours less each older year group sleeps.",
    )
    spread: Num = Field(
        default=1.0,
        ge=0,
        le=1.5,
        description="How much students of one year differ, in hours (standard deviation).",
    )
    easy_extra: Num = Field(
        default=0.5,
        ge=0,
        le=2,
        description="How many hours longer the students who are easy to find sleep.",
    )
    repeats: int = Field(
        default=500, ge=10, le=2000, description="How many times the whole survey is repeated."
    )
    seed: int = Field(
        default=1, ge=0, le=MAX_SEED, description="Picks the luck: the same seed repeats it."
    )


class SamplingRequest(SamplingInputs):
    save_experiment: bool = True


class MethodResult(StrictModel):
    method: Method
    centre: float = Field(description="Average of the sample means over all repeats, in hours.")
    lean: float = Field(description="Centre less the true mean: the bias, in hours.")
    scatter: float = Field(description="Standard deviation of the sample means, in hours.")


class SamplingResult(StrictModel):
    true_mean: float = Field(description="Of all 1000 students, in hours.")
    group_sizes: list[int] = Field(description="Students in each year group, youngest first.")
    picked: list[int] = Field(description="The students of the first survey: places on the list.")
    picked_groups: list[int] = Field(description="How many of them are in each year group.")
    sample_mean: float = Field(description="Of the first survey, in hours.")
    chosen: MethodResult
    methods: list[MethodResult] = Field(description="All five, on the same school.")


class SamplingSummary(StrictModel):
    method: str
    sample_mean: float
    true_mean: float
    lean: float
    scatter: float


class SamplingResponse(KitResponse):
    parameters: SamplingInputs
    result: SamplingResult
    summary: SamplingSummary
