"""Request and response of IB module P7, the gas laws (Physics B.3)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class GasLawsInputs(KitInputs):
    keep: Literal["temperature", "pressure", "volume"] = Field(
        default="temperature", description="What is kept the same during the change."
    )
    pressure: Num = Field(default=100.0, ge=1e-3, le=1e6, description="At the start, in kPa.")
    volume: Num = Field(default=2.0, ge=1e-3, le=1e6, description="At the start, in litres.")
    temperature: Num = Field(default=300.0, ge=1.0, le=1e5, description="At the start, in K.")
    new_volume: Num = Field(
        default=1.0,
        ge=1e-3,
        le=1e6,
        description="After the change, in litres (temperature or pressure kept).",
    )
    new_temperature: Num = Field(
        default=450.0, ge=1.0, le=1e5, description="After the change, in K (volume kept)."
    )


class GasLawsRequest(GasLawsInputs):
    save_experiment: bool = True


class GasState(StrictModel):
    pressure: float = Field(description="In kPa.")
    volume: float = Field(description="In litres.")
    temperature: float = Field(description="In K.")
    particle_energy: float = Field(description="Average kinetic energy of a particle, in J.")


class GasLawsResult(StrictModel):
    before: GasState
    after: GasState
    moles: float
    particles: float


class GasLawsSummary(StrictModel):
    keep: str
    pressure_before: float
    pressure_after: float
    volume_before: float
    volume_after: float
    temperature_before: float
    temperature_after: float


class GasLawsResponse(KitResponse):
    parameters: GasLawsInputs
    result: GasLawsResult
    summary: GasLawsSummary
