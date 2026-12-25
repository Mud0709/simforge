"""One run of IB module P22: neutrons from one fission may cause the next."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from itertools import pairwise

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.fission.schemas import (
    GENERATIONS,
    FissionInputs,
    FissionResult,
    FissionSummary,
    Generation,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.fission",
    version="1.0.0",
    name="Fission (IB Foundations)",
    description="A chain reaction in uranium-235, generation by generation, held by control rods, "
    "and the energy that each fission releases.",
)
UNITS = {"energy": "MeV", "power": "MW", "mass": "u", "fuel": "kg"}
ASSUMPTIONS = [
    Assumption(
        id="shares",
        statement="Each neutron has the same chances, whatever happened before. The shares are "
        "made up to show the idea; a real reactor's depend on its size, fuel and temperature.",
    ),
    Assumption(
        id="moderator",
        statement="Without a moderator the neutrons stay fast, and uranium-238 captures most of "
        "them before they split a uranium-235 nucleus: here 90%, an illustration.",
    ),
    Assumption(
        id="one_reaction",
        statement="Every fission makes the same two nuclei. Really there are hundreds of ways to "
        "split, and the products decay and release some 20 MeV more later.",
    ),
    Assumption(
        id="generations",
        statement="All neutrons of a generation act at once. In a real reactor a few come seconds "
        "late, which gives the control rods time to act.",
    ),
]
EQUATIONS = [
    Equation(
        id="multiplication",
        text="k = neutrons per fission × share that causes another",
        meaning="Below 1 the reaction dies out, at 1 it is steady, above 1 it grows. The page "
        "calls it steady within 0.01 of 1.",
    ),
    Equation(
        id="growth",
        text="fissions after g generations = 100 × kᵍ",
        meaning="The average. Single runs scatter around it.",
    ),
    Equation(
        id="energy",
        text="E = Δm × c², with 1 u × c² = 931.5 MeV",
        meaning="The products are lighter than what went in. The missing mass is the energy.",
    ),
    Equation(
        id="power",
        text="fissions a second = power ÷ energy of one fission",
        meaning="The heat goes through a heat exchanger to the turbines.",
    ),
]
METHOD_NOTE = (
    "The averages and energies are exact formulas with measured masses (AME2020). The reaction "
    "itself is drawn at random: another seed gives another one."
)
FIRST = 100  # fissions to begin with
UNIT = 1.66053906892e-27  # kg, CODATA 2022
LIGHT = 299_792_458.0
CHARGE = 1.602176634e-19
UNIT_MEV = UNIT * LIGHT**2 / CHARGE / 1e6
NEUTRON = 1.00866491606  # u, CODATA 2022
URANIUM = 235.0439281  # the rest are masses of neutral atoms in u, AME2020
#: Mass of the two products together, and the neutrons set free with them.
PRODUCTS = {
    "barium_krypton": (140.914404 + 91.9261731, 3),
    "xenon_strontium": (139.9216458 + 93.9153556, 2),
}
FAST_CAPTURED = 90.0
STEADY = 0.01


def run(r: FissionInputs) -> KitRun[FissionResult, FissionSummary]:
    start = clock()
    stay = 1 - r.escaped / 100
    captured = max(r.captured, FAST_CAPTURED) if r.moderator == "none" else r.captured
    split = 1 - captured / 100
    free = 1 - r.rods / 100
    k = r.released * stay * free * split
    without_rods = r.released * stay * split
    steady = 100 * (1 - 1 / without_rods) if without_rods >= 1 else None

    # One reaction by chance: where each neutron goes, in this order.
    rng = np.random.default_rng(r.seed)
    fate = [r.escaped / 100, stay * r.rods / 100, stay * free * captured / 100]
    fate.append(max(0.0, 1 - sum(fate)))
    whole = int(r.released)
    now = FIRST
    generations = []
    for _ in range(GENERATIONS + 1):
        neutrons = whole * now + int(rng.binomial(now, r.released - whole))
        away, rods, taken, more = (int(v) for v in rng.multinomial(neutrons, fate))
        generations.append(
            Generation(fissions=now, neutrons=neutrons, escaped=away, absorbed=rods, captured=taken)
        )
        now = more

    products, set_free = PRODUCTS[r.reaction]
    lost = URANIUM + NEUTRON - products - set_free * NEUTRON
    energy = lost * UNIT_MEV
    joules = energy * 1e6 * CHARGE
    rate = r.power * 1e6 / joules
    atom = URANIUM * UNIT
    result = FissionResult(
        multiplication=k,
        behaviour="steady" if abs(k - 1) <= STEADY else "grows" if k > 1 else "dies out",
        after=FIRST * k**GENERATIONS,
        steady_rods=steady,
        captured_used=captured,
        generations=generations,
        mass_lost=lost,
        energy=energy,
        energy_joules=joules * 1e11,
        fissions_per_second=rate / 1e19,
        fuel_per_day=rate * 86400 * atom,
        energy_per_kilogram=joules / atom / 1e13,
    )
    checks = [
        check(
            "neutrons",
            "Every neutron is accounted for",
            float(
                sum(
                    a.escaped + a.absorbed + a.captured + b.fissions
                    for a, b in pairwise(generations)
                )
            ),
            float(sum(g.neutrons for g in generations[:-1])),
            1.0,
            "Escaped, absorbed, captured or used for the next fission.",
            allowance=0.0,
        ),
        check(
            "fuel",
            "A day's fuel holds a day's energy",
            result.fuel_per_day * result.energy_per_kilogram * 1e13,
            r.power * 1e6 * 86400,
            r.power * 1e6 * 86400,
            "Mass times energy per kilogram, against power times time.",
        ),
    ]
    if steady is not None:
        checks.append(
            check(
                "steady",
                "With the steady rod share one neutron goes on",
                r.released * stay * (1 - steady / 100) * split,
                1.0,
                without_rods,
                "The shares multiplied again with that rod share.",
            )
        )
    numbers = [float(g) for g in range(GENERATIONS + 1)]
    lines = [
        Line(
            id="fissions",
            label="This reaction",
            x=numbers,
            y=[float(g.fissions) for g in generations],
        ),
        Line(id="average", label="Average", x=numbers, y=[FIRST * k**g for g in numbers]),
        Line(
            id="by_rods",
            label="Neutrons that go on",
            x=[0.0, 100.0],
            y=[without_rods, 0.0],
        ),
        Line(id="one", label="Steady", x=[0.0, 100.0], y=[1.0, 1.0]),
        Line(id="here", label="This run", x=[r.rods], y=[k]),
    ]
    summary = FissionSummary(
        multiplication=k,
        behaviour=result.behaviour,
        energy=energy,
        fuel_per_day=result.fuel_per_day,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
