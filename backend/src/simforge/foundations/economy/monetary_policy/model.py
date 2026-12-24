"""One run of IB module E10: an interest rate changes, and with it spending, output and prices.

The AD-AS part is the AD-AS module's own run (E5) on the spending this policy brings about.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.ad_as import core
from simforge.foundations.economy.ad_as import model as ad_as
from simforge.foundations.economy.monetary_policy.schemas import (
    MonetaryPolicyInputs,
    MonetaryPolicyResult,
    MonetaryPolicySummary,
    MoneyMarket,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.monetary_policy",
    version="1.0.0",
    name="Monetary policy (IB Foundations)",
    description="A change in the interest rate or the supply of money, followed through "
    "consumption and investment to aggregate demand, output and the price level.",
)
UNITS = {
    "interest_rate": "% a year",
    "money": "$ billion",
    "output": "$ billion",
    "price_level": "index",
}
ASSUMPTIONS = [
    Assumption(
        id="illustrative",
        statement="The curves are straight lines with made-up slopes. The IB guide only draws "
        "them; the numbers show directions and mechanisms, not any real economy.",
    ),
    Assumption(
        id="two_channels",
        statement="The interest rate works through consumption and investment only. In a real "
        "economy it also moves the exchange rate, and so exports and imports.",
    ),
    Assumption(
        id="floor",
        statement="The interest rate can't go below 0. Some central banks have gone slightly "
        "below it, but not far.",
    ),
    Assumption(
        id="expectations",
        statement="Expected inflation doesn't change with the policy, so the real interest rate "
        "moves exactly as much as the nominal one.",
    ),
    Assumption(
        id="money_demand",
        statement="People hold less money when the interest rate is higher, because money in the "
        "bank earns more. Their income's effect on this is left out.",
    ),
    Assumption(
        id="comparison",
        statement="Two equilibria are compared. Real changes in interest rates take a year or "
        "more to work through, and there is no multiplier here.",
    ),
]
EQUATIONS = [
    Equation(
        id="real",
        text="real interest rate = nominal interest rate − expected inflation",
        meaning="What borrowing really costs.",
    ),
    Equation(
        id="spending",
        text="change in AD = −(change in rate) × (response of C + response of I) × confidence",
        meaning="Cheaper loans and less reward for saving mean more spending.",
    ),
    Equation(
        id="money",
        text="money demanded = starting money − response × (rate − starting rate)",
        meaning="HL: the interest rate settles where this equals the supply of money.",
    ),
    *(e for e in ad_as.EQUATIONS if e.id != "ad"),
]
METHOD_NOTE = (
    "Exact crossings of straight lines, rounded only in the last digits. The shapes and slopes "
    "are illustrative."
)


def run(r: MonetaryPolicyInputs) -> KitRun[MonetaryPolicyResult, MonetaryPolicySummary]:
    start = clock()
    rate, floor = r.rate_after(), r.wanted_rate() < 0
    economy = r.economy()
    diagram = ad_as.run(economy)
    before, after = diagram.result.before, diagram.result.after

    def demanded(at: float) -> float:
        return r.money_supply - r.money_response * (at - r.starting_rate)

    money = r.money_supply + r.money_change if r.policy == "money" else demanded(rate)
    per_point = r.response(r.consumption_response) + r.response(r.investment_response)
    # Both supply curves pass through (100, potential output), so spending there must equal it.
    closing = (
        None if per_point == 0 else r.starting_rate - (r.potential_output - r.spending) / per_point
    )
    result = MonetaryPolicyResult(
        money_before=MoneyMarket(
            interest_rate=r.starting_rate,
            real_rate=r.starting_rate - r.expected_inflation,
            money=r.money_supply,
        ),
        money_after=MoneyMarket(
            interest_rate=rate, real_rate=rate - r.expected_inflation, money=money
        ),
        at_floor=floor,
        consumption_change=economy.consumption_change,
        investment_change=economy.investment_change,
        before=before,
        after=after,
        output_change=diagram.result.output_change,
        inflation=diagram.result.inflation,
        closing_rate=closing,
    )
    checks = [*diagram.checks]
    if r.policy == "money":  # when the rate is set, the money is read off the same demand line
        # At the floor people hold any extra money: the market clears with demand below supply.
        held = demanded(rate)
        checks.append(
            check(
                "money_market",
                "People want to hold the money there is",
                max(held, money) if floor else held,
                money,
                r.money_supply + r.money_response * (rate + r.starting_rate) + abs(money),
                "Money demanded at the new rate against the supply. At a rate of 0 any extra is "
                "simply held.",
            )
        )
    if closing is not None:
        total = r.spending - per_point * (closing - r.starting_rate)
        output = (
            core.keynesian(total, r.ad_slope, r.potential_output, 0.0)[1]
            if r.supply_model == "keynesian"
            else core.neoclassical(total, r.ad_slope, r.sras_slope, r.potential_output, 0.0)[1]
        )
        checks.append(
            check(
                "closes_gap",
                "At the rate that closes the gap, output is potential output",
                output,
                r.potential_output,
                r.potential_output + r.spending + per_point * (abs(closing) + r.starting_rate),
                "The economy solved again with that rate.",
            )
        )

    top = 1.3 * max(rate, r.starting_rate, 1.0)
    # Drawn only where people want to hold some money.
    top = min(top, r.starting_rate + 0.999 * r.money_supply / r.money_response)
    rates = [0.0, top]
    lines = [
        *diagram.lines,
        Line(id="money_demand", label="Money demand", x=[demanded(i) for i in rates], y=rates),
        Line(
            id="money_supply",
            label="Money supply" if money == r.money_supply else "Money supply before",
            x=[r.money_supply, r.money_supply],
            y=rates,
        ),
    ]
    if money != r.money_supply:
        lines.append(
            Line(id="money_supply_after", label="Money supply after", x=[money, money], y=rates)
        )
    lines.append(
        Line(
            id="money_points",
            label="Interest rate before and after",
            x=[r.money_supply, money],
            y=[r.starting_rate, rate],
        )
    )
    summary = MonetaryPolicySummary(
        policy=r.policy,
        interest_rate_before=r.starting_rate,
        interest_rate_after=rate,
        output_before=before.output,
        output_after=after.output,
        price_level_before=before.price_level,
        price_level_after=after.price_level,
        closing_rate=closing,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
