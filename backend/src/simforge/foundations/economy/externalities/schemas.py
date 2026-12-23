"""Request and response of IB module E4, externalities (Econ 2.8). Money is in dollars."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.economy import lines
from simforge.foundations.economy.market import core
from simforge.foundations.kit import KitResponse, Num

Externality = Literal[
    "negative_production", "negative_consumption", "positive_production", "positive_consumption"
]
Policy = Literal["none", "tax", "subsidy", "permits"]


class ExternalitiesInputs(lines.LinearMarket):
    externality: Externality = Field(
        default="negative_production",
        description="Who causes the side effect, and whether it harms or helps other people.",
    )
    external_amount: Num = Field(
        default=3.0,
        gt=0.0,
        le=1e6,
        description="The harm or benefit each unit brings to other people, in $.",
    )
    policy: Policy = Field(default="none", description="What the government does.")
    policy_rate: Num = Field(
        default=3.0, ge=0.0, le=1e6, description="The tax or subsidy on each unit, in $."
    )
    permit_quantity: Num = Field(
        default=450.0,
        gt=0.0,
        le=lines.MAX_QUANTITY,
        description="How many units the permits (or a legal limit) allow.",
    )

    @property
    def sign(self) -> int:
        return -1 if self.externality.startswith("negative") else 1

    @model_validator(mode="after")
    def _quantities_make_sense(self) -> Self:
        a, b, c, d = self.curves
        k = lines.wedge_effect(b, d)
        _, q = core.equilibrium(a, b, c, d)
        best = q + self.sign * self.external_amount * k
        if best <= 0:
            raise ValueError(
                f"with ${self.external_amount:.6g} of harm per unit the best quantity would be 0 "
                f"or less; use less than ${q / k:.6g}"
            )
        if best > a:
            raise ValueError(
                f"with ${self.external_amount:.6g} of benefit per unit the best quantity is more "
                f"than anyone would take for free ({a:.6g} units); use at most ${(a - q) / k:.6g}"
            )
        if self.policy == "tax" and q - self.policy_rate * k <= 0:
            raise ValueError(
                f"a tax of ${self.policy_rate:.6g} ends all trade; use less than ${q / k:.6g}"
            )
        if self.policy == "subsidy" and q + self.policy_rate * k > a:
            raise ValueError(
                f"a subsidy of ${self.policy_rate:.6g} pushes the price below 0; use at most "
                f"${(a - q) / k:.6g}"
            )
        return self


class ExternalitiesRequest(ExternalitiesInputs):
    save_experiment: bool = True


class Outcome(StrictModel):
    """The market at one quantity."""

    quantity: float
    buyers_pay: float = Field(description="Price buyers pay: marginal private benefit there.")
    sellers_get: float = Field(description="Price sellers keep: marginal private cost there.")
    external_total: float = Field(description="Total harm (negative) or benefit to others.")
    welfare_loss: float = Field(description="½(Q − Q_opt)²/k: the welfare-loss triangle (HL).")


class ExternalitiesResult(StrictModel):
    market: Outcome = Field(description="The free market.")
    best: Outcome = Field(description="The social optimum, where MSB = MSC.")
    after: Outcome = Field(description="The market with the policy.")
    government_revenue: float = Field(description="Tax collected; negative for a subsidy paid.")
    permit_price: float = Field(description="What a permit is worth; 0 if the limit is not met.")
    permit_value: float = Field(description="Permit price × permits used: revenue only if sold.")
    best_rate: float = Field(description="The tax or subsidy that reaches the best quantity.")
    binding: bool = Field(description="False when the policy changes nothing.")


class ExternalitiesSummary(StrictModel):
    externality: str
    policy: str
    market_quantity: float
    best_quantity: float
    quantity_after: float
    welfare_loss_before: float
    welfare_loss_after: float
    government_revenue: float
    permit_price: float


class ExternalitiesResponse(KitResponse):
    parameters: ExternalitiesInputs
    result: ExternalitiesResult
    summary: ExternalitiesSummary
