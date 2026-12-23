"""One run of IB module E4: a market with a side effect on other people, and a policy.

Pure computation with + - * / and comparisons only.
"""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy import lines
from simforge.foundations.economy.externalities.schemas import (
    ExternalitiesInputs,
    ExternalitiesResult,
    ExternalitiesSummary,
    Outcome,
)
from simforge.foundations.economy.market import core
from simforge.foundations.kit import ROUNDING, KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.externalities",
    version="1.0.0",
    name="Externalities (IB Foundations)",
    description="A competitive market whose good harms or helps other people: the market "
    "quantity, the best quantity for everyone, the welfare loss between them, and what a tax, a "
    "subsidy or tradable permits do about it.",
)
UNITS = {"quantity": "units per period", "price": "$ per unit", "welfare": "$ per period"}
ASSUMPTIONS = [
    Assumption(
        id="competitive",
        statement="A competitive market with straight demand and supply lines, and nothing else "
        "wrong with it. The IB guide uses diagrams; the equations are SimForge's choice.",
    ),
    Assumption(
        id="known_constant",
        statement="Every unit does the same harm or good to others, it can be measured in money, "
        "and the government knows it. In reality that is the hard part: the guide lists measuring "
        "externalities as a main problem for these policies.",
    ),
    Assumption(
        id="costless",
        statement="Policies cost nothing to run and nobody cheats. Tradable permits end up with "
        "those who value them most.",
    ),
    Assumption(
        id="equal_weights",
        statement="Welfare adds up everyone's gains and losses, a dollar counting the same for "
        "all: buyers, sellers, the government and the people affected.",
    ),
]
EQUATIONS = [
    Equation(id="mpb", text="MPB = (a − Q)/b", meaning="Marginal private benefit: demand."),
    Equation(id="mpc", text="MPC = (Q − c)/d", meaning="Marginal private cost: supply."),
    Equation(
        id="social",
        text="MSC = MPC ± external cost or benefit,  MSB = MPB ± external cost or benefit",
        meaning="Production side effects move the cost curve, consumption ones the benefit curve.",
    ),
    Equation(id="best", text="MSB = MSC", meaning="The social optimum: the best quantity."),
    Equation(
        id="loss",
        text="welfare loss = ½ × (external amount) × (Q_market − Q_best)",
        meaning="The triangle between MSB and MSC, for the free market (HL).",
    ),
]
METHOD_NOTE = (
    "Exact formulas for straight lines, rounded only in the last digits. The results are "
    "consequences of the model, not evidence about a real market."
)

HALVINGS = 200


def _bisect_optimum(r: ExternalitiesInputs) -> float:
    """Where MSB meets MSC, found by halving the gap: it uses the curves, not the formula."""
    a, b, c, d = r.curves
    e = r.sign * r.external_amount

    def net(q: float) -> float:
        return float(lines.value(a, b, q) - lines.cost(c, d, q) + e)

    low, high = 0.0, 2.0 * a
    for _ in range(HALVINGS):
        mid = (low + high) / 2
        if net(mid) > 0:
            low = mid
        else:
            high = mid
    return (low + high) / 2


def run(r: ExternalitiesInputs) -> KitRun[ExternalitiesResult, ExternalitiesSummary]:
    start = clock()
    a, b, c, d = r.curves
    k = lines.wedge_effect(b, d)
    e = r.sign * r.external_amount
    _, q_market = core.equilibrium(a, b, c, d)
    q_best = q_market + e * k

    q_after, revenue = q_market, 0.0
    if r.policy == "tax":
        q_after = q_market - r.policy_rate * k
        revenue = r.policy_rate * q_after
    elif r.policy == "subsidy":
        q_after = q_market + r.policy_rate * k
        revenue = -(r.policy_rate * q_after)
    elif r.policy == "permits":
        q_after = min(r.permit_quantity, q_market)
    permit_price = (q_market - q_after) / k if r.policy == "permits" else 0.0

    def outcome(q: float) -> Outcome:
        gap = q - q_best
        if abs(gap) <= ROUNDING * a:  # a policy that hits the target: the rest is rounding
            gap = 0.0
        return Outcome(
            quantity=q,
            buyers_pay=max(lines.value(a, b, q), 0.0),
            sellers_get=lines.cost(c, d, q),
            external_total=e * q,
            welfare_loss=gap * gap / k / 2,
        )

    result = ExternalitiesResult(
        market=outcome(q_market),
        best=outcome(q_best),
        after=outcome(q_after),
        government_revenue=revenue,
        permit_price=permit_price,
        permit_value=permit_price * q_after,
        best_rate=r.external_amount,
        binding=q_after != q_market,
    )

    def welfare(q: float) -> float:
        """Area between benefit and cost, side effect included, from 0 to q (a trapezium)."""
        first = lines.value(a, b, 0.0) - lines.cost(c, d, 0.0) + e
        last = lines.value(a, b, q) - lines.cost(c, d, q) + e
        return float((first + last) * q / 2)

    height = a / b - c / d + r.external_amount
    widest = max(q_market, q_best, q_after)
    checks = [
        check(
            "optimum_on_curves",
            "The best quantity is where MSB meets MSC",
            q_best,
            _bisect_optimum(r),
            a + k * height,
            "The formula against a search along the two curves.",
            kind="numerical_diagnostic",
        ),
        check(
            "loss_is_missing_welfare",
            "Welfare loss = best welfare − actual welfare",
            result.after.welfare_loss,
            welfare(q_best) - welfare(q_after),
            (height + a / k) * widest,
            "The triangle against total welfare measured as an area at both quantities.",
        ),
    ]
    summary = ExternalitiesSummary(
        externality=r.externality,
        policy=r.policy,
        market_quantity=q_market,
        best_quantity=q_best,
        quantity_after=q_after,
        welfare_loss_before=result.market.welfare_loss,
        welfare_loss_after=result.after.welfare_loss,
        government_revenue=revenue,
        permit_price=permit_price,
    )
    return KitRun(result, summary, _lines(r, result), checks, clock() - start)


def _lines(r: ExternalitiesInputs, s: ExternalitiesResult) -> list[Line]:
    a, b, c, d = r.curves
    e = r.sign * r.external_amount
    end = min(a, 1.35 * max(s.market.quantity, s.best.quantity, s.after.quantity))
    production = r.externality.endswith("production")
    social_benefit = 0.0 if production else e
    social_cost = -e if production else 0.0

    def msb(q: float) -> float:
        return float(lines.value(a, b, q) + social_benefit)

    def msc(q: float) -> float:
        return float(lines.cost(c, d, q) + social_cost)

    q0, q1 = s.after.quantity, s.best.quantity
    out = []
    if s.after.welfare_loss > 0:
        out.append(lines.dot("loss", "Welfare lost", (q0, msb(q0)), (q1, msb(q1)), (q0, msc(q0))))
    benefit = "Benefit to buyers (MPB)" if not production else "Benefit (MPB = MSB)"
    private = "Cost to sellers (MPC)" if production else "Cost (MPC = MSC)"
    out += [
        lines.straight("mpb", benefit, a / b, -1 / b, end),
        lines.straight("mpc", private, -c / d, 1 / d, end),
    ]
    if production:
        out.append(
            lines.straight("msc", "Cost to everyone (MSC)", -c / d - e, 1 / d, end, below_zero=True)
        )
    else:
        out.append(
            lines.straight(
                "msb", "Benefit to everyone (MSB)", a / b + e, -1 / b, end, below_zero=True
            )
        )
    out += [
        lines.dot("market", "Free market", (s.market.quantity, s.market.buyers_pay)),
        lines.dot("best", "Best for everyone", (q1, msb(q1))),
    ]
    if s.binding:
        out.append(
            lines.dot(
                "after", "With the policy", (q0, s.after.buyers_pay), (q0, s.after.sellers_get)
            )
        )
    return out
