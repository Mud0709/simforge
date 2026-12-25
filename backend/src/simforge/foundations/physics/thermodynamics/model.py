"""One run of IB module P26: a gas takes in heat, does work, or runs once round a Carnot cycle."""
# ruff: noqa: RUF001, RUF002 (maths symbols are the notation)

from __future__ import annotations

import math
from itertools import pairwise

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.thermodynamics.schemas import (
    BOLTZMANN,
    GAS,
    Process,
    State,
    Step,
    ThermodynamicsInputs,
    ThermodynamicsResult,
    ThermodynamicsSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.thermodynamics",
    version="1.0.0",
    name="Thermodynamics (IB Foundations)",
    description="The first and second law on a pressure-volume diagram: heat, work, internal "
    "energy and entropy of a gas, and the most efficient engine there can be.",
)
UNITS = {"pressure": "kPa", "volume": "L", "temperature": "K", "energy": "J", "entropy": "J/K"}
ASSUMPTIONS = [
    Assumption(
        id="monatomic",
        statement="The gas is ideal and its molecules are single atoms, like helium, so its "
        "internal energy is 3/2 nRT.",
    ),
    Assumption(
        id="slow",
        statement="Every change but the free expansion is slow and without friction, so it could "
        "run backwards. Real engines are faster and always less efficient.",
    ),
    Assumption(
        id="sealed", statement="No gas gets in or out, and the container takes up no heat itself."
    ),
]
EQUATIONS = [
    Equation(
        id="first",
        text="Q = ΔU + W",
        meaning="First law: the heat given to a gas warms it or does work.",
    ),
    Equation(
        id="work",
        text="W = PΔV",
        meaning="At constant pressure. In general it is the area under the curve.",
    ),
    Equation(id="internal", text="ΔU = 3/2 nRΔT", meaning="Only the temperature counts."),
    Equation(
        id="adiabatic",
        text="PV^(5/3) = constant",
        meaning="When no heat gets in or out (monatomic gas).",
    ),
    Equation(
        id="entropy",
        text="ΔS = ΔQ ÷ T = Δ(k ln Ω)",
        meaning="Entropy counts the ways Ω in which the molecules can be arranged. In an isolated "
        "system it never falls: the second law.",
    ),
    Equation(
        id="efficiency",
        text="η = useful work ÷ heat in ≤ 1 − T_cold ÷ T_hot",
        meaning="No engine between two temperatures beats Carnot's.",
    ),
]
METHOD_NOTE = "Closed formulas for each change, exact to rounding."
NAMES: dict[Process, str] = {
    "isobaric": "Constant pressure",
    "isovolumetric": "Constant volume",
    "isothermal": "Constant temperature",
    "adiabatic": "No heat in or out",
    "free": "Free expansion",
    "carnot": "Carnot cycle",
}
POINTS = 360  # of the whole path; a cycle's four steps share them


def _ends(kind: Process, a: State, ratio: float, end: float) -> State:
    """The state after a change of volume by ``ratio``, or of temperature to ``end``."""
    if kind == "isovolumetric":
        return State(pressure=a.pressure * end / a.temperature, volume=a.volume, temperature=end)
    if kind == "isobaric":
        return State(
            pressure=a.pressure, volume=a.volume * ratio, temperature=a.temperature * ratio
        )
    if kind == "adiabatic":
        return State(
            pressure=a.pressure * ratio ** (-5 / 3),
            volume=a.volume * ratio,
            temperature=a.temperature * ratio ** (-2 / 3),
        )
    return State(pressure=a.pressure / ratio, volume=a.volume * ratio, temperature=a.temperature)


def _step(kind: Process, name: str, a: State, b: State) -> Step:
    """Heat, energy, work and entropy between two states. kPa × L is J."""
    nr = a.pressure * a.volume / a.temperature
    energy = 1.5 * nr * (b.temperature - a.temperature)
    spread = nr * math.log(b.volume / a.volume)
    if kind == "isobaric":
        work = a.pressure * (b.volume - a.volume)
        heat, entropy = energy + work, 2.5 * spread
    elif kind == "isovolumetric":
        work, heat = 0.0, energy
        entropy = 1.5 * nr * math.log(b.temperature / a.temperature)
    elif kind == "isothermal":
        energy, entropy = 0.0, spread
        heat = work = a.temperature * spread
    elif kind == "adiabatic":
        heat, work, entropy = 0.0, -energy, 0.0
    else:
        heat = work = energy = 0.0
        entropy = spread
    return Step(name=name, heat=heat, energy=energy, work=work, entropy=entropy)


def _curve(kind: Process, a: State, b: State, points: int) -> list[State]:
    if kind == "isovolumetric":
        ts = [a.temperature + (b.temperature - a.temperature) * i / points for i in range(points)]
        return [*(_ends(kind, a, 1.0, t) for t in ts), b]
    vs = [a.volume + (b.volume - a.volume) * i / points for i in range(points)]
    return [*(_ends(kind, a, v / a.volume, 0.0) for v in vs), b]


def run(r: ThermodynamicsInputs) -> KitRun[ThermodynamicsResult, ThermodynamicsSummary]:
    start = clock()
    first = State(pressure=r.pressure, volume=r.volume, temperature=r.temperature)
    nr = r.pressure * r.volume / r.temperature
    if r.process == "carnot":
        # Between the two isotherms the volume grows by (T_hot/T_cold)^(3/2) without heat.
        cooling = (r.temperature / r.cold) ** 1.5
        plan: list[tuple[Process, str, float]] = [
            ("isothermal", "Expands at the hot reservoir", r.expansion),
            ("adiabatic", "Expands and cools, no heat", cooling),
            ("isothermal", "Is squeezed at the cold reservoir", 1 / r.expansion),
            ("adiabatic", "Is squeezed and heats up, no heat", 1 / cooling),
        ]
    else:
        plan = [(r.process, NAMES[r.process], r.expansion)]
    states = [first]
    for kind, _, ratio in plan:
        states.append(_ends(kind, states[-1], ratio, r.end_temperature))
    if r.process == "carnot":
        # The corners' known values, instead of ones a rounding error away.
        states[2:] = [
            State(pressure=s.pressure, volume=s.volume, temperature=r.cold) for s in states[2:4]
        ] + [first]
    steps = [
        _step(kind, name, a, b)
        for (kind, name, _), (a, b) in zip(plan, pairwise(states), strict=True)
    ]
    carnot = r.process == "carnot"
    heat_in = sum(max(0.0, s.heat) for s in steps)
    heat_out = sum(max(0.0, -s.heat) for s in steps)
    work = heat_in - heat_out if carnot else steps[0].work
    # Round a whole cycle the gas is back where it was.
    entropy = 0.0 if carnot else steps[0].entropy
    result = ThermodynamicsResult(
        moles=nr / GAS,
        states=states,
        steps=steps,
        heat_in=heat_in,
        heat_out=heat_out,
        heat=heat_in - heat_out,
        energy=0.0 if carnot else steps[0].energy,
        work=work,
        entropy=entropy,
        efficiency=work / heat_in if heat_in > 0 and work > 0 else None,
        arrangements=entropy / BOLTZMANN / math.log(10),
    )
    curves = [
        _curve(kind, a, b, POINTS // len(plan))
        for (kind, _, _), (a, b) in zip(plan, pairwise(states), strict=True)
    ]
    checks = [
        check(
            "ideal_gas",
            "The gas law holds at the end",
            states[-2 if carnot else -1].pressure * states[-2 if carnot else -1].volume,
            nr * states[-2 if carnot else -1].temperature,
            nr * max(s.temperature for s in states),
            "PV against nRT.",
        )
    ]
    if r.process != "free":
        # Simpson's rule under each curve: a second way to the work.
        area, size = 0.0, 0.0
        for curve in curves:
            for a, m, b in zip(curve[:-2:2], curve[1:-1:2], curve[2::2], strict=True):
                piece = (a.pressure + 4 * m.pressure + b.pressure) * (b.volume - a.volume) / 6
                area += piece
                size += abs(piece)
        checks.append(
            check(
                "area",
                "The work is the area under the curve",
                area,
                work,
                max(size, nr * r.temperature),
                "Added up along the drawn curve by Simpson's rule.",
                allowance=1e-4,  # Simpson's error on these curves stays below 2e-5
                kind="numerical_diagnostic",
            )
        )
    if carnot:
        checks.append(
            check(
                "carnot",
                "The efficiency is Carnot's",
                work / heat_in,
                1 - r.cold / r.temperature,
                1.0,
                "Work ÷ heat in, against 1 − T_cold ÷ T_hot.",
            )
        )
        checks.append(
            check(
                "reservoirs",
                "The two reservoirs' entropy changes cancel",
                heat_in / r.temperature,
                heat_out / r.cold,
                heat_in / r.temperature,
                "Heat ÷ temperature, given and taken.",
            )
        )
    path = [s for k, curve in enumerate(curves) for s in (curve if k == 0 else curve[1:])]
    if r.process == "free":
        path = [states[0], states[1]]  # nothing in between is in equilibrium
    low, high = min(s.volume for s in path), max(s.volume for s in path)
    if low == high:
        low, high = low / 2, high * 2
    volumes = [low + (high - low) * i / 60 for i in range(61)]
    ends = [states[0], states[2] if carnot else states[-1]]
    lines = [
        Line(
            id="path",
            label="The gas",
            x=[s.volume for s in path],
            y=[s.pressure for s in path],
        ),
        Line(
            id="temperatures",
            label="Temperature",
            x=[s.volume for s in path],
            y=[s.temperature for s in path],
        ),
        *(
            Line(
                id=name,
                label=f"{s.temperature:.4g} K",
                x=volumes,
                y=[nr * s.temperature / v for v in volumes],
            )
            for name, s in zip(("isotherm_start", "isotherm_end"), ends, strict=True)
            if name == "isotherm_start" or s.temperature != states[0].temperature
        ),
    ]
    notes = (
        ["The gas rushes into a vacuum. It has no single pressure on the way, so no curve."]
        if r.process == "free"
        else []
    )
    summary = ThermodynamicsSummary(
        process=r.process, heat=result.heat, work=work, efficiency=result.efficiency
    )
    return KitRun(result, summary, lines, checks, clock() - start, notes)
