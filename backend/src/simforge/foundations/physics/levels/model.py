"""One run of IB module P20: an electron jumps between two levels of a hydrogen atom."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math
from typing import Literal

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.levels.schemas import (
    MAX_LEVEL,
    LevelsInputs,
    LevelsResult,
    LevelsSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.levels",
    version="1.0.0",
    name="Energy levels (IB Foundations)",
    description="The energy levels of hydrogen, the photon of a jump between two of them, and "
    "the lines that such jumps draw in a spectrum.",
)
UNITS = {"energy": "eV", "wavelength": "nm", "radius": "pm", "speed": "10⁶ m/s"}
ASSUMPTIONS = [
    Assumption(
        id="bohr",
        statement="Bohr's model of hydrogen: one electron on a circle around a nucleus that stays "
        "still. Its energies are right to about 1 part in 2000. The circles aren't: a real "
        "electron has no path.",
    ),
    Assumption(
        id="vacuum",
        statement="Wavelengths are for a vacuum. In air they are about 0.03% shorter.",
    ),
    Assumption(
        id="one_photon",
        statement="The electron makes the whole jump at once, with one photon. The atom's small "
        "recoil is left out.",
    ),
]
EQUATIONS = [
    Equation(
        id="levels",
        text="E = −13.6 eV ÷ n²",
        meaning="HL: the allowed energies of hydrogen. 0 is an electron that is just free.",
    ),
    Equation(
        id="photon",
        text="E = hf",
        meaning="The photon carries exactly the difference between the two levels.",
    ),
    Equation(id="wave", text="λ = c ÷ f = hc ÷ E", meaning="More energy, shorter wavelength."),
    Equation(
        id="momentum",
        text="mvr = nh ÷ 2π",
        meaning="HL: Bohr's rule. Only circles with a whole number n are allowed.",
    ),
]
METHOD_NOTE = (
    "Exact formulas with measured constants (CODATA 2022), rounded only in the last digits."
)
PLANCK = 6.62607015e-34  # J s, exact
LIGHT = 299_792_458.0  # m/s, exact
CHARGE = 1.602176634e-19  # C, exact
MASS = 9.1093837139e-31  # kg, CODATA 2022
EPSILON = 8.8541878188e-12  # F/m, CODATA 2022
VISIBLE = (380.0, 750.0)

# Bohr's energy, me⁴/(8ε₀²h²), in eV, and his radius ε₀h²/(πme²).
RYDBERG = MASS * CHARGE**3 / (8 * EPSILON**2 * PLANCK**2)
RADIUS = EPSILON * PLANCK**2 / (math.pi * MASS * CHARGE**2)


def energy(n: int) -> float:
    return -RYDBERG / (n * n)


def _wavelength(ev: float) -> float:
    """Of a photon with this energy, in nm."""
    return PLANCK * LIGHT / (ev * CHARGE) * 1e9


def _region(nm: float) -> Literal["ultraviolet", "visible", "infrared"]:
    return "ultraviolet" if nm < VISIBLE[0] else "visible" if nm <= VISIBLE[1] else "infrared"


def _speed(n: int) -> float:
    """From mvr = nh/2π, in m/s."""
    return n * PLANCK / (2 * math.pi * MASS * RADIUS * n * n)


def run(r: LevelsInputs) -> KitRun[LevelsResult, LevelsSummary]:
    start = clock()
    n1, n2 = r.start_level, r.end_level
    e1, e2 = energy(n1), energy(n2)
    photon = abs(e1 - e2)
    wavelength = _wavelength(photon)
    result = LevelsResult(
        kind="emission" if n1 > n2 else "absorption",
        start_energy=e1,
        end_energy=e2,
        photon_energy=photon,
        photon_joules=photon * CHARGE * 1e19,
        wavelength=wavelength,
        frequency=photon * CHARGE / PLANCK / 1e14,
        region=_region(wavelength),
        start_radius=RADIUS * n1 * n1 * 1e12,
        end_radius=RADIUS * n2 * n2 * 1e12,
        start_speed=_speed(n1) / 1e6,
        end_speed=_speed(n2) / 1e6,
        to_escape=-e1,
    )

    def by_motion(n: int) -> float:
        """Kinetic plus electric potential energy on the circle, in eV."""
        radius = RADIUS * n * n
        return 0.5 * MASS * _speed(n) ** 2 / CHARGE - CHARGE / (4 * math.pi * EPSILON * radius)

    lower = min(n1, n2)
    checks = [
        check(
            "motion",
            "The energy of the motion is the energy of the level",
            by_motion(n1) - by_motion(n2),
            e1 - e2,
            RYDBERG,
            "Kinetic and electric potential energy on both circles.",
        ),
        check(
            "pull",
            "The electric pull keeps the electron on its circle",
            CHARGE**2 / (4 * math.pi * EPSILON * (RADIUS * n1 * n1) ** 2),
            MASS * _speed(n1) ** 2 / (RADIUS * n1 * n1),
            MASS * _speed(n1) ** 2 / (RADIUS * n1 * n1),
            "Coulomb's law against mv²/r in the first level.",
        ),
    ]
    numbers = [float(n) for n in range(1, MAX_LEVEL + 1)]
    others = range(lower + 1, MAX_LEVEL + 1)
    lines = [
        Line(
            id="levels",
            label="Energy levels",
            x=numbers,
            y=[energy(int(n)) for n in numbers],
        ),
        Line(id="jump", label="The jump", x=[float(n1), float(n2)], y=[e1, e2]),
        Line(
            id="series",
            label="Other jumps",
            x=[_wavelength(energy(n) - energy(lower)) for n in others if n != max(n1, n2)],
            y=[float(n) for n in others if n != max(n1, n2)],
        ),
        Line(id="this", label="This jump", x=[wavelength], y=[float(max(n1, n2))]),
    ]
    summary = LevelsSummary(
        kind=result.kind, photon_energy=photon, wavelength=wavelength, region=result.region
    )
    return KitRun(result, summary, lines, checks, clock() - start)
