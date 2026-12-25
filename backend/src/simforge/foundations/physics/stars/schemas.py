"""Request and response of IB module P23, fusion and stars (Physics E.5)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Region = Literal["main_sequence", "giant", "supergiant", "white_dwarf", "none"]


class StarsInputs(KitInputs):
    temperature: Num = Field(
        default=5772.0, ge=2000, le=50000, description="Temperature of the star's surface, in K."
    )
    luminosity: Num = Field(
        default=1.0, ge=1e-5, le=2e6, description="Power of all its light; 1 is the Sun's."
    )
    parallax: Num = Field(
        default=0.1,
        ge=0.0001,
        le=1,
        description="Half of its yearly shift against far stars, in arcseconds.",
    )


class StarsRequest(StarsInputs):
    save_experiment: bool = True


class StarsResult(StrictModel):
    radius: float = Field(description="In radii of the Sun.")
    radius_km: float
    region: Region = Field(description="Its place on the Hertzsprung-Russell diagram.")
    in_strip: bool = Field(description="In the instability strip, where stars pulsate.")
    distance: float = Field(description="In parsecs.")
    distance_ly: float = Field(description="In light years.")
    distance_au: float
    brightness: float = Field(description="Of its light on Earth, in W/m².")
    peak_wavelength: float = Field(description="Where it shines most, in nm.")
    power: float = Field(description="In W.")
    mass_lost: float = Field(description="Turned into light each second, in 10⁹ kg.")
    hydrogen_fused: float | None = Field(
        description="Each second, in 10⁹ kg; null for stars that don't live on hydrogen."
    )
    mass: float | None = Field(
        description="Estimated for a main sequence star, in masses of the Sun."
    )
    lifetime: float | None = Field(description="Estimated time on the main sequence, in 10⁹ years.")
    fate: Literal["white dwarf", "neutron star or black hole"] | None


class StarsSummary(StrictModel):
    radius: float
    region: Region
    distance: float


class StarsResponse(KitResponse):
    parameters: StarsInputs
    result: StarsResult
    summary: StarsSummary
