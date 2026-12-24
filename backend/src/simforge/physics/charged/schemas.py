"""Request and response of a charged particle moving across a uniform magnetic field.

The mass is entered in atomic mass units (u) and the charge in units of the elementary charge (e),
because SI values such as 1.67e-27 kg cannot be set on a slider. Everything returned is SI.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck


class ChargedRequest(StrictModel):
    """The speed stops at a tenth of the speed of light, where Newton's mass is 0.5% too small."""

    charge: float = Field(
        default=1.0, ge=-20.0, le=20.0, description="Charge q, in units of e; not 0."
    )
    mass: float = Field(
        default=1.007276, ge=5e-4, le=300.0, description="Mass m, in atomic mass units u."
    )
    speed: float = Field(default=1.0e6, ge=1e3, le=2.9979e7, description="Speed v, in m/s.")
    field: float = Field(
        default=0.5,
        ge=-20.0,
        le=20.0,
        description="Magnetic field B, in T; positive points out of the screen, negative into it; "
        "not 0.",
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _curves(self) -> Self:
        if abs(self.charge) < 0.01:
            raise ValueError(
                "charge must be at least 0.01 e in size: a neutral particle feels no magnetic "
                "force and goes straight on"
            )
        if abs(self.field) < 1e-5:
            raise ValueError(
                "field must be at least 1e-5 T in size: with no field the particle goes straight on"
            )
        return self


PRESETS: dict[str, dict[str, Any]] = {
    "proton": {"charge": 1.0, "mass": 1.007276, "speed": 1.0e6, "field": 0.5},
    "electron": {"charge": -1.0, "mass": 5.48580e-4, "speed": 1.0e6, "field": 0.5},
    "alpha_particle": {"charge": 2.0, "mass": 4.001506, "speed": 1.0e6, "field": 0.5},
    "faster_proton": {"charge": 1.0, "mass": 1.007276, "speed": 2.0e6, "field": 0.5},
    "field_into_the_screen": {"charge": 1.0, "mass": 1.007276, "speed": 1.0e6, "field": -0.5},
}
PRESET_NOTES: dict[str, str] = {
    "proton": "A proton in half a tesla: a circle about 4 cm across.",
    "electron": "1836 times lighter and negative: a far tighter circle, the other way round.",
    "alpha_particle": "Twice the charge but four times the mass: twice the proton's radius.",
    "faster_proton": "Twice the speed: twice the radius, and the same time for one circle.",
    "field_into_the_screen": "The field reversed: the proton turns the other way.",
}


class ChargedOut(StrictModel):
    radius: float = Field(description="r = mv/(|q|B), in m.")
    period: float = Field(description="T = 2πm/(|q|B), in s.")
    frequency: float = Field(description="1/T, in Hz.")
    force: float = Field(description="F = |q|vB, in N.")
    acceleration: float = Field(description="v²/r, in m/s².")
    kinetic_energy: float = Field(description="½mv², in J.")
    direction: Literal["clockwise", "anticlockwise"]
    mass_error: float = Field(
        description="The share by which Newton's mass is too small at this speed, γ − 1."
    )


class ChargedCurves(StrictModel):
    """Two circles. The particle starts at the left edge of its circle's centre line, moving up."""

    t: list[float] = Field(description="s")
    x: list[float] = Field(description="Step-by-step solution, in m.")
    y: list[float] = Field(description="Step-by-step solution, in m.")
    vx: list[float] = Field(description="m/s")
    vy: list[float] = Field(description="m/s")
    x_exact: list[float] = Field(description="The circle, in m.")
    y_exact: list[float] = Field(description="The circle, in m.")
    x_fast: list[float] = Field(description="The same particle at twice the speed, in m.")
    y_fast: list[float] = Field(description="The same particle at twice the speed, in m.")


class SpeedCurve(StrictModel):
    speed: list[float] = Field(description="m/s")
    radius: list[float] = Field(description="m")
    period: list[float] = Field(description="s, the same at every speed")


class ChargedResponse(StrictModel):
    model: ModelInfo
    charge: float
    mass: float
    speed: float
    field: float
    units: dict[str, str]
    assumptions: list[Assumption]
    motion: ChargedOut
    curves: ChargedCurves
    speed_curve: SpeedCurve
    checks: list[ValidationCheck]
    metadata: RunMetadata
