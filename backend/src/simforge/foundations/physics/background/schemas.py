"""Request and response of IB module P15: background count, and one decay after another (E.3)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class BackgroundInputs(KitInputs):
    kind: Literal["background", "chain"] = Field(
        default="background",
        description="A detector that also counts background radiation, or a nucleus whose "
        "daughter decays too.",
    )
    time: Num = Field(default=10.0, ge=0, le=1e5, description="The moment to look at, in minutes.")
    half_life: Num = Field(
        default=5.0, ge=1e-3, le=1e5, description="Half-life of the source, in minutes."
    )
    source_rate: Num = Field(
        default=400.0,
        ge=1,
        le=1e9,
        description="Background: counts a minute from the source alone, at the start.",
    )
    background_rate: Num = Field(
        default=40.0, ge=0, le=1e9, description="Background: counts a minute with no source."
    )
    nuclei: Num = Field(
        default=1000.0, ge=1, le=1e30, description="Chain: parent nuclei at the start."
    )
    daughter_half_life: Num = Field(
        default=10.0, ge=1e-3, le=1e5, description="Chain: half-life of the daughter, in minutes."
    )


class BackgroundRequest(BackgroundInputs):
    save_experiment: bool = True


class Counting(StrictModel):
    measured_start: float = Field(description="Source and background together at the start.")
    measured: float = Field(description="The same at the chosen time.")
    source: float = Field(description="Measured less the background, at the chosen time.")
    naive_half_life: float | None = Field(
        description="When the measured rate has halved, in minutes: the half-life someone would "
        "read who forgot the background. Null when it never halves."
    )


class Chain(StrictModel):
    parent: float = Field(description="Mean number of parent nuclei at the chosen time.")
    daughter: float
    stable: float = Field(description="Nuclei that have decayed twice.")
    parent_activity: float = Field(description="Decays a minute.")
    daughter_activity: float = Field(description="Decays a minute.")
    peak_time: float = Field(description="When there are most daughters, in minutes.")
    peak: float = Field(description="How many there are then.")


class BackgroundResult(StrictModel):
    counting: Counting | None
    chain: Chain | None


class BackgroundSummary(StrictModel):
    kind: str
    measured: float | None
    source: float | None
    daughter_peak_time: float | None
    daughter_peak: float | None


class BackgroundResponse(KitResponse):
    parameters: BackgroundInputs
    result: BackgroundResult
    summary: BackgroundSummary
