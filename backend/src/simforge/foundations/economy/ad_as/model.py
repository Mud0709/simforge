"""One run of IB module E5: shift AD, SRAS or potential output and read the new equilibrium."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from collections.abc import Callable

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.economy.ad_as import core
from simforge.foundations.economy.ad_as.schemas import (
    Economy,
    FoundationsAdAsInputs,
    FoundationsAdAsResult,
    FoundationsAdAsSummary,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.ad_as",
    version="1.0.0",
    name="The AD-AS diagram (IB Foundations)",
    description="Shift aggregate demand, short-run supply or potential output and compare the "
    "price level, output and the output gap, with a Keynesian or a neoclassical supply curve.",
)
UNITS = {"output": "$ billion", "price_level": "index", "inflation": "fraction"}
ASSUMPTIONS = [
    Assumption(
        id="illustrative",
        statement="The curves are straight lines with made-up slopes. The IB guide only draws "
        "them; the numbers show directions and mechanisms, not any real economy.",
    ),
    Assumption(
        id="comparison",
        statement="Two equilibria are compared. Nothing is said about how long the change takes.",
    ),
    Assumption(
        id="no_multiplier",
        statement="A change in spending shifts AD by exactly that amount. The multiplier, which "
        "would make the shift larger, has its own page in the Economics lab.",
    ),
    Assumption(
        id="keynesian_shape",
        statement="Keynesian supply is flat while there is spare capacity, climbs 20 index points "
        "over the last $100 billion before full employment, then is vertical.",
    ),
    Assumption(
        id="supply_shifts",
        statement="A cost shock moves short-run supply up or down and leaves potential output "
        "alone. More potential output moves every supply curve right by the same amount.",
    ),
    Assumption(
        id="long_run",
        statement="Neoclassical only: in the long run wages adjust and output returns to "
        "potential, so only the price level is left changed by AD.",
    ),
]
EQUATIONS = [
    Equation(id="ad", text="AD = C + I + G + (X − M)", meaning="Total spending."),
    Equation(
        id="ad_line",
        text="Y = AD₁₀₀ − α(P − 100)",
        meaning="Less is bought at a higher price level.",
    ),
    Equation(
        id="sras",
        text="Y = Yp + β(P − 100 − shock)",
        meaning="Neoclassical short-run supply; long-run supply is Y = Yp.",
    ),
    Equation(
        id="gap",
        text="output gap = Y − Yp",
        meaning="Above 0 inflationary, below 0 recessionary. On the upright part of the Keynesian "
        "curve Y can't pass Yp, so the gap is the spending there minus Yp.",
    ),
]
METHOD_NOTE = (
    "Exact crossings of straight lines, rounded only in the last digits. The shapes and slopes "
    "are illustrative."
)
HALVINGS = 200


def _search(r: FoundationsAdAsInputs, total: float, potential: float, kappa: float) -> float:
    """Output where AD meets AS, found by walking along the AS curve and halving the interval.

    A point s along the curve gives (P, Y); output supplied minus output demanded grows with s,
    on flat, sloping and vertical parts alike. No crossing formula is used.
    """
    floor = float(core.BASE - core.RISE) + kappa
    start = potential - core.SPAN

    def keynes(s: float) -> tuple[float, float]:
        if s <= start:
            return floor, s
        if s <= potential:
            return floor + core.RISE * (s - start) / core.SPAN, s
        return floor + core.RISE + (s - potential), potential

    def classical(s: float) -> tuple[float, float]:
        price = s - 1e7
        return price, potential + r.sras_slope * (price - core.BASE - kappa)

    curve: Callable[[float], tuple[float, float]] = (
        keynes if r.supply_model == "keynesian" else classical
    )
    low, high = 0.0, 2e7
    for _ in range(HALVINGS):
        mid = (low + high) / 2
        price, supplied = curve(mid)
        if supplied < total - r.ad_slope * (price - core.BASE):
            low = mid
        else:
            high = mid
    return curve((low + high) / 2)[1]


def _economy(r: FoundationsAdAsInputs, total: float, potential: float, kappa: float) -> Economy:
    if r.supply_model == "keynesian":
        price, output, region = core.keynesian(total, r.ad_slope, potential, kappa)
        gap = (
            core.spending(total, r.ad_slope, core.BASE + kappa) - potential
            if region == "full"
            else output - potential
        )
        return Economy(
            spending=total,
            potential_output=potential,
            price_level=price,
            output=output,
            output_gap=gap,
            region=region,
            long_run_price_level=None,
        )
    price, output = core.neoclassical(total, r.ad_slope, r.sras_slope, potential, kappa)
    return Economy(
        spending=total,
        potential_output=potential,
        price_level=price,
        output=output,
        output_gap=output - potential,
        region="short_run",
        long_run_price_level=core.long_run_price(total, r.ad_slope, potential),
    )


def run(r: FoundationsAdAsInputs) -> KitRun[FoundationsAdAsResult, FoundationsAdAsSummary]:
    start = clock()
    before = _economy(r, r.spending_before, r.potential_output, 0.0)
    after = _economy(r, r.spending_after, r.potential_output + r.potential_change, r.cost_shock)
    result = FoundationsAdAsResult(
        before=before,
        after=after,
        output_change=after.output - before.output,
        inflation=(after.price_level - before.price_level) / before.price_level,
    )

    def crossing(name: str, when: str, e: Economy, kappa: float) -> ValidationCheck:
        slopes = r.ad_slope + (r.sras_slope if r.supply_model == "neoclassical" else 0.0)
        # The search holds the price level as a number up to 1e7, which sets its rounding.
        scale = abs(e.spending) + e.potential_output + slopes * 1e7
        return check(
            name,
            f"AD meets AS {when} at the output shown",
            e.output,
            _search(r, e.spending, e.potential_output, kappa),
            scale,
            "The crossing formula against a search along the supply curve.",
            kind="numerical_diagnostic",
        )

    checks = [
        crossing("crossing_before", "before the change", before, 0.0),
        crossing("crossing_after", "after the change", after, r.cost_shock),
        check(
            "on_ad",
            "The new point is on the AD curve",
            after.output,
            after.spending - r.ad_slope * (after.price_level - core.BASE),
            abs(after.spending) + r.ad_slope * (after.price_level + core.BASE) + after.output,
            "Output demanded at the new price level, against the output shown.",
        ),
    ]
    summary = FoundationsAdAsSummary(
        supply_model=r.supply_model,
        price_level_before=before.price_level,
        price_level_after=after.price_level,
        output_before=before.output,
        output_after=after.output,
        output_gap_after=after.output_gap,
        long_run_price_level_after=after.long_run_price_level,
    )
    return KitRun(result, summary, _lines(r, before, after), checks, clock() - start)


def _lines(r: FoundationsAdAsInputs, before: Economy, after: Economy) -> list[Line]:
    prices = [before.price_level, after.price_level, float(core.BASE)]
    if after.long_run_price_level is not None:
        prices.append(after.long_run_price_level)
    low, high = max(0.0, min(prices) - 25), max(prices) + 25
    grid = [low + (high - low) * i / 60 for i in range(61)]

    def curve(line_id: str, label: str, at: Callable[[float], float]) -> Line:
        points = [(at(p), p) for p in grid if at(p) >= 0]
        return Line(id=line_id, label=label, x=[x for x, _ in points], y=[p for _, p in points])

    def supply(line_id: str, label: str, potential: float, kappa: float) -> Line:
        if r.supply_model == "neoclassical":
            return curve(
                line_id, label, lambda p: potential + r.sras_slope * (p - core.BASE - kappa)
            )
        floor, first = core.BASE - core.RISE + kappa, potential - core.SPAN
        left = max(0.0, min(before.output, after.output, first) - 100)
        return Line(
            id=line_id,
            label=label,
            x=[left, first, potential, potential],
            y=[floor, floor, floor + core.RISE, max(high, floor + core.RISE)],
        )

    def demand(line_id: str, label: str, total: float) -> Line:
        return curve(line_id, label, lambda p: core.spending(total, r.ad_slope, p))

    classical = r.supply_model == "neoclassical"
    name = "Short-run supply" if classical else "Supply"
    out = [demand("ad", "Demand before", before.spending)]
    if after.spending != before.spending:
        out.append(demand("ad_after", "Demand after", after.spending))
    moved = r.cost_shock != 0 or r.potential_change != 0
    out.append(supply("as", f"{name} before" if moved else name, before.potential_output, 0.0))
    if moved:
        out.append(supply("as_after", f"{name} after", after.potential_output, r.cost_shock))
    if classical:
        shifted = r.potential_change != 0
        name = "Long-run supply before" if shifted else "Long-run supply"
        out.append(curve("lras", name, lambda _: before.potential_output))
        if shifted:
            out.append(
                curve("lras_after", "Long-run supply after", lambda _: after.potential_output)
            )
    path = [before, after]
    out.append(
        Line(
            id="points",
            label="Equilibrium before and after",
            x=[e.output for e in path],
            y=[e.price_level for e in path],
        )
    )
    if before.long_run_price_level is not None and after.long_run_price_level is not None:
        out.append(
            Line(
                id="long_run",
                label="In the long run, before and after",
                x=[before.potential_output, after.potential_output],
                y=[before.long_run_price_level, after.long_run_price_level],
            )
        )
    return out
