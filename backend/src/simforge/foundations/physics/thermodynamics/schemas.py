"""Request and response of IB module P26, thermodynamics (Physics B.4, HL)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

GAS = 8.314462618  # J/(mol K), exact to the digits given
BOLTZMANN = 1.380649e-23  # J/K, exact
Process = Literal["isobaric", "isovolumetric", "isothermal", "adiabatic", "free", "carnot"]


class ThermodynamicsInputs(KitInputs):
    process: Process = Field(
        default="isobaric",
        description="What the gas goes through: one change, or a whole Carnot cycle.",
    )
    pressure: Num = Field(default=100.0, ge=1e-2, le=1e6, description="At the start, in kPa.")
    volume: Num = Field(default=10.0, ge=1e-3, le=1e6, description="At the start, in litres.")
    temperature: Num = Field(
        default=300.0,
        ge=1,
        le=1e4,
        description="At the start, in K. In a Carnot cycle, of the hot reservoir.",
    )
    expansion: Num = Field(
        default=2.0,
        ge=0.05,
        le=20,
        description="Volume at the end ÷ at the start. In a Carnot cycle, of its first step.",
    )
    end_temperature: Num = Field(
        default=600.0, ge=1, le=1e4, description="Of the change at constant volume, in K."
    )
    cold: Num = Field(
        default=300.0,
        ge=1,
        le=1e4,
        description="Temperature of a Carnot cycle's cold reservoir, in K.",
    )

    @model_validator(mode="after")
    def _possible(self) -> Self:
        if self.process == "carnot":
            if self.cold >= self.temperature:
                raise ValueError("the cold reservoir must be colder than the hot one")
            if self.temperature > 100 * self.cold:
                raise ValueError("the hot reservoir can be at most 100 times as hot, in kelvin")
        if self.process in ("carnot", "free") and self.expansion <= 1:
            raise ValueError("the gas has to expand here: use an expansion above 1")
        return self


class ThermodynamicsRequest(ThermodynamicsInputs):
    save_experiment: bool = True


class State(StrictModel):
    pressure: float = Field(description="In kPa.")
    volume: float = Field(description="In litres.")
    temperature: float = Field(description="In K.")


class Step(StrictModel):
    name: str
    heat: float = Field(description="Q, given to the gas, in J.")
    energy: float = Field(description="ΔU of the gas, in J.")
    work: float = Field(description="W, done by the gas, in J.")
    entropy: float = Field(description="ΔS of the gas, in J/K.")


class ThermodynamicsResult(StrictModel):
    moles: float = Field(description="From PV = nRT.")
    states: list[State] = Field(description="Start, corners and end.")
    steps: list[Step]
    heat_in: float = Field(description="Heat that the gas took in, in J.")
    heat_out: float = Field(description="Heat that it gave away, in J.")
    heat: float = Field(description="Net, in J.")
    energy: float = Field(description="Net change of internal energy, in J.")
    work: float = Field(description="Net work done by the gas, in J.")
    entropy: float = Field(description="Net change of the gas's entropy, in J/K.")
    efficiency: float | None = Field(
        description="Work ÷ heat taken in; null when the gas takes in no heat or does no work."
    )
    arrangements: float = Field(
        description="log₁₀ of how many times more ways there are to arrange the gas, from "
        "ΔS = k ln Ω."
    )


class ThermodynamicsSummary(StrictModel):
    process: Process
    heat: float
    work: float
    efficiency: float | None


class ThermodynamicsResponse(KitResponse):
    parameters: ThermodynamicsInputs
    result: ThermodynamicsResult
    summary: ThermodynamicsSummary
