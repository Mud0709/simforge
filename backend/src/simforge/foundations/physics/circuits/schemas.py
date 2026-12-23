"""Request and response of IB module P8, resistors in circuits (Physics B.5)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

Layout = Literal["series", "parallel", "mixed"]


def _resistor(default: float, name: str) -> Any:
    return Field(default=default, ge=1e-3, le=1e6, description=f"Resistance of {name}, in Ω.")


class CircuitsInputs(KitInputs):
    layout: Layout = Field(
        default="mixed",
        description="Three resistors in series, in parallel, or R₁ in series with R₂ and R₃ in "
        "parallel.",
    )
    emf: Num = Field(default=12.0, ge=1e-3, le=1e6, description="Emf of the cell ε, in V.")
    internal_resistance: Num = Field(
        default=1.0, ge=0.0, le=1e6, description="Internal resistance of the cell r, in Ω."
    )
    resistance_1: Num = _resistor(3.0, "R₁")
    resistance_2: Num = _resistor(6.0, "R₂")
    resistance_3: Num = _resistor(12.0, "R₃")


class CircuitsRequest(CircuitsInputs):
    save_experiment: bool = True


class Resistor(StrictModel):
    name: str
    resistance: float
    current: float = Field(description="In A.")
    voltage: float = Field(description="Potential difference across it, in V.")
    power: float = Field(description="In W.")


class CircuitsResult(StrictModel):
    current: float = Field(description="Through the cell, in A.")
    external_resistance: float = Field(description="Of the three resistors together, in Ω.")
    terminal_voltage: float = Field(description="Across the cell's terminals, in V.")
    lost_voltage: float = Field(description="Across the internal resistance, in V.")
    resistors: list[Resistor]
    cell_power: float = Field(description="εI, in W.")
    internal_power: float = Field(description="Wasted inside the cell, in W.")


class CircuitsSummary(StrictModel):
    layout: str
    current: float
    external_resistance: float
    terminal_voltage: float
    cell_power: float
    current_1: float
    current_2: float
    current_3: float


class CircuitsResponse(KitResponse):
    parameters: CircuitsInputs
    result: CircuitsResult
    summary: CircuitsSummary
