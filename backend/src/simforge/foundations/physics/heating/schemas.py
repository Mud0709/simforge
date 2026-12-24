"""Request and response of IB module P7, heating and changes of phase (Physics B.1)."""

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Phase = Literal["solid", "melting", "liquid", "boiling", "gas"]
ABSOLUTE_ZERO = -273.15


def _capacity(default: float, what: str) -> Any:
    return Field(
        default=default,
        ge=1.0,
        le=1e6,
        description=f"Specific heat capacity of the {what}, in J/(kg·K).",
    )


class HeatingInputs(KitInputs):
    mass: Num = Field(default=0.5, ge=1e-6, le=1e6, description="Mass heated, in kg.")
    start_temperature: Num = Field(
        default=-20.0, ge=ABSOLUTE_ZERO, le=1e4, description="Temperature at the start, in °C."
    )
    power: Num = Field(default=1000.0, ge=1e-3, le=1e12, description="Heater power, in W.")
    time: Num = Field(default=600.0, ge=0.0, le=1e9, description="Time heated, in s.")
    solid_capacity: Num = _capacity(2100.0, "solid")
    liquid_capacity: Num = _capacity(4200.0, "liquid")
    gas_capacity: Num = _capacity(2000.0, "gas")
    melting_point: Num = Field(default=0.0, gt=ABSOLUTE_ZERO, le=1e4, description="In °C.")
    boiling_point: Num = Field(default=100.0, gt=ABSOLUTE_ZERO, le=1e4, description="In °C.")
    fusion_heat: Num = Field(
        default=3.34e5, ge=1.0, le=1e9, description="Specific latent heat of fusion, in J/kg."
    )
    vaporisation_heat: Num = Field(
        default=2.26e6,
        ge=1.0,
        le=1e9,
        description="Specific latent heat of vaporisation, in J/kg.",
    )

    @model_validator(mode="after")
    def _melts_before_it_boils(self) -> Self:
        if self.boiling_point - self.melting_point < 1e-6:
            raise ValueError("the boiling point must be above the melting point")
        hottest = self.start_temperature + self.power * self.time / (self.mass * self.gas_capacity)
        if hottest > 1e9:
            raise ValueError("this much heating is far beyond any real material: use less time")
        return self


class HeatingRequest(HeatingInputs):
    save_experiment: bool = True


class Stage(StrictModel):
    phase: Phase
    energy: float = Field(description="Energy this stage takes from start to finish, in J.")
    starts: float = Field(description="Time it starts, in s.")
    ends: float | None = Field(description="Time it ends, in s; null for the gas, which has none.")


class HeatingResult(StrictModel):
    temperature: float = Field(description="At the end of the heating, in °C.")
    phase: Phase
    changed: float | None = Field(
        description="While melting or boiling: the fraction that has already changed."
    )
    energy: float = Field(description="Total energy supplied, in J.")
    stages: list[Stage]


class HeatingSummary(StrictModel):
    temperature: float
    phase: str
    changed: float | None
    energy: float


class HeatingResponse(KitResponse):
    parameters: HeatingInputs
    result: HeatingResult
    summary: HeatingSummary
