"""One run of the IB inequality lab (Track A, module E8): the Lorenz curve and grouped Gini
coefficient before and after a proportional tax with an equal lump-sum transfer, with checks.

Pure computation: no HTTP, no database. Only + - * /, abs and sorting on Python floats in a
fixed order, each correctly rounded (IEEE 754), so a run gives the same bits on any CPU.
"""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.inequality import core
from simforge.foundations.economy.inequality.schemas import (
    GroupRow,
    InequalityInputs,
    InequalitySummary,
    LorenzCurve,
)

MODEL_INFO = ModelInfo(
    id="economy.foundations.inequality",
    version="1.0.0",
    name="Lorenz curve and Gini coefficient (IB Foundations)",
    description="Income shares of equal-sized groups: the Lorenz curve, the grouped Gini "
    "coefficient, and how an income tax (one rate or bands) with an equal lump-sum transfer "
    "changes both. "
    "Every number is a closed form.",
)

ULP_OF_ONE = 2.0**-52
ALLOWANCE = 64 * ULP_OF_ONE  # ≈ 1.4e-14; the measured worst case is under 2 ulp (plan D5)

UNITS: dict[str, str] = {
    "income": "currency units per period (any scale; tax bands are on the same scale)",
    "share": "fraction of total income (0 to 1)",
    "population": "cumulative fraction of households (0 to 1)",
    "gini": "dimensionless, 0 (perfect equality) to 1; the Gini index is G × 100",
    "rate": "fraction of pre-tax income",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="equal_groups",
        statement="Every group holds the same number of households, and everyone within a "
        "group has the same income. The grouped Gini is a lower bound on the Gini of the "
        "whole population: inequality inside each group is not seen.",
    ),
    Assumption(
        id="no_behaviour",
        statement="Pre-tax incomes do not respond to the tax or the transfer. The run shows "
        "only the mechanical effect of the policy. Effects on "
        "incentives to work, the equity-efficiency trade-off and the cost to government are "
        "outside the model.",
    ),
    Assumption(
        id="one_tax",
        statement="One income tax, either proportional or in three bands, and one equal lump-sum "
        "cash transfer. Regressive (often indirect) taxes and in-kind "
        "provision such as merit goods are not modelled.",
    ),
]

EQUATIONS: list[Equation] = [
    Equation(
        id="lorenz",
        text="X_k = k/n,  Y_k = (y₁ + … + y_k)/Σy",
        meaning="Cumulative share of households against cumulative share of income.",
    ),
    Equation(
        id="gini",
        text="G = A/(A + B) = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1})",
        meaning="The Gini coefficient by the trapezium rule (an extension beyond IB).",
    ),
    Equation(
        id="policy",
        text="y′ = (1 − t)y + T,  T = s·t·Σy / n",
        meaning="Disposable income after a flat tax t and an equal transfer T.",
    ),
    Equation(
        id="average_rate",
        text="average tax rate = tax paid / income = t",
        meaning="The same for every group: the tax is proportional (HL).",
    ),
    Equation(
        id="bands",
        text="tax = t·(y − A) for A < y ≤ B;  t·(B − A) + t₂·(y − B) above B",
        meaning="With bands: no tax on the first A, the rate t up to B and t₂ on the rest. The "
        "marginal rate is the rate on the last unit, so it is above the average rate.",
    ),
    Equation(
        id="net_rate",
        text="net rate = (t·y − T)/y",
        meaning="Tax paid minus transfer received, as a fraction of pre-tax income.",
    ),
]

METHOD_NOTE = (
    "Exact formulas (closed forms), evaluated in floating point: every number is the formula "
    "beside it, rounded only in the last digits. The grouped Gini is exact for the straight-line "
    "Lorenz curve through the group points, and a lower bound on the population's Gini. "
    "Calculating G is an extension: the IB guide asks students to interpret it."
)


@dataclass(frozen=True, slots=True)
class InequalityComputation:
    groups: list[GroupRow]
    lorenz: LorenzCurve
    gini_before: float
    gini_after: float
    gini_after_closed_form: float | None
    area_a_before: float
    area_b_before: float
    max_gini: float
    tax_revenue: float
    transfer_per_group: float
    sorted_note: str | None
    rate_note: str | None
    shares_change: bool
    policy_note: str
    summary: InequalitySummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def _gini(cumulative: list[float], equal: bool) -> float:
    """The trapezium Gini, exactly 0 for equal incomes and never below 0.

    Rounding can leave the sum a few ulp from its exact value, so equal incomes that are not
    exact in binary (such as 0.1) gave -2.2e-16; the exact value is 0, and G ≥ 0 always.
    """
    return 0.0 if equal else max(0.0, core.gini_trapezium(cumulative))


def _policy_note(t: float, s: float, g: float, g2: float, equal: bool) -> str:
    if t == 0:
        return "No tax: nothing changes."
    if equal:
        return (
            "Every group has the same income, so the Gini is 0 before and after: everyone pays "
            "the same tax and receives the same transfer, so the policy changes no shares."
        )
    if s == 0:
        return (
            "A proportional tax alone takes the same fraction of every income, so every share "
            "and the Gini are unchanged: redistribution needs the transfer."
        )
    return (
        "The tax is proportional (every group pays the same average rate t); the transfer is a "
        "transfer payment; the two together are progressive in net terms, so the Gini falls "
        f"from {g:.3g} to {g2:.3g}."
    )


def _bands_note(changed: bool, equal: bool, progressive: bool, g: float, g2: float) -> str:
    if equal:
        return "Every group has the same income, so the Gini is 0 before and after."
    if not changed:
        return "These bands change no group's share of income, so the Gini stays the same."
    if not progressive:
        return (
            "These bands take the same fraction of every income, so the tax is proportional here "
            f"and the equal transfer does the work. The Gini goes from {g:.3g} to {g2:.3g}."
        )
    return (
        "The bands make the tax progressive: the average rate rises with income, because only "
        "the part of an income inside a band is taxed at that band's rate. The Gini goes from "
        f"{g:.3g} to {g2:.3g}."
    )


def _rates_differ(y: list[float], taxes: list[float]) -> bool:
    """Whether some group pays a larger fraction of its income than another. Exact comparisons
    would be at the mercy of rounding, so the average rates are compared to 1e-12."""
    rates = [tax / income for tax, income in zip(taxes, y, strict=True) if income > 0]
    return max(rates) - min(rates) > 1e-12


def run(request: InequalityInputs) -> InequalityComputation:
    start = time.perf_counter()
    given = list(request.income_shares)
    y = sorted(given)
    n = len(y)
    t, s = request.tax_rate, request.transfer_share
    sorted_note = (
        None
        if y == given
        else "The groups were sorted from poorest to richest (a Lorenz curve needs ascending "
        "order); the table follows that order."
    )

    total_before = core.total(y)
    cum_before = core.lorenz(y)
    equal = y[0] == y[-1]  # sorted: every group has the same income
    g = _gini(cum_before, equal)
    bands = request.bands
    if bands is None:
        taxes = [t * v for v in y]
        y_after, revenue, transfer = core.after_policy(y, t, s)
    else:
        rule = (t, bands.allowance, bands.higher_from, bands.higher_rate)
        taxes = [core.band_tax(v, *rule) for v in y]
        y_after, revenue, transfer = core.after_taxes(y, taxes, s)
    total_after = core.total(y_after)
    cum_after = core.lorenz(y_after)
    g2 = _gini(cum_after, y_after[0] == y_after[-1])
    g2_closed = core.gini_after_closed_form(g, t, s) if bands is None else None
    if bands is None:
        changed = t > 0 and s > 0 and not equal
    else:
        changed = not equal and any(taxes) and (s > 0 or _rates_differ(y, taxes))

    groups = []
    undefined = False
    for k in range(n):
        tax = taxes[k]
        marginal = t
        if bands is not None:
            marginal = (
                0.0
                if y[k] < bands.allowance
                else t
                if y[k] < bands.higher_from
                else bands.higher_rate
            )
        if y[k] > 0:
            avg: float | None = t if bands is None else tax / y[k]
            net: float | None = (tax - transfer) / y[k]
        else:
            avg = net = None
            undefined = True
        groups.append(
            GroupRow(
                rank=k + 1,
                income_before=y[k],
                income_after=y_after[k],
                share_before=y[k] / total_before,
                share_after=y_after[k] / total_after,
                tax_paid=tax,
                transfer_received=transfer,
                average_tax_rate=avg,
                net_rate=net,
                marginal_tax_rate=marginal,
            )
        )
    rate_note = (
        "A group with no income has no average or net tax rate (division by 0): shown as undefined."
        if undefined
        else None
    )
    checks = [
        _mean_difference_check(g, y),
        _closed_form_check(g2, g2_closed)
        if g2_closed is not None
        else _mean_difference_check(g2, y_after, after=True),
        _conservation_check(total_before, total_after, t, s)
        if bands is None
        else _band_conservation_check(total_before, total_after, taxes, s),
    ]
    summary = InequalitySummary(
        n_groups=n,
        gini_before=g,
        gini_after=g2,
        gini_change=g2 - g,
        bottom_share_before=groups[0].share_before,
        top_share_before=groups[-1].share_before,
        bottom_net_rate=groups[0].net_rate,
        transfer_per_group=transfer,
        tax_revenue=revenue,
    )
    return InequalityComputation(
        groups=groups,
        lorenz=LorenzCurve(
            population=[k / n for k in range(n + 1)],
            income_before=cum_before,
            income_after=cum_after,
        ),
        gini_before=g,
        gini_after=g2,
        gini_after_closed_form=g2_closed,
        area_a_before=g / 2.0,
        area_b_before=(1.0 - g) / 2.0,
        max_gini=1.0 - 1.0 / n,
        tax_revenue=revenue,
        transfer_per_group=transfer,
        sorted_note=sorted_note,
        rate_note=rate_note,
        shares_change=changed,
        policy_note=_policy_note(t, s, g, g2, equal)
        if bands is None
        else _bands_note(changed, equal, _rates_differ(y, taxes), g, g2),
        summary=summary,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1000.0,
    )


def _mean_difference_check(g: float, y: list[float], after: bool = False) -> ValidationCheck:
    gap = abs(g - core.gini_mean_difference(y))
    return ValidationCheck(
        id="gini_after_mean_difference" if after else "gini_mean_difference",
        label="C2 the same for the Gini after taxes and transfers"
        if after
        else "C1 trapezium Gini = mean-difference Gini",
        value=gap,
        threshold=ALLOWANCE,
        passed=gap <= ALLOWANCE,
        kind="exact_identity",
        note="For equal-sized groups the trapezium rule equals Σ|yᵢ − yⱼ|/(2n²ȳ) exactly; the "
        "threshold is 64 ulp of 1 (G ≤ 1), for rounding only.",
    )


def _closed_form_check(g2: float, closed: float) -> ValidationCheck:
    gap = abs(g2 - closed)
    return ValidationCheck(
        id="gini_after_closed_form",
        label="C2 Gini after = G(1 − t)/(1 − t + s·t)",
        value=gap,
        threshold=ALLOWANCE,
        passed=gap <= ALLOWANCE,
        kind="exact_identity",
        note="Scaling every income keeps G; adding the same amount c to every income multiplies "
        "it by μ/(μ + c). The threshold is 64 ulp of 1, for rounding only.",
    )


def _conservation_check(before: float, after: float, t: float, s: float) -> ValidationCheck:
    expected = before * (1.0 - t + s * t)
    gap = abs(after - expected) / expected
    return ValidationCheck(
        id="income_conserved",
        label="C3 Σy′ = Σy·(1 − t + s·t)",
        value=gap,
        threshold=ALLOWANCE,
        passed=gap <= ALLOWANCE,
        kind="exact_identity",
        note="Disposable income adds up to pre-tax income minus the revenue not returned "
        "(relative gap; threshold 64 ulp, for rounding only).",
    )


def _band_conservation_check(
    before: float, after: float, taxes: list[float], s: float
) -> ValidationCheck:
    kept = (1.0 - s) * core.total(taxes)  # revenue spent outside the model
    gap = abs(after + kept - before) / before
    return ValidationCheck(
        id="income_conserved",
        label="C3 Σy′ + revenue not returned = Σy",
        value=gap,
        threshold=ALLOWANCE,
        passed=gap <= ALLOWANCE,
        kind="exact_identity",
        note="Everything taken in tax is either paid back or spent outside the model (relative "
        "gap; threshold 64 ulp, for rounding only).",
    )
