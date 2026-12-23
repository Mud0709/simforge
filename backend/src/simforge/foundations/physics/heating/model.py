"""One run of IB module P7: heating a solid through melting and boiling at constant power."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.heating.schemas import (
    HeatingInputs,
    HeatingResult,
    HeatingSummary,
    Stage,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.heating",
    version="1.0.0",
    name="Heating curve (IB Foundations)",
    description="The temperature of a sample heated at constant power as a solid, while it "
    "melts, as a liquid, while it boils and as a gas.",
)
UNITS = {"temperature": "°C", "energy": "J", "time": "s", "power": "W"}
ASSUMPTIONS = [
    Assumption(
        id="no_losses",
        statement="All the heater's energy goes into the sample: none warms the container or the "
        "room.",
    ),
    Assumption(
        id="even_heating",
        statement="The whole sample has one temperature, so it melts and boils at sharp "
        "temperatures.",
    ),
    Assumption(
        id="constant_values",
        statement="Heat capacities and latent heats don't change with temperature, and the gas "
        "is kept at constant pressure. The starting values are for water.",
    ),
]
EQUATIONS = [
    Equation(id="energy", text="Q = Pt", meaning="Energy supplied by the heater."),
    Equation(id="warm", text="Q = mcΔT", meaning="Energy to change the temperature."),
    Equation(id="change", text="Q = mL", meaning="Energy to melt or boil, at one temperature."),
]
METHOD_NOTE = "Exact formulas for each stage in turn, rounded only in the last digits."


def run(r: HeatingInputs) -> KitRun[HeatingResult, HeatingSummary]:
    start = clock()
    m, power, first = r.mass, r.power, r.start_temperature
    melt, boil = r.melting_point, r.boiling_point
    # Each stage: phase, temperature at its start, at its end, energy it takes.
    plan: list[tuple[str, float, float, float]] = []
    here = first
    if first <= melt:
        plan.append(("solid", first, melt, m * r.solid_capacity * (melt - first)))
        plan.append(("melting", melt, melt, m * r.fusion_heat))
        here = melt
    if first <= boil:
        plan.append(("liquid", here, boil, m * r.liquid_capacity * (boil - here)))
        plan.append(("boiling", boil, boil, m * r.vaporisation_heat))
        here = boil

    supplied = power * r.time
    stages: list[Stage] = []
    used = 0.0
    now: tuple[str, float, float | None] | None = None  # phase, temperature, fraction changed
    for phase, low, high, energy in plan:
        stages.append(
            Stage.model_validate(
                {"phase": phase, "energy": energy, "starts": used / power,
                 "ends": (used + energy) / power}
            )
        )  # fmt: skip
        if now is None and supplied < used + energy:
            share = (supplied - used) / energy
            now = (phase, low + (high - low) * share, share if low == high else None)
        used += energy
    stages.append(Stage(phase="gas", energy=0.0, starts=used / power, ends=None))
    if now is None:
        now = ("gas", here + (supplied - used) / (m * r.gas_capacity), None)
    phase, temperature, changed = now
    result = HeatingResult.model_validate(
        {
            "temperature": temperature,
            "phase": phase,
            "changed": changed,
            "energy": supplied,
            "stages": stages,
        }
    )

    # The other way round: the energy needed to reach this state, whatever the heater.
    melted = 1.0 if temperature > melt or phase == "liquid" else changed or 0.0
    boiled = (changed or 0.0) if phase == "boiling" else 1.0 if phase == "gas" else 0.0
    need = 0.0
    if first <= melt:
        need += m * r.solid_capacity * (min(temperature, melt) - first) + m * r.fusion_heat * melted
    if first <= boil and temperature > melt:
        need += m * r.liquid_capacity * (min(temperature, boil) - max(first, melt))
    if first <= boil:
        need += m * r.vaporisation_heat * boiled
    need += m * r.gas_capacity * max(temperature - max(first, boil), 0.0)
    warmth = abs(first) + abs(temperature) + abs(melt) + abs(boil)
    size = supplied + used + warmth * m * max(
        r.solid_capacity, r.liquid_capacity, r.gas_capacity
    )  # fmt: skip
    checks = [
        check(
            "energy_adds_up",
            "Energy needed to reach this state = energy supplied",
            need,
            supplied,
            size,
            "Adding mcΔT and mL for the final state, against power × time.",
        )
    ]

    beyond = 0.1 * (used / power if used > 0 else r.time) + 1e-9
    end = max(used / power + beyond, 1.1 * r.time)
    xs, ys = [0.0], [first]
    for stage, (_, _, high, _) in zip(stages, plan, strict=False):
        assert stage.ends is not None
        xs.append(stage.ends)
        ys.append(high)
    xs.append(end)
    ys.append(here + power * (end - used / power) / (m * r.gas_capacity))
    flat = {s.phase: s for s in stages}
    lines = [
        Line(id="curve", label="Temperature", x=xs, y=ys),
        Line(id="now", label="End of the heating", x=[r.time], y=[temperature]),
    ]
    middles = [
        ((flat[p].starts + (flat[p].ends or 0.0)) / 2, t)
        for p, t in (("melting", melt), ("boiling", boil))
        if p in flat
    ]
    lines.append(
        Line(
            id="flat",
            label="Melting and boiling" if len(middles) == 2 else "Boiling",
            x=[x for x, _ in middles],
            y=[y for _, y in middles],
        )
    )
    summary = HeatingSummary(
        temperature=temperature, phase=result.phase, changed=changed, energy=supplied
    )
    return KitRun(result, summary, lines, checks, clock() - start)
