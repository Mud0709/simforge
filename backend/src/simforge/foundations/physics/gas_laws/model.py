"""One run of IB module P7: an ideal gas before and after one change."""

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.gas_laws.schemas import (
    GasLawsInputs,
    GasLawsResult,
    GasLawsSummary,
    GasState,
)

BOLTZMANN = 1.380649e-23  # J/K, exact by definition of the SI
AVOGADRO = 6.02214076e23  # per mole, exact by definition
GAS_CONSTANT = 8.31446261815324  # J/(mol·K), the exact product of the two

MODEL_INFO = ModelInfo(
    id="physics.foundations.gas_laws",
    version="1.0.0",
    name="The gas laws (IB Foundations)",
    description="A fixed amount of ideal gas before and after a change at constant "
    "temperature, pressure or volume.",
)
UNITS = {"pressure": "kPa", "volume": "litres", "temperature": "K", "energy": "J"}
ASSUMPTIONS = [
    Assumption(
        id="ideal",
        statement="The gas is ideal: its particles take up no room and don't attract each other. "
        "Real gases come close at low pressure and well above their boiling point.",
    ),
    Assumption(id="sealed", statement="No gas gets in or out."),
    Assumption(
        id="slow",
        statement="The change is slow enough for the gas to have one pressure and one "
        "temperature all the way.",
    ),
]
EQUATIONS = [
    Equation(id="gas", text="pV/T = constant", meaning="For a fixed amount of gas, T in kelvin."),
    Equation(id="ideal", text="pV = nRT = NkT", meaning="n in moles, N in particles."),
    Equation(
        id="energy",
        text="average Ek = (3/2)kT",
        meaning="Temperature measures how fast the particles move.",
    ),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."


def run(r: GasLawsInputs) -> KitRun[GasLawsResult, GasLawsSummary]:
    start = clock()
    p, v, t = r.pressure, r.volume, r.temperature
    if r.keep == "temperature":
        p1, v1, t1 = p * v / r.new_volume, r.new_volume, t
    elif r.keep == "pressure":
        p1, v1, t1 = p, r.new_volume, t * r.new_volume / v
    else:
        p1, v1, t1 = p * r.new_temperature / t, v, r.new_temperature

    def state(pressure: float, volume: float, temperature: float) -> GasState:
        return GasState(
            pressure=pressure,
            volume=volume,
            temperature=temperature,
            particle_energy=1.5 * BOLTZMANN * temperature,
        )

    moles = p * v / (GAS_CONSTANT * t)  # kPa × litres = Pa × m³ = J
    result = GasLawsResult(
        before=state(p, v, t),
        after=state(p1, v1, t1),
        moles=moles,
        particles=moles * AVOGADRO,
    )
    checks = [
        check(
            "gas_law",
            "pV/T is the same before and after",
            p1 * v1 / t1,
            p * v / t,
            p * v / t,
            "The three gas laws in one.",
        ),
        check(
            "counting_particles",
            "pV = NkT after the change",
            p1 * v1,
            result.particles * BOLTZMANN * t1,
            p1 * v1,
            "The same gas counted in particles instead of moles.",
        ),
    ]
    low, high = 0.6 * min(v, v1), 1.6 * max(v, v1)

    def at_temperature(line_id: str, label: str, temperature: float) -> Line:
        # Evenly spaced in ratio, so the steep part is as smooth as the flat part.
        xs = [low * (high / low) ** (i / 80) for i in range(81)]
        k = p * v / t * temperature
        return Line(id=line_id, label=label, x=xs, y=[k / x for x in xs])

    lines = [at_temperature("before_curve", f"All states at {t:.4g} K", t)]
    if r.keep != "temperature":
        lines.append(at_temperature("after_curve", f"All states at {t1:.4g} K", t1))
        lines.append(Line(id="path", label="The change", x=[v, v1], y=[p, p1]))
    else:
        steps = [v * (v1 / v) ** (i / 40) for i in range(41)]
        lines.append(Line(id="path", label="The change", x=steps, y=[p * v / x for x in steps]))
    lines.append(Line(id="states", label="Before and after", x=[v, v1], y=[p, p1]))
    summary = GasLawsSummary(
        keep=r.keep,
        pressure_before=p,
        pressure_after=p1,
        volume_before=v,
        volume_after=v1,
        temperature_before=t,
        temperature_after=t1,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
