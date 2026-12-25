"""Request and response of IB module P24, rotation (Physics A.4, HL)."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

GRAVITY = 9.81  # m/s²
Shape = Literal["solid_ball", "hollow_ball", "cylinder", "hoop"]


class RotationInputs(KitInputs):
    motion: Literal["slope", "axle"] = Field(
        default="slope",
        description="A body on a slope, or one on a vertical axle that a force turns.",
    )
    shape: Shape = Field(default="solid_ball", description="Where its mass sits.")
    mass: Num = Field(default=5.0, ge=1e-3, le=1e5, description="In kg.")
    radius: Num = Field(default=0.4, ge=1e-3, le=100, description="In m.")
    angle: Num = Field(default=20.0, ge=0.1, le=89, description="Of the slope, in degrees.")
    length: Num = Field(default=4.0, ge=0.01, le=1e4, description="Of the slope, in m.")
    friction: Num = Field(
        default=0.6, ge=0, le=5, description="Coefficient of friction, static and dynamic alike."
    )
    force: Num = Field(default=2.0, ge=0, le=1e6, description="On the rim, in N.")
    force_angle: Num = Field(
        default=90.0,
        ge=0,
        le=180,
        description="Between the force and the line from the axle, in degrees.",
    )
    push_time: Num = Field(default=2.0, ge=0.01, le=1000, description="In s.")
    added_mass: Num = Field(
        default=1.0,
        ge=0,
        le=1e5,
        description="Clay that lands on the rim after the push, in kg. 0 for none.",
    )


class RotationRequest(RotationInputs):
    save_experiment: bool = True


class SlopeMotion(StrictModel):
    rolls: bool = Field(description="Without slipping.")
    needed_friction: float = Field(description="Smallest coefficient that prevents slipping.")
    friction_force: float = Field(description="In N, up the slope.")
    torque: float = Field(description="Of the friction about the centre, in N m.")
    acceleration: float = Field(description="Down the slope, in m/s².")
    angular_acceleration: float = Field(description="In rad/s².")
    time: float = Field(description="To the bottom, in s.")
    speed: float = Field(description="At the bottom, in m/s.")
    angular_speed: float = Field(description="At the bottom, in rad/s.")
    angular_momentum: float = Field(description="About its own centre, in kg m²/s.")
    potential: float = Field(description="Energy that gravity gave, in J.")
    translational: float = Field(description="½mv² at the bottom, in J.")
    rotational: float = Field(description="½Iω² at the bottom, in J.")
    heat: float = Field(description="From slipping, in J.")
    slide_speed: float = Field(description="Of a block without friction at the bottom, in m/s.")


class AxleMotion(StrictModel):
    torque: float = Field(description="Fr sin θ, in N m.")
    angular_acceleration: float = Field(description="In rad/s².")
    angular_speed: float = Field(description="When the push ends, in rad/s.")
    turned: float = Field(description="Angle turned during the push, in rad.")
    impulse: float = Field(description="Torque × time, in N m s.")
    angular_momentum: float = Field(description="Iω when the push ends, in kg m²/s.")
    energy: float = Field(description="½Iω² when the push ends, in J.")
    inertia_after: float = Field(description="With the clay, in kg m².")
    angular_speed_after: float = Field(description="With the clay, in rad/s.")
    energy_after: float = Field(description="With the clay, in J.")


class RotationResult(StrictModel):
    inertia_factor: float = Field(description="I ÷ (mr²).")
    inertia: float = Field(description="Moment of inertia, in kg m².")
    slope: SlopeMotion | None
    axle: AxleMotion | None


class RotationSummary(StrictModel):
    motion: Literal["slope", "axle"]
    rolls: bool | None
    speed: float | None
    angular_speed: float


class RotationResponse(KitResponse):
    parameters: RotationInputs
    result: RotationResult
    summary: RotationSummary
