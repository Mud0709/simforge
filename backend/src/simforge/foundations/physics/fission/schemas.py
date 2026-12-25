"""Request and response of IB module P22, a chain reaction in a reactor (Physics E.4)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num
from simforge.foundations.quant.distributions.schemas import MAX_SEED

Reaction = Literal["barium_krypton", "xenon_strontium"]
GENERATIONS = 12


class FissionInputs(KitInputs):
    rods: Num = Field(
        default=25.0,
        ge=0,
        le=100,
        description="Share of the neutrons in the core that the control rods absorb, in %.",
    )
    moderator: Literal["water", "none"] = Field(
        default="water", description="What slows the neutrons down."
    )
    released: Num = Field(
        default=2.5, ge=2, le=3, description="Neutrons that one fission sets free, on average."
    )
    escaped: Num = Field(
        default=20.0, ge=0, le=100, description="Share of the neutrons that leave the core, in %."
    )
    captured: Num = Field(
        default=20.0,
        ge=0,
        le=100,
        description="Share of the rest that nuclei absorb without splitting, in %.",
    )
    reaction: Reaction = Field(
        default="barium_krypton", description="The two nuclei that uranium-235 splits into."
    )
    power: Num = Field(
        default=3000.0, ge=0.001, le=10000, description="Heat that the reactor gives, in MW."
    )
    seed: int = Field(
        default=1, ge=0, le=MAX_SEED, description="Picks the luck: the same seed repeats it."
    )


class FissionRequest(FissionInputs):
    save_experiment: bool = True


class Generation(StrictModel):
    fissions: int
    neutrons: int = Field(description="Set free by them.")
    escaped: int
    absorbed: int = Field(description="By the control rods.")
    captured: int = Field(description="By nuclei that didn't split.")


class FissionResult(StrictModel):
    multiplication: float = Field(
        description="Neutrons of one fission that cause another, on average."
    )
    behaviour: Literal["dies out", "steady", "grows"]
    after: float = Field(description="Fissions expected in the last generation, from 100.")
    steady_rods: float | None = Field(
        description="Rod share that keeps the reaction steady, in %; null if none does."
    )
    captured_used: float = Field(description="Share captured without a split, as used, in %.")
    generations: list[Generation]
    mass_lost: float = Field(description="In one fission, in u.")
    energy: float = Field(description="Of one fission, in MeV.")
    energy_joules: float = Field(description="The same in 10⁻¹¹ J.")
    fissions_per_second: float = Field(description="For the chosen power, in 10¹⁹ a second.")
    fuel_per_day: float = Field(description="Uranium-235 split in a day at that power, in kg.")
    energy_per_kilogram: float = Field(description="Of uranium-235, in 10¹³ J.")


class FissionSummary(StrictModel):
    multiplication: float
    behaviour: Literal["dies out", "steady", "grows"]
    energy: float
    fuel_per_day: float


class FissionResponse(KitResponse):
    parameters: FissionInputs
    result: FissionResult
    summary: FissionSummary
