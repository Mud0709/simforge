"""Request and response of IB module E7, trade and protection (Econ 4.1 and 4.2)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.economy import lines
from simforge.foundations.economy.market import core
from simforge.foundations.kit import KitResponse, Num

TradePolicy = Literal["none", "tariff", "quota", "subsidy"]


class TradeInputs(lines.LinearMarket):
    world_price: Num = Field(
        default=5.0, gt=0.0, le=1e9, description="The price on the world market, in $."
    )
    policy: TradePolicy = Field(default="none", description="How the government protects firms.")
    tariff: Num = Field(default=1.0, ge=0.0, le=1e9, description="Tax on each import, in $.")
    quota: Num = Field(
        default=150.0, ge=0.0, le=1e6, description="The most units that may be imported."
    )
    subsidy: Num = Field(
        default=1.0, ge=0.0, le=1e9, description="Paid to home firms for each unit made, in $."
    )

    @property
    def price_without_trade(self) -> float:
        a, b, c, d = self.curves
        return float(core.equilibrium(a, b, c, d)[0])

    @model_validator(mode="after")
    def _trade_is_possible(self) -> Self:
        a, b, _, _ = self.curves
        if self.world_price >= a / b:
            raise ValueError(
                f"at a world price of ${self.world_price:.6g} nobody at home buys the good: use "
                f"less than ${a / b:.6g}"
            )
        return self


class TradeRequest(TradeInputs):
    save_experiment: bool = True


class TradeState(StrictModel):
    """The home market in one situation."""

    buyers_pay: float
    firms_get: float = Field(description="What home firms get per unit, any subsidy included.")
    bought: float = Field(description="Units bought at home.")
    made: float = Field(description="Units made at home.")
    imports: float = Field(description="Bought − made; below 0 the country exports.")
    trade_value: float = Field(
        description="Paid to foreign sellers for imports, or earned from exports (below 0)."
    )
    consumer_surplus: float
    producer_surplus: float
    government: float = Field(description="Tariff revenue, or minus the subsidy paid.")
    welfare: float = Field(description="Consumer + producer surplus + government.")


class TradeResult(StrictModel):
    no_trade: TradeState
    free_trade: TradeState
    after: TradeState
    exporter: bool = Field(description="True when the world price is above the home price.")
    binding: bool = Field(description="False when the policy changes nothing.")
    gain_from_trade: float = Field(description="Free-trade welfare − welfare with no trade.")
    consumption_loss: float = Field(description="Welfare lost because less is bought.")
    production_loss: float = Field(
        description="Welfare lost making at home what is cheaper abroad."
    )
    quota_rent: float = Field(
        description="The quota's extra price × imports: here foreign sellers keep it."
    )


class TradeSummary(StrictModel):
    policy: str
    price_no_trade: float
    price_after: float
    imports_free: float
    imports_after: float
    consumer_surplus_change: float
    producer_surplus_change: float
    government: float
    welfare_change: float


class TradeResponse(KitResponse):
    parameters: TradeInputs
    result: TradeResult
    summary: TradeSummary
