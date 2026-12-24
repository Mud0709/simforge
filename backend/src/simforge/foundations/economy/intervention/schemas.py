"""Inputs and outputs of the IB intervention lab (Track A, step A3; catalogue E3)."""

from __future__ import annotations

from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.market import core
from simforge.foundations.economy.market.schemas import (
    MAX_INTERCEPT,
    MAX_SLOPE,
    MIN_INTERCEPT,
    MIN_SLOPE,
)

MAX_AMOUNT = 1e6
MAX_PERCENT = 1000.0
# A per-unit tax or subsidy below this fraction of P* is refused: it would move the prices by
# less than rounding can resolve, so the incidence would be mostly noise (as A1's MIN_PCT).
MIN_RELATIVE_AMOUNT = 1e-6

Side = Literal["sellers", "buyers"]


class Tax(StrictModel):
    """A specific (per-unit) indirect tax."""

    kind: Literal["tax"] = "tax"
    per_unit: float = Field(
        default=3.0,
        gt=0,
        le=MAX_AMOUNT,
        description="t: the tax on each unit sold, in currency units per unit.",
    )
    levied_on: Side = Field(
        description="Who hands the tax to the government. The outcome is the same either way."
    )


class Subsidy(StrictModel):
    """A specific (per-unit) subsidy."""

    kind: Literal["subsidy"] = "subsidy"
    per_unit: float = Field(
        default=3.0,
        gt=0,
        le=MAX_AMOUNT,
        description="s: the subsidy paid on each unit, in currency units per unit.",
    )
    levied_on: Side = Field(
        description="Who receives the subsidy from the government. The outcome is the same "
        "either way."
    )


class PriceCeiling(StrictModel):
    """A maximum price."""

    kind: Literal["price_ceiling"] = "price_ceiling"
    price: float = Field(
        default=6.0,
        gt=0,
        le=MAX_AMOUNT,
        description="The highest legal price. It binds only below the equilibrium price.",
    )


class PriceFloor(StrictModel):
    """A minimum price, with the government buying the surplus."""

    kind: Literal["price_floor"] = "price_floor"
    price: float = Field(
        default=10.0,
        gt=0,
        le=MAX_AMOUNT,
        description="The lowest legal price. It binds only above the equilibrium price.",
    )


class PercentageTax(StrictModel):
    """An ad valorem indirect tax: a percentage of the price before tax."""

    kind: Literal["percentage_tax"] = "percentage_tax"
    percent: float = Field(
        default=40.0,
        gt=0,
        le=MAX_PERCENT,
        description="The tax as a percentage of the price sellers keep, handed over by sellers.",
    )


class MinimumWage(StrictModel):
    """A wage floor: the surplus is workers without jobs, which nobody buys up."""

    kind: Literal["minimum_wage"] = "minimum_wage"
    wage: float = Field(
        default=10.0,
        gt=0,
        le=MAX_AMOUNT,
        description="The lowest legal wage. It binds only above the free-market wage.",
    )


Intervention = Annotated[
    Tax | PercentageTax | Subsidy | PriceCeiling | PriceFloor | MinimumWage,
    Field(discriminator="kind"),
]


class InterventionInputs(StrictModel):
    """Every input that determines the numbers (what is stored and replayed)."""

    demand_intercept: float = Field(
        default=1000.0,
        ge=MIN_INTERCEPT,
        le=MAX_INTERCEPT,
        description="a in Qd = a - bP: the quantity demanded at a price of 0.",
    )
    demand_slope: float = Field(
        default=50.0,
        ge=MIN_SLOPE,
        le=MAX_SLOPE,
        description="b in Qd = a - bP: how many fewer units are demanded per unit rise in price.",
    )
    supply_intercept: float = Field(
        default=-200.0,
        ge=-MAX_INTERCEPT,
        le=MAX_INTERCEPT,
        description="c in Qs = c + dP: negative means nothing is supplied until the price "
        "reaches -c/d.",
    )
    supply_slope: float = Field(
        default=100.0,
        ge=MIN_SLOPE,
        le=MAX_SLOPE,
        description="d in Qs = c + dP: how many more units are supplied per unit rise in price.",
    )
    intervention: Intervention = Field(
        default_factory=lambda: Tax(per_unit=3.0, levied_on="sellers"),
        description="The government's intervention: a tax, a subsidy, a maximum or minimum price, "
        "or a minimum wage.",
    )

    @model_validator(mode="after")
    def _intervention_is_in_the_model_domain(self) -> Self:
        a, b = self.demand_intercept, self.demand_slope
        c, d = self.supply_intercept, self.supply_slope
        p, q = core.equilibrium(a, b, c, d)
        start = core.supply_start_price(c, d)
        if not (p > start and q > 0):
            raise ValueError(
                f"the market has no equilibrium with a positive price and quantity (P* = "
                f"{p:.6g}, Q* = {q:.6g}): supply starts above the demand curve's choke price, so "
                "raise demand or lower the supply curve"
            )
        iv = self.intervention
        if isinstance(iv, Tax | Subsidy):
            name = "tax" if isinstance(iv, Tax) else "subsidy"
            if iv.per_unit < MIN_RELATIVE_AMOUNT * p:
                raise ValueError(
                    f"a {name} of {iv.per_unit:.6g} per unit is too small to resolve beside "
                    f"P* = {p:.6g}: use at least {MIN_RELATIVE_AMOUNT * p:.6g}"
                )
        if isinstance(iv, Tax):
            # Producers receive Pp = P* - tb/(b + d); it must stay above the supply start.
            limit = (p - start) * (b + d) / b
            pp = core.equilibrium(a, b, c - d * iv.per_unit, d)[0] - iv.per_unit
            if not (iv.per_unit < limit and pp > start):
                raise ValueError(
                    f"a tax of {iv.per_unit:.6g} per unit would leave sellers a price of "
                    f"{pp:.4g}, at or below the price {start:.6g} where supply starts, so nothing "
                    f"would be sold: use a tax below {limit:.4g}"
                )
        elif isinstance(iv, Subsidy):
            # Consumers pay Pc = P* - sd/(b + d); it must stay above 0.
            limit = p * (b + d) / d
            pc = core.equilibrium(a, b, c + d * iv.per_unit, d)[0]
            if not (iv.per_unit < limit and pc > 0):
                raise ValueError(
                    f"a subsidy of {iv.per_unit:.6g} per unit would bring the consumers' price "
                    f"to {pc:.6g}, not above 0: use a subsidy below {limit:.6g}"
                )
        elif isinstance(iv, PercentageTax):
            # Sellers keep Pp = (a - c)/(b(1 + r) + d); it must stay above the supply start.
            pp = core.equilibrium(a, b * (1 + iv.percent / 100), c, d)[0]
            if not pp > start:
                limit = 100 * (((a - c) / start - d) / b - 1)
                raise ValueError(
                    f"a tax of {iv.percent:.6g}% would leave sellers a price of {pp:.4g}, at or "
                    f"below the price {start:.6g} where supply starts, so nothing would be sold: "
                    f"use a tax below {limit:.4g}%"
                )
            if pp * iv.percent / 100 < MIN_RELATIVE_AMOUNT * p:
                raise ValueError(
                    f"a tax of {iv.percent:.6g}% is too small to resolve: use at least "
                    f"{200 * MIN_RELATIVE_AMOUNT:.6g}%"
                )
        elif isinstance(iv, PriceCeiling):
            if not iv.price > start:
                raise ValueError(
                    f"a price ceiling of {iv.price:.6g} is at or below the price {start:.6g} "
                    f"where supply starts, so nothing would be supplied: use a ceiling above "
                    f"{start:.6g}"
                )
        elif isinstance(iv, MinimumWage):
            choke = core.choke_price(a, b)
            if not iv.wage < choke:
                raise ValueError(
                    f"a minimum wage of {iv.wage:.6g} is at or above {choke:.6g}, the most any "
                    f"employer would pay, so nobody would be hired: use a wage below {choke:.6g}"
                )
        else:
            choke = core.choke_price(a, b)
            if not iv.price < choke:
                raise ValueError(
                    f"a price floor of {iv.price:.6g} is at or above the choke price "
                    f"{choke:.6g}, so nothing would be bought: use a floor below {choke:.6g}"
                )
        return self


class InterventionRequest(InterventionInputs):
    save_experiment: bool = True


Allocation = Literal["under", "over", "none"]


class OutcomeState(StrictModel):
    """The market without (before) or with (after) the intervention.

    Under a minimum wage the good is labour: buyers are employers and sellers are workers.
    """

    consumer_price: float = Field(description="Pc: what buyers pay per unit.")
    producer_price: float = Field(description="Pp: what sellers keep per unit.")
    quantity_demanded: float
    quantity_supplied: float
    quantity_traded: float = Field(description="Bought by consumers: the short side.")
    excess_demand: float = Field(description="Qd - Qs: positive is a shortage, negative a surplus.")
    consumer_expenditure: float = Field(description="Pc x quantity bought by consumers.")
    producer_revenue: float = Field(
        description="Pp x quantity sold (under a floor, part of it is paid by the government)."
    )
    government_balance: float = Field(
        description="Tax revenue (positive), or subsidy spending or the cost of buying a "
        "floor's surplus (negative); 0 under a maximum price or a minimum wage."
    )
    consumer_surplus: float
    producer_surplus: float
    total_welfare: float = Field(description="CS + PS + government balance.")
    deadweight_loss: float = Field(description="Free-market welfare minus this welfare.")


class Incidence(StrictModel):
    """Who bears a tax (or gains from a subsidy), per unit."""

    consumer_share: float = Field(description="(Pc - P*)/t for a tax, (P* - Pc)/s for a subsidy.")
    producer_share: float = Field(description="1 minus the consumers' share.")
    ped_point: float = Field(description="-bP*/Q*: point PED at the free equilibrium.")
    pes_point: float = Field(description="dP*/Q*: point PES at the free equilibrium.")
    elasticity_form: float = Field(
        description="PES/(PES + |PED|): the consumers' share in elasticity form (an identity "
        "of straight lines)."
    )


class FloorLoss(StrictModel):
    """The two parts of a binding floor's deadweight loss."""

    lost_consumption: float = Field(
        description="Surplus lost on the units consumers no longer buy (the area between "
        "demand and supply from Qd to Q*)."
    )
    wasted_production: float = Field(
        description="The cost of producing the units the government buys, which nobody consumes."
    )


class InterventionDiagram(StrictModel):
    """Demand, supply and the shifted curve on one quantity grid, for drawing."""

    quantity: list[float]
    demand_price: list[float] = Field(description="(a - q)/b: the demand curve as a price.")
    supply_price: list[float] = Field(
        description="max(0, (q - c)/d): the supply curve as a price (0 for the first c units "
        "when c > 0)."
    )
    shifted_price: list[float] | None = Field(
        description="Supply plus the tax (a percentage tax turns it, a fixed one shifts it), or "
        "minus the subsidy: the sellers' view. Null for a price control."
    )


class InterventionSummary(StrictModel):
    kind: str
    binding: bool
    consumer_price: float
    producer_price: float
    quantity_traded: float
    excess_demand: float
    consumer_surplus: float
    producer_surplus: float
    government_balance: float
    deadweight_loss: float
    consumer_share: float | None


class InterventionResponse(StrictModel):
    model: ModelInfo
    parameters: InterventionInputs = Field(description="The inputs, echoed.")
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    before: OutcomeState
    after: OutcomeState
    binding: bool
    allocation: Allocation
    incidence: Incidence | None
    floor_loss: FloorLoss | None
    diagram: InterventionDiagram
    summary: InterventionSummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
