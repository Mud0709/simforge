"""Request and response of IB module E11, common pool resources (Economics 2.8)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class CommonsInputs(KitInputs):
    policy: Literal["none", "limit", "tax"] = Field(
        default="none",
        description="Anyone may fish, a fixed number of licences, or a tax on every boat.",
    )
    licences: int = Field(default=12, ge=0, le=10_000, description="Boats allowed to fish.")
    tax: Num = Field(default=6000.0, ge=0, le=1e9, description="Tax a boat pays each year, in $.")
    price: Num = Field(default=2000.0, ge=1, le=1e6, description="Price of a tonne of fish, in $.")
    boat_cost: Num = Field(
        default=8000.0,
        ge=1,
        le=1e9,
        description="What a boat costs each year, in $, with the income its owner could earn "
        "elsewhere.",
    )
    fish_at_first: Num = Field(
        default=1000.0, ge=1, le=1e6, description="Fish when nobody fishes, in tonnes."
    )
    growth: Num = Field(
        default=40.0,
        ge=1,
        le=200,
        description="How fast a small stock of fish grows, in % a year.",
    )
    catch_share: Num = Field(
        default=1.0,
        ge=0.01,
        le=10,
        description="Share of the fish one boat catches in a year, in %.",
    )


class CommonsRequest(CommonsInputs):
    save_experiment: bool = True


class Outcome(StrictModel):
    """Where the number of boats and of fish settles."""

    boats: float
    fish: float = Field(description="In tonnes.")
    catch: float = Field(description="In tonnes a year.")
    surplus: float = Field(
        description="Revenue less the cost of all the boats, in $ a year. A tax is part of it: "
        "it goes to everyone."
    )


class CommonsResult(StrictModel):
    free: Outcome = Field(description="Anyone may fish.")
    best: Outcome = Field(description="The number of boats with the largest surplus.")
    settled: Outcome = Field(description="With the chosen policy.")
    best_tax: float = Field(description="The tax that leads to the best number, in $ a year.")
    policy_bites: bool = Field(description="The policy changes the number of boats.")


class CommonsSummary(StrictModel):
    policy: str
    boats: float
    fish: float
    surplus: float
    best_boats: float


class CommonsResponse(KitResponse):
    parameters: CommonsInputs
    result: CommonsResult
    summary: CommonsSummary
