"""One throw in three kinds of air: none, drag that grows with v, and drag that grows with v².

The two drags are matched where the throw starts: at the launch speed v₀ each is ``drag_share``
times the weight, so the linear rate is b/m = R g/v₀ and the quadratic one c/m = R g/v₀². Below v₀
the quadratic force is the smaller of the two (v² falls faster than v), so a throw that only slows
down is held back less by it; a fall from a height can pass v₀ and turn that round.

No air and linear drag use roadmap 1's exact solution, quadratic drag roadmap 2.1's solver. The
mass cancels, so it is taken as 1 kg. SI units. Pure: no I/O.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import refine_maximum
from simforge.physics.projectile import analytical, angle_sweep, numerical, quadratic_numerical
from simforge.physics.projectile import quadratic_reference as reference
from simforge.physics.projectile.analytical import ProjectileSetup
from simforge.physics.projectile.comparison_schemas import (
    Air,
    DragComparisonRequest,
    Flight,
    ForceCurve,
)
from simforge.physics.projectile.numerical import NumericalSolution
from simforge.physics.projectile.quadratic_numerical import QuadraticSetup

MODEL_INFO = ModelInfo(
    id="physics.projectile.drag_comparison",
    version="1.0.0",
    name="Two kinds of air drag compared",
    description="The same throw with no air, with drag proportional to speed and with drag "
    "proportional to speed squared, the two drags being equal at launch.",
)

UNITS: dict[str, str] = {
    "distance": "m",
    "time": "s",
    "speed": "m/s",
    "angle": "degrees above the ground",
    "drag": "multiples of the weight",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="matched_at_launch",
        statement="Both kinds of drag have the same size at the launch speed. Matching them at "
        "another speed would change which one shortens the throw more.",
    ),
    Assumption(
        id="which_is_real",
        statement="Drag proportional to speed suits tiny or very slow things, such as a mist "
        "droplet. Drag proportional to speed squared suits balls and people. For a ball, only the "
        "quadratic path is meant to be realistic.",
    ),
    Assumption(
        id="point_mass",
        statement="The ball is a point: no spin, no lift, no wind, flat ground, constant g.",
    ),
]

ANGLES = np.linspace(0.0, 90.0, 46)
POINTS = 161
RTOL = 1e-10
ATOL = 1e-10
TOL = 1e-7  # relative: an engineering allowance, 1000 times rtol
ANGLE_XATOL = 1e-4  # degrees; the answer is shown to 0.1


@dataclass(frozen=True)
class DragComparison:
    flights: list[Flight]
    force_curve: ForceCurve
    checks: list[ValidationCheck]
    summary: dict[str, Any]
    elapsed_ms: float


def _linear_setup(r: DragComparisonRequest, rate: float) -> ProjectileSetup:
    return ProjectileSetup(
        initial_speed=r.initial_speed,
        launch_angle_rad=math.radians(r.launch_angle_deg),
        launch_height=r.launch_height,
        mass=1.0,
        drag_coefficient=rate,
        gravity=r.gravity,
    )


def _exact_flight(r: DragComparisonRequest, air: Air, rate: float) -> Flight:
    setup = _linear_setup(r, rate)
    t = np.linspace(0.0, analytical.flight_time(setup), POINTS)
    x, y, vx, vy = analytical.state(setup, t)
    y[-1] = 0.0  # the landing, to rounding
    sweep = angle_sweep.sweep(setup, ANGLES.tolist())
    speed = np.hypot(vx, vy)
    return Flight(
        air=air,
        method="exact formula",
        drag_rate=rate,
        range=float(x[-1]),
        flight_time=float(t[-1]),
        max_height=angle_sweep.evaluate(setup, r.launch_angle_deg).max_height,
        impact_speed=float(speed[-1]),
        best_angle_deg=sweep.best_angle_deg,
        best_range=sweep.best_range,
        t=t.tolist(),
        x=x.tolist(),
        y=y.tolist(),
        speed=speed.tolist(),
        range_by_angle=[p.range for p in sweep.points],
    )


def _solve(r: DragComparisonRequest, rate: float, angle: float) -> NumericalSolution:
    setup = QuadraticSetup(
        initial_speed=r.initial_speed,
        launch_angle_rad=math.radians(angle),
        launch_height=r.launch_height,
        mass=1.0,
        drag_constant=rate,
        gravity=r.gravity,
    )
    bound = reference.flight_time_bound(
        setup.initial_speed,
        setup.launch_angle_rad,
        setup.launch_height,
        setup.terminal_speed,
        setup.gravity,
    )
    return quadratic_numerical.integrate(
        setup, method="DOP853", rtol=RTOL, atol=ATOL, t_max=1.01 * bound + 1e-9
    )


def _quadratic_flight(r: DragComparisonRequest, rate: float) -> tuple[Flight, NumericalSolution]:
    def range_at(angle: float) -> float:
        if angle == 0.0 and r.launch_height == 0.0:
            return 0.0  # along the ground: no flight
        return float(_solve(r, rate, angle).x[-1])

    ranges = [range_at(float(a)) for a in ANGLES]
    best_angle, best_range, _ = refine_maximum(range_at, ANGLES.tolist(), ranges, ANGLE_XATOL)
    sol = _solve(r, rate, r.launch_angle_deg)
    t = np.linspace(0.0, sol.flight_time, POINTS)
    x, y, vx, vy = sol.sample(t)[:4]
    y[-1] = 0.0  # the landing, to the solver's tolerance
    speed = np.hypot(vx, vy)
    flight = Flight(
        air="quadratic",
        method="numerical (DOP853)",
        drag_rate=rate,
        range=float(sol.x[-1]),
        flight_time=sol.flight_time,
        max_height=sol.max_height,
        impact_speed=float(math.hypot(sol.vx[-1], sol.vy[-1])),
        best_angle_deg=best_angle,
        best_range=best_range,
        t=t.tolist(),
        x=x.tolist(),
        y=y.tolist(),
        speed=speed.tolist(),
        range_by_angle=ranges,
    )
    return flight, sol


def _checks(
    r: DragComparisonRequest, linear: Flight, rate: float, sol: NumericalSolution
) -> list[ValidationCheck]:
    exact = _linear_setup(r, linear.drag_rate)
    other = numerical.integrate(
        exact, method="DOP853", rtol=RTOL, atol=ATOL, t_max=2.0 * linear.flight_time
    )
    gap = max(
        abs(float(other.x[-1]) - linear.range) / linear.range,
        abs(other.flight_time - linear.flight_time) / linear.flight_time,
    )
    v0, h, g = r.initial_speed, r.launch_height, r.gravity
    start = 0.5 * v0 * v0 + g * h
    end = 0.5 * float(sol.vx[-1] ** 2 + sol.vy[-1] ** 2) + float(sol.drag_work[-1])
    q_v0, l_v0 = rate * v0 * v0 / g, linear.drag_rate * v0 / g
    matched = max(abs(q_v0 - r.drag_share), abs(l_v0 - r.drag_share)) / r.drag_share
    return [
        ValidationCheck(
            id="CMP-LINEAR",
            label="Linear drag: the formula and a step-by-step solution land together",
            value=gap,
            threshold=TOL,
            passed=gap <= TOL,
            kind="numerical_diagnostic",
            note="Tested. The larger relative gap of range and flight time. The allowance is an "
            "engineering choice, not a proved bound.",
        ),
        ValidationCheck(
            id="CMP-ENERGY",
            label="Quadratic drag: energy at landing plus energy lost to air equals the start's",
            value=(de := abs(end - start) / start),
            threshold=TOL,
            passed=de <= TOL,
            kind="numerical_diagnostic",
            note="Tested on the step-by-step solution, relative to the energy at launch.",
        ),
        ValidationCheck(
            id="CMP-MATCHED",
            label="The two drags are equal at launch",
            value=matched,
            threshold=1e-14,
            passed=matched <= 1e-14,
            kind="exact_identity",
            note="An identity of how the page sets them: only rounding is allowed.",
        ),
    ]


def run(request: DragComparisonRequest) -> DragComparison:
    start = time.perf_counter()
    r = request
    linear_rate = r.drag_share * r.gravity / r.initial_speed  # 1/s
    quadratic_rate = linear_rate / r.initial_speed  # 1/m
    none = _exact_flight(r, "none", 0.0)
    linear = _exact_flight(r, "linear", linear_rate)
    quadratic, sol = _quadratic_flight(r, quadratic_rate)
    flights = [none, linear, quadratic]
    fraction = np.linspace(0.0, 1.5, 61)
    return DragComparison(
        flights=flights,
        force_curve=ForceCurve(
            speed=(fraction * r.initial_speed).tolist(),
            linear=(r.drag_share * fraction).tolist(),
            quadratic=(r.drag_share * fraction**2).tolist(),
        ),
        checks=_checks(r, linear, quadratic_rate, sol),
        summary={
            f.air: {
                "range": f.range,
                "flight_time": f.flight_time,
                "max_height": f.max_height,
                "impact_speed": f.impact_speed,
                "best_angle_deg": f.best_angle_deg,
            }
            for f in flights
        },
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
