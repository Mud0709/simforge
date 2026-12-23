"""Request and response of IB module P6, the Doppler effect (Physics C.5)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Case = Literal["source", "observer", "light"]
LIGHT = 299_792.458  # speed of light in km/s, exact by definition


class DopplerInputs(KitInputs):
    case: Case = Field(
        default="source",
        description="A moving source of sound (HL), a moving listener (HL), or light from a moving "
        "star or galaxy.",
    )
    direction: Literal["towards", "away"] = Field(
        default="towards", description="Whether the two are getting closer or further apart."
    )
    frequency: Num = Field(
        default=500.0, ge=1e-3, le=1e12, description="Sound: frequency sent out, in Hz."
    )
    wave_speed: Num = Field(
        default=340.0, ge=1.0, le=1e5, description="Sound: speed of sound, in m/s."
    )
    speed: Num = Field(
        default=30.0, ge=0.0, le=1e5, description="Sound: speed of the source or listener, in m/s."
    )
    wavelength: Num = Field(
        default=656.3, ge=1e-3, le=1e9, description="Light: wavelength sent out, in nm."
    )
    light_speed: Num = Field(
        default=3000.0,
        ge=0.0,
        le=0.9 * LIGHT,
        description="Light: speed of the star or galaxy, in km/s.",
    )

    @model_validator(mode="after")
    def _slower_than_the_wave(self) -> Self:
        if self.case != "light" and self.speed > 0.99 * self.wave_speed:
            raise ValueError(
                f"these formulas need a speed below that of sound: use at most "
                f"{0.99 * self.wave_speed:.6g} m/s"
            )
        return self


class DopplerRequest(DopplerInputs):
    save_experiment: bool = True


class DopplerResult(StrictModel):
    sent_frequency: float = Field(description="In Hz.")
    received_frequency: float = Field(description="In Hz.")
    other_way_frequency: float = Field(description="With the motion reversed, in Hz.")
    sent_wavelength: float = Field(description="In m for sound, in nm for light.")
    received_wavelength: float = Field(description="As the receiver measures it.")
    frequency_change: float = Field(description="As a fraction of the frequency sent.")
    wavelength_change: float = Field(description="As a fraction: Δλ/λ.")
    simple_wavelength: float | None = Field(
        description="Light: λ(1 ± v/c), the IB formula, good when v is far below c."
    )
    simple_error: float | None = Field(
        description="Light: how far that is from the exact wavelength, as a fraction of it."
    )


class DopplerSummary(StrictModel):
    case: str
    direction: str
    received_frequency: float
    received_wavelength: float
    wavelength_change: float


class DopplerResponse(KitResponse):
    parameters: DopplerInputs
    result: DopplerResult
    summary: DopplerSummary
