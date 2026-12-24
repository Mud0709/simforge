"""Request and response of IB module P14: resistivity, and a sensor in a potential divider (B.5)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num


class ResistanceInputs(KitInputs):
    kind: Literal["wire", "thermistor", "light"] = Field(
        default="wire",
        description="A wire on its own, or a thermistor or light-dependent resistor in a "
        "potential divider.",
    )
    voltage: Num = Field(default=6.0, ge=1e-3, le=1e5, description="Voltage of the supply, in V.")
    resistivity: Num = Field(
        default=1.1e-6, ge=1e-9, le=1e6, description="Wire: resistivity ρ, in Ω m."
    )
    length: Num = Field(default=1.0, ge=1e-3, le=1e6, description="Wire: length L, in m.")
    diameter: Num = Field(default=0.4, ge=1e-3, le=100, description="Wire: diameter, in mm.")
    fixed_resistance: Num = Field(
        default=1000.0, ge=0.1, le=1e9, description="Divider: the fixed resistor, in Ω."
    )
    measure: Literal["sensor", "fixed"] = Field(
        default="fixed", description="Divider: which resistor the voltmeter is across."
    )
    temperature: Num = Field(
        default=40.0, ge=-50, le=150, description="Thermistor: its temperature, in °C."
    )
    thermistor_at_25: Num = Field(
        default=1000.0, ge=1, le=1e8, description="Thermistor: its resistance at 25 °C, in Ω."
    )
    thermistor_b: Num = Field(
        default=3950.0,
        ge=500,
        le=8000,
        description="Thermistor: how strongly it reacts to temperature (its B value), in K.",
    )
    brightness: Num = Field(
        default=100.0, ge=0.1, le=1e5, description="LDR: brightness of the light, in lux."
    )
    ldr_at_10: Num = Field(
        default=10000.0, ge=1, le=1e8, description="LDR: its resistance at 10 lux, in Ω."
    )
    ldr_gamma: Num = Field(
        default=0.7, ge=0.1, le=2, description="LDR: how strongly it reacts to light."
    )


class ResistanceRequest(ResistanceInputs):
    save_experiment: bool = True


class ResistanceResult(StrictModel):
    resistance: float = Field(description="Of the wire or the sensor, in Ω.")
    area: float | None = Field(description="Wire: cross-section, in m².")
    current: float = Field(description="In A.")
    power: float = Field(description="Turned into heat in the wire or in the sensor, in W.")
    output_voltage: float | None = Field(description="Divider: what the voltmeter reads, in V.")
    sensor_voltage: float | None
    fixed_voltage: float | None


class ResistanceSummary(StrictModel):
    kind: str
    resistance: float
    current: float
    output_voltage: float | None


class ResistanceResponse(KitResponse):
    parameters: ResistanceInputs
    result: ResistanceResult
    summary: ResistanceSummary
