"""One run of IB module P24: a body rolls down a slope, or a force turns it on an axle."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.rotation.schemas import (
    GRAVITY,
    AxleMotion,
    RotationInputs,
    RotationResult,
    RotationSummary,
    Shape,
    SlopeMotion,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.rotation",
    version="1.0.0",
    name="Rotation (IB Foundations)",
    description="Torque, moment of inertia and angular momentum: bodies that roll down a slope, "
    "and a wheel that is pushed and then loaded.",
)
UNITS = {"length": "m", "time": "s", "angle": "rad", "mass": "kg", "energy": "J"}
ASSUMPTIONS = [
    Assumption(
        id="rigid",
        statement="The body is rigid and even. A hoop has all its mass at the rim, and a hollow "
        "ball has it in a thin shell.",
    ),
    Assumption(
        id="friction",
        statement="Static and dynamic friction have the same coefficient. Rolling itself costs no "
        "energy, there is no air resistance, and the axle turns freely.",
    ),
    Assumption(
        id="clay",
        statement="The clay falls straight down onto the rim and sticks at once. It brings no "
        "angular momentum about the axle.",
    ),
    Assumption(id="gravity", statement=f"g is {GRAVITY} m/s²."),
]
EQUATIONS = [
    Equation(id="torque", text="τ = Fr sin θ", meaning="The turning effect of a force."),
    Equation(
        id="inertia",
        text="I = Σmr²",
        meaning="Mass far from the axis counts more. Solid ball ⅖mr², hollow ball ⅔mr², "
        "cylinder ½mr², hoop mr².",
    ),
    Equation(id="newton", text="τ = Iα", meaning="Newton's second law for rotation."),
    Equation(
        id="rolling",
        text="v = ωr, so a = g sin θ ÷ (1 + I ÷ mr²)",
        meaning="Rolling without slipping: the point that touches the slope stands still.",
    ),
    Equation(
        id="momentum",
        text="L = Iω, ΔL = τΔt",
        meaning="Without an outside torque, angular momentum stays the same.",
    ),
    Equation(id="energy", text="Eₖ = ½Iω² = L² ÷ 2I", meaning="Kinetic energy of rotation."),
]
METHOD_NOTE = (
    "All accelerations are constant, so the motion follows from the suvat equations and their "
    "angular forms, exact to rounding. Whether the body slips is decided first, from the friction "
    "that rolling would need."
)
FACTORS: dict[Shape, float] = {
    "solid_ball": 2 / 5,
    "hollow_ball": 2 / 3,
    "cylinder": 1 / 2,
    "hoop": 1.0,
}
NAMES: dict[Shape, str] = {
    "solid_ball": "Solid ball",
    "hollow_ball": "Hollow ball",
    "cylinder": "Solid cylinder",
    "hoop": "Hoop",
}
POINTS = 200


def _down(beta: float, r: RotationInputs) -> tuple[bool, float, float, float]:
    """Whether it rolls, the friction it needs, and its acceleration and friction ÷ mass."""
    s, c = math.sin(math.radians(r.angle)), math.cos(math.radians(r.angle))
    needed = beta / (1 + beta) * s / c
    if r.friction >= needed:
        a = GRAVITY * s / (1 + beta)
        return True, needed, a, beta * a
    return False, needed, GRAVITY * (s - r.friction * c), r.friction * GRAVITY * c


def _slope(r: RotationInputs, beta: float) -> SlopeMotion:
    rolls, needed, a, grip = _down(beta, r)
    inertia = beta * r.mass * r.radius**2
    force = r.mass * grip
    alpha = grip / (beta * r.radius)
    time = math.sqrt(2 * r.length / a)
    v, omega = a * time, alpha * time
    s = math.sin(math.radians(r.angle))
    return SlopeMotion(
        rolls=rolls,
        needed_friction=needed,
        friction_force=force,
        torque=force * r.radius,
        acceleration=a,
        angular_acceleration=alpha,
        time=time,
        speed=v,
        angular_speed=omega,
        angular_momentum=inertia * omega,
        potential=r.mass * GRAVITY * r.length * s,
        translational=r.mass * v * v / 2,
        rotational=inertia * omega * omega / 2,
        # Friction times the distance that the surface slides over the slope.
        heat=0.0 if rolls else force * (r.length - r.radius * omega * time / 2),
        slide_speed=math.sqrt(2 * GRAVITY * s * r.length),
    )


def _axle(r: RotationInputs, inertia: float) -> AxleMotion:
    straight = r.force_angle in (0.0, 180.0)
    torque = 0.0 if straight else r.force * r.radius * math.sin(math.radians(r.force_angle))
    alpha = torque / inertia
    omega = alpha * r.push_time
    momentum = inertia * omega
    after = inertia + r.added_mass * r.radius**2
    return AxleMotion(
        torque=torque,
        angular_acceleration=alpha,
        angular_speed=omega,
        turned=omega * r.push_time / 2,
        impulse=torque * r.push_time,
        angular_momentum=momentum,
        energy=inertia * omega * omega / 2,
        inertia_after=after,
        angular_speed_after=momentum / after,
        energy_after=momentum * momentum / (2 * after),
    )


def run(r: RotationInputs) -> KitRun[RotationResult, RotationSummary]:
    start = clock()
    beta = FACTORS[r.shape]
    inertia = beta * r.mass * r.radius**2
    if r.motion == "slope":
        s = _slope(r, beta)
        checks = [
            check(
                "energy",
                "Energy is conserved",
                s.translational + s.rotational + s.heat,
                s.potential,
                s.potential,
                "Motion, rotation and heat against the energy from gravity.",
            ),
            check(
                "along",
                "The forces along the slope give the acceleration",
                r.mass * GRAVITY * math.sin(math.radians(r.angle)) - s.friction_force,
                r.mass * s.acceleration,
                r.mass * GRAVITY,
                "Newton's second law with the friction force.",
            ),
        ]
        if s.rolls:
            checks.append(
                check(
                    "no_slip",
                    "It rolls without slipping",
                    s.angular_speed * r.radius,
                    s.speed,
                    s.speed,
                    "ωr against the speed at the bottom.",
                )
            )
        # Every shape on the same slope, until the slowest is down.
        races = {shape: _down(b, r)[2] for shape, b in FACTORS.items()}
        free = GRAVITY * math.sin(math.radians(r.angle))
        end = math.sqrt(2 * r.length / min(races.values()))
        times = [end * i / POINTS for i in range(POINTS + 1)]

        def distance(a: float) -> list[float]:
            return [min(r.length, a * t * t / 2) for t in times]

        lines = [
            Line(id=shape, label=NAMES[shape], x=times, y=distance(a)) for shape, a in races.items()
        ]
        lines.append(Line(id="slide", label="Sliding without friction", x=times, y=distance(free)))
        result = RotationResult(inertia_factor=beta, inertia=inertia, slope=s, axle=None)
        summary = RotationSummary(
            motion="slope", rolls=s.rolls, speed=s.speed, angular_speed=s.angular_speed
        )
        return KitRun(result, summary, lines, checks, clock() - start)

    a = _axle(r, inertia)
    checks = [
        check(
            "impulse",
            "The angular impulse is the angular momentum gained",
            a.impulse,
            a.angular_momentum,
            a.impulse,
            "Torque times time against Iω.",
        ),
        check(
            "work",
            "The work done by the torque is the kinetic energy",
            a.torque * a.turned,
            a.energy,
            a.energy,
            "Torque times angle against ½Iω².",
        ),
        check(
            "conserved",
            "The clay changes the speed, not the angular momentum",
            a.inertia_after * a.angular_speed_after,
            a.angular_momentum,
            a.angular_momentum,
            "Iω after the landing against before.",
        ),
    ]
    t = r.push_time
    lines = [
        Line(
            id="speed",
            label="Angular speed",
            x=[0.0, t, t, 2 * t],
            y=[0.0, a.angular_speed, a.angular_speed_after, a.angular_speed_after],
        ),
        Line(
            id="momentum",
            label="Angular momentum",
            x=[0.0, t, 2 * t],
            y=[0.0, a.angular_momentum, a.angular_momentum],
        ),
    ]
    result = RotationResult(inertia_factor=beta, inertia=inertia, slope=None, axle=a)
    summary = RotationSummary(
        motion="axle", rolls=None, speed=None, angular_speed=a.angular_speed_after
    )
    return KitRun(result, summary, lines, checks, clock() - start)
