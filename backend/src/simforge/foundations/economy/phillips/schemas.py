"""Request and response of IB module E12, the Phillips curve (Economics 3.3, HL)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class PhillipsInputs(KitInputs):
    event: Literal["demand", "cost"] = Field(
        default="demand",
        description="A change in total spending, or production that becomes dearer.",
    )
    natural: Num = Field(
        default=5.0, ge=0, le=30, description="Natural rate of unemployment, in %."
    )
    expected_inflation: Num = Field(
        default=2.0, ge=-10, le=100, description="Inflation that people expect at first, in %."
    )
    slope: Num = Field(
        default=1.0,
        ge=0,
        le=10,
        description="Points of inflation gained for each point less unemployment.",
    )
    unemployment_wanted: Num = Field(
        default=3.0, ge=0, le=40, description="Unemployment after the change in spending, in %."
    )
    cost_push: Num = Field(
        default=4.0,
        ge=0,
        le=50,
        description="How many points dearer production adds to inflation at any unemployment.",
    )
    unemployment_cost: Num = Field(
        default=7.0, ge=0, le=40, description="Unemployment after production gets dearer, in %."
    )


class PhillipsRequest(PhillipsInputs):
    save_experiment: bool = True


class Point(StrictModel):
    unemployment: float
    inflation: float


class PhillipsResult(StrictModel):
    before: Point
    short: Point = Field(description="Before people change what they expect.")
    long: Point = Field(description="After expectations have caught up, or the cost shock ended.")
    held: list[float] = Field(
        description="Demand: inflation in years 0 to 6 if the government keeps unemployment there."
    )


class PhillipsSummary(StrictModel):
    event: str
    unemployment_short: float
    inflation_before: float
    inflation_short: float
    inflation_long: float


class PhillipsResponse(KitResponse):
    parameters: PhillipsInputs
    result: PhillipsResult
    summary: PhillipsSummary
