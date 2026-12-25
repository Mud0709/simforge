"""Request and response of IB module P20, energy levels of hydrogen (Physics E.1)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse

MAX_LEVEL = 10


class LevelsInputs(KitInputs):
    start_level: int = Field(
        default=3, ge=1, le=MAX_LEVEL, description="Level n that the electron jumps from."
    )
    end_level: int = Field(
        default=2, ge=1, le=MAX_LEVEL, description="Level n that the electron jumps to."
    )

    @model_validator(mode="after")
    def _a_jump(self) -> Self:
        if self.start_level == self.end_level:
            raise ValueError(
                "the electron starts and ends in the same level, so it doesn't jump; choose two "
                "different levels"
            )
        return self


class LevelsRequest(LevelsInputs):
    save_experiment: bool = True


class LevelsResult(StrictModel):
    kind: Literal["emission", "absorption"]
    start_energy: float = Field(description="Energy of the first level, in eV; below 0: bound.")
    end_energy: float
    photon_energy: float = Field(description="Of the photon given off or taken in, in eV.")
    photon_joules: float = Field(description="The same in units of 10⁻¹⁹ J.")
    wavelength: float = Field(description="In a vacuum, in nm.")
    frequency: float = Field(description="In 10¹⁴ Hz.")
    region: Literal["ultraviolet", "visible", "infrared"]
    start_radius: float = Field(description="Radius of the first orbit in Bohr's model, in pm.")
    end_radius: float
    start_speed: float = Field(description="Speed on it in Bohr's model, in 10⁶ m/s.")
    end_speed: float
    to_escape: float = Field(description="Energy that would free the electron at first, in eV.")


class LevelsSummary(StrictModel):
    kind: Literal["emission", "absorption"]
    photon_energy: float
    wavelength: float
    region: Literal["ultraviolet", "visible", "infrared"]


class LevelsResponse(KitResponse):
    parameters: LevelsInputs
    result: LevelsResult
    summary: LevelsSummary
