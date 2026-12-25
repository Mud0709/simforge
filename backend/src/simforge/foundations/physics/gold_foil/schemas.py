"""Request and response of IB module P21, alpha particles near a nucleus (Physics E.1)."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class GoldFoilInputs(KitInputs):
    energy: Num = Field(
        default=5.0, ge=0.5, le=50, description="Kinetic energy of the alpha particle, in MeV."
    )
    offset: Num = Field(
        default=20.0,
        ge=0,
        le=1000,
        description="How far beside the nucleus the particle aims, in fm (10⁻¹⁵ m).",
    )
    protons: int = Field(default=79, ge=1, le=118, description="Protons in the nucleus, Z.")
    nucleons: int = Field(
        default=197, ge=1, le=300, description="Protons and neutrons in the nucleus, A."
    )

    @model_validator(mode="after")
    def _a_nucleus(self) -> Self:
        if self.nucleons < self.protons:
            raise ValueError(
                f"a nucleus with {self.protons} protons has at least {self.protons} nucleons: the "
                "nucleon number counts protons and neutrons together"
            )
        return self


class GoldFoilRequest(GoldFoilInputs):
    save_experiment: bool = True


class GoldFoilResult(StrictModel):
    angle: float = Field(description="How far the path turns, in °; 180 is straight back.")
    closest: float = Field(description="Shortest distance between the two centres, in fm.")
    head_on: float = Field(description="The same for a particle that aims at the centre, in fm.")
    speed: float = Field(description="Of the alpha particle far away, in 10⁷ m/s.")
    slowest: float = Field(description="Its speed at the closest point, in 10⁷ m/s.")
    nuclear_radius: float = Field(description="R₀ × A^(1/3), in fm.")
    touching: float = Field(description="Both radii together, in fm.")
    touches: bool = Field(description="The two nuclei meet, so electric repulsion isn't all.")
    energy_to_touch: float = Field(description="Enough for a head-on particle, in MeV.")
    right_angle_offset: float = Field(description="Aiming closer than this turns it back, in fm.")
    density: float = Field(description="Of the nucleus, in 10¹⁷ kg/m³.")
    neutrons: int


class GoldFoilSummary(StrictModel):
    angle: float
    closest: float
    touches: bool


class GoldFoilResponse(KitResponse):
    parameters: GoldFoilInputs
    result: GoldFoilResult
    summary: GoldFoilSummary
