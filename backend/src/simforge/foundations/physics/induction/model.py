"""One run of IB module P27: the flux through a circuit changes, and an emf appears."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.induction.schemas import (
    InductionInputs,
    InductionResult,
    InductionSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.induction",
    version="1.0.0",
    name="Induction (IB Foundations)",
    description="Faraday's and Lenz's laws: a rod on rails, a generator coil, and a coil in a "
    "field that changes.",
)
UNITS = {"field": "T", "flux": "Wb", "emf": "V", "current": "A", "time": "s"}
ASSUMPTIONS = [
    Assumption(id="uniform", statement="The field is the same everywhere in the circuit."),
    Assumption(
        id="self",
        statement="The current's own magnetic field is too weak to matter for the flux, so "
        "self-induction is left out.",
    ),
    Assumption(
        id="driven",
        statement="Something outside keeps the rod or the coil moving at the same speed, against "
        "the magnetic force.",
    ),
]
EQUATIONS = [
    Equation(
        id="flux",
        text="Φ = BA cos θ",
        meaning="Magnetic flux: how much field passes through a loop. θ is between the field and "
        "the normal of the loop.",
    ),
    Equation(
        id="faraday",
        text="ε = −N × ΔΦ ÷ Δt",
        meaning="Faraday's law. The minus is Lenz's law: the current acts against the change.",
    ),
    Equation(id="rod", text="ε = BvL", meaning="For a rod that cuts straight across the field."),
    Equation(
        id="generator",
        text="ε = NBAω sin ωt",
        meaning="For a coil that turns at a steady rate, ω = 2πf.",
    ),
    Equation(
        id="force",
        text="F = BIL",
        meaning="The force of the field on the current in the rod, against the motion.",
    ),
]
METHOD_NOTE = "Closed formulas. The checks take the slope of the flux from its own formula."
POINTS = 240
ROD_TIME = 3.0
TURNS_SHOWN = 2


def run(r: InductionInputs) -> KitRun[InductionResult, InductionSummary]:
    start = clock()
    n, area = r.turns, r.area * 1e-4
    force = None
    if r.setup == "rod":
        # The loop closes on the left, so its area grows as the rod moves right.
        end = ROD_TIME
        swept = r.length * abs(r.speed) * end
        first = 0.0 if r.speed >= 0 else swept

        def linkage(t: float) -> float:
            return r.field * (first + r.length * r.speed * t)

        def emf(t: float) -> float:
            return -r.field * r.length * r.speed

        n, flux, peak = 1, r.field * swept, emf(0)
        current = peak / r.resistance
        power = peak * current
        force = r.field * current * r.length
    elif r.setup == "coil":
        omega = 2 * math.pi * r.frequency
        end = TURNS_SHOWN / r.frequency
        top = n * r.field * area

        def linkage(t: float) -> float:
            return top * math.cos(omega * t)

        def emf(t: float) -> float:
            return top * omega * math.sin(omega * t)

        flux, peak = r.field * area, top * omega
        current = peak / r.resistance
        power = peak * current / 2
    else:
        end = r.change_time
        slope = (r.end_field - r.field) / end

        def linkage(t: float) -> float:
            return n * area * (r.field + slope * t)

        def emf(t: float) -> float:
            return -n * area * slope

        flux, peak = max(r.field, abs(r.end_field)) * area, emf(0)
        current = peak / r.resistance
        power = peak * current
    peak, current = peak + 0.0, current + 0.0  # no "minus zero"
    result = InductionResult(
        flux=flux,
        linkage=n * flux,
        emf=peak,
        current=current,
        power=power,
        force=None if force is None else force + 0.0,
        duration=end,
        energy=power * end,
    )
    # The mean emf over a short piece is exactly minus the flux change divided by the time.
    a, b = 0.1 * end, 0.13 * end
    m, h = (a + b) / 2, (b - a) / 2
    mean = emf(m)
    if r.setup == "coil":
        mean *= math.sin(omega * h) / (omega * h)
    scale = abs(linkage(a)) + abs(linkage(b))
    checks = [
        check(
            "faraday",
            "The emf is the rate at which the flux linkage falls",
            -(linkage(b) - linkage(a)),
            mean * (b - a),
            scale if scale > 0 else 1.0,
            "Over a short piece of the graph.",
        )
    ]
    if force is not None:
        checks.append(
            check(
                "power",
                "The work of whoever pulls the rod becomes electrical energy",
                -force * r.speed,
                power,
                power,
                "Force times speed against emf times current.",
            )
        )
    if r.setup == "coil":
        step = end / POINTS
        heat = sum(emf(step * i) ** 2 for i in range(POINTS)) * step / r.resistance
        checks.append(
            check(
                "heat",
                "The energy adds up over the turns",
                heat,
                result.energy,
                result.energy,
                "ε² ÷ R added up over the graph, against half the peak power times the time.",
                allowance=1e-12,
            )
        )
    times = [end * i / POINTS for i in range(POINTS + 1)]
    lines = [
        Line(id="linkage", label="Flux linkage", x=times, y=[linkage(t) + 0.0 for t in times]),
        Line(id="emf", label="emf", x=times, y=[emf(t) + 0.0 for t in times]),
    ]
    if r.setup == "coil":
        lines.append(
            Line(
                id="faster",
                label="Turning twice as fast",
                x=times,
                y=[2 * top * omega * math.sin(2 * omega * t) for t in times],
            )
        )
    summary = InductionSummary(setup=r.setup, emf=peak, current=current)
    return KitRun(result, summary, lines, checks, clock() - start)
