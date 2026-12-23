"""One run of IB module E9: from nominal GDP to real income per person, and a price index."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.gdp.schemas import (
    CATEGORIES,
    Category,
    GdpInputs,
    GdpResult,
    GdpSummary,
    Growth,
    Year,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.gdp",
    version="1.0.0",
    name="Measuring GDP and inflation (IB Foundations)",
    description="Take rising prices and a growing population out of GDP, turn it into national "
    "income, and work out inflation from a weighted price index.",
)
UNITS = {
    "gdp": "$ billion",
    "per_person": "$ per person, base-year prices",
    "growth": "fraction",
    "price_index": "index, year 1 = 100",
}
ASSUMPTIONS = [
    Assumption(
        id="made_up",
        statement="The starting numbers are made up. Type in real data to use a real country.",
    ),
    Assumption(
        id="two_indices",
        statement="The GDP deflator covers everything the country makes. The price index covers "
        "what households buy. They are different measures and seldom agree exactly.",
    ),
    Assumption(
        id="fixed_basket",
        statement="The weights are year 1 spending shares and stay fixed, so people switching to "
        "cheaper goods is missed.",
    ),
    Assumption(
        id="not_welfare",
        statement="Real income per person is an average. It says nothing about who gets it, unpaid "
        "work, health, leisure or the environment.",
    ),
]
EQUATIONS = [
    Equation(id="real", text="real GDP = nominal GDP ÷ deflator × 100", meaning="At fixed prices."),
    Equation(id="gni", text="GNI = GDP + net income from abroad", meaning="What residents earn."),
    Equation(id="person", text="per person = total ÷ population", meaning="The average."),
    Equation(
        id="index",
        text="index = Σ(weight × price in year 2 ÷ price in year 1) ÷ Σweights × 100",
        meaning="A weighted price index (HL).",
    ),
    Equation(
        id="inflation", text="inflation = (index₂ − index₁) ÷ index₁", meaning="From an index."
    ),
]
METHOD_NOTE = "Definitions worked out directly, rounded only in the last digits."


def _year(gdp: float, deflator: float, people: float, abroad: float) -> Year:
    gni = gdp + abroad
    real, real_gni = gdp / deflator * 100, gni / deflator * 100
    return Year(
        nominal_gdp=gdp,
        real_gdp=real,
        real_gdp_per_person=real * 1000 / people,  # $ billion over millions of people
        nominal_gni=gni,
        real_gni=real_gni,
        real_gni_per_person=real_gni * 1000 / people,
    )


def run(r: GdpInputs) -> KitRun[GdpResult, GdpSummary]:
    start = clock()
    one = _year(r.nominal_gdp_1, r.deflator_1, r.population_1, r.income_abroad_1)
    two = _year(r.nominal_gdp_2, r.deflator_2, r.population_2, r.income_abroad_2)

    def change(before: float, after: float) -> float:
        return (after - before) / before

    growth = Growth(
        nominal_gdp=change(one.nominal_gdp, two.nominal_gdp),
        deflator=change(r.deflator_1, r.deflator_2),
        real_gdp=change(one.real_gdp, two.real_gdp),
        population=change(r.population_1, r.population_2),
        real_gdp_per_person=change(one.real_gdp_per_person, two.real_gdp_per_person),
        real_gni_per_person=change(one.real_gni_per_person, two.real_gni_per_person),
    )
    total = sum(r.weights)
    categories = [
        Category(name=name, weight=w / total, price_index=100 + x, contribution=w * x / total / 100)
        for name, w, x in zip(CATEGORIES, r.weights, r.rises, strict=True)
    ]
    inflation = sum(c.contribution for c in categories)
    result = GdpResult(
        year_1=one,
        year_2=two,
        growth=growth,
        categories=categories,
        price_index=100 * (1 + inflation),
        inflation=inflation,
    )
    # The same basket priced twice: spend each weight at made-up year 1 prices, then reprice it.
    prices = [2.0, 7.0, 3.0, 5.0]
    basket = [w / p for w, p in zip(r.weights, prices, strict=True)]
    later = sum(q * p * (1 + x / 100) for q, p, x in zip(basket, prices, r.rises, strict=True))
    spread = sum(w * (1 + abs(x) / 100) for w, x in zip(r.weights, r.rises, strict=True))
    factors = [growth.real_gdp_per_person, growth.population, growth.deflator]
    nominal = (1 + growth.real_gdp_per_person) * (1 + growth.population) * (1 + growth.deflator)
    checks = [
        check(
            "growth_multiplies",
            "Growth per person, population and prices multiply back to nominal growth",
            nominal,
            1 + growth.nominal_gdp,
            # Each 1 + g is rounded near 1, which costs most when it ends up small.
            max(1.0, nominal) + nominal * sum(1 / (1 + g) for g in factors),
            "(1 + real growth per person)(1 + population growth)(1 + deflator growth) against "
            "1 + nominal growth. An arithmetic identity.",
        ),
        check(
            "basket_cost",
            "The index equals the change in the cost of one fixed basket",
            result.price_index / 100,
            later / total,
            max(1.0, spread / total),
            "The year 1 basket priced in both years, against the weighted average of the price "
            "changes.",
        ),
    ]
    steps = [growth.nominal_gdp, growth.real_gdp, growth.real_gdp_per_person]
    summary = GdpSummary(
        nominal_growth=growth.nominal_gdp,
        real_growth=growth.real_gdp,
        real_growth_per_person=growth.real_gdp_per_person,
        real_gdp_per_person_1=one.real_gdp_per_person,
        real_gdp_per_person_2=two.real_gdp_per_person,
        real_gni_per_person_2=two.real_gni_per_person,
        inflation=inflation,
    )
    lines = [Line(id="growth", label="Growth (%)", x=[0, 1, 2], y=[100 * g for g in steps])]
    return KitRun(result, summary, lines, checks, clock() - start)
