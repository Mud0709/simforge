"""Request and response of IB module E5, the AD-AS diagram (Econ 3.2).

Output and spending are in billions of dollars; the price level is an index.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.economy.ad_as import core
from simforge.foundations.kit import KitInputs, KitResponse, Num

SupplyModel = Literal["keynesian", "neoclassical"]
MAX_SPENDING = 1e5


def _part(default: float, what: str, low: float = 0.0) -> Any:
    return Field(
        default=default,
        ge=low,
        le=MAX_SPENDING,
        description=f"{what} at a price level of 100, in $ billion.",
    )


def _change(default: float, what: str) -> Any:
    return Field(
        default=default,
        ge=-MAX_SPENDING,
        le=MAX_SPENDING,
        description=f"Change in {what}, in $ billion.",
    )


class FoundationsAdAsInputs(KitInputs):
    supply_model: SupplyModel = Field(
        default="keynesian", description="Which aggregate supply curve to use."
    )
    consumption: Num = _part(450.0, "Consumption C")
    investment: Num = _part(120.0, "Investment I")
    government: Num = _part(180.0, "Government spending G")
    net_exports: Num = _part(-20.0, "Net exports X − M", -MAX_SPENDING)
    consumption_change: Num = _change(0.0, "consumption")
    investment_change: Num = _change(0.0, "investment")
    government_change: Num = _change(50.0, "government spending")
    net_exports_change: Num = _change(0.0, "net exports")
    cost_shock: Num = Field(
        default=0.0,
        ge=-50.0,
        le=100.0,
        description="How far higher costs lift short-run supply, in index points; below 0 for "
        "lower costs.",
    )
    potential_output: Num = Field(
        default=1000.0,
        ge=200.0,
        le=MAX_SPENDING,
        description="Output at full employment, in $ billion.",
    )
    potential_change: Num = _change(0.0, "potential output (more or better resources)")
    ad_slope: Num = Field(
        default=5.0,
        ge=0.1,
        le=100.0,
        description="How much less is bought per index point on the price level, in $ billion.",
    )
    sras_slope: Num = Field(
        default=10.0,
        ge=0.1,
        le=100.0,
        description="Neoclassical only: how much more firms make in the short run per index "
        "point on the price level, in $ billion.",
    )

    @property
    def spending_before(self) -> float:
        return self.consumption + self.investment + self.government + self.net_exports

    @property
    def spending_after(self) -> float:
        change = (
            self.consumption_change
            + self.investment_change
            + self.government_change
            + self.net_exports_change
        )
        return self.spending_before + change

    @model_validator(mode="after")
    def _the_economy_exists(self) -> Self:
        cases = (
            ("before the changes", self.spending_before, self.potential_output, 0.0),
            (
                "after the changes",
                self.spending_after,
                self.potential_output + self.potential_change,
                self.cost_shock,
            ),
        )
        for when, total, potential, kappa in cases:
            if potential <= core.SPAN:
                raise ValueError(
                    f"potential output {when} is {potential:.6g}: keep it above {core.SPAN}"
                )
            if self.supply_model == "keynesian":
                p, y, _ = core.keynesian(total, self.ad_slope, potential, kappa)
                points = [(p, y)]
            else:
                points = [
                    core.neoclassical(total, self.ad_slope, self.sras_slope, potential, kappa),
                    (core.long_run_price(total, self.ad_slope, potential), potential),
                ]
            if any(not (p > 0 and y > 0) for p, y in points):
                raise ValueError(
                    f"{when}, output or the price level would be 0 or less: use smaller changes, "
                    "or spending closer to potential output"
                )
        return self


class FoundationsAdAsRequest(FoundationsAdAsInputs):
    save_experiment: bool = True


class Economy(StrictModel):
    """Where AD meets AS."""

    spending: float = Field(description="C + I + G + (X − M) at a price level of 100.")
    potential_output: float
    price_level: float
    output: float
    output_gap: float = Field(
        description="Output minus potential output. On the vertical part of the Keynesian curve: "
        "spending at the full-employment price level minus potential output."
    )
    region: Literal["spare", "bottleneck", "full", "short_run"] = Field(
        description="The part of the Keynesian curve; 'short_run' for the neoclassical model."
    )
    long_run_price_level: float | None = Field(
        description="Neoclassical only: the price level once wages have adjusted (AD meets LRAS)."
    )


class FoundationsAdAsResult(StrictModel):
    before: Economy
    after: Economy
    output_change: float
    inflation: float = Field(description="Change in the price level as a fraction of its start.")


class FoundationsAdAsSummary(StrictModel):
    supply_model: str
    price_level_before: float
    price_level_after: float
    output_before: float
    output_after: float
    output_gap_after: float
    long_run_price_level_after: float | None


class FoundationsAdAsResponse(KitResponse):
    parameters: FoundationsAdAsInputs
    result: FoundationsAdAsResult
    summary: FoundationsAdAsSummary
