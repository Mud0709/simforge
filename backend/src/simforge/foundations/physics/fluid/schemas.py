"""Request and response of IB module P13, a ball falling or rising in a fluid (Physics A.2)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class FluidInputs(KitInputs):
    radius: Num = Field(default=1.0, ge=1e-4, le=1000, description="Radius of the ball, in mm.")
    ball_density: Num = Field(
        default=7800.0, ge=0.01, le=3e4, description="Density of the ball, in kg/m³."
    )
    fluid_density: Num = Field(
        default=1260.0, ge=0.01, le=3e4, description="Density of the fluid, in kg/m³."
    )
    viscosity: Num = Field(
        default=1.4, ge=1e-6, le=1e6, description="Viscosity η of the fluid, in Pa s."
    )
    gravity: Num = Field(
        default=9.81, ge=0.1, le=300, description="Gravitational field strength, in N/kg."
    )


class FluidRequest(FluidInputs):
    save_experiment: bool = True


class FluidResult(StrictModel):
    weight: float = Field(description="In N.")
    buoyancy: float = Field(description="ρVg, the weight of the fluid pushed aside, in N.")
    net_force: float = Field(description="Weight minus buoyancy, before it moves, in N.")
    direction: Literal["sinks", "rises", "floats"] = Field(
        description="Floats: the two densities are equal, so it stays where it is put."
    )
    terminal_speed: float = Field(description="Where drag balances the rest, in m/s.")
    drag: float = Field(description="6πηrv at the terminal speed, in N.")
    time_constant: float = Field(description="Time to reach 63% of the terminal speed, in s.")
    settling_time: float = Field(description="Time to reach 99% of it, in s.")
    reynolds: float = Field(
        description="2rρv/η at the terminal speed: Stokes' law needs it well below 1."
    )
    stokes_fits: bool = Field(description="Whether the Reynolds number is below 1.")


class FluidSummary(StrictModel):
    direction: str
    buoyancy: float
    terminal_speed: float
    settling_time: float
    stokes_fits: bool


class FluidResponse(KitResponse):
    parameters: FluidInputs
    result: FluidResult
    summary: FluidSummary
