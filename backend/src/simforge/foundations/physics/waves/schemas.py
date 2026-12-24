"""Request and response of IB module P6, a travelling wave (Physics C.2)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

MOST_WAVES = 20  # how many wavelengths away the watched point may be: more can't be drawn


class WavesInputs(KitInputs):
    kind: Literal["transverse", "longitudinal"] = Field(
        default="transverse",
        description="Whether the medium swings across the wave's direction or along it.",
    )
    amplitude: Num = Field(default=5.0, ge=0.01, le=100, description="Amplitude A, in cm.")
    frequency: Num = Field(default=2.0, ge=0.01, le=1e5, description="Frequency f, in Hz.")
    wave_speed: Num = Field(default=1.0, ge=0.01, le=1e5, description="Wave speed v, in m/s.")
    place: Num = Field(
        default=0.75,
        ge=0,
        le=1e6,
        description="How far from the source the watched point is, in m.",
    )

    @model_validator(mode="after")
    def _the_point_can_be_drawn(self) -> Self:
        if self.place * self.frequency > MOST_WAVES * self.wave_speed:
            wavelength = self.wave_speed / self.frequency
            raise ValueError(
                f"the point is more than {MOST_WAVES} wavelengths from the source; keep it within "
                f"{MOST_WAVES * wavelength:.4g} m, or make the waves longer"
            )
        return self


class WavesRequest(WavesInputs):
    save_experiment: bool = True


class WavesResult(StrictModel):
    wavelength: float = Field(description="λ = v/f, in m.")
    period: float = Field(description="T = 1/f, in s.")
    delay: float = Field(description="How long the wave takes to reach the point, in s.")
    waves_between: float = Field(description="Wavelengths between the source and the point.")
    phase_difference: float = Field(
        description="Between the source and the point, in degrees, from 0 (in step) to 180."
    )
    top_speed: float = Field(description="Fastest the medium moves, 2πfA, in m/s.")


class WavesSummary(StrictModel):
    kind: str
    wavelength: float
    period: float
    phase_difference: float
    top_speed: float


class WavesResponse(KitResponse):
    parameters: WavesInputs
    result: WavesResult
    summary: WavesSummary
