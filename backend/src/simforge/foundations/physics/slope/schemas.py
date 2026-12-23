"""Request and response of IB module P2, a block on a slope (Physics A.2).

Directions: up the slope is positive. The push acts at ``push_angle`` above the up-slope direction.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num
from simforge.foundations.physics.slope import core

State = Literal["rests", "slides_down", "slides_up"]


class SlopeInputs(KitInputs):
    mass: Num = Field(default=5.0, ge=1e-3, le=1e6, description="Mass of the block, in kg.")
    slope_angle: Num = Field(
        default=30.0, ge=0.0, le=85.0, description="Angle of the slope to the horizontal, in °."
    )
    static_friction: Num = Field(
        default=0.4, ge=0.0, le=10.0, description="Coefficient of static friction (at rest)."
    )
    dynamic_friction: Num = Field(
        default=0.3, ge=0.0, le=10.0, description="Coefficient of dynamic friction (sliding)."
    )
    push: Num = Field(default=0.0, ge=0.0, le=1e8, description="Size of the push, in N.")
    push_angle: Num = Field(
        default=0.0,
        ge=0.0,
        le=85.0,
        description="Angle of the push above the up-slope direction, in °.",
    )
    gravity: Num = Field(
        default=9.81, ge=0.01, le=1000.0, description="Gravitational field strength, in N/kg."
    )

    @model_validator(mode="after")
    def _possible(self) -> Self:
        if self.dynamic_friction > self.static_friction:
            raise ValueError(
                "dynamic friction can't be larger than static friction: a moving block is "
                "never harder to drag than to start"
            )
        f = core.forces(self)
        if f.normal <= 1e-9 * f.weight:
            limit = f.into_slope / core.sin_deg(self.push_angle)
            raise ValueError(
                f"this push lifts the block off the slope; use less than {limit:.6g} N, or a "
                "smaller angle"
            )
        return self


class SlopeRequest(SlopeInputs):
    save_experiment: bool = True


class SlopeResult(StrictModel):
    state: State
    weight: float = Field(description="mg, in N.")
    weight_down_slope: float = Field(description="Part of the weight along the slope, mg sin θ.")
    weight_into_slope: float = Field(description="Part of the weight into the slope, mg cos θ.")
    push_along_slope: float
    normal_force: float
    friction: float = Field(description="Friction on the block, up the slope positive, in N.")
    friction_limit: float = Field(description="The most static friction can give, μs·N.")
    net_force: float = Field(description="Up the slope positive, in N.")
    acceleration: float = Field(description="Up the slope positive, in m/s².")
    slipping_angle: float = Field(description="Steepest slope it rests on with no push, in °.")
    push_to_hold: float | None = Field(
        description="Smallest push that stops it sliding down; null if no push at this angle can."
    )
    push_to_move_up: float | None = Field(
        description="Push above which it starts up the slope; null if it would lift off first."
    )


class SlopeSummary(StrictModel):
    state: str
    normal_force: float
    friction: float
    friction_limit: float
    net_force: float
    acceleration: float
    slipping_angle: float
    push_to_move_up: float | None


class SlopeResponse(KitResponse):
    parameters: SlopeInputs
    result: SlopeResult
    summary: SlopeSummary
