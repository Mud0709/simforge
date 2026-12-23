"""One run of IB module E7: a small country that trades at the world price, and protection."""

# ruff: noqa: RUF001, RUF002 (maths symbols are the model's notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy import lines
from simforge.foundations.economy.market import core
from simforge.foundations.economy.trade.schemas import (
    TradeInputs,
    TradeResult,
    TradeState,
    TradeSummary,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.trade",
    version="1.0.0",
    name="Trade and protection (IB Foundations)",
    description="A country that buys or sells at the world price: who gains and who loses from "
    "trade, and from a tariff, an import quota or a subsidy to home firms.",
)
UNITS = {"price": "$ per unit", "quantity": "units per period", "welfare": "$ per period"}
ASSUMPTIONS = [
    Assumption(
        id="small_country",
        statement="The country is too small to change the world price: it can buy or sell as much "
        "as it likes at that price.",
    ),
    Assumption(
        id="same_good",
        statement="Home and foreign units are identical, transport is free, and home demand and "
        "supply are straight lines.",
    ),
    Assumption(
        id="quota_rent",
        statement="Under a quota the foreign sellers keep the higher price. If the government "
        "sold import licences instead, that money would stay in the country.",
    ),
    Assumption(
        id="equal_weights",
        statement="A dollar counts the same for buyers, firms and the government. Jobs, infant "
        "industries, security and retaliation by other countries are left out.",
    ),
]
EQUATIONS = [
    Equation(
        id="imports", text="imports = Qd − Qs", meaning="At the world price, plus any tariff."
    ),
    Equation(id="tariff", text="price = world price + tariff", meaning="What buyers then pay."),
    Equation(
        id="quota", text="Qd − Qs = quota", meaning="The price rises until imports fit the quota."
    ),
    Equation(
        id="revenue",
        text="tariff revenue = tariff × imports",
        meaning="A subsidy costs subsidy × units made at home.",
    ),
    Equation(
        id="loss",
        text="welfare lost = two triangles, ½ × tariff × change in Qd and in Qs",
        meaning="Units no longer bought, and units made at home at a higher cost (HL).",
    ),
]
METHOD_NOTE = (
    "Exact formulas for straight lines, rounded only in the last digits. The results are "
    "consequences of the model, not evidence about real trade policy."
)


def _state(
    r: TradeInputs, buyers: float, firms: float, paid_abroad: float, government: float
) -> TradeState:
    a, b, c, d = r.curves
    bought = core.quantity_demanded(a, b, buyers)
    made = core.quantity_supplied(c, d, firms)
    cs, ps = lines.consumer_surplus(a, b, buyers), lines.producer_surplus(c, d, firms)
    imports = bought - made
    return TradeState(
        buyers_pay=buyers,
        firms_get=firms,
        bought=bought,
        made=made,
        imports=imports,
        trade_value=paid_abroad * imports,
        consumer_surplus=cs,
        producer_surplus=ps,
        government=government,
        welfare=cs + ps + government,
    )


def quota_price(a: float, b: float, c: float, d: float, quota: float) -> float:
    """The price at which exactly ``quota`` units are imported."""
    price = (a - c - quota) / (b + d)
    return price if c + d * price > 0 else (a - quota) / b  # home firms may supply nothing


def run(r: TradeInputs) -> KitRun[TradeResult, TradeSummary]:
    clock_start = clock()
    a, b, c, d = r.curves
    world, home = r.world_price, r.price_without_trade
    opening = -c / d  # the price at which home firms start to supply
    exporter = world > home

    closed = _state(r, home, home, 0.0, 0.0)
    # The crossing is where the two quantities agree; any gap left is rounding.
    closed = closed.model_copy(update={"imports": 0.0, "trade_value": 0.0, "made": closed.bought})
    free = _state(r, world, world, world, 0.0)
    after, binding = free, False
    buyers, firms, rent = world, world, 0.0
    if not exporter and r.policy == "tariff":
        buyers = firms = min(world + r.tariff, home)
        revenue = (buyers - world) * max(
            core.quantity_demanded(a, b, buyers) - core.quantity_supplied(c, d, buyers), 0.0
        )
        if buyers == home:  # the tariff stops all imports
            after, binding = closed, home > world
        else:
            after, binding = _state(r, buyers, firms, world, revenue), r.tariff > 0
    elif not exporter and r.policy == "quota" and r.quota < free.imports:
        buyers = firms = home if r.quota == 0 else quota_price(a, b, c, d, r.quota)
        after = closed if r.quota == 0 else _state(r, buyers, firms, buyers, 0.0)
        # Imports fill the quota exactly; the two curves agree with that up to rounding.
        filled = {"imports": r.quota, "trade_value": buyers * r.quota}
        after = after.model_copy(update=filled)
        rent = (buyers - world) * r.quota
        binding = True
    elif r.policy == "subsidy":  # it reaches exporters too: it is paid on every unit made
        firms = world + r.subsidy
        paid = r.subsidy * core.quantity_supplied(c, d, firms)
        after = _state(r, world, firms, world, -paid)
        binding = after.made > free.made

    low, high = max(world, opening), max(firms, opening)
    consumption_loss = (buyers - world) * (buyers - world) * b / 2
    production_loss = ((high - world) * (high - world) - (low - world) * (low - world)) * d / 2
    result = TradeResult(
        no_trade=closed,
        free_trade=free,
        after=after,
        exporter=exporter,
        binding=binding,
        gain_from_trade=free.welfare - closed.welfare,
        consumption_loss=consumption_loss,
        production_loss=production_loss,
        quota_rent=rent,
    )
    size = free.consumer_surplus + free.producer_surplus + (a / b + opening + firms) * (a - c)
    checks = [
        check(
            "welfare_adds_up",
            "Nothing goes missing: welfare + triangles + quota rent = free-trade welfare",
            after.welfare + consumption_loss + production_loss + rent,
            free.welfare,
            size,
            "Surpluses measured under and above the curves, against the two triangles worked out "
            "from the price change alone.",
        ),
        check(
            "gain_triangle",
            "The gain from trade is the triangle between the two curves",
            result.gain_from_trade,
            _gain(a, b, c, d, world, home),
            size,
            "Free-trade minus no-trade welfare, against the area between demand and supply from "
            "the home price to the world price.",
        ),
    ]
    summary = TradeSummary(
        policy=r.policy,
        price_no_trade=home,
        price_after=after.buyers_pay,
        imports_free=free.imports,
        imports_after=after.imports,
        consumer_surplus_change=after.consumer_surplus - free.consumer_surplus,
        producer_surplus_change=after.producer_surplus - free.producer_surplus,
        government=after.government,
        welfare_change=after.welfare - free.welfare,
    )
    return KitRun(result, summary, _lines(r, result), checks, clock() - clock_start)


def _gain(a: float, b: float, c: float, d: float, world: float, home: float) -> float:
    """∫ |Qd − Qs| dP between the two prices, in the pieces where both lines are straight."""

    def gap(p: float) -> float:
        return float(core.quantity_demanded(a, b, p) - core.quantity_supplied(c, d, p))

    low, high = min(world, home), max(world, home)
    kink = min(max(-c / d, low), high)
    area = (gap(low) + gap(kink)) * (kink - low) / 2 + (gap(kink) + gap(high)) * (high - kink) / 2
    return abs(area)


def _lines(r: TradeInputs, s: TradeResult) -> list[Line]:
    a, b, c, d = r.curves
    free, after = s.free_trade, s.after
    end = 1.2 * max(free.bought, free.made, after.made)
    world = r.world_price
    out = []
    if s.binding:
        p1, p2 = after.buyers_pay, after.firms_get
        if after.government > 0:
            out.append(
                lines.dot(
                    "government",
                    "Tariff revenue",
                    (after.made, world),
                    (after.bought, world),
                    (after.bought, p1),
                    (after.made, p1),
                )
            )
        if after.government < 0:
            out.append(
                lines.dot("government", "Subsidy paid", (0, world), (after.made, world),
                          (after.made, p2), (0, p2))
            )  # fmt: skip
        if s.quota_rent > 0:
            out.append(
                lines.dot("rent", "Goes to foreign sellers", (after.made, world),
                          (after.bought, world), (after.bought, p1), (after.made, p1))
            )  # fmt: skip
        if s.production_loss > 0:
            out.append(
                lines.dot("loss_made", "Welfare lost", (free.made, world), (after.made, world),
                          (after.made, p2), (free.made, max(world, -c / d)))
            )  # fmt: skip
        if s.consumption_loss > 0:
            out.append(
                lines.dot(
                    "loss_bought",
                    "Welfare lost" if s.production_loss == 0 else "Welfare lost (buyers)",
                    (after.bought, world),
                    (free.bought, world),
                    (after.bought, p1),
                )
            )
    out += [
        lines.straight("demand", "Home demand", a / b, -1 / b, end),
        lines.straight("supply", "Home supply", -c / d, 1 / d, end),
        lines.straight("world", "World price", world, 0.0, end),
    ]
    if after.buyers_pay != world:
        open_ = r.policy == "tariff" and after.imports > 0
        label = "World price + tariff" if open_ else f"Price with the {r.policy}"
        out.append(lines.straight("price", label, after.buyers_pay, 0.0, end))
    out += [
        lines.dot("no_trade", "With no trade", (s.no_trade.bought, s.no_trade.buyers_pay)),
        lines.dot(
            "units",
            "Made and bought at home",
            (after.made, after.buyers_pay),
            (after.bought, after.buyers_pay),
        ),
    ]
    return out
