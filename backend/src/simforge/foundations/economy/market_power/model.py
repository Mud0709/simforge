"""One run of IB module E14: a firm picks the output that earns it the most.

With straight-line demand and marginal cost everything is a crossing of two lines, so the results
are closed forms.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.market_power.schemas import (
    MarketPowerInputs,
    MarketPowerResult,
    MarketPowerSummary,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.market_power",
    version="1.0.0",
    name="Market power (IB Foundations)",
    description="The output and price that earn a firm the most, its profit and the welfare lost, "
    "for a monopoly, monopolistic competition and perfect competition.",
)
UNITS = {"quantity": "units a day", "price": "$", "profit": "$ a day", "welfare_loss": "$ a day"}
ASSUMPTIONS = [
    Assumption(
        id="straight",
        statement="Demand and marginal cost are straight lines with made-up numbers. Real curves "
        "bend, but the rule MR = MC is the same.",
    ),
    Assumption(
        id="profit",
        statement="The firm knows its demand and costs and only wants the largest profit.",
    ),
    Assumption(
        id="normal",
        statement="Costs include a normal profit: what the owners could earn elsewhere. So a "
        "profit of 0 is enough to stay in business.",
    ),
    Assumption(
        id="entry",
        statement="In the long run other firms enter while there is abnormal profit and leave "
        "while there are losses. In monopolistic competition that moves the firm's demand curve "
        "without changing its slope.",
    ),
    Assumption(
        id="same_costs",
        statement="The best output for society is found with the firm's own costs. A monopoly that "
        "is cheaper to run than many small firms would do better than this comparison says.",
    ),
    Assumption(
        id="one_price",
        statement="Every buyer pays the same price. If there is a shortage, the buyers who value "
        "the product most get it.",
    ),
]
EQUATIONS = [
    Equation(
        id="mr",
        text="MR = a − 2bQ, when P = a − bQ",
        meaning="To sell one more, the firm must cut the price of every unit, so marginal revenue "
        "falls twice as fast as the price.",
    ),
    Equation(
        id="rule", text="most profit where MR = MC", meaning="One more unit would add nothing."
    ),
    Equation(
        id="profit",
        text="profit = (P − AC) × Q",
        meaning="Above 0 it is abnormal profit, at 0 normal profit, below 0 a loss.",
    ),
    Equation(
        id="best",
        text="best for society where P = MC",
        meaning="Allocative efficiency: the last unit is worth just what it costs.",
    ),
]
METHOD_NOTE = "Exact crossings of straight lines, rounded only in the last digits."
NORMAL = 1e-9  # of revenue and cost: a profit this small is rounding, so it counts as 0
POINTS = 80


def run(r: MarketPowerInputs) -> KitRun[MarketPowerResult, MarketPowerSummary]:
    start = clock()
    b, c, d, fixed = r.demand_slope, r.first_cost, r.cost_rise, r.fixed_cost
    perfect = r.market == "perfect"
    long_run = r.horizon == "long" and r.market != "monopoly"
    a = r.top_price
    if long_run and not perfect:
        a = c + 2 * math.sqrt(fixed * (b + d))  # demand just touches average cost

    def cost(q: float) -> float:
        return fixed + c * q + d * q * q

    capped, shortage = False, 0.0
    if perfect:
        price = c + 2 * math.sqrt(fixed * d) if long_run else r.market_price
        quantity = max(0.0, (price - c) / (2 * d))
        marginal_revenue = price
    else:
        quantity = (a - c) / (2 * (b + d))
        price = a - b * quantity
        if r.market == "monopoly" and r.rule == "cap" and r.price_cap < price:
            capped, price = True, r.price_cap
            wanted = (a - price) / b
            quantity = min(wanted, max(0.0, (price - c) / (2 * d)))
            shortage = wanted - quantity
        marginal_revenue = a - 2 * b * quantity

    marginal_cost = c + 2 * d * quantity
    revenue, total = price * quantity, cost(quantity)
    profit = revenue - total
    if abs(profit) <= NORMAL * (revenue + total):
        profit = 0.0
    if perfect:
        best = best_price = surplus = elasticity = None
        loss = 0.0
    else:
        best = (a - c) / (b + 2 * d)
        best_price = a - b * best
        loss = max(0.0, (a - b * quantity - marginal_cost) * (best - quantity) / 2)
        surplus = (a - price) * quantity - b * quantity * quantity / 2
        # At the price that this many buyers would pay.
        elasticity = (a - b * quantity) / (b * quantity) if quantity > 0 else None
    result = MarketPowerResult(
        quantity=quantity,
        price=price,
        marginal_revenue=marginal_revenue,
        marginal_cost=marginal_cost,
        average_cost=total / quantity if quantity > 0 else None,
        revenue=revenue,
        total_cost=total,
        profit=profit,
        profit_kind="normal" if profit == 0 else "abnormal" if profit > 0 else "loss",
        top_price=None if perfect else a,
        capped=capped,
        shortage=shortage,
        best_quantity=best,
        best_price=best_price,
        welfare_loss=loss,
        consumer_surplus=surplus,
        elasticity=elasticity,
    )

    def income(q: float) -> float:
        """Revenue from selling q units, at the highest price that sells them all."""
        each = price if perfect else a - b * q
        return q * (min(each, r.price_cap) if capped else each)

    size = revenue + total
    checks = []
    if quantity > 0:
        # The profit is a parabola (or a piece of one): no output nearby may do better.
        near = max(
            income(q) - cost(q) for q in (quantity * (1 - s / 50) for s in range(-50, 51)) if q >= 0
        )
        checks.append(
            check(
                "best_output",
                "No other output earns more",
                max(near, revenue - total),
                revenue - total,
                size,
                "The profit worked out again at 100 other outputs, from 0 to twice as much.",
            )
        )
    if not perfect and not capped:
        checks.append(
            check(
                "mr_mc",
                "Marginal revenue equals marginal cost",
                marginal_revenue,
                marginal_cost,
                a + c,
                "Both at the chosen output.",
            )
        )
    if best is not None and best_price is not None:
        checks.append(
            check(
                "p_mc",
                "At the best output for society, price equals marginal cost",
                best_price,
                c + 2 * d * best,
                a + c,
                "Demand and marginal cost at that output.",
            )
        )
    if long_run:
        checks.append(
            check(
                "normal_profit",
                "In the long run there is only normal profit",
                revenue,
                total,
                size,
                "Revenue against cost.",
            )
        )

    reach = 1.6 * quantity if perfect else a / b
    if perfect and quantity == 0:
        reach = 2 * math.sqrt(fixed / d)
    qs = [reach * i / POINTS for i in range(POINTS + 1)]
    ceiling = 1.5 * max(a, price, c) if not perfect else 2.5 * max(price, c)
    average = [(q, cost(q) / q) for q in qs if q > 0 and cost(q) / q <= ceiling]
    marginal = [q for q in (0.0, reach) if c + 2 * d * q <= ceiling]
    if len(marginal) < 2:
        marginal = [0.0, (ceiling - c) / (2 * d)]
    lines = []
    if quantity > 0:
        ac = total / quantity
        lines.append(
            Line(
                id="profit" if profit >= 0 else "loss",
                label="Profit" if profit >= 0 else "Loss",
                x=[0.0, quantity, quantity, 0.0],
                y=[price, price, ac, ac],
            )
        )
        if best is not None and best_price is not None and best - quantity > 1e-9 * best:
            lines.append(
                Line(
                    id="welfare",
                    label="Welfare lost",
                    x=[quantity, best, quantity],
                    y=[a - b * quantity, best_price, marginal_cost],
                )
            )
    if perfect:
        lines.append(Line(id="demand", label="Price", x=[0.0, reach], y=[price, price]))
    else:
        lines += [
            Line(id="demand", label="Demand", x=[0.0, reach], y=[a, 0.0]),
            Line(id="mr", label="Marginal revenue", x=[0.0, reach / 2], y=[a, 0.0]),
        ]
    lines.append(
        Line(id="mc", label="Marginal cost", x=marginal, y=[c + 2 * d * q for q in marginal])
    )
    if len(average) > 1:
        lines.append(
            Line(
                id="ac",
                label="Average cost",
                x=[q for q, _ in average],
                y=[v for _, v in average],
            )
        )
    if capped:
        lines.append(Line(id="cap", label="Price limit", x=[0.0, reach], y=[price, price]))
    lines.append(Line(id="choice", label="What the firm does", x=[quantity], y=[price]))
    if best is not None and best_price is not None:
        lines.append(Line(id="best", label="Best for society", x=[best], y=[best_price]))
    tried = [min(reach, 2 * max(quantity, reach / 8)) * i / POINTS for i in range(POINTS + 1)]
    lines += [
        Line(id="revenues", label="Revenue", x=tried, y=[income(q) for q in tried]),
        Line(id="costs", label="Total cost", x=tried, y=[cost(q) for q in tried]),
        Line(
            id="profits",
            label="Profit at each output",
            x=tried,
            y=[income(q) - cost(q) for q in tried],
        ),
        Line(id="most", label="Most profit", x=[quantity], y=[revenue - total]),
    ]
    summary = MarketPowerSummary(
        market=r.market,
        quantity=quantity,
        price=price,
        profit=profit,
        profit_kind=result.profit_kind,
        welfare_loss=loss,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
