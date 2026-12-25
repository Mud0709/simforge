"""Request and response of IB module P18, refraction and total internal reflection (Physics C.3)."""

from __future__ import annotations

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

LIGHT = 299_792_458.0  # m/s, exact by definition


class RefractionInputs(KitInputs):
    index_1: Num = Field(
        default=1.0, ge=1, le=4, description="Refractive index where the light comes from."
    )
    index_2: Num = Field(default=1.5, ge=1, le=4, description="Refractive index on the other side.")
    angle: Num = Field(
        default=40.0,
        ge=0,
        le=89.9,
        description="Angle of incidence, between the ray and the normal, in °.",
    )
    wavelength: Num = Field(
        default=600.0, ge=380, le=750, description="Wavelength of the light in a vacuum, in nm."
    )


class RefractionRequest(RefractionInputs):
    save_experiment: bool = True


class RefractionResult(StrictModel):
    total_reflection: bool = Field(description="All of the light stays on the first side.")
    refracted_angle: float | None = Field(description="In °; null when nothing gets through.")
    bend: float | None = Field(description="How far the ray turns, towards the normal > 0, in °.")
    critical_angle: float | None = Field(
        description="In °; null unless the second side has the smaller index."
    )
    speed_1: float = Field(description="Speed of the light on the first side, in 10⁸ m/s.")
    speed_2: float
    wavelength_1: float = Field(description="Wavelength on the first side, in nm.")
    wavelength_2: float
    frequency: float = Field(description="The same on both sides, in 10¹⁴ Hz.")
    reflected_share: float = Field(
        description="Share of unpolarised light that is reflected (beyond the IB course)."
    )


class RefractionSummary(StrictModel):
    total_reflection: bool
    refracted_angle: float | None
    critical_angle: float | None
    speed_2: float
    reflected_share: float


class RefractionResponse(KitResponse):
    parameters: RefractionInputs
    result: RefractionResult
    summary: RefractionSummary
