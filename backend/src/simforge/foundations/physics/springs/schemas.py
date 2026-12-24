"""Request and response of IB module P12, springs (Physics A.2 Hooke's law, A.3 stored energy)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class SpringsInputs(KitInputs):
    situation: Literal["hang", "launch"] = Field(
        default="hang",
        description="Hang a load on the spring, or let the squeezed spring push a trolley away.",
    )
    spring_constant: Num = Field(
        default=50.0, ge=0.1, le=1e6, description="Spring constant k, in N/m."
    )
    mass: Num = Field(
        default=0.5, ge=1e-3, le=1e4, description="Mass of the load or the trolley, in kg."
    )
    squeeze: Num = Field(
        default=10.0,
        ge=0,
        le=1e3,
        description="Launch only: how far the spring is squeezed first, in cm.",
    )
    gravity: Num = Field(
        default=9.81, ge=0.1, le=300, description="Hang only: gravitational field strength, N/kg."
    )


class SpringsRequest(SpringsInputs):
    save_experiment: bool = True


class SpringsResult(StrictModel):
    extension: float = Field(description="Stretch of the hung spring, or the squeeze, in m.")
    force: float = Field(description="Size of the spring's force at that extension, in N.")
    stored_energy: float = Field(description="½kx², in J.")
    weight: float | None = Field(description="Hang only: mg, in N.")
    lost_height_energy: float | None = Field(
        description="Hang only: mgx, the gravitational energy lost on the way down, in J."
    )
    launch_speed: float | None = Field(description="Launch only: when the spring lets go, m/s.")
    launch_time: float | None = Field(
        description="Launch only: from letting go of the trolley until it leaves the spring, in s."
    )
    strips_energy: float = Field(
        description="The work done, added up in 1000 thin strips under the force line, in J."
    )


class SpringsSummary(StrictModel):
    situation: str
    extension: float
    force: float
    stored_energy: float
    launch_speed: float | None


class SpringsResponse(KitResponse):
    parameters: SpringsInputs
    result: SpringsResult
    summary: SpringsSummary
