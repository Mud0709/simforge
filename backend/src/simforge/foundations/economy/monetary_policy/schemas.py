"""Request and response of IB module E10, monetary policy (Econ 3.5).

Interest rates are in % a year and their changes in percentage points; money, spending and output
are in billions of dollars; the price level is an index.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, ValidationError, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.economy.ad_as.schemas import (
    MAX_SPENDING,
    Economy,
    FoundationsAdAsInputs,
    SupplyModel,
)
from simforge.foundations.kit import KitInputs, KitResponse, Num


class MonetaryPolicyInputs(KitInputs):
    supply_model: SupplyModel = Field(
        default="keynesian", description="Which aggregate supply curve to use."
    )
    policy: Literal["rate", "money"] = Field(
        default="rate",
        description="Set the interest rate, or change the supply of money and let the money "
        "market find the rate (HL).",
    )
    rate_change: Num = Field(
        default=-1.0,
        ge=-30,
        le=30,
        description="Change in the interest rate, in percentage points.",
    )
    money_change: Num = Field(
        default=20.0,
        ge=-MAX_SPENDING,
        le=MAX_SPENDING,
        description="Change in the supply of money, in $ billion.",
    )
    confidence: Num = Field(
        default=100.0,
        ge=0,
        le=100,
        description="How much of the usual reaction happens, in %: low when households and firms "
        "are too worried to borrow.",
    )
    starting_rate: Num = Field(
        default=5.0, ge=0, le=30, description="Interest rate before the change, in % a year."
    )
    expected_inflation: Num = Field(
        default=2.0,
        ge=-20,
        le=100,
        description="Inflation people expect, in % a year. It only sets the real interest rate.",
    )
    consumption_response: Num = Field(
        default=20.0,
        ge=0,
        le=1e4,
        description="Consumption gained for each percentage point off the rate, in $ billion.",
    )
    investment_response: Num = Field(
        default=30.0,
        ge=0,
        le=1e4,
        description="Investment gained for each percentage point off the rate, in $ billion.",
    )
    money_supply: Num = Field(
        default=400.0, ge=1, le=MAX_SPENDING, description="Money before the change, in $ billion."
    )
    money_response: Num = Field(
        default=20.0,
        ge=0.1,
        le=1e4,
        description="Extra money people want to hold for each percentage point off the rate, in "
        "$ billion.",
    )
    spending: Num = Field(
        default=870.0,
        ge=0,
        le=MAX_SPENDING,
        description="Total spending before the change at a price level of 100, in $ billion.",
    )
    potential_output: Num = Field(
        default=1000.0, ge=200, le=MAX_SPENDING, description="Output at full employment, $ billion."
    )
    ad_slope: Num = Field(
        default=5.0,
        ge=0.1,
        le=100,
        description="How much less is bought per index point on the price level, in $ billion.",
    )
    sras_slope: Num = Field(
        default=10.0,
        ge=0.1,
        le=100,
        description="Neoclassical only: how much more firms make in the short run per index "
        "point on the price level, in $ billion.",
    )

    def wanted_rate(self) -> float:
        """The rate the policy aims at, before the floor at 0."""
        if self.policy == "rate":
            return self.starting_rate + self.rate_change
        return self.starting_rate - self.money_change / self.money_response

    def rate_after(self) -> float:
        return max(0.0, self.wanted_rate())

    def response(self, usual: float) -> float:
        """Spending gained per percentage point off the rate, at this level of confidence."""
        return usual * self.confidence / 100

    def economy(self) -> FoundationsAdAsInputs:
        """The same economy on the AD-AS page, with this policy's change in spending."""
        cut = self.starting_rate - self.rate_after()
        return FoundationsAdAsInputs(
            supply_model=self.supply_model,
            consumption=self.spending,
            investment=0.0,
            government=0.0,
            net_exports=0.0,
            consumption_change=cut * self.response(self.consumption_response),
            investment_change=cut * self.response(self.investment_response),
            government_change=0.0,
            potential_output=self.potential_output,
            ad_slope=self.ad_slope,
            sras_slope=self.sras_slope,
        )

    @model_validator(mode="after")
    def _the_economy_exists(self) -> Self:
        if self.policy == "money" and self.money_supply + self.money_change <= 0:
            raise ValueError("the central bank can't take away more money than there is")
        if self.policy == "rate":
            rise = self.rate_after() - self.starting_rate
            if self.money_supply - self.money_response * rise <= 0:
                raise ValueError(
                    "at that interest rate nobody would want to hold any money: use a smaller rise"
                )
        try:
            self.economy()
        except ValidationError as error:
            first = error.errors()[0]
            text = str(first.get("ctx", {}).get("error", "")) or (
                "the change in spending is too large for this economy: use a smaller one"
            )
            raise ValueError(text) from None
        return self


class MonetaryPolicyRequest(MonetaryPolicyInputs):
    save_experiment: bool = True


class MoneyMarket(StrictModel):
    interest_rate: float = Field(description="Nominal, in % a year.")
    real_rate: float = Field(description="Nominal rate minus expected inflation.")
    money: float = Field(description="Supply of money, in $ billion.")


class MonetaryPolicyResult(StrictModel):
    money_before: MoneyMarket
    money_after: MoneyMarket
    at_floor: bool = Field(
        description="The policy aimed below 0, and the rate stopped there: it can't go lower."
    )
    consumption_change: float
    investment_change: float
    before: Economy
    after: Economy
    output_change: float
    inflation: float = Field(description="Change in the price level as a fraction of its start.")
    closing_rate: float | None = Field(
        description="The interest rate at which output would equal potential output; below 0 when "
        "cuts alone can't do it, null when spending doesn't react at all."
    )


class MonetaryPolicySummary(StrictModel):
    policy: str
    interest_rate_before: float
    interest_rate_after: float
    output_before: float
    output_after: float
    price_level_before: float
    price_level_after: float
    closing_rate: float | None


class MonetaryPolicyResponse(KitResponse):
    parameters: MonetaryPolicyInputs
    result: MonetaryPolicyResult
    summary: MonetaryPolicySummary
