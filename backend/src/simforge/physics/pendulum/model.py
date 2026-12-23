"""One run of the pendulum at any amplitude: the exact motion, two other routes to it, checks."""

# ruff: noqa: RUF001, RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.physics.pendulum import core
from simforge.physics.pendulum.schemas import (
    PendulumCurves,
    PendulumOut,
    PendulumRequest,
    PeriodCurve,
)

MODEL_INFO = ModelInfo(
    id="physics.pendulum",
    version="1.0.0",
    name="Pendulum at any swing",
    description="A pendulum released from rest at up to 179°: its exact motion and period, the "
    "small-angle prediction beside it, and how the period grows with the swing.",
)

UNITS: dict[str, str] = {
    "angle": "degrees from straight down",
    "length": "m",
    "time": "s",
    "speed": "m/s (along the arc, positive in the direction of growing angle)",
    "energy": "J (potential energy is zero at the bottom)",
    "force": "N",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="rigid_rod",
        statement="The bob is a point on a light rigid rod. A string would go slack in swings of "
        "more than 90°, where the rod has to push.",
    ),
    Assumption(
        id="no_friction",
        statement="No air resistance and no friction at the pivot, so the energy never drops.",
    ),
    Assumption(
        id="released_at_rest",
        statement="The bob is let go from rest, so it never goes over the top.",
    ),
]

PERIODS = 3
POINTS_PER_SMALL_PERIOD = 60  # a big swing still passes the bottom at about this pace
RTOL = 1e-12
CURVE_DEG = np.concatenate([np.arange(1.0, 171.0), np.arange(170.5, 179.01, 0.5)])
# Engineering allowances (not proved), relative to their scale and growing as 1/cos(θ₀/2), because
# an error made near the top grows. Measured over every half degree from 1° to 179°: the motion is
# off by at most 7e-10/cos(θ₀/2) of θ₀ and the energy by 2e-11 of itself, so both leave a margin
# of about ten.
MOTION_TOL = 1e-8
ENERGY_TOL = 2e-10


@dataclass(frozen=True)
class PendulumComputation:
    pendulum: PendulumOut
    curves: PendulumCurves
    period_curve: PeriodCurve
    checks: list[ValidationCheck]
    summary: dict[str, Any]
    elapsed_ms: float


def _agm(a: float, b: float) -> float:
    """The arithmetic-geometric mean: Gauss's route to the same period, 2π/(ω₀ AGM(1, k′))."""
    while abs(a - b) > 4e-16 * a:
        a, b = 0.5 * (a + b), math.sqrt(a * b)
    return a


def _check(check_id: str, label: str, value: float, tol: float, note: str) -> ValidationCheck:
    return ValidationCheck(
        id=check_id,
        label=label,
        value=value,
        threshold=tol,
        passed=value <= tol,
        kind="numerical_diagnostic",
        note=note,
    )


def run(request: PendulumRequest) -> PendulumComputation:
    start = time.perf_counter()
    length, g, m = request.length, request.g, request.mass
    theta0 = math.radians(request.theta0_deg)
    w0 = core.omega0(length, g)
    small = core.small_angle_period(length, g)
    ratio = core.period_ratio(theta0)
    period = ratio * small
    # 1 − cos θ₀ written as 2 sin²(θ₀/2), which keeps its digits for small swings.
    height = 2.0 * length * math.sin(0.5 * theta0) ** 2
    energy = m * g * height
    v_max = math.sqrt(2.0 * g * height)

    n = PERIODS * math.ceil(POINTS_PER_SMALL_PERIOD * ratio)
    t = np.linspace(0.0, PERIODS * period, n + 1)
    theta, rate = core.exact_motion(theta0, w0, t)
    theta_num, rate_num = core.integrate(theta0, w0, t, rtol=RTOL)
    speed = length * rate
    potential = 2.0 * m * g * length * np.sin(0.5 * theta) ** 2
    kinetic = 0.5 * m * speed**2
    numerical_energy = (
        0.5 * m * (length * rate_num) ** 2 + 2.0 * m * g * length * np.sin(0.5 * theta_num) ** 2
    )

    stretch = 1.0 / math.cos(0.5 * theta0)
    checks = [
        _check(
            "PEND-MOTION",
            "The exact formula and the step-by-step solution agree",
            float(np.max(np.abs(theta_num - theta))) / theta0,
            MOTION_TOL * stretch,
            "Tested. Largest gap over three periods as a share of θ₀. The step-by-step solution "
            "knows only θ″ = −(g/l) sin θ. The allowance grows as 1/cos(θ₀/2), because near the "
            "top a small error grows; it is an engineering choice, not a proved bound.",
        ),
        _check(
            "PEND-ENERGY",
            "The step-by-step solution keeps its energy",
            float(np.max(np.abs(numerical_energy - energy))) / energy,
            ENERGY_TOL * stretch,
            "Tested. Kinetic plus potential energy against mgl(1 − cos θ₀), as a share of it.",
        ),
        _check(
            "PEND-PERIOD",
            "Two formulas give the same period",
            abs(2.0 * math.pi / (w0 * _agm(1.0, math.cos(0.5 * theta0))) - period) / period,
            1e-13 * stretch,
            "Tested. The elliptic integral against Gauss's arithmetic-geometric mean, as a share "
            "of T; the allowance is rounding.",
        ),
        _check(
            "PEND-RETURN",
            "The bob is back at the start after three periods",
            abs(float(theta_num[-1]) - theta0) / theta0,
            MOTION_TOL * stretch,
            "Tested on the step-by-step solution, so a wrong period would show here.",
        ),
    ]
    out = PendulumOut(
        omega0=w0,
        period=period,
        small_angle_period=small,
        period_ratio=ratio,
        max_speed=v_max,
        max_height=height,
        energy=energy,
        rod_force_bottom=m * g + m * v_max**2 / length,
        rod_force_release=m * g * math.cos(theta0),
    )
    return PendulumComputation(
        pendulum=out,
        curves=PendulumCurves(
            t=t.tolist(),
            theta=np.degrees(theta).tolist(),
            theta_numerical=np.degrees(theta_num).tolist(),
            theta_small=np.degrees(core.small_angle_motion(theta0, w0, t)).tolist(),
            speed=speed.tolist(),
            kinetic=kinetic.tolist(),
            potential=potential.tolist(),
        ),
        period_curve=PeriodCurve(
            theta0_deg=CURVE_DEG.tolist(),
            period=[small * core.period_ratio(math.radians(a)) for a in CURVE_DEG],
        ),
        checks=checks,
        summary=out.model_dump(),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
