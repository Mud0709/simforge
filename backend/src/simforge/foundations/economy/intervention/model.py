"""One run of the IB intervention lab (Track A, step A3; catalogue E3): a specific tax, a
specific subsidy, a maximum price or a minimum price on a straight-line market, with surpluses,
government revenue or spending, deadweight loss and incidence, and the per-run checks.

Pure computation: no HTTP, no database. Every number is a closed form evaluated with + - * /,
min and max on Python floats, each correctly rounded (IEEE 754), so a run gives the same bits on
any CPU (plan D8). The market arithmetic is A1's core, reused unchanged.
"""

# ruff: noqa: RUF001, RUF002, RUF003 (maths symbols are the model's notation)

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.intervention.schemas import (
    Allocation,
    FloorLoss,
    Incidence,
    InterventionDiagram,
    InterventionInputs,
    InterventionSummary,
    MinimumWage,
    OutcomeState,
    PercentageTax,
    PriceCeiling,
    PriceFloor,
    Subsidy,
    Tax,
)
from simforge.foundations.economy.market import core

MODEL_INFO = ModelInfo(
    id="economy.foundations.intervention",
    version="1.0.0",
    name="Taxes, subsidies and price controls (IB Foundations)",
    description="A tax (per unit or a percentage), a subsidy, a maximum or minimum price, or a "
    "minimum wage, on a straight-line market:"
    " the prices buyers pay and sellers keep, shortages and surpluses, consumer and "
    "producer surplus, government revenue or spending, deadweight loss and who bears a tax. "
    "Every number is a closed form.",
)

U = 2.0**-53  # unit roundoff of a float (binary64)
GRID_POINTS = 101

UNITS: dict[str, str] = {
    "quantity": "units of the good per period",
    "price": "currency units per unit of the good",
    "per_unit": "currency units per unit of the good",
    "slope": "units of the good per currency unit of price",
    "surplus": "currency units per period",
    "money": "currency units per period",
    "share": "fraction of the per-unit amount (0 to 1)",
    "elasticity": "dimensionless",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="perfect_competition",
        statement="One good in a perfectly competitive market: many buyers and sellers, all "
        "price takers. Ceteris paribus: only the intervention changes.",
    ),
    Assumption(
        id="linear_curves",
        statement="Demand and supply are straight lines, Qd = a − bP and Qs = c + dP, ending at "
        "the axes. The IB guide reasons with diagrams; the equations are a modelling choice "
        "that makes every number exact.",
    ),
    Assumption(
        id="surplus_welfare",
        statement="Welfare is consumer surplus + producer surplus + the government's balance, "
        "every buyer, seller and taxpayer weighted equally (partial equilibrium). With c > 0 "
        "the first c units are treated as costing nothing to supply, as in the market lab.",
    ),
    Assumption(
        id="no_admin_costs",
        statement="No administration, enforcement or compliance costs, no tax evasion and no "
        "effects on other markets.",
    ),
    Assumption(
        id="percentage_base",
        statement="A percentage (ad valorem) tax is a percentage of the price before tax, the "
        "price sellers keep, as with VAT or GST. The other taxes and the subsidy are specific: "
        "a fixed amount per unit.",
    ),
    Assumption(
        id="efficient_rationing",
        statement="Under a binding maximum price the scarce units go to the buyers who value "
        "them most. Any other allocation (queues, chance, favouritism) loses more surplus, so "
        "the loss shown is the smallest a ceiling can cause and the consumers' gain the "
        "largest. Parallel (black) markets are not modelled.",
    ),
    Assumption(
        id="floor_purchase",
        statement="Under a binding minimum price producers sell all they supply at the floor; "
        "the government buys the surplus at the floor price and the bought units give no value "
        "(stored or destroyed). Storage costs, exports and giving the surplus away are not "
        "modelled.",
    ),
    Assumption(
        id="wage_surplus",
        statement="Under a minimum wage the good is labour: employers are the buyers and workers "
        "the sellers. Nobody buys the surplus, so it is workers who want a job at that wage and "
        "cannot find one. The jobs go to the workers willing to work for least, so the welfare "
        "lost is the smallest a wage floor can cause. An employer with the power to set wages "
        "(a monopsony) would give a different answer and is not modelled.",
    ),
    Assumption(
        id="comparative_statics",
        statement="Comparative statics: the lab compares the market with and without the "
        "intervention and does not model the path between them.",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(id="demand", text="Qd = a − bP", meaning="Demand: a straight line (b > 0)."),
    Equation(id="supply", text="Qs = c + dP", meaning="Supply: a straight line (d > 0)."),
    Equation(
        id="tax",
        text="Pc = P* + t·d/(b + d),  Pp = Pc − t,  Qt = Q* − t·bd/(b + d)",
        meaning="A tax t shifts supply up by t: buyers pay Pc, sellers keep Pp.",
    ),
    Equation(
        id="percentage_tax",
        text="Pp = (a − c)/(b(1 + r) + d),  Pc = (1 + r)Pp,  t = r·Pp",
        meaning="A tax of r (40% is r = 0.4) of the sellers' price: the gap between the curves "
        "grows with the price. The outcome is that of a fixed tax of t per unit.",
    ),
    Equation(
        id="subsidy",
        text="Pc = P* − s·d/(b + d),  Pp = Pc + s,  Qs = Q* + s·bd/(b + d)",
        meaning="A subsidy s shifts supply down by s.",
    ),
    Equation(
        id="incidence",
        text="consumers' share = d/(b + d) = PES/(PES + |PED|)",
        meaning="The side with the less elastic curve bears more of a tax (point elasticities "
        "at the free equilibrium).",
    ),
    Equation(
        id="tax_loss",
        text="DWL = ½·t·(Q* − Qt) = t²·bd/(2(b + d))",
        meaning="The welfare lost on the units no longer traded; for a subsidy, ½·s·(Qs − Q*).",
    ),
    Equation(
        id="controls",
        text="shortage = Qd(Pmax) − Qs(Pmax);  surplus bought = Qs(Pf) − Qd(Pf)",
        meaning="A ceiling binds below P*, a floor above P*; the short side is traded.",
    ),
    Equation(
        id="minimum_wage",
        text="workers without a job = Qs(Wmin) − Qd(Wmin)",
        meaning="A minimum wage binds above the free-market wage; employers decide how many "
        "are hired.",
    ),
    Equation(
        id="welfare",
        text="W = CS + PS + government balance,  DWL = W* − W",
        meaning="Deadweight loss is the free-market welfare that no one receives.",
    ),
]

METHOD_NOTE = (
    "Exact formulas (closed forms), evaluated in floating point: every number is the formula "
    "beside it, rounded only in the last digits. Prices come from solving the shifted curves; "
    "surpluses are areas on the price axis; the checks recompute the deadweight loss as the "
    "value of what is consumed minus the cost of what is produced."
)


@dataclass(frozen=True, slots=True)
class InterventionComputation:
    before: OutcomeState
    after: OutcomeState
    binding: bool
    allocation: Allocation
    incidence: Incidence | None
    floor_loss: FloorLoss | None
    diagram: InterventionDiagram
    summary: InterventionSummary
    checks: list[ValidationCheck]
    elapsed_ms: float


# --- Welfare as value minus cost on the quantity axis (used by the checks) ------------------


def value_of(a: float, b: float, q: float) -> float:
    """V(q): the area under inverse demand (a − x)/b from 0 to q, (aq − q²/2)/b."""
    return (a * q - q * q / 2) / b


def cost_of(c: float, d: float, q: float) -> float:
    """C(q): the area under inverse supply max(0, (x − c)/d) from 0 to q."""
    if c <= 0:
        return (q * q / 2 - c * q) / d
    return 0.0 if q <= c else (q - c) * (q - c) / (2 * d)


def scales(request: InterventionInputs) -> tuple[float, float]:
    """The price and quantity scales of the rounding bounds.

    Every price is a few correctly rounded operations on terms no larger than Sp (intercept
    ratios, the per-unit amount or the controlled price), so its absolute error is a few u·Sp
    even where the result is small; a quantity is a − bP or c + dP, so its error is a few u·Sq;
    money is a product or difference of products, a few u·Sp·Sq.
    """
    a, b = request.demand_intercept, request.demand_slope
    c, d = request.supply_intercept, request.supply_slope
    iv = request.intervention
    if isinstance(iv, Tax | Subsidy):
        amount = iv.per_unit
    elif isinstance(iv, PercentageTax):
        amount = 0.0  # the tax per unit is below Pc, so below a/b, which is counted already
    else:
        amount = iv.wage if isinstance(iv, MinimumWage) else iv.price
    sp = (abs(a) + abs(c)) / (b + d) + a / b + abs(c) / d + amount
    sq = abs(a) + abs(c) + (b + d) * sp
    return sp, sq


def _state(
    a: float,
    b: float,
    c: float,
    d: float,
    *,
    pc: float,
    pp: float,
    qd: float,
    qs: float,
    traded: float,
    cs: float,
    gov: float,
    w0: float | None,
    ps: float | None = None,
) -> OutcomeState:
    sold = qs if ps is None else traded  # a wage floor's surplus stays unsold
    if ps is None:
        ps = core.producer_surplus(c, d, pp, qs)
    total = cs + ps + gov
    return OutcomeState(
        consumer_price=pc,
        producer_price=pp,
        quantity_demanded=qd,
        quantity_supplied=qs,
        quantity_traded=traded,
        excess_demand=qd - qs,
        consumer_expenditure=pc * traded,
        producer_revenue=pp * sold,
        government_balance=gov,
        consumer_surplus=cs,
        producer_surplus=ps,
        total_welfare=total,
        deadweight_loss=0.0 if w0 is None else w0 - total,
    )


def _shifted(
    a: float, b: float, c: float, d: float, t: float, side: str
) -> tuple[float, float, float]:
    """(Pc, Pp, Q) for a per-unit tax t (a subsidy is t < 0), levied on one side.

    Sellers: supply becomes c + d(P − t), so the crossing gives the consumers' price Pc.
    Buyers: demand becomes a − b(P + t), so the crossing gives the producers' price Pp.
    """
    if side == "sellers":
        pc, q = core.equilibrium(a, b, c - d * t, d)
        return pc, pc - t, q
    pp, q = core.equilibrium(a - b * t, b, c, d)
    return pp + t, pp, q


def run(request: InterventionInputs) -> InterventionComputation:
    start = time.perf_counter()
    a, b = request.demand_intercept, request.demand_slope
    c, d = request.supply_intercept, request.supply_slope
    iv = request.intervention
    sp, sq = scales(request)

    p0, q0 = core.equilibrium(a, b, c, d)
    cs0 = core.consumer_surplus(a, b, p0, q0)
    before = _state(a, b, c, d, pc=p0, pp=p0, qd=q0, qs=q0, traded=q0, cs=cs0, gov=0.0, w0=None)
    w0 = before.total_welfare

    incidence: Incidence | None = None
    floor_loss: FloorLoss | None = None
    checks: list[ValidationCheck] = []
    binding = True

    if isinstance(iv, Tax | Subsidy | PercentageTax):
        is_tax = not isinstance(iv, Subsidy)
        if isinstance(iv, PercentageTax):
            rate = iv.percent / 100
            pp, q = core.equilibrium(a, b * (1 + rate), c, d)
            pc, t = (1 + rate) * pp, rate * pp
        else:
            t = iv.per_unit if is_tax else -iv.per_unit
            pc, pp, q = _shifted(a, b, c, d, t, iv.levied_on)
        after = _state(
            a,
            b,
            c,
            d,
            pc=pc,
            pp=pp,
            qd=q,
            qs=q,
            traded=q,
            cs=core.consumer_surplus(a, b, pc, q),
            gov=t * q,
            w0=w0,
        )
        allocation: Allocation = "under" if is_tax else "over"
        share = (pc - p0) / t  # (Pc − P*)/t, or (P* − Pc)/s for a subsidy (t = −s)
        ped = core.point_price_elasticity(-b, p0, q0)
        pes = core.point_price_elasticity(d, p0, q0)
        incidence = Incidence(
            consumer_share=share,
            producer_share=1 - share,
            ped_point=ped,
            pes_point=pes,
            elasticity_form=pes / (pes + abs(ped)),
        )
        direct = abs(t) * (abs(t) * b * d / (b + d)) / 2  # t(Q* − Qt)/2, no cancellation
        checks.append(_loss_check(a, b, c, d, q0, after, q, q, sp, sq, direct))
        if isinstance(iv, PercentageTax):
            same = _shifted(a, b, c, d, t, "sellers")
            checks.append(_levy_check(same, (pc, pp, q), b, d, sp, sq, percentage=True))
        else:
            other = "buyers" if iv.levied_on == "sellers" else "sellers"
            checks.append(_levy_check(_shifted(a, b, c, d, t, other), (pc, pp, q), b, d, sp, sq))
        checks.append(_share_check(share, b, d, sp, abs(t)))
    else:
        p = iv.wage if isinstance(iv, MinimumWage) else iv.price
        qd = core.quantity_demanded(a, b, p)
        qs = core.quantity_supplied(c, d, p)
        is_ceiling = isinstance(iv, PriceCeiling)
        # Plan D4: bind by the sign of Qd − Qs at the controlled price, never by comparing
        # the price with a rounded P*.
        binding = qd - qs > 0 if is_ceiling else qd - qs < 0
        if not binding:
            after, allocation = before, "none"
        elif is_ceiling:
            # Efficient rationing (D5): the Qs units go to the highest-value buyers, so CS is the
            # trapezium between demand and Pmax over [0, Qs].
            cs = qs * ((a / b - p) + ((a - qs) / b - p)) / 2
            after = _state(a, b, c, d, pc=p, pp=p, qd=qd, qs=qs, traded=qs, cs=cs, gov=0.0, w0=w0)
            allocation = "under"
        elif isinstance(iv, MinimumWage):
            # Nobody buys the surplus: Qd are hired, the workers with the lowest supply price.
            after = _state(
                a,
                b,
                c,
                d,
                pc=p,
                pp=p,
                qd=qd,
                qs=qs,
                traded=qd,
                cs=core.consumer_surplus(a, b, p, qd),
                gov=0.0,
                w0=w0,
                ps=p * qd - cost_of(c, d, qd),
            )
            allocation = "under"
        else:
            after = _state(
                a,
                b,
                c,
                d,
                pc=p,
                pp=p,
                qd=qd,
                qs=qs,
                traded=qd,
                cs=core.consumer_surplus(a, b, p, qd),
                gov=-p * (qs - qd),
                w0=w0,
            )
            allocation = "over"
            lost = (value_of(a, b, q0) - value_of(a, b, qd)) - (
                cost_of(c, d, q0) - cost_of(c, d, qd)
            )
            floor_loss = FloorLoss(
                lost_consumption=lost,
                wasted_production=cost_of(c, d, qs) - cost_of(c, d, qd),
            )
        consumed = after.quantity_traded
        bought_up = binding and isinstance(iv, PriceFloor)
        produced = after.quantity_supplied if bought_up else consumed
        checks.append(_loss_check(a, b, c, d, q0, after, consumed, produced, sp, sq, None))
        checks.append(_excess_check(a, b, c, d, p0, p, after, sq, binding))

    shifted_by = (
        (iv.per_unit if isinstance(iv, Tax) else -iv.per_unit)
        if isinstance(iv, Tax | Subsidy)
        else None
    )
    turned_by = 1 + iv.percent / 100 if isinstance(iv, PercentageTax) else None
    diagram = _diagram(a, b, c, d, max(a, after.quantity_supplied), shifted_by, turned_by)
    summary = InterventionSummary(
        kind=iv.kind,
        binding=binding,
        consumer_price=after.consumer_price,
        producer_price=after.producer_price,
        quantity_traded=after.quantity_traded,
        excess_demand=after.excess_demand,
        consumer_surplus=after.consumer_surplus,
        producer_surplus=after.producer_surplus,
        government_balance=after.government_balance,
        deadweight_loss=after.deadweight_loss,
        consumer_share=None if incidence is None else incidence.consumer_share,
    )
    return InterventionComputation(
        before=before,
        after=after,
        binding=binding,
        allocation=allocation,
        incidence=incidence,
        floor_loss=floor_loss,
        diagram=diagram,
        summary=summary,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1000,
    )


def _diagram(
    a: float,
    b: float,
    c: float,
    d: float,
    top: float,
    shifted_by: float | None,
    turned_by: float | None,
) -> InterventionDiagram:
    qs = [top * k / (GRID_POINTS - 1) for k in range(GRID_POINTS)]
    demand = [max((a - q) / b, 0.0) for q in qs]
    supply = [max((q - c) / d, 0.0) for q in qs]
    shifted = None
    if shifted_by is not None:
        shifted = [max(p + shifted_by, 0.0) for p in supply]
    elif turned_by is not None:
        shifted = [p * turned_by for p in supply]
    return InterventionDiagram(
        quantity=qs,
        demand_price=demand,
        supply_price=supply,
        shifted_price=shifted,
    )


def _loss_check(
    a: float,
    b: float,
    c: float,
    d: float,
    q0: float,
    after: OutcomeState,
    consumed: float,
    produced: float,
    sp: float,
    sq: float,
    direct: float | None,
) -> ValidationCheck:
    accounting = after.deadweight_loss
    value_cost = (value_of(a, b, q0) - value_of(a, b, consumed)) - (
        cost_of(c, d, q0) - cost_of(c, d, produced)
    )
    diff = abs(accounting - value_cost)
    if direct is not None:
        diff = max(diff, abs(accounting - direct))
    bound = 64 * U * sp * sq
    label = "C1 deadweight loss two ways"
    note = (
        "The loss from the surplus accounting (W* − CS − PS − government balance) against the "
        "value of what is consumed minus the cost of what is produced"
        + (", and against ½·t·(Q* − Qt)" if direct is not None else "")
        + ". The threshold is an engineering rounding bound, 64u × the price scale × the "
        "quantity scale (u = 2⁻⁵³): each money term is a few correctly rounded products of "
        "terms of those sizes."
    )
    # Compared unless both forms are within rounding of 0, so a wrong accounting beside a
    # tiny true loss still fails.
    if max(abs(value_cost), abs(accounting)) <= bound:
        return ValidationCheck(
            id="deadweight_loss_two_ways",
            label=label,
            value=diff,
            threshold=None,
            passed=None,
            kind="informational",
            note="The loss is within rounding of 0 (no binding intervention, or one too small "
            "to resolve), so the two forms are not compared. " + note,
        )
    return ValidationCheck(
        id="deadweight_loss_two_ways",
        label=label,
        value=diff,
        threshold=bound,
        passed=diff <= bound,
        kind="exact_identity",
        note=note,
    )


def _levy_check(
    other: tuple[float, float, float],
    shown: tuple[float, float, float],
    b: float,
    d: float,
    sp: float,
    sq: float,
    *,
    percentage: bool = False,
) -> ValidationCheck:
    diff = max(
        abs(other[0] - shown[0]), abs(other[1] - shown[1]), abs(other[2] - shown[2]) / (b + d)
    )
    bound = 32 * U * (sp + sq / (b + d))
    return ValidationCheck(
        id="same_as_fixed_tax" if percentage else "levy_side_equivalence",
        label="C2 a fixed tax of the same amount per unit gives the same outcome"
        if percentage
        else "C2 levying on the other side gives the same outcome",
        value=diff,
        threshold=bound,
        passed=diff <= bound,
        kind="exact_identity",
        note=(
            "A model identity: at the outcome the percentage takes t = r·Pp per unit, and a fixed "
            "tax of that t leads to the same prices. It is solved separately; "
            if percentage
            else "A model identity (proved in the plan): shifting demand down by t or supply up "
            "by t gives the same two equations. The other side is solved separately; "
        )
        + "the value is the largest price difference (a quantity difference divided by b + d). "
        "The threshold is "
        "an engineering rounding bound, 32u × (price scale + quantity scale/(b + d)).",
    )


def _share_check(share: float, b: float, d: float, sp: float, amount: float) -> ValidationCheck:
    expected = d / (b + d)
    diff = abs(share - expected)
    bound = 32 * U * sp / amount + 4 * U
    label = "C3 consumers' share of the amount = d/(b + d)"
    note = (
        "A model identity of straight lines (proved in the plan): the consumers' share, from "
        "the solved prices, against the slope form d/(b + d). The share divides a price "
        "difference by the amount, so its rounding bound 32u × price scale/amount grows as the "
        "amount shrinks."
    )
    if bound >= 0.25:
        return ValidationCheck(
            id="incidence_share",
            label=label,
            value=diff,
            threshold=None,
            passed=None,
            kind="informational",
            note="The amount is too small beside the prices for the share to be resolved. " + note,
        )
    return ValidationCheck(
        id="incidence_share",
        label=label,
        value=diff,
        threshold=bound,
        passed=diff <= bound,
        kind="exact_identity",
        note=note,
    )


def _excess_check(
    a: float,
    b: float,
    c: float,
    d: float,
    p0: float,
    p: float,
    after: OutcomeState,
    sq: float,
    binding: bool,
) -> ValidationCheck:
    label = "C4 shortage or surplus at the controlled price"
    if not binding:
        return ValidationCheck(
            id="shortage_or_surplus",
            label=label,
            value=0.0,
            threshold=None,
            passed=None,
            kind="informational",
            note="The control does not bind, so the market clears at P* and there is no "
            "shortage or surplus to check.",
        )
    # Binding, so the price lies inside both curves (D3, D4) and neither quantity is clamped.
    qd = core.quantity_demanded(a, b, p)
    qs = core.quantity_supplied(c, d, p)
    direct = qd - qs
    identity = (b + d) * (p0 - p)  # Qd − Qs = (a − c) − (b + d)P = (b + d)(P* − P)
    # The larger of the two discrepancies: the identity, and the traded quantity against the
    # short side (a finite value, so a failing run still reports how far off it is).
    diff = max(abs(direct - identity), abs(after.quantity_traded - min(qd, qs)))
    bound = 32 * U * sq
    return ValidationCheck(
        id="shortage_or_surplus",
        label=label,
        value=diff,
        threshold=bound,
        passed=diff <= bound,
        kind="exact_identity",
        note="Qd − Qs at the controlled price against the identity (b + d)(P* − P), and the "
        "quantity traded is the short side. The threshold is an "
        "engineering rounding bound, 32u × the quantity scale.",
    )
