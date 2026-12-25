"""Request and response of IB module E13, fiscal policy (Econ 3.6).

Money, spending and output are in billions of dollars; shares are in % of each extra dollar.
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

LEAST_LEAK = 5.0  # % of each extra dollar: the multiplier is then 20


def _share(default: float, what: str) -> float:
    field: float = Field(
        default=default, ge=0, le=100, description=f"Of each extra $100 earned, {what}, in $."
    )
    return field


class FiscalPolicyInputs(KitInputs):
    supply_model: SupplyModel = Field(
        default="keynesian", description="Which aggregate supply curve to use."
    )
    rounds: Literal["first", "all"] = Field(
        default="first",
        description="Count only the first round of spending, or every round that follows from it "
        "(the Keynesian multiplier, HL).",
    )
    government_change: Num = Field(
        default=40.0,
        ge=-MAX_SPENDING,
        le=MAX_SPENDING,
        description="Change in government spending, in $ billion.",
    )
    tax_change: Num = Field(
        default=0.0,
        ge=-MAX_SPENDING,
        le=MAX_SPENDING,
        description="Change in the taxes households pay, in $ billion, whatever they earn; below "
        "0 for a tax cut.",
    )
    spending: Num = Field(
        default=870.0,
        ge=0,
        le=MAX_SPENDING,
        description="Total spending before the change at a price level of 100, in $ billion.",
    )
    saved: Num = _share(10.0, "how much is saved (MPS)")
    taxed: Num = _share(25.0, "how much goes in tax (MPT)")
    imported: Num = _share(15.0, "how much is spent on imports (MPM)")
    crowding_out: Num = Field(
        default=0.0,
        ge=0,
        le=100,
        description="Private investment lost for each extra $100 the government borrows, in $.",
    )
    government: Num = Field(
        default=200.0,
        ge=0,
        le=MAX_SPENDING,
        description="Government spending before the change, in $ billion.",
    )
    revenue: Num = Field(
        default=190.0,
        ge=0,
        le=MAX_SPENDING,
        description="Tax revenue before the change, in $ billion.",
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

    def leak(self) -> float:
        """Share of each extra dollar that is not spent at home again."""
        return (self.saved + self.taxed + self.imported) / 100

    def multiplier(self) -> float:
        return 1 / self.leak() if self.rounds == "all" else 1.0

    def tax_effect(self) -> float:
        """Spending at home lost per dollar of extra tax: households had already paid their
        income tax on that dollar, so only saving and imports leak from it."""
        return 0.0 if self.taxed == 100 else (1 - self.leak()) / (1 - self.taxed / 100)

    def investment_change(self) -> float:
        return self.crowding_out / 100 * (self.tax_change - self.government_change)

    def first_round(self) -> float:
        taxes = self.tax_change * self.tax_effect()
        total = self.government_change - taxes + self.investment_change()
        # Parts that cancel leave a rounding error, which would look like a tiny change.
        size = abs(self.government_change) + abs(taxes)
        return 0.0 if abs(total) < 1e-12 * size else total

    def economy(self) -> FoundationsAdAsInputs:
        """The same economy on the AD-AS page, with this policy's change in spending."""
        return FoundationsAdAsInputs(
            supply_model=self.supply_model,
            consumption=self.spending,
            investment=0.0,
            government=0.0,
            net_exports=0.0,
            consumption_change=0.0,
            investment_change=0.0,
            government_change=self.first_round() * self.multiplier(),
            potential_output=self.potential_output,
            ad_slope=self.ad_slope,
            sras_slope=self.sras_slope,
        )

    @model_validator(mode="after")
    def _the_economy_exists(self) -> Self:
        leak = self.saved + self.taxed + self.imported
        if leak > 100:
            raise ValueError(
                f"saving, tax and imports together take ${leak:g} of each extra $100: keep them "
                "to $100 or less"
            )
        if self.rounds == "all" and leak < LEAST_LEAK:
            raise ValueError(
                f"with only ${leak:g} of each extra $100 saved, taxed or spent abroad the rounds "
                f"would hardly ever fade: make them at least ${LEAST_LEAK:g} together"
            )
        if self.government + self.government_change < 0:
            raise ValueError(
                f"the government spends ${self.government:g} billion, so it can't cut more than "
                "that"
            )
        if self.revenue + self.tax_change < 0:
            raise ValueError(
                f"taxes bring in ${self.revenue:g} billion, so they can't be cut by more than that"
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


class FiscalPolicyRequest(FiscalPolicyInputs):
    save_experiment: bool = True


class FiscalPolicyResult(StrictModel):
    multiplier: float = Field(description="Total change in spending ÷ its first round.")
    first_round: float = Field(description="Spending added before anyone spends it again.")
    from_taxes: float = Field(description="The part of the first round that comes from taxes.")
    investment_change: float = Field(description="Private investment crowded out (below 0).")
    spending_change: float = Field(description="Change in total spending at a given price level.")
    before: Economy
    after: Economy
    output_change: float
    inflation: float = Field(description="Change in the price level as a fraction of its start.")
    budget_before: float = Field(description="Tax revenue minus government spending; < 0: deficit.")
    budget_after: float
    extra_tax: float = Field(description="Tax collected on the change in output.")
    closing_spending: float | None = Field(
        description="The change in government spending at which output would equal potential "
        "output; null when crowding out undoes every dollar."
    )


class FiscalPolicySummary(StrictModel):
    multiplier: float
    spending_change: float
    output_before: float
    output_after: float
    price_level_before: float
    price_level_after: float
    budget_before: float
    budget_after: float
    closing_spending: float | None


class FiscalPolicyResponse(KitResponse):
    parameters: FiscalPolicyInputs
    result: FiscalPolicyResult
    summary: FiscalPolicySummary
