"""Request and response of IB module P25, special relativity (Physics A.5, HL)."""
# ruff: noqa: RUF001, RUF003 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

LIGHT_KM = 0.299792458  # km per µs, exact
HALF_LIFE = 1.5228  # of a muon at rest, in µs: ln 2 × the mean life of 2.19698 µs


class RelativityInputs(KitInputs):
    journey: Literal["ship", "muon"] = Field(
        default="ship",
        description="A ship from Earth to a star, or a muon from the upper atmosphere down.",
    )
    speed: Num = Field(
        default=0.8, ge=0.001, le=0.999999, description="As a share of the speed of light."
    )
    distance: Num = Field(
        default=8.0, ge=1e-3, le=1e6, description="Earth to star, measured on Earth, in ly."
    )
    probe: Num = Field(
        default=0.5,
        ge=-0.999999,
        le=0.999999,
        description="Velocity of a probe that the ship fires forwards, measured on the ship, "
        "as a share of the speed of light.",
    )
    height: Num = Field(
        default=10.0, ge=1e-3, le=1000, description="Where the muon forms, in km above the ground."
    )


class RelativityRequest(RelativityInputs):
    save_experiment: bool = True


class RelativityResult(StrictModel):
    """Distances in ly and times in years for the ship; km and µs for the muon."""

    gamma: float = Field(description="The Lorentz factor.")
    distance_outside: float = Field(description="Proper length of the way.")
    distance_inside: float = Field(description="The way as the traveller measures it.")
    time_outside: float = Field(description="Of the journey, on clocks along the way.")
    time_inside: float = Field(description="Proper time: on the traveller's clock.")
    interval: float = Field(description="(cΔt)² − Δx² between start and arrival, in ly² or km².")
    line_angle: float = Field(description="Of the world line against the ct axis, in degrees.")
    clocks_apart: float = Field(
        description="Two clocks at the ends of the way agree outside. For the traveller the far "
        "one is ahead by this."
    )
    probe_simple: float | None = Field(description="Galilean sum of the velocities, in c.")
    probe_outside: float | None = Field(description="Velocity of the probe from Earth, in c.")
    survive: float | None = Field(description="Share of muons that reach the ground.")
    survive_simple: float | None = Field(description="The share without time dilation.")


class RelativitySummary(StrictModel):
    journey: Literal["ship", "muon"]
    gamma: float
    time_outside: float
    time_inside: float


class RelativityResponse(KitResponse):
    parameters: RelativityInputs
    result: RelativityResult
    summary: RelativitySummary
