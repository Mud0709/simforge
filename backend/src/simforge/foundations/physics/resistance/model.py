"""One run of IB module P14: a wire's resistance, or a sensor sharing a voltage with a resistor."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.resistance.schemas import (
    ResistanceInputs,
    ResistanceResult,
    ResistanceSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.resistance",
    version="1.0.0",
    name="Resistance of wires and sensors (IB Foundations)",
    description="A wire's resistance from its material, length and thickness; a thermistor or a "
    "light-dependent resistor in a potential divider.",
)
UNITS = {
    "resistance": "Ω",
    "resistivity": "Ω m",
    "voltage": "V",
    "current": "A",
    "power": "W",
    "temperature": "°C",
    "brightness": "lux",
}
ASSUMPTIONS = [
    Assumption(
        id="same_temperature",
        statement="The wire stays at one temperature. A real one warms up when a large current "
        "flows, and its resistance goes up.",
    ),
    Assumption(
        id="sensor_curves",
        statement="The sensors follow the curves their makers use, R = R₂₅ e^(B(1/T − 1/298.15)) "
        "and R = R₁₀(10/lux)^γ. These are fits to measurements, not laws, and the starting "
        "numbers are typical ones.",
    ),
    Assumption(
        id="ideal_meter",
        statement="The voltmeter takes no current, and the supply has no internal resistance.",
    ),
]
EQUATIONS = [
    Equation(
        id="resistivity",
        text="ρ = RA/L, so R = ρL/A",
        meaning="Longer means more resistance, thicker means less.",
    ),
    Equation(id="ohm", text="V = IR", meaning="The current through the wire or the divider."),
    Equation(
        id="divider",
        text="V₁/V₂ = R₁/R₂",
        meaning="Two resistors in series share the voltage in proportion to their resistance.",
    ),
]
METHOD_NOTE = (
    "Exact formulas, rounded only in the last digits. The sensors' curves are typical fits, not "
    "exact laws."
)
POINTS = 200
ROOM = 298.15  # 25 °C in kelvin


def sensor(r: ResistanceInputs, setting: float) -> float:
    """Resistance at this temperature (°C) or brightness (lux)."""
    if r.kind == "thermistor":
        return r.thermistor_at_25 * math.exp(r.thermistor_b * (1 / (setting + 273.15) - 1 / ROOM))
    return r.ldr_at_10 * float((10 / setting) ** r.ldr_gamma)


def run(r: ResistanceInputs) -> KitRun[ResistanceResult, ResistanceSummary]:
    start = clock()
    if r.kind == "wire":
        area = math.pi * (r.diameter / 1000) ** 2 / 4
        resistance = r.resistivity * r.length / area
        current = r.voltage / resistance
        result = ResistanceResult(
            resistance=resistance,
            area=area,
            current=current,
            power=r.voltage * current,
            output_voltage=None,
            sensor_voltage=None,
            fixed_voltage=None,
        )
        pieces = math.fsum([r.resistivity * (r.length / 100) / area] * 100)
        strands = 1 / math.fsum([1 / (r.resistivity * r.length / (area / 100))] * 100)
        checks = [
            check(
                "end_to_end",
                "A hundred short pieces in series have the same resistance",
                pieces,
                resistance,
                resistance,
                "Why R grows with the length.",
            ),
            check(
                "side_by_side",
                "So do a hundred thin strands in parallel",
                strands,
                resistance,
                resistance,
                "Why R falls as the wire gets thicker.",
            ),
        ]
        thick = [r.diameter * (0.4 + 2.1 * i / POINTS) for i in range(POINTS + 1)]
        lines = [
            Line(
                id="by_length",
                label="Resistance at this thickness",
                x=[0.0, 2 * r.length],
                y=[0.0, 2 * resistance],
            ),
            Line(id="here_length", label="Your wire", x=[r.length], y=[resistance]),
            Line(
                id="by_thickness",
                label="Resistance at this length",
                x=thick,
                y=[resistance * (r.diameter / d) ** 2 for d in thick],
            ),
            Line(id="here_thickness", label="Your wire", x=[r.diameter], y=[resistance]),
        ]
    else:
        here = r.temperature if r.kind == "thermistor" else r.brightness
        resistance = sensor(r, here)

        def share(of: float) -> float:
            """What the voltmeter reads when the sensor has this resistance."""
            top = of if r.measure == "sensor" else r.fixed_resistance
            return r.voltage * top / (of + r.fixed_resistance)

        current = r.voltage / (resistance + r.fixed_resistance)
        on_sensor = current * resistance
        on_fixed = current * r.fixed_resistance
        output = share(resistance)
        result = ResistanceResult(
            resistance=resistance,
            area=None,
            current=current,
            power=current * on_sensor,
            output_voltage=output,
            sensor_voltage=on_sensor,
            fixed_voltage=on_fixed,
        )
        checks = [
            check(
                "loop",
                "The two voltages add up to the supply's",
                on_sensor + on_fixed,
                r.voltage,
                r.voltage,
                "Kirchhoff's voltage law.",
            ),
            check(
                "reading",
                "The voltmeter's share is its resistor's current times resistance",
                output,
                on_sensor if r.measure == "sensor" else on_fixed,
                r.voltage,
                "The divider rule against V = IR.",
            ),
        ]
        if r.kind == "thermistor":
            low, high = min(-10.0, r.temperature - 10), max(100.0, r.temperature + 10)
            settings = [low + (high - low) * i / POINTS for i in range(POINTS + 1)]
        else:
            low, high = min(1.0, r.brightness / 2), max(1000.0, 2 * r.brightness)
            settings = [low * (high / low) ** (i / POINTS) for i in range(POINTS + 1)]
        values = [sensor(r, s) for s in settings]
        lines = [
            Line(id="output", label="Reading", x=settings, y=[share(v) for v in values]),
            Line(id="here_output", label="Your setting", x=[here], y=[output]),
            Line(id="sensor", label="Resistance of the sensor", x=settings, y=values),
            Line(id="here_sensor", label="Your setting", x=[here], y=[resistance]),
        ]
    summary = ResistanceSummary(
        kind=r.kind,
        resistance=result.resistance,
        current=result.current,
        output_voltage=result.output_voltage,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
