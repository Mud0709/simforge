"""Validated request and response for the IB market lab (Track A, module A1: E1 + E2).

Quantities are in units of the good per period, prices in currency units, incomes in currency
units per period. The bounds keep every product far from float overflow (the largest revenue is
below 1e15); they are not claims about which values are realistic.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.market import core

MAX_INTERCEPT = 1e6
MIN_INTERCEPT = 1e-3  # keeps P* a normal float, so P(1 + r) always differs from P
MIN_SLOPE = 1e-3
MAX_SLOPE = 1e3
MIN_PCT = 0.1  # |percentage change| below this is refused: the change would be mostly rounding


class MarketInputs(StrictModel):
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
    demand_shift: float = Field(
        default=300.0,
        ge=-MAX_INTERCEPT,
        le=MAX_INTERCEPT,
        description="Moves demand right (positive) or left (negative) by this many units at "
        "every price, for example after a change in tastes or in the price of a substitute.",
    )
    supply_shift: float = Field(
        default=0.0,
        ge=-MAX_INTERCEPT,
        le=MAX_INTERCEPT,
        description="Moves supply right (positive) or left (negative) by this many units at "
        "every price, for example after a fall or rise in costs of production.",
    )
    price_gap: float = Field(
        default=0.0,
        ge=-1e9,
        le=1e9,
        description="The price examined, as a distance from the new equilibrium price: above 0 "
        "gives a surplus, below 0 a shortage. Elasticities are measured from this price.",
    )
    price_change_pct: float = Field(
        default=10.0,
        ge=-50.0,
        le=100.0,
        description="The price change used for PED, PES and total revenue, in percent.",
    )
    income: float = Field(
        default=2000.0,
        ge=1.0,
        le=1e6,
        description="Average consumer income Y at the start.",
    )
    income_effect: float = Field(
        default=0.15,
        ge=-1e3,
        le=1e3,
        description="h: extra units demanded (at every price) per unit rise in income; negative "
        "for an inferior good.",
    )
    income_change_pct: float = Field(
        default=10.0,
        ge=-50.0,
        le=100.0,
        description="The income change used for YED, in percent.",
    )

    @model_validator(mode="after")
    def _market_is_in_the_model_domain(self) -> Self:
        for name, pct in (
            ("price_change_pct", self.price_change_pct),
            ("income_change_pct", self.income_change_pct),
        ):
            if abs(pct) < MIN_PCT:
                raise ValueError(
                    f"{name} = {pct:.6g}% is too small: an elasticity divides by it, so use a "
                    f"change of at least {MIN_PCT}% either way"
                )
        b, d = self.demand_slope, self.supply_slope
        markets = (
            ("before the shifts", self.demand_intercept, self.supply_intercept),
            ("after the shifts", *effective_intercepts(self)),
        )
        for when, a, c in markets:
            if not a > 0:
                raise ValueError(
                    f"demand {when} has intercept a = {a:.6g}: nothing is ever bought, so "
                    "raise the demand intercept or shift demand less far left"
                )
            p, q = core.equilibrium(a, b, c, d)
            if not (p > 0 and q > 0):
                raise ValueError(
                    f"the market {when} has no equilibrium with a positive price and quantity "
                    f"(P* = {p:.6g}, Q* = {q:.6g}): supply starts above the demand curve's "
                    "choke price, so raise demand or lower the supply curve"
                )
        p_new, _ = core.equilibrium(*_after(self))
        choke = core.choke_price(markets[1][1], b)
        if p_new + self.price_gap > choke:
            raise ValueError(
                f"the examined price P* + gap = {p_new:.6g} + {self.price_gap:.6g} is above the "
                f"choke price {choke:.6g}: nothing would be demanded at that price, so use a gap "
                f"of at most {choke - p_new:.6g}"
            )
        if not p_new + self.price_gap > 0:
            raise ValueError(
                f"the examined price P* + gap = {p_new:.6g} + {self.price_gap:.6g} is not above "
                f"0: use a gap above {-p_new:.6g}"
            )
        return self


class MarketRequest(MarketInputs):
    save_experiment: bool = True


def effective_intercepts(r: MarketInputs) -> tuple[float, float]:
    """The intercepts after the shifts: (a + demand_shift, c + supply_shift)."""
    return r.demand_intercept + r.demand_shift, r.supply_intercept + r.supply_shift


def _after(r: MarketInputs) -> tuple[float, float, float, float]:
    a, c = effective_intercepts(r)
    return a, r.demand_slope, c, r.supply_slope


class MarketState(StrictModel):
    """One market (before or after the shifts), at its equilibrium."""

    demand_intercept: float = Field(description="a, after any shift.")
    supply_intercept: float = Field(description="c, after any shift.")
    equilibrium_price: float = Field(description="P* = (a - c)/(b + d).")
    equilibrium_quantity: float = Field(description="Q* = (ad + bc)/(b + d).")
    choke_price: float = Field(description="a/b: the price where demand reaches 0.")
    supply_start_price: float = Field(description="max(-c/d, 0).")
    consumer_surplus: float
    producer_surplus: float
    total_surplus: float = Field(description="Consumer plus producer surplus (social surplus).")


Situation = Literal["shortage", "surplus", "equilibrium"]


class PriceState(StrictModel):
    """The market after the shifts at the examined price P = P* + gap."""

    price: float
    quantity_demanded: float
    quantity_supplied: float
    excess_demand: float = Field(description="Qd - Qs: positive is a shortage.")
    quantity_traded: float = Field(description="min(Qd, Qs): the short side of the market.")
    situation: Situation = Field(
        description="'equilibrium' when |Qd - Qs| is within the rounding bound of check C1."
    )


ElasticBand = Literal["elastic", "unit elastic", "inelastic"]


class DemandElasticity(StrictModel):
    """PED and total revenue for a price change from P0 to P1 = P0 (1 + r), on new demand."""

    price_before: float
    price_after: float
    quantity_before: float
    quantity_after: float
    ped_ib: float = Field(description="%dQd / %dP from P0 (the IB formula).")
    ped_ib_reverse: float = Field(description="The same formula from P1 back to P0.")
    ped_midpoint: float = Field(description="Changes measured from the averages (extension).")
    ped_point: float = Field(description="-bP0/Q0, the slope form at P0 (extension).")
    band: ElasticBand = Field(description="From |PED| at P0; 'unit elastic' only when exactly 1.")
    revenue_before: float = Field(description="P0 x Qd(P0).")
    revenue_after: float = Field(description="P1 x Qd(P1).")
    revenue_change: float
    unit_elastic_price: float = Field(description="a/(2b): |PED| = 1 and revenue is largest.")
    max_revenue: float = Field(description="a^2/(4b).")


IncomeBand = Literal["inferior", "necessity", "luxury", "no income effect"]


class IncomeElasticity(StrictModel):
    """YED at the examined price for an income change from Y to Y (1 + s)."""

    income_before: float
    income_after: float
    quantity_before: float
    quantity_after: float
    yed: float = Field(description="%dQd / %dY from Y (the IB formula).")
    band: IncomeBand


class SupplyElasticity(StrictModel):
    """PES for a price change from P0 to P1 = P0 (1 + r), on new supply."""

    quantity_before: float
    quantity_after: float
    pes_ib: float = Field(description="%dQs / %dP from P0 (the IB formula).")
    pes_midpoint: float = Field(description="Changes measured from the averages (extension).")
    pes_point: float = Field(description="dP0/Qs(P0), the slope form at P0 (extension).")
    band: ElasticBand


class MarketDiagram(StrictModel):
    """The four curves and total revenue on one price grid, for drawing (quantities >= 0)."""

    price: list[float]
    demand_before: list[float]
    supply_before: list[float]
    demand_after: list[float]
    supply_after: list[float]
    revenue_after: list[float] = Field(description="P x Qd(P) on the demand curve after shifts.")


class MarketSummary(StrictModel):
    equilibrium_price_before: float
    equilibrium_quantity_before: float
    equilibrium_price_after: float
    equilibrium_quantity_after: float
    examined_price: float
    excess_demand: float
    consumer_surplus_after: float
    producer_surplus_after: float
    ped_ib: float | None = Field(description="Null when PED is not defined at this price.")
    revenue_change: float | None
    yed: float | None
    pes_ib: float | None


class MarketResponse(StrictModel):
    model: ModelInfo
    parameters: MarketInputs = Field(description="The inputs, echoed.")
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    before: MarketState
    after: MarketState
    at_price: PriceState
    demand_elasticity: DemandElasticity | None
    demand_elasticity_note: str | None = Field(description="Why PED is not defined, if it is not.")
    income_elasticity: IncomeElasticity | None
    income_elasticity_note: str | None
    supply_elasticity: SupplyElasticity | None
    supply_elasticity_note: str | None
    diagram: MarketDiagram
    summary: MarketSummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
