"""One run of IB module P13: weight, buoyancy and Stokes drag on a small ball in a fluid."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.fluid.schemas import FluidInputs, FluidResult, FluidSummary

MODEL_INFO = ModelInfo(
    id="physics.foundations.fluid",
    version="1.0.0",
    name="Falling through a fluid (IB Foundations)",
    description="A small ball let go in a fluid: its weight, the buoyancy, the viscous drag and "
    "the terminal speed.",
)
UNITS = {
    "force": "N",
    "speed": "m/s",
    "time": "s",
    "density": "kg/m³",
    "viscosity": "Pa s",
    "radius": "mm",
}
ASSUMPTIONS = [
    Assumption(
        id="stokes",
        statement="The drag follows Stokes' law, F = 6πηrv. It holds for a small, smooth, slow "
        "ball, with a Reynolds number well below 1. Faster than that, real drag is larger.",
    ),
    Assumption(id="deep", statement="The fluid is still, and its walls and bottom are far away."),
    Assumption(
        id="no_added_mass",
        statement="The fluid the ball has to push out of its way as it speeds up is left out. "
        "This changes how fast it gets to its terminal speed, not that speed.",
    ),
]
EQUATIONS = [
    Equation(
        id="buoyancy",
        text="Fb = ρVg",
        meaning="Buoyancy: the weight of the fluid that the ball pushes aside.",
    ),
    Equation(id="drag", text="Fd = 6πηrv", meaning="Viscous drag grows with the speed."),
    Equation(
        id="terminal",
        text="mg = Fb + Fd",
        meaning="At the terminal speed the forces balance, so the speed stops changing.",
    ),
    Equation(
        id="speeding_up",
        text="v = v_t(1 − e^(−t/τ)), τ = m/(6πηr)",
        meaning="How it gets there. Beyond the IB formula sheet.",
    ),
]
METHOD_NOTE = (
    "Exact solution of ma = mg − Fb − Fd, rounded only in the last digits. The equation itself is "
    "a model: see the assumptions."
)
POINTS = 200
SPAN = 6  # time constants shown: 99.8% of the terminal speed


def run(r: FluidInputs) -> KitRun[FluidResult, FluidSummary]:
    start = clock()
    radius = r.radius / 1000
    volume = 4 / 3 * math.pi * radius**3
    mass = r.ball_density * volume
    weight, buoyancy = mass * r.gravity, r.fluid_density * volume * r.gravity
    net = (r.ball_density - r.fluid_density) * volume * r.gravity
    per_speed = 6 * math.pi * r.viscosity * radius  # drag for each m/s
    speed = abs(net) / per_speed
    tau = mass / per_speed
    reynolds = 2 * radius * r.fluid_density * speed / r.viscosity
    result = FluidResult(
        weight=weight,
        buoyancy=buoyancy,
        net_force=net,
        direction="sinks" if net > 0 else "rises" if net < 0 else "floats",
        terminal_speed=speed,
        drag=per_speed * speed,
        time_constant=tau,
        settling_time=tau * math.log(100),
        reynolds=reynolds,
        stokes_fits=reynolds < 1,
    )

    times = [SPAN * tau * i / POINTS for i in range(POINTS + 1)]
    speeds = [-speed * math.expm1(-t / tau) for t in times]
    drags = [per_speed * v for v in speeds]
    # Newton's second law in small steps, with the average drag of each step.
    slow, step = 0.0, SPAN * tau / 2000
    push, half = abs(net) * step / mass, per_speed * step / (2 * mass)
    for _ in range(2000):
        slow = (slow * (1 - half) + push) / (1 + half)
    density_gap = abs(r.ball_density - r.fluid_density) * r.gravity
    checks = [
        check(
            "balance",
            "At the terminal speed, 2r²Δρg/(9η) gives the same number",
            speed,
            2 * radius**2 * density_gap / (9 * r.viscosity),
            speed,
            "The formula with the volume worked out by hand.",
        ),
        check(
            "small_steps",
            "Following the ball in small steps ends at the same speed",
            slow,
            speeds[-1],
            speed,
            "2000 steps of Newton's second law, each with its average drag.",
            allowance=1e-6,
            kind="numerical_diagnostic",
        ),
    ]
    lines = [
        Line(id="speed", label="Speed", x=times, y=speeds),
        Line(id="terminal", label="Terminal speed", x=[0.0, times[-1]], y=[speed, speed]),
        Line(id="weight", label="Weight", x=[0.0, times[-1]], y=[weight, weight]),
        Line(id="buoyancy", label="Buoyancy", x=[0.0, times[-1]], y=[buoyancy, buoyancy]),
        Line(id="drag", label="Drag", x=times, y=drags),
    ]
    notes = []
    if not result.stokes_fits:
        notes.append(
            f"The Reynolds number is {reynolds:.3g}, above 1, so Stokes' law no longer holds: a "
            "real ball would be slower than this."
        )
    summary = FluidSummary(
        direction=result.direction,
        buoyancy=buoyancy,
        terminal_speed=speed,
        settling_time=result.settling_time,
        stokes_fits=result.stokes_fits,
    )
    return KitRun(result, summary, lines, checks, clock() - start, notes)
