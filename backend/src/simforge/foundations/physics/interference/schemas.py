"""Request and response of IB module P6, two-source interference (Physics C.3).

The light case uses nm, mm and m and the sound case m, as a student would measure them; the
result is in metres throughout.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num
from simforge.foundations.physics.interference import core

MOST_WAVES = 20  # the furthest fringe that can still be drawn clearly


class InterferenceInputs(KitInputs):
    waves: Literal["light", "sound"] = Field(
        default="light", description="Light through two slits, or sound from two speakers."
    )
    wavelength: Num = Field(
        default=633.0, ge=380, le=750, description="Light: wavelength λ, in nm."
    )
    slit_gap: Num = Field(
        default=0.25, ge=0.02, le=5, description="Light: distance d between the slits, in mm."
    )
    screen: Num = Field(
        default=2.0, ge=0.1, le=20, description="Light: distance D to the screen, in m."
    )
    screen_place: Num = Field(
        default=5.0,
        ge=-1000,
        le=1000,
        description="Light: where on the screen to look, in mm from the middle.",
    )
    slit_width: Num = Field(
        default=0.0,
        ge=0,
        le=1,
        description="Light: width b of each slit, in mm; 0 for slits too narrow to matter.",
    )
    frequency: Num = Field(default=850.0, ge=20, le=2e4, description="Sound: frequency f, in Hz.")
    sound_speed: Num = Field(
        default=340.0, ge=100, le=6000, description="Sound: speed of the waves, in m/s."
    )
    speaker_gap: Num = Field(
        default=1.5, ge=0.05, le=50, description="Sound: distance between the speakers, in m."
    )
    line_distance: Num = Field(
        default=4.0,
        ge=0.1,
        le=500,
        description="Sound: distance from the speakers to the line the listener walks along, in m.",
    )
    listener: Num = Field(
        default=0.55,
        ge=-1000,
        le=1000,
        description="Sound: where the listener stands, in m from the middle.",
    )

    def setting(self) -> core.Setting:
        """The case in use, in metres."""
        if self.waves == "light":
            return core.Setting(
                wavelength=self.wavelength * 1e-9,
                gap=self.slit_gap * 1e-3,
                distance=self.screen,
                place=self.screen_place * 1e-3,
                width=self.slit_width * 1e-3,
            )
        return core.Setting(
            wavelength=self.sound_speed / self.frequency,
            gap=self.speaker_gap,
            distance=self.line_distance,
            place=self.listener,
            width=0.0,
        )

    @model_validator(mode="after")
    def _the_place_can_be_drawn(self) -> Self:
        if self.waves == "light" and self.slit_width >= self.slit_gap:
            raise ValueError(
                f"slits {self.slit_width:g} mm wide would run into each other when they are only "
                f"{self.slit_gap:g} mm apart; make them narrower or move them apart"
            )
        s = self.setting()
        if abs(s.place) > 10 * s.distance:
            raise ValueError(
                "that place is too far to the side; keep it within 10 times the distance from the "
                "sources"
            )
        if abs(core.path_difference(s, s.place)) > MOST_WAVES * s.wavelength:
            raise ValueError(
                f"that place is more than {MOST_WAVES} fringes from the middle; look closer to the "
                "middle, or make the fringes wider"
            )
        return self


class InterferenceRequest(InterferenceInputs):
    save_experiment: bool = True


class Fringe(StrictModel):
    kind: Literal["strong", "weak"] = Field(
        description="Strong: the waves arrive in step. Weak: they cancel."
    )
    waves_difference: float = Field(description="Path difference in wavelengths: n or n + ½.")
    place: float = Field(description="Exact distance from the middle, in m.")
    formula_place: float = Field(description="From s = λD/d, in m.")
    intensity: float


class InterferenceResult(StrictModel):
    wavelength: float = Field(description="In m.")
    path_difference: float = Field(
        description="How much further one wave travels to the chosen place, in m."
    )
    waves_difference: float = Field(description="The same in wavelengths.")
    phase_difference: float = Field(
        description="Between the two waves there, in degrees, from 0 (in step) to 180 (opposite)."
    )
    meeting: Literal["in_step", "between", "opposite"] = Field(
        description="In step or opposite: within 1/20 of a wavelength of it."
    )
    intensity: float = Field(description="As a fraction of the middle's, where it is largest.")
    spacing: float = Field(description="Fringe spacing s = λD/d, in m: a small-angle formula.")
    strong_places: int = Field(
        description="How many strong places there are on each side of the middle."
    )
    fringes: list[Fringe] = Field(description="The nearest strong and weak places on one side.")


class InterferenceSummary(StrictModel):
    waves: str
    path_difference: float
    waves_difference: float
    meeting: str
    intensity: float
    spacing: float


class InterferenceResponse(KitResponse):
    parameters: InterferenceInputs
    result: InterferenceResult
    summary: InterferenceSummary
