"""Request and response of IB module P4, work, energy and power (Physics A.3)."""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Situation = Literal["track", "motor"]
Shape = Literal["straight", "steep_start", "dip_and_hill"]


class EnergyInputs(KitInputs):
    situation: Situation = Field(default="track", description="A ride down a track, or a motor.")
    mass: Num = Field(default=2.0, ge=1e-3, le=1e6, description="Mass moved, in kg.")
    height: Num = Field(
        default=5.0, ge=1e-3, le=1e4, description="Height it comes down, or is lifted, in m."
    )
    gravity: Num = Field(
        default=9.81, ge=0.01, le=1000.0, description="Gravitational field strength, in N/kg."
    )
    shape: Shape = Field(default="dip_and_hill", description="Track: its shape.")
    length: Num = Field(
        default=12.0, ge=1e-3, le=1e5, description="Track: its length along the ground, in m."
    )
    start_speed: Num = Field(
        default=0.0, ge=0.0, le=1e4, description="Track: speed at the start, in m/s."
    )
    resistance: Num = Field(
        default=3.0, ge=0.0, le=1e8, description="Track: friction and drag together, in N."
    )
    time: Num = Field(default=4.0, ge=1e-3, le=1e6, description="Motor: time taken, in s.")
    input_power: Num = Field(
        default=50.0, ge=1e-6, le=1e12, description="Motor: electrical power it takes in, in W."
    )

    @model_validator(mode="after")
    def _within_reach(self) -> Self:
        if self.situation == "track" and self.height > 100 * self.length:
            raise ValueError(
                "this track is too steep to follow accurately: make it longer or lower "
                "(at most 100 m of height for each metre of length)"
            )
        need = self.mass * self.gravity * self.height / self.time
        if self.situation == "motor" and self.input_power < need * (1 - 1e-12):
            raise ValueError(
                f"lifting this takes {need:.6g} W even with no losses; use more input power, "
                "more time or a smaller load"
            )
        return self


class EnergyRequest(EnergyInputs):
    save_experiment: bool = True


class TrackResult(StrictModel):
    outcome: Literal["reaches_end", "stops", "never_starts"]
    start_energy: float = Field(description="Kinetic + potential energy at the start, in J.")
    end_distance: float = Field(description="Along the ground, where the ride ends, in m.")
    end_height: float
    end_speed: float
    kinetic: float = Field(description="At the end of the ride, in J.")
    potential: float
    thermal: float = Field(description="Work done against the resistive force, in J.")
    path_length: float = Field(description="Distance travelled along the track, in m.")
    speed_without_resistance: float = Field(description="At the bottom, √(v₀² + 2gH).")
    rolls_back: bool = Field(description="True if it stops where the slope beats the resistance.")
    times: list[float] = Field(description="Time at each point of the ride, in s (numerical).")
    distances: list[float]
    heights: list[float]


class MotorResult(StrictModel):
    useful_energy: float
    input_energy: float
    wasted_energy: float
    useful_power: float
    efficiency: float
    speed: float = Field(description="Steady lifting speed, in m/s.")
    force: float = Field(description="Force needed at a steady speed: the weight, in N.")


class EnergyResult(StrictModel):
    track: TrackResult | None
    motor: MotorResult | None


class EnergySummary(StrictModel):
    situation: str
    outcome: str
    start_energy: float
    useful_energy: float = Field(description="Kinetic energy at the end, or energy lifted.")
    wasted_energy: float = Field(description="Energy turned into heat and sound.")
    end_speed: float
    efficiency: float | None


class EnergyResponse(KitResponse):
    parameters: EnergyInputs
    result: EnergyResult
    summary: EnergySummary
