"""Request and response of IB module P27, induction (Physics D.4, HL)."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Setup = Literal["rod", "coil", "change"]


class InductionInputs(KitInputs):
    setup: Setup = Field(
        default="rod",
        description="A rod that slides on rails, a coil that turns, or a coil in a changing field.",
    )
    field: Num = Field(
        default=0.5, ge=0, le=100, description="Magnetic flux density, in T. At the start."
    )
    resistance: Num = Field(default=2.0, ge=1e-3, le=1e6, description="Of the circuit, in Ω.")
    length: Num = Field(default=0.4, ge=1e-3, le=100, description="Of the rod, in m.")
    speed: Num = Field(
        default=3.0, ge=-1000, le=1000, description="Of the rod, to the right, in m/s."
    )
    turns: int = Field(default=50, ge=1, le=100_000, strict=True, description="Of the coil.")
    area: Num = Field(default=100.0, ge=1e-2, le=1e6, description="Of the coil, in cm².")
    frequency: Num = Field(
        default=1.0, ge=1e-3, le=1e4, description="Turns of the coil each second, in Hz."
    )
    end_field: Num = Field(default=0.0, ge=-100, le=100, description="At the end, in T.")
    change_time: Num = Field(
        default=0.2, ge=1e-4, le=1000, description="How long the field takes to change, in s."
    )


class InductionRequest(InductionInputs):
    save_experiment: bool = True


class InductionResult(StrictModel):
    flux: float = Field(description="Largest flux through the circuit or one turn, in Wb.")
    linkage: float = Field(description="Flux × turns, in Wb.")
    emf: float = Field(
        description="In V: of the rod, the peak of the turning coil, or while the field changes. "
        "Above 0 it drives a current clockwise round the rod's circuit, or one whose own field "
        "points along a positive applied one."
    )
    current: float = Field(description="emf ÷ resistance, in A; the peak for a turning coil.")
    power: float = Field(description="In W; the average for a turning coil.")
    force: float | None = Field(
        description="Magnetic force on the rod, to the right, in N. It is against the motion."
    )
    duration: float = Field(description="That is shown, in s.")
    energy: float = Field(description="Turned into heat in that time, in J.")


class InductionSummary(StrictModel):
    setup: Setup
    emf: float
    current: float


class InductionResponse(KitResponse):
    parameters: InductionInputs
    result: InductionResult
    summary: InductionSummary
