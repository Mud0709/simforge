"""Request and response of IB module P6, standing waves on strings and in pipes (Physics C.4)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Medium = Literal["string", "open_pipe", "closed_pipe"]


class StandingWavesInputs(KitInputs):
    medium: Medium = Field(
        default="string",
        description="A string fixed at both ends, a pipe open at both ends, or a pipe closed at "
        "one end.",
    )
    length: Num = Field(default=0.65, ge=1e-3, le=1e3, description="Length L, in m.")
    wave_speed: Num = Field(
        default=286.0,
        ge=1e-2,
        le=1e5,
        description="Speed of the waves, in m/s: about 340 for sound in air.",
    )
    harmonic: int = Field(
        default=2, ge=1, le=15, strict=True, description="Which harmonic to draw."
    )

    @model_validator(mode="after")
    def _harmonic_exists(self) -> Self:
        if self.medium == "closed_pipe" and self.harmonic % 2 == 0:
            raise ValueError(
                f"a pipe closed at one end has no harmonic {self.harmonic}: only odd ones fit, "
                "such as 1, 3 and 5"
            )
        return self


class StandingWavesRequest(StandingWavesInputs):
    save_experiment: bool = True


class Harmonic(StrictModel):
    harmonic: int
    frequency: float
    wavelength: float


class StandingWavesResult(StrictModel):
    wavelength: float = Field(description="Of the harmonic drawn, in m.")
    frequency: float = Field(description="Of the harmonic drawn, in Hz.")
    period: float = Field(description="In s.")
    first_harmonic: float = Field(description="The lowest frequency that fits, in Hz.")
    nodes: list[float] = Field(description="Where nothing moves, in m from the left end.")
    antinodes: list[float] = Field(description="Where the movement is largest, in m.")
    series: list[Harmonic] = Field(description="The first six harmonics that fit.")


class StandingWavesSummary(StrictModel):
    medium: str
    harmonic: int
    frequency: float
    wavelength: float
    first_harmonic: float


class StandingWavesResponse(KitResponse):
    parameters: StandingWavesInputs
    result: StandingWavesResult
    summary: StandingWavesSummary
