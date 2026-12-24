"""One run of IB module P12: a load hung on a spring, or a trolley pushed away by one."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.springs.schemas import (
    SpringsInputs,
    SpringsResult,
    SpringsSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.springs",
    version="1.0.0",
    name="Springs (IB Foundations)",
    description="Hooke's law and the energy stored in a spring: a load hung on it, or a trolley "
    "it pushes away.",
)
UNITS = {
    "extension": "m",
    "force": "N",
    "energy": "J",
    "speed": "m/s",
    "time": "s",
    "spring_constant": "N/m",
}
ASSUMPTIONS = [
    Assumption(
        id="hooke",
        statement="The spring obeys Hooke's law however far it is stretched or squeezed. A real "
        "one stops doing so past its limit of proportionality. Stretched further, it "
        "never gets its old length back.",
    ),
    Assumption(id="light", statement="The spring has no mass of its own."),
    Assumption(
        id="slowly",
        statement="The load is lowered by hand until it hangs still. Dropped, it would fall "
        "twice as far and bounce.",
    ),
    Assumption(
        id="no_friction",
        statement="The trolley rolls without friction, and the spring lets go of it at its "
        "natural length.",
    ),
]
EQUATIONS = [
    Equation(
        id="hooke",
        text="F = −kx",
        meaning="The spring pulls or pushes back, in proportion to how far it is stretched.",
    ),
    Equation(id="hang", text="kx = mg", meaning="A load that hangs still is balanced."),
    Equation(
        id="energy",
        text="E = ½kx²",
        meaning="Stored in the spring: the area under its force-extension line.",
    ),
    Equation(
        id="launch", text="½mv² = ½kx²", meaning="All of it becomes the trolley's kinetic energy."
    ),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."
STRIPS = 1000
POINTS = 200


def run(r: SpringsInputs) -> KitRun[SpringsResult, SpringsSummary]:
    start = clock()
    k, m = r.spring_constant, r.mass
    hang = r.situation == "hang"
    weight = m * r.gravity
    x = weight / k if hang else r.squeeze / 100
    energy = k * x * x / 2
    omega = math.sqrt(k / m)
    speed = x * omega
    # The mean force of each thin strip, times its width.
    strips = math.fsum(k * x * (i + 0.5) / STRIPS * (x / STRIPS) for i in range(STRIPS))
    result = SpringsResult(
        extension=x,
        force=k * x,
        stored_energy=energy,
        weight=weight if hang else None,
        lost_height_energy=weight * x if hang else None,
        launch_speed=None if hang else speed,
        launch_time=None if hang or x == 0 else math.pi / (2 * omega),
        strips_energy=strips,
    )
    checks = [
        check(
            "area",
            "Adding up thin strips under the line gives ½kx²",
            strips,
            energy,
            energy,
            f"{STRIPS} strips, each its middle force times its width.",
        )
    ]
    far = 1.4 * x if x > 0 else 0.1
    lines = [
        Line(id="force", label="Force of the spring", x=[0.0, 100 * far], y=[0.0, k * far]),
        Line(
            id="stored",
            label="Stored energy",
            x=[0.0, 100 * x, 100 * x, 0.0],
            y=[0.0, k * x, 0.0, 0.0],
        ),
        Line(id="here", label="Your spring", x=[100 * x], y=[k * x]),
        Line(
            id="energy",
            label="Energy stored",
            x=[100 * far * i / POINTS for i in range(POINTS + 1)],
            y=[k * (far * i / POINTS) ** 2 / 2 for i in range(POINTS + 1)],
        ),
        Line(id="energy_here", label="Your spring", x=[100 * x], y=[energy]),
    ]
    if hang:
        checks.append(
            check(
                "balanced",
                "The spring's pull balances the weight",
                k * x,
                weight,
                weight,
                "At the length where the load hangs still.",
            )
        )
    else:
        quarter = math.pi / (2 * omega)
        # While it is pushed the trolley moves as in simple harmonic motion; then it coasts.
        times = [2 * quarter * i / POINTS for i in range(POINTS + 1)]
        speeds = [speed * math.sin(min(omega * t, math.pi / 2)) for t in times]
        places = [
            -x * math.cos(omega * t) if t <= quarter else speed * (t - quarter) for t in times
        ]
        lines += [
            Line(id="speed", label="Speed of the trolley", x=times, y=speeds),
            Line(id="place", label="Place of the trolley", x=times, y=[100 * p for p in places]),
        ]
        checks += [
            check(
                "energy_kept",
                "Spring energy and kinetic energy add up to the same at every moment",
                max(
                    abs(k * min(p, 0.0) ** 2 / 2 + m * v * v / 2 - energy)
                    for p, v in zip(places, speeds, strict=True)
                ),
                0.0,
                energy,
                "The largest gap over the push and a little after it.",
            ),
        ]
    summary = SpringsSummary(
        situation=r.situation,
        extension=x,
        force=k * x,
        stored_energy=energy,
        launch_speed=result.launch_speed,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
