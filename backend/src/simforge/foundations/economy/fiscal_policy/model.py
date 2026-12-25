"""One run of IB module E13: the government changes its spending or taxes.

The AD-AS part is the AD-AS module's own run (E5) on the spending this policy brings about.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.ad_as import core
from simforge.foundations.economy.ad_as import model as ad_as
from simforge.foundations.economy.fiscal_policy.schemas import (
    FiscalPolicyInputs,
    FiscalPolicyResult,
    FiscalPolicySummary,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.fiscal_policy",
    version="1.0.0",
    name="Fiscal policy (IB Foundations)",
    description="A change in government spending or taxes, followed through the multiplier and "
    "crowding out to aggregate demand, output, the price level and the government's budget.",
)
UNITS = {"money": "$ billion", "output": "$ billion", "price_level": "index", "shares": "%"}
ASSUMPTIONS = [
    Assumption(
        id="illustrative",
        statement="The curves are straight lines with made-up slopes. The IB guide only draws "
        "them; the numbers show directions and mechanisms, not any real economy.",
    ),
    Assumption(
        id="lump_sum",
        statement="The change in taxes is a fixed amount, whatever people earn. Households save "
        "part of a tax cut and spend part of it abroad, so less of it reaches firms at home than "
        "of the same amount of government spending.",
    ),
    Assumption(
        id="multiplier",
        statement="The multiplier moves the whole demand curve, as if prices stayed the same. "
        "Output then rises by less than that wherever prices go up.",
    ),
    Assumption(
        id="crowding_out",
        statement="Crowding out is a chosen share of what the government borrows, before counting "
        "the tax on extra output. In the theory "
        "it works through the interest rate, which rises when the government borrows more. A fall "
        "in borrowing is taken to work the same way in reverse.",
    ),
    Assumption(
        id="budget",
        statement="The budget counts tax on the extra output, but not interest on the debt or "
        "lower unemployment benefits.",
    ),
    Assumption(
        id="comparison",
        statement="Two equilibria are compared. Real budgets take months to pass and longer to "
        "work.",
    ),
]
EQUATIONS = [
    Equation(
        id="multiplier",
        text="multiplier = 1 ÷ (MPS + MPT + MPM) = 1 ÷ (1 − MPC)",
        meaning="HL: every dollar is spent again and again, minus what is saved, taxed or spent "
        "abroad each time.",
    ),
    Equation(
        id="spending",
        text="change in AD = multiplier × first round",
        meaning="How far the demand curve moves to the right.",
    ),
    Equation(
        id="budget",
        text="budget balance = tax revenue − government spending",
        meaning="Below 0 it is a deficit, which adds to the government's debt.",
    ),
    *(e for e in ad_as.EQUATIONS if e.id != "ad"),
]
METHOD_NOTE = (
    "Exact crossings of straight lines and an exact sum of all rounds, rounded only in the last "
    "digits. The shapes and slopes are illustrative."
)
SHOWN_ROUNDS = 10


def run(r: FiscalPolicyInputs) -> KitRun[FiscalPolicyResult, FiscalPolicySummary]:
    start = clock()
    diagram = ad_as.run(r.economy())
    before, after = diagram.result.before, diagram.result.after
    first, k, leak = r.first_round(), r.multiplier(), r.leak()
    from_taxes = (0.0 - r.tax_change) * r.tax_effect()
    total = k * first
    crowd = r.crowding_out / 100
    gap = r.potential_output - r.spending
    # Both supply curves pass through (100, potential output), so spending there must equal it.
    closing = None if crowd == 1 else (gap / k - from_taxes - crowd * r.tax_change) / (1 - crowd)
    extra_tax = r.taxed / 100 * diagram.result.output_change
    budget = r.revenue - r.government
    result = FiscalPolicyResult(
        multiplier=k,
        first_round=first,
        from_taxes=from_taxes,
        investment_change=r.investment_change(),
        spending_change=total,
        before=before,
        after=after,
        output_change=diagram.result.output_change,
        inflation=diagram.result.inflation,
        budget_before=budget,
        budget_after=budget + r.tax_change + extra_tax - r.government_change,
        extra_tax=extra_tax,
        closing_spending=closing,
    )
    checks = [*diagram.checks]
    money = abs(r.government_change) + abs(r.tax_change)
    if r.rounds == "all":
        checks.append(
            check(
                "leaks",
                "In the end, what leaks out equals what was put in",
                total * (r.saved + r.taxed + r.imported) / 100,
                first,
                money,
                "Saving, tax and imports out of all rounds against the first round.",
            )
        )
    if closing is not None:
        # The first round again, written out for that amount of spending.
        again = closing + from_taxes - crowd * (closing - r.tax_change)
        spent = r.spending + k * again
        output = (
            core.keynesian(spent, r.ad_slope, r.potential_output, 0.0)[1]
            if r.supply_model == "keynesian"
            else core.neoclassical(spent, r.ad_slope, r.sras_slope, r.potential_output, 0.0)[1]
        )
        checks.append(
            check(
                "closes_gap",
                "With the spending that closes the gap, output is potential output",
                output,
                r.potential_output,
                r.potential_output + r.spending + k * (abs(closing) + money),
                "The economy solved again with that change in spending.",
            )
        )

    n = SHOWN_ROUNDS if r.rounds == "all" else 1
    each = [first * (1 - leak) ** i for i in range(n)]
    running = [sum(each[: i + 1]) for i in range(n)]
    numbers = [float(i + 1) for i in range(n)]
    lines = [
        *diagram.lines,
        Line(id="rounds", label="Spent in this round", x=numbers, y=each),
        Line(id="total", label="Spent so far", x=numbers, y=running),
    ]
    summary = FiscalPolicySummary(
        multiplier=k,
        spending_change=total,
        output_before=before.output,
        output_after=after.output,
        price_level_before=before.price_level,
        price_level_after=after.price_level,
        budget_before=budget,
        budget_after=result.budget_after,
        closing_spending=closing,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
