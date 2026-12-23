"""One run of IB module E6: the market for a currency, floating or held at a fixed rate."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy import lines
from simforge.foundations.economy.exchange_rate.schemas import (
    ExchangeRateInputs,
    ExchangeRateResult,
    ExchangeRateSummary,
)
from simforge.foundations.economy.market import core
from simforge.foundations.kit import KitRun, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.exchange_rate",
    version="1.0.0",
    name="Exchange rates (IB Foundations)",
    description="The market for a currency: what moves a floating rate, what the central bank "
    "must do to hold a fixed one, and what either means for export and import prices.",
)
UNITS = {
    "rate": "$ per £",
    "quantity": "£ million per day",
    "reserves": "$ million per day",
    "change": "fraction",
}
ASSUMPTIONS = [
    Assumption(
        id="two_currencies",
        statement="Two currencies and straight demand and supply lines, with made-up numbers.",
    ),
    Assumption(
        id="upward_supply",
        statement="More pounds are offered at a higher rate. That holds when home buyers react "
        "strongly to cheaper imports.",
    ),
    Assumption(
        id="prices_stay",
        statement="Firms keep their own-currency prices, so the whole change in the rate reaches "
        "the foreign buyer. In reality firms often absorb part of it.",
    ),
    Assumption(
        id="enough_reserves",
        statement="Fixed rate only: the central bank has enough dollars to keep buying pounds for "
        "as long as it needs to. Real reserves run out.",
    ),
]
EQUATIONS = [
    Equation(id="demand", text="Qd = a − bR", meaning="Pounds wanted at rate R."),
    Equation(id="supply", text="Qs = c + dR", meaning="Pounds offered at rate R."),
    Equation(id="floating", text="Qd = Qs", meaning="A floating rate settles here."),
    Equation(
        id="convert",
        text="price in $ = price in £ × R,  price in £ = price in $ ÷ R",
        meaning="Converting prices.",
    ),
    Equation(
        id="fixed",
        text="bank buys Qs − Qd at the fixed rate",
        meaning="A fixed rate: the central bank takes the surplus pounds, or fills the shortage.",
    ),
]
METHOD_NOTE = "Exact formulas for straight lines, rounded only in the last digits."


def run(r: ExchangeRateInputs) -> KitRun[ExchangeRateResult, ExchangeRateSummary]:
    start = clock()
    a, b, c, d = r.curves
    a1, c1 = a + r.demand_shift, c + r.supply_shift
    rate0, q0 = core.equilibrium(a, b, c, d)
    market, _ = core.equilibrium(a1, b, c1, d)
    fixed = r.system == "fixed"
    rate1 = rate0 if fixed else market
    wanted = core.quantity_demanded(a1, b, rate1)
    offered = core.quantity_supplied(c1, d, rate1)
    # At a fixed rate the gap between two straight lines is just the difference of the shifts.
    buys = r.supply_shift - r.demand_shift if fixed else 0.0
    result = ExchangeRateResult(
        rate_before=rate0,
        rate_after=rate1,
        market_rate_after=market,
        pound_change=(rate1 - rate0) / rate0,
        dollar_change=(rate0 - rate1) / rate1,
        quantity_before=q0,
        demand_after=wanted,
        supply_after=offered,
        bank_buys=buys,
        reserves_change=-buys * rate0,
        export_price_before=r.export_price * rate0,
        export_price_after=r.export_price * rate1,
        import_price_before=r.import_price / rate0,
        import_price_after=r.import_price / rate1,
    )
    size = abs(a) + abs(c) + abs(r.demand_shift) + abs(r.supply_shift) + (b + d) * rate1
    checks = [
        check(
            "market_clears",
            "Pounds wanted (with the central bank's) = pounds offered",
            wanted + buys,
            offered,
            size,
            "Read off the two curves at the rate shown.",
        ),
        check(
            "round_trip",
            "The pound's and the dollar's changes undo each other",
            (1 + result.pound_change) * (1 + result.dollar_change),
            1.0,
            # Each 1 + x is rounded near 1, which costs most when it ends up small.
            1.0 + max(rate1 / rate0, rate0 / rate1),
            "If one pound buys 1 + x times as many dollars, one dollar buys 1/(1 + x) as many "
            "pounds. An arithmetic identity.",
        ),
    ]
    end = 1.4 * max(q0, wanted, offered)
    out = [
        lines.straight("demand", "Demand for pounds", a / b, -1 / b, end),
        lines.straight("supply", "Supply of pounds", -c / d, 1 / d, end),
    ]
    if r.demand_shift != 0:
        out.append(lines.straight("demand_after", "Demand after", a1 / b, -1 / b, end))
    if r.supply_shift != 0:
        out.append(lines.straight("supply_after", "Supply after", -c1 / d, 1 / d, end))
    if fixed:
        out += [
            lines.dot("points", "Fixed rate", (q0, rate0)),
            lines.dot("bank", "Gap the central bank fills", (wanted, rate0), (offered, rate0)),
        ]
    else:
        out.append(lines.dot("points", "Rate before and after", (q0, rate0), (wanted, rate1)))
    summary = ExchangeRateSummary(
        system=r.system,
        rate_before=rate0,
        rate_after=rate1,
        market_rate_after=market,
        pound_change=result.pound_change,
        bank_buys=buys,
        reserves_change=result.reserves_change,
        export_price_after=result.export_price_after,
        import_price_after=result.import_price_after,
    )
    return KitRun(result, summary, out, checks, clock() - start)
