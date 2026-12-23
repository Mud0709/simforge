"""One run of IB module P4: energy along a track with a resistive force, or a motor lifting."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.energy import track
from simforge.foundations.physics.energy.schemas import (
    EnergyInputs,
    EnergyResult,
    EnergySummary,
    MotorResult,
    TrackResult,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.energy",
    version="1.0.0",
    name="Work, energy and power (IB Foundations)",
    description="Where the energy goes on a ride down a track with a resistive force, and how "
    "much of a motor's energy is useful when it lifts a load.",
)
UNITS = {"energy": "J", "power": "W", "force": "N", "distance": "m", "speed": "m/s", "time": "s"}
ASSUMPTIONS = [
    Assumption(
        id="steady_resistance",
        statement="The resistive force has the same size all along the track. Real drag grows "
        "with speed, and friction is larger where the track is flatter.",
    ),
    Assumption(
        id="stays_on_track",
        statement="The object is a point that slides without turning and never leaves the track.",
    ),
    Assumption(
        id="steady_lift", statement="The motor lifts the load at a steady speed, straight up."
    ),
]
EQUATIONS = [
    Equation(id="kinetic", text="Ek = ½mv²", meaning="Energy of moving."),
    Equation(id="potential", text="ΔEp = mgΔh", meaning="Energy of height."),
    Equation(
        id="balance",
        text="Ek + Ep at the start = Ek + Ep + work against resistance, later",
        meaning="No energy disappears: the missing part has become heat and sound.",
    ),
    Equation(id="work", text="W = Fs", meaning="Work done by a force along the motion."),
    Equation(id="power", text="P = E/t = Fv", meaning="Energy per second."),
    Equation(id="efficiency", text="η = useful energy ÷ energy put in", meaning="Never above 1."),
]
METHOD_NOTE = (
    "Energies follow from the height and the distance along the track. For the curved tracks that "
    "distance is a numerical integral (relative error far below the digits shown), and so are the "
    "times used by the moving picture."
)


def run(r: EnergyInputs) -> KitRun[EnergyResult, EnergySummary]:
    return _track(r) if r.situation == "track" else _motor(r)


def _track(r: EnergyInputs) -> KitRun[EnergyResult, EnergySummary]:
    start = clock()
    path = track.ride(r)
    weight = r.mass * r.gravity
    first = r.mass * r.start_speed * r.start_speed / 2
    x, kinetic, along = path.x[-1], path.kinetic[-1], path.along[-1]
    top = weight * r.height
    here, slope = track.height(r, x), track.gradient(r, x)
    pull = weight * abs(slope) / math.hypot(1.0, slope)
    result = TrackResult(
        outcome="never_starts" if not path.starts else "stops" if path.stops else "reaches_end",
        start_energy=first + top,
        end_distance=x,
        end_height=here,
        end_speed=math.sqrt(2 * kinetic / r.mass),
        kinetic=kinetic,
        potential=weight * here,
        thermal=r.resistance * along,
        path_length=along,
        speed_without_resistance=math.sqrt(
            r.start_speed * r.start_speed + 2 * r.gravity * r.height
        ),
        rolls_back=path.starts and path.stops and slope > 0 and pull > r.resistance,
        times=track.times(r, path),
        distances=path.x,
        heights=[track.height(r, p) for p in path.x],
    )

    # The work of each force added up step by step with another rule (Simpson's).
    n = 4000
    h = x / n
    work = 0.0
    for i in range(n + 1):
        g = track.gradient(r, i * h)
        share = 1 if i in (0, n) else 4 if i % 2 else 2
        work += share * (-weight * g - r.resistance * math.hypot(1.0, g))
    checks = [
        check(
            "work_energy",
            "Change in kinetic energy = work done by the forces",
            kinetic - first,
            work * h / 3,
            first + top + r.resistance * along,
            "The forces along the track, multiplied by distance and added up in 4000 steps.",
            allowance=1e-9,
            kind="numerical_diagnostic",
        ),
        check(
            "energy_adds_up",
            "Kinetic + potential + heat = energy at the start",
            result.kinetic + result.potential + result.thermal,
            result.start_energy,
            result.start_energy + result.thermal,
            "Where the ride stops, this also tests the search for the stopping point.",
            allowance=1e-11,
        ),
    ]
    potential = [weight * y for y in result.heights]
    thermal = [r.resistance * s for s in path.along]
    grid = [r.length * i / 100 for i in range(101)]
    lines = [
        Line(id="kinetic", label="Kinetic", x=path.x, y=path.kinetic),
        Line(id="potential", label="Potential", x=path.x, y=potential),
        Line(id="thermal", label="Heat and sound", x=path.x, y=thermal),
        Line(id="end", label="End of the ride", x=[x], y=[kinetic]),
        Line(id="track", label="Track", x=grid, y=[track.height(r, p) for p in grid]),
    ]
    summary = EnergySummary(
        situation=r.situation,
        outcome=result.outcome,
        start_energy=result.start_energy,
        useful_energy=kinetic,
        wasted_energy=result.thermal,
        end_speed=result.end_speed,
        efficiency=None,
    )
    return KitRun(EnergyResult(track=result, motor=None), summary, lines, checks, clock() - start)


def _motor(r: EnergyInputs) -> KitRun[EnergyResult, EnergySummary]:
    start = clock()
    force = r.mass * r.gravity
    useful, taken = force * r.height, r.input_power * r.time
    speed = r.height / r.time
    result = MotorResult(
        useful_energy=useful,
        input_energy=taken,
        wasted_energy=max(taken - useful, 0.0),
        useful_power=useful / r.time,
        efficiency=min(useful / taken, 1.0),
        speed=speed,
        force=force,
    )
    checks = [
        check(
            "power_two_ways",
            "Useful power = force × speed",
            result.useful_power,
            force * speed,
            result.useful_power,
            "Energy per second, against P = Fv.",
        )
    ]
    lines = [
        Line(id="useful", label="Useful: lifts the load", x=[0, r.time], y=[0, useful]),
        Line(id="input", label="Taken in", x=[0, r.time], y=[0, taken]),
        Line(id="end", label="At the top", x=[r.time], y=[useful]),
    ]
    summary = EnergySummary(
        situation=r.situation,
        outcome="lifted",
        start_energy=taken,
        useful_energy=useful,
        wasted_energy=result.wasted_energy,
        end_speed=speed,
        efficiency=result.efficiency,
    )
    return KitRun(EnergyResult(track=None, motor=result), summary, lines, checks, clock() - start)
