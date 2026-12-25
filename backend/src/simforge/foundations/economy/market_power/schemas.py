"""Request and response of IB module E14, market power (Econ 2.11, HL).

Quantities are units a day and money is in dollars. Demand is P = a - bQ and total cost is
F + cQ + dQ², so marginal cost c + 2dQ is a straight line, as in the guide's diagrams.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class MarketPowerInputs(KitInputs):
    market: Literal["monopoly", "monopolistic", "perfect"] = Field(
        default="monopoly",
        description="A single firm, one of many with its own version of the product, or one of "
        "many that all sell the same thing.",
    )
    horizon: Literal["short", "long"] = Field(
        default="short",
        description="Before or after other firms had time to enter or leave (not for a monopoly).",
    )
    rule: Literal["none", "cap"] = Field(
        default="none", description="Whether the government limits the monopoly's price."
    )
    price_cap: Num = Field(
        default=11.0, ge=0, le=1e5, description="Highest price the government allows, in $."
    )
    market_price: Num = Field(
        default=12.0, ge=0, le=1e5, description="Perfect competition: the going price, in $."
    )
    top_price: Num = Field(
        default=20.0, ge=0.01, le=1e5, description="Price at which nobody buys any more, in $."
    )
    demand_slope: Num = Field(
        default=0.12,
        ge=1e-4,
        le=1e3,
        description="How much the price must fall to sell one more unit a day, in $.",
    )
    first_cost: Num = Field(
        default=4.0, ge=0, le=1e5, description="Cost of the very first unit, in $."
    )
    cost_rise: Num = Field(
        default=0.04,
        ge=1e-4,
        le=1e3,
        description="How fast costs rise: the cost of one more unit grows by twice this much per "
        "unit made, in $.",
    )
    fixed_cost: Num = Field(
        default=200.0,
        ge=0.01,
        le=1e7,
        description="Costs that don't depend on output, such as rent, in $ a day.",
    )

    @model_validator(mode="after")
    def _someone_would_pay(self) -> Self:
        # In the long run entry and exit decide where a monopolistic firm's demand ends.
        entry = self.market == "monopolistic" and self.horizon == "long"
        if self.market != "perfect" and not entry and self.top_price <= self.first_cost:
            raise ValueError(
                f"the first unit costs ${self.first_cost:g} to make and nobody would pay more than "
                f"${self.top_price:g}: raise what buyers would pay, or lower the cost"
            )
        return self


class MarketPowerRequest(MarketPowerInputs):
    save_experiment: bool = True


class MarketPowerResult(StrictModel):
    quantity: float = Field(description="Units the firm makes a day.")
    price: float
    marginal_revenue: float = Field(
        description="What one more unit would add to revenue, without a price limit."
    )
    marginal_cost: float
    average_cost: float | None = Field(description="Null when nothing is made.")
    revenue: float
    total_cost: float
    profit: float = Field(description="Revenue minus all costs, a normal profit included.")
    profit_kind: Literal["abnormal", "normal", "loss"]
    top_price: float | None = Field(
        description="Where the firm's own demand curve starts, after others entered or left."
    )
    capped: bool = Field(description="The price limit is what sets the price.")
    shortage: float = Field(description="Units wanted at the limited price but not made.")
    best_quantity: float | None = Field(description="Where price equals marginal cost.")
    best_price: float | None
    welfare_loss: float = Field(description="Surplus lost by making less than that, in $ a day.")
    consumer_surplus: float | None
    elasticity: float | None = Field(description="Size of the price elasticity of demand here.")


class MarketPowerSummary(StrictModel):
    market: str
    quantity: float
    price: float
    profit: float
    profit_kind: str
    welfare_loss: float


class MarketPowerResponse(KitResponse):
    parameters: MarketPowerInputs
    result: MarketPowerResult
    summary: MarketPowerSummary
