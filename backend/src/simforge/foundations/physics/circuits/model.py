"""One run of IB module P8: a cell with internal resistance and three resistors."""

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.circuits.schemas import (
    CircuitsInputs,
    CircuitsResult,
    CircuitsSummary,
    Resistor,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.circuits",
    version="1.0.0",
    name="Resistors in circuits (IB Foundations)",
    description="A cell with internal resistance and three resistors in series, in parallel or "
    "both: how they share the current, the voltage and the power.",
)
UNITS = {"current": "A", "voltage": "V", "resistance": "Ω", "power": "W"}
ASSUMPTIONS = [
    Assumption(
        id="ohmic",
        statement="Every resistor obeys Ohm's law: its resistance stays the same when it warms "
        "up. A filament lamp does not.",
    ),
    Assumption(id="wires", statement="The wires have no resistance."),
    Assumption(
        id="cell", statement="The cell's emf and internal resistance stay the same as it is used."
    ),
]
EQUATIONS = [
    Equation(id="ohm", text="V = IR", meaning="For each resistor."),
    Equation(id="series", text="R = R₁ + R₂ + …", meaning="In series: the same current in all."),
    Equation(
        id="parallel",
        text="1/R = 1/R₁ + 1/R₂ + …",
        meaning="In parallel: the same voltage across all.",
    ),
    Equation(id="cell", text="ε = I(R + r)", meaning="The cell drives the whole circuit."),
    Equation(id="power", text="P = IV = I²R", meaning="Energy per second in each part."),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."


def run(r: CircuitsInputs) -> KitRun[CircuitsResult, CircuitsSummary]:
    start = clock()
    inner = r.internal_resistance
    values = [r.resistance_1, r.resistance_2, r.resistance_3]
    r1, r2, r3 = values
    if r.layout == "series":
        outer = r1 + r2 + r3
    elif r.layout == "parallel":
        outer = 1 / (1 / r1 + 1 / r2 + 1 / r3)
    else:
        pair = r2 * r3 / (r2 + r3)
        outer = r1 + pair
    current = r.emf / (outer + inner)
    terminal = current * outer
    if r.layout == "series":
        currents, voltages = [current] * 3, [current * x for x in values]
    elif r.layout == "parallel":
        currents, voltages = [terminal / x for x in values], [terminal] * 3
    else:
        shared = current * pair
        currents = [current, shared / r2, shared / r3]
        voltages = [current * r1, shared, shared]
    result = CircuitsResult(
        current=current,
        external_resistance=outer,
        terminal_voltage=terminal,
        lost_voltage=current * inner,
        resistors=[
            Resistor(name=f"R{'₁₂₃'[i]}", resistance=x, current=c, voltage=v, power=c * v)
            for i, (x, c, v) in enumerate(zip(values, currents, voltages, strict=True))
        ],
        cell_power=r.emf * current,
        internal_power=current * current * inner,
    )
    i1, i2, i3 = currents
    v1, v2, v3 = (c * x for c, x in zip(currents, values, strict=True))
    if r.layout == "series":
        meeting, loop = current - i3, v1 + v2 + v3
    elif r.layout == "parallel":
        meeting, loop = current - i1 - i2 - i3, v1
    else:
        meeting, loop = i1 - i2 - i3, v1 + v3
    checks = [
        check(
            "junction",
            "Kirchhoff's first law: current in = current out",
            meeting,
            0.0,
            current,
            "Where the wires join; in series, the same current in every resistor.",
        ),
        check(
            "loop",
            "Kirchhoff's second law: voltages around a loop = emf",
            loop + current * inner,
            r.emf,
            r.emf,
            "Going round through the last resistor of the loop and the cell.",
        ),
        check(
            "power",
            "Power from the cell = power used in every part",
            sum(x.power for x in result.resistors) + result.internal_power,
            result.cell_power,
            result.cell_power,
            "The energy the cell gives each second all turns into heat.",
        ),
    ]
    short = r.emf / inner if inner > 0 else 2 * current
    end = min(short, 2 * current)
    lines = [
        Line(id="cell", label="What the cell can give", x=[0.0, end],
             y=[r.emf, max(r.emf - end * inner, 0.0)]),
        Line(id="circuit", label="What the resistors need", x=[0.0, min(end, r.emf / outer)],
             y=[0.0, min(end, r.emf / outer) * outer]),
        Line(id="now", label="This circuit", x=[current], y=[terminal]),
    ]  # fmt: skip
    summary = CircuitsSummary(
        layout=r.layout,
        current=current,
        external_resistance=outer,
        terminal_voltage=terminal,
        cell_power=result.cell_power,
        current_1=i1,
        current_2=i2,
        current_3=i3,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
