"""One run of the IB market lab (Track A, module A1: E1 + E2): equilibria, a chosen price,
surpluses, PED, total revenue, YED and PES, with the per-run checks.

Pure computation: no HTTP, no database. Every result is a closed form evaluated with + - * /,
min and max on Python floats, each correctly rounded (IEEE 754), so a run gives the same bits on
any CPU. Rounding bounds use the unit roundoff u = 2^-53 and are first-order bounds, doubled.
"""

# ruff: noqa: RUF001, RUF002 (maths symbols are the model's notation)

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.market import core
from simforge.foundations.economy.market.schemas import (
    DemandElasticity,
    ElasticBand,
    IncomeBand,
    IncomeElasticity,
    MarketDiagram,
    MarketInputs,
    MarketState,
    MarketSummary,
    PriceState,
    SupplyElasticity,
    effective_intercepts,
)

MODEL_INFO = ModelInfo(
    id="economy.foundations.market",
    version="1.0.0",
    name="Market equilibrium and elasticity (IB Foundations)",
    description="Straight-line demand and supply: shifts, equilibrium, shortage and surplus, "
    "consumer and producer surplus, and price, income and supply elasticities with total "
    "revenue. Every number is a closed form.",
)

U = 2.0**-53  # unit roundoff of a float (binary64)
GRID_POINTS = 101

UNITS: dict[str, str] = {
    "quantity": "units of the good per period",
    "price": "currency units per unit of the good",
    "slope": "units of the good per currency unit of price",
    "income": "currency units per period",
    "income_effect": "units of the good per currency unit of income",
    "surplus": "currency units per period",
    "revenue": "currency units per period",
    "elasticity": "dimensionless (a ratio of two percentage changes)",
    "percentage": "percent",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="perfect_competition",
        statement="One good in a perfectly competitive market: many buyers and sellers, all "
        "price takers. Ceteris paribus: everything not named as a shift is held constant.",
    ),
    Assumption(
        id="linear_curves",
        statement="Demand and supply are straight lines, Qd = a − bP and Qs = c + dP. The IB "
        "guide reasons with diagrams; the equations are a modelling choice that makes every "
        "number exact, and real curves need not be straight.",
    ),
    Assumption(
        id="curves_end_at_axes",
        statement="A quantity is never negative: above the choke price a/b nothing is bought, "
        "and below −c/d nothing is sold. The curves stop at the axes, as on an IB diagram.",
    ),
    Assumption(
        id="parallel_shifts",
        statement="A shift moves a whole curve sideways by the same number of units at every "
        "price (its intercept changes, its slope does not).",
    ),
    Assumption(
        id="short_side",
        statement="At a price other than the equilibrium, the quantity traded is the smaller of "
        "Qd and Qs: buyers cannot buy what is not sold, and sellers cannot sell what is not "
        "bought.",
    ),
    Assumption(
        id="comparative_statics",
        statement="Comparative statics: the lab compares two equilibria and does not model the "
        "path between them or how long the market takes to adjust.",
    ),
    Assumption(
        id="surplus_welfare",
        statement="Consumer and producer surplus are measured at the equilibrium as areas "
        "between the curves and the price. With c > 0 the first c units are treated as costing "
        "nothing to supply. Surplus as a welfare measure weights every buyer and seller equally.",
    ),
    Assumption(
        id="revenue_on_demand",
        statement="Total revenue for PED is P × Qd(P), read off the demand curve, as in the IB "
        "link between PED and total revenue (firms sell what consumers demand at that price).",
    ),
    Assumption(
        id="linear_income_effect",
        statement="Income shifts demand by h units per unit of income at every price (a linear "
        "income effect), so YED is measured at the examined price.",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(id="demand", text="Qd = a − bP", meaning="Demand: a straight line (b > 0)."),
    Equation(id="supply", text="Qs = c + dP", meaning="Supply: a straight line (d > 0)."),
    Equation(
        id="equilibrium",
        text="P* = (a − c)/(b + d),  Q* = (ad + bc)/(b + d)",
        meaning="Where the lines cross: Qd = Qs.",
    ),
    Equation(
        id="excess_demand",
        text="excess demand = Qd(P) − Qs(P)",
        meaning="Positive is a shortage, negative a surplus.",
    ),
    Equation(
        id="surplus",
        text="CS = ½ (a/b − P*) Q*,  PS = ½ (P* − Pmin)(Qs(Pmin) + Q*)",
        meaning="Areas between the curves and P* (HL); Pmin = max(−c/d, 0).",
    ),
    Equation(
        id="ped",
        text="PED = %ΔQd / %ΔP",
        meaning="IB formula, changes measured from the starting values.",
    ),
    Equation(
        id="ped_linear",
        text="PED = −bP/Q",
        meaning="On a straight line, the IB formula from P gives exactly this (HL: PED changes "
        "along the line although the slope does not).",
    ),
    Equation(
        id="revenue",
        text="TR = P × Q,  largest at P = a/(2b) where |PED| = 1",
        meaning="A price rise raises TR when demand is inelastic and lowers it when elastic.",
    ),
    Equation(
        id="yed", text="YED = %ΔQd / %ΔY", meaning="< 0 inferior, 0 to 1 necessity, > 1 luxury."
    ),
    Equation(id="pes", text="PES = %ΔQs / %ΔP", meaning="Responsiveness of quantity supplied."),
]

METHOD_NOTE = (
    "Exact formulas (closed forms), evaluated in floating point: every number is the formula "
    "beside it, rounded only in the last digits. The midpoint and point forms of the "
    "elasticities are extensions beyond the IB formulas, labelled as such."
)


@dataclass(frozen=True, slots=True)
class MarketComputation:
    before: MarketState
    after: MarketState
    at_price: PriceState
    demand_elasticity: DemandElasticity | None
    demand_elasticity_note: str | None
    income_elasticity: IncomeElasticity | None
    income_elasticity_note: str | None
    supply_elasticity: SupplyElasticity | None
    supply_elasticity_note: str | None
    diagram: MarketDiagram
    summary: MarketSummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def _state(a: float, b: float, c: float, d: float) -> MarketState:
    p, q = core.equilibrium(a, b, c, d)
    cs = core.consumer_surplus(a, b, p, q)
    ps = core.producer_surplus(c, d, p, q)
    return MarketState(
        demand_intercept=a,
        supply_intercept=c,
        equilibrium_price=p,
        equilibrium_quantity=q,
        choke_price=core.choke_price(a, b),
        supply_start_price=core.supply_start_price(c, d),
        consumer_surplus=cs,
        producer_surplus=ps,
        total_surplus=cs + ps,
    )


def clearing_bound(b: float, d: float, p_star: float, q_star: float) -> float:
    """Twice the first-order rounding bound on |Qd(P*) − Qs(P*)| (true value 0).

    P* = fl(fl(a − c)/fl(b + d)) is within 3u of the true crossing (relative); a − bP* then
    adds one rounding for the product and one for the sum, so each quantity is off by at most
    4u·bP* + u·Q* (and 4u·dP* + u·Q*). Sum, doubled: 8u(b + d)P* + 4uQ*.
    """
    return 8 * U * (b + d) * p_star + 4 * U * q_star


def _quantity_error(slope: float, p: float, q: float) -> float:
    """First-order bound on the rounding of q = intercept ± slope·p: u·slope·p + u·q."""
    return U * (slope * p + q)


def ib_vs_point_bound(
    slope: float, p0: float, p1: float, q0: float, q1: float, point: float
) -> float:
    """Twice the first-order bound on |IB elasticity − point elasticity| (true value 0).

    IB = ((q1 − q0)/q0)/((p1 − p0)/p0): the difference q1 − q0 carries the rounding of both
    quantities, relative to |q1 − q0| = slope·|p1 − p0| (this term grows as the price change
    shrinks, which is why tiny changes are refused); then q0's own rounding and five more
    operations (≤ 5u). Point = slope·p0/q0: q0's rounding plus 2u.
    """
    e0, e1 = _quantity_error(slope, p0, q0), _quantity_error(slope, p1, q1)
    rel_ib = (e0 + e1) / (slope * abs(p1 - p0)) + e0 / q0 + 5 * U
    rel_point = e0 / q0 + 2 * U
    return 2 * abs(point) * (rel_ib + rel_point)


def revenue_change_bound(b: float, p0: float, p1: float, q0: float, q1: float) -> float:
    """Twice the first-order bound on the rounding of TR1 − TR0 (each TR = P·Q, one product)."""
    e = p0 * _quantity_error(b, p0, q0) + p1 * _quantity_error(b, p1, q1)
    return 2 * (e + U * (p0 * q0 + p1 * q1) + U * abs(p1 * q1 - p0 * q0))


def _elastic_band(value: float) -> ElasticBand:
    m = abs(value)
    return "elastic" if m > 1 else "inelastic" if m < 1 else "unit elastic"


def _income_band(yed: float) -> IncomeBand:
    if yed < 0:
        return "inferior"
    if yed == 0:
        return "no income effect"
    return "luxury" if yed > 1 else "necessity"


def run(request: MarketInputs) -> MarketComputation:
    start = time.perf_counter()
    b, d = request.demand_slope, request.supply_slope
    before = _state(request.demand_intercept, b, request.supply_intercept, d)
    a, c = effective_intercepts(request)
    after = _state(a, b, c, d)
    p_star, q_star = after.equilibrium_price, after.equilibrium_quantity

    # The examined price and its shortage or surplus (E1).
    p0 = p_star + request.price_gap
    qd0 = core.quantity_demanded(a, b, p0)
    qs0 = core.quantity_supplied(c, d, p0)
    excess = qd0 - qs0
    band = clearing_bound(b, d, p0, max(qd0, qs0))
    situation = "equilibrium" if abs(excess) <= band else "shortage" if excess > 0 else "surplus"
    at_price = PriceState(
        price=p0,
        quantity_demanded=qd0,
        quantity_supplied=qs0,
        excess_demand=excess,
        quantity_traded=min(qd0, qs0),
        situation=situation,
    )

    # Elasticities (E2), each only where its quantities are positive.
    r = request.price_change_pct / 100
    p1 = p0 * (1 + r)
    s = request.income_change_pct / 100
    y0 = request.income
    y1 = y0 * (1 + s)
    if p1 == p0 or y1 == y0:  # unreachable inside the schema's bounds; a guard, not a rule
        raise ModelDomainError(
            "the price or income change rounds to nothing at this size: use larger values"
        )
    qd1 = core.quantity_demanded(a, b, p1)
    qs1 = core.quantity_supplied(c, d, p1)
    checks = [_clearing_check(a, b, c, d, p_star, q_star)]

    demand: DemandElasticity | None = None
    demand_note: str | None = None
    if qd0 > 0 and qd1 > 0:
        ped_point = core.point_price_elasticity(-b, p0, qd0)
        tr0, tr1 = core.total_revenue(p0, qd0), core.total_revenue(p1, qd1)
        demand = DemandElasticity(
            price_before=p0,
            price_after=p1,
            quantity_before=qd0,
            quantity_after=qd1,
            ped_ib=core.ib_elasticity(qd0, qd1, p0, p1),
            ped_ib_reverse=core.ib_elasticity(qd1, qd0, p1, p0),
            ped_midpoint=core.midpoint_elasticity(qd0, qd1, p0, p1),
            ped_point=ped_point,
            band=_elastic_band(ped_point),
            revenue_before=tr0,
            revenue_after=tr1,
            revenue_change=tr1 - tr0,
            unit_elastic_price=core.unit_elastic_price(a, b),
            max_revenue=core.max_revenue(a, b),
        )
        checks.append(_ib_point_check("ped_ib_equals_point", "PED", b, p0, p1, qd0, qd1, demand))
        checks.append(_revenue_check(b, demand))
    else:
        demand_note = (
            f"PED is not defined here: at P0 = {p0:.6g} or P1 = {p1:.6g} nothing is demanded "
            f"(the choke price is {after.choke_price:.6g}). Lower the price gap or the price "
            "change."
        )

    income: IncomeElasticity | None = None
    income_note: str | None = None
    q_income = core.quantity_demanded(a + request.income_effect * (y1 - y0), b, p0)
    if qd0 > 0 and q_income > 0:
        yed = core.ib_elasticity(qd0, q_income, y0, y1)
        income = IncomeElasticity(
            income_before=y0,
            income_after=y1,
            quantity_before=qd0,
            quantity_after=q_income,
            yed=yed,
            band=_income_band(yed),
        )
    else:
        income_note = (
            f"YED is not defined here: at the examined price {p0:.6g}, nothing is demanded at "
            "the starting income or at the new one. Lower the price gap, or make the income "
            "change or income effect smaller."
        )

    supply: SupplyElasticity | None = None
    supply_note: str | None = None
    if qs0 > 0 and qs1 > 0:
        pes_point = core.point_price_elasticity(d, p0, qs0)
        supply = SupplyElasticity(
            quantity_before=qs0,
            quantity_after=qs1,
            pes_ib=core.ib_elasticity(qs0, qs1, p0, p1),
            pes_midpoint=core.midpoint_elasticity(qs0, qs1, p0, p1),
            pes_point=pes_point,
            band=_elastic_band(pes_point),
        )
        checks.append(_ib_point_check("pes_ib_equals_point", "PES", d, p0, p1, qs0, qs1, supply))
    else:
        supply_note = (
            f"PES is not defined here: at P0 = {p0:.6g} or P1 = {p1:.6g} nothing is supplied "
            f"(supply starts at {after.supply_start_price:.6g}). Raise the price gap or make "
            "the price fall smaller."
        )

    summary = MarketSummary(
        equilibrium_price_before=before.equilibrium_price,
        equilibrium_quantity_before=before.equilibrium_quantity,
        equilibrium_price_after=p_star,
        equilibrium_quantity_after=q_star,
        examined_price=p0,
        excess_demand=excess,
        consumer_surplus_after=after.consumer_surplus,
        producer_surplus_after=after.producer_surplus,
        ped_ib=demand.ped_ib if demand else None,
        revenue_change=demand.revenue_change if demand else None,
        yed=income.yed if income else None,
        pes_ib=supply.pes_ib if supply else None,
    )
    top = 1.1 * max(before.choke_price, after.choke_price, p0, p1)
    return MarketComputation(
        before=before,
        after=after,
        at_price=at_price,
        demand_elasticity=demand,
        demand_elasticity_note=demand_note,
        income_elasticity=income,
        income_elasticity_note=income_note,
        supply_elasticity=supply,
        supply_elasticity_note=supply_note,
        diagram=_diagram(request, top),
        summary=summary,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1000.0,
    )


def _diagram(request: MarketInputs, top: float) -> MarketDiagram:
    b, d = request.demand_slope, request.supply_slope
    a0, c0 = request.demand_intercept, request.supply_intercept
    a1, c1 = effective_intercepts(request)
    prices = [top * k / (GRID_POINTS - 1) for k in range(GRID_POINTS)]
    return MarketDiagram(
        price=prices,
        demand_before=[core.quantity_demanded(a0, b, p) for p in prices],
        supply_before=[core.quantity_supplied(c0, d, p) for p in prices],
        demand_after=[core.quantity_demanded(a1, b, p) for p in prices],
        supply_after=[core.quantity_supplied(c1, d, p) for p in prices],
        revenue_after=[core.total_revenue(p, core.quantity_demanded(a1, b, p)) for p in prices],
    )


def _clearing_check(
    a: float, b: float, c: float, d: float, p_star: float, q_star: float
) -> ValidationCheck:
    gap = abs((a - b * p_star) - (c + d * p_star))
    bound = clearing_bound(b, d, p_star, q_star)
    return ValidationCheck(
        id="market_clears",
        label="C1 Qd = Qs at the new equilibrium price",
        value=gap,
        threshold=bound,
        passed=gap <= bound,
        kind="numerical_diagnostic",
        note="Exactly 0 in exact arithmetic (P* is where the lines cross); the threshold is "
        "twice the first-order rounding bound 8u(b + d)P* + 4uQ*, u = 2⁻⁵³.",
    )


def _ib_point_check(
    check_id: str,
    name: str,
    slope: float,
    p0: float,
    p1: float,
    q0: float,
    q1: float,
    result: DemandElasticity | SupplyElasticity,
) -> ValidationCheck:
    ib, point = (
        (result.ped_ib, result.ped_point)
        if isinstance(result, DemandElasticity)
        else (result.pes_ib, result.pes_point)
    )
    diff = abs(ib - point)
    bound = ib_vs_point_bound(slope, p0, p1, q0, q1, point)
    return ValidationCheck(
        id=check_id,
        label=f"C2 the IB {name} from P0 equals the slope form at P0",
        value=diff,
        threshold=bound,
        passed=diff <= bound,
        kind="exact_identity",
        note="A model identity of straight lines (proved in the plan): from P0, %ΔQ/%ΔP "
        "equals (dQ/dP)(P0/Q0) for any size of change. The threshold is twice the first-order "
        "rounding bound, which grows as the price change shrinks.",
    )


def _revenue_check(b: float, e: DemandElasticity) -> ValidationCheck:
    change = e.revenue_change
    bound = revenue_change_bound(
        b, e.price_before, e.price_after, e.quantity_before, e.quantity_after
    )
    label = "C3 total revenue moves as the midpoint PED says"
    if abs(change) <= bound:
        return ValidationCheck(
            id="revenue_rule",
            label=label,
            value=abs(change),
            threshold=None,
            passed=None,
            kind="informational",
            note="The revenue change is within rounding of 0 (the two prices sit either side "
            "of the unit-elastic price), so its sign is not tested.",
        )
    price_rise = e.price_after > e.price_before
    predicted_rise = price_rise == (abs(e.ped_midpoint) < 1)
    agrees = predicted_rise == (change > 0)
    return ValidationCheck(
        id="revenue_rule",
        label=label,
        value=0.0 if agrees else 1.0,
        threshold=0.0,
        passed=agrees,
        kind="exact_identity",
        note="A model identity (proved in the plan): TR1 − TR0 = (P1 − P0)(a − b(P0 + P1)), so "
        "revenue moves with the price exactly when |midpoint PED| < 1. Value 0 means the signs "
        "agree.",
    )
