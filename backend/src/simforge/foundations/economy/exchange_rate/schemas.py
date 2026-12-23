"""Request and response of IB module E6, exchange rates (Econ 4.5).

The home currency is the pound and the rate is dollars per pound: more dollars per pound means a
stronger pound. Quantities are millions of pounds per day. All numbers are made up.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.economy import lines
from simforge.foundations.economy.market import core
from simforge.foundations.kit import KitResponse, Num


class ExchangeRateInputs(lines.LinearMarket):
    demand_intercept: Num = Field(
        default=1500.0,
        ge=lines.MIN_QUANTITY,
        le=lines.MAX_QUANTITY,
        description="a in Qd = a − bR: pounds wanted at a rate of 0, in £ million.",
    )
    demand_slope: Num = Field(
        default=800.0,
        ge=lines.MIN_SLOPE,
        le=1e4,
        description="b: how many fewer pounds are wanted per $1 on the rate, in £ million.",
    )
    supply_intercept: Num = Field(
        default=-100.0,
        ge=-lines.MAX_QUANTITY,
        le=0.0,
        description="c in Qs = c + dR, 0 or below, in £ million.",
    )
    supply_slope: Num = Field(
        default=480.0,
        ge=lines.MIN_SLOPE,
        le=1e4,
        description="d: how many more pounds are offered per $1 on the rate, in £ million.",
    )
    demand_shift: Num = Field(
        default=128.0,
        ge=-lines.MAX_QUANTITY,
        le=lines.MAX_QUANTITY,
        description="Extra pounds wanted at every rate: more exports, higher UK interest rates, "
        "investment coming in, or speculators expecting a stronger pound. Below 0 for less.",
    )
    supply_shift: Num = Field(
        default=0.0,
        ge=-lines.MAX_QUANTITY,
        le=lines.MAX_QUANTITY,
        description="Extra pounds offered at every rate: more imports, higher US interest rates, "
        "investment going out, or speculators expecting a weaker pound. Below 0 for less.",
    )
    system: Literal["floating", "fixed"] = Field(
        default="floating",
        description="Floating: the market sets the rate. Fixed (HL): the central bank holds it.",
    )
    export_price: Num = Field(
        default=20.0, gt=0.0, le=1e9, description="Price in pounds of a good made at home."
    )
    import_price: Num = Field(
        default=50.0, gt=0.0, le=1e9, description="Price in dollars of a good made abroad."
    )

    @model_validator(mode="after")
    def _the_new_market_works(self) -> Self:
        a, b, c, d = self.curves
        a1, c1 = a + self.demand_shift, c + self.supply_shift
        rate, _ = core.equilibrium(a, b, c, d)
        if not (a1 > 0 and a1 > c1):
            raise ValueError("after the shifts nobody would pay for pounds: use smaller shifts")
        new, q = core.equilibrium(a1, b, c1, d)
        if not (new > 1e-9 * rate and q > 1e-9 * max(a1, abs(c1))):
            raise ValueError("after the shifts no pounds would be traded: use smaller shifts")
        if self.system == "fixed" and (a1 - b * rate < 0 or c1 + d * rate < 0):
            raise ValueError(
                f"at the fixed rate of {rate:.6g} nobody would "
                f"{'buy' if a1 - b * rate < 0 else 'sell'} pounds any more: use smaller shifts"
            )
        return self


class ExchangeRateRequest(ExchangeRateInputs):
    save_experiment: bool = True


class ExchangeRateResult(StrictModel):
    rate_before: float = Field(description="Dollars per pound before the shifts.")
    rate_after: float = Field(description="Dollars per pound after them (unchanged if fixed).")
    market_rate_after: float = Field(description="Where a floating rate would settle.")
    pound_change: float = Field(description="Change in the pound's value in dollars, a fraction.")
    dollar_change: float = Field(description="Change in the dollar's value in pounds, a fraction.")
    quantity_before: float = Field(description="Pounds traded per day, £ million.")
    demand_after: float = Field(description="Pounds wanted by the market at the new rate.")
    supply_after: float = Field(description="Pounds offered by the market at the new rate.")
    bank_buys: float = Field(
        description="Fixed only: pounds the central bank buys per day (below 0: sells), £ million."
    )
    reserves_change: float = Field(
        description="Fixed only: change in its dollar reserves per day, $ million."
    )
    export_price_before: float = Field(description="Dollar price of the home good, before.")
    export_price_after: float
    import_price_before: float = Field(description="Pound price of the foreign good, before.")
    import_price_after: float


class ExchangeRateSummary(StrictModel):
    system: str
    rate_before: float
    rate_after: float
    market_rate_after: float
    pound_change: float
    bank_buys: float
    reserves_change: float
    export_price_after: float
    import_price_after: float


class ExchangeRateResponse(KitResponse):
    parameters: ExchangeRateInputs
    result: ExchangeRateResult
    summary: ExchangeRateSummary
