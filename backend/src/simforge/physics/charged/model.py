"""A charged particle moving at right angles to a uniform magnetic field.

The force F = qv × B is always at right angles to v, so it turns the particle without speeding it
up: a circle with qvB = mv²/r, hence r = mv/(|q|B) and T = 2πr/v = 2πm/(|q|B), which has no v in it.
With B along +z (out of the screen) the velocity turns at rate −qB/m: a positive charge goes
clockwise. The circle is exact for Newton's laws; the step-by-step solution of m dv/dt = qv × B
is a second route to it. SI units inside. Pure: no I/O.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np
from numpy.typing import NDArray
from scipy.integrate import solve_ivp

from simforge.core.errors import SolverError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.physics.charged.schemas import (
    ChargedCurves,
    ChargedOut,
    ChargedRequest,
    SpeedCurve,
)

FloatArray = NDArray[np.float64]

MODEL_INFO = ModelInfo(
    id="physics.charged_particle",
    version="1.0.0",
    name="Charged particle in a magnetic field",
    description="A charged particle moving at right angles to a uniform magnetic field: the "
    "radius, the time for one circle, the direction, and the same particle at twice the speed.",
)

UNITS: dict[str, str] = {
    "charge": "e (elementary charges)",
    "mass": "u (atomic mass units)",
    "speed": "m/s",
    "field": "T (positive out of the screen)",
    "position": "m",
    "time": "s",
    "force": "N",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="right_angles",
        statement="The particle moves at right angles to the field. Any speed along the field "
        "would stay as it is and stretch the circle into a spiral.",
    ),
    Assumption(
        id="uniform_field",
        statement="The field has the same strength and direction everywhere, and it is the only "
        "force: no gravity, no electric field, no other particles.",
    ),
    Assumption(
        id="not_relativistic",
        statement="Newton's laws, not relativity. At the highest speed allowed, a tenth of the "
        "speed of light, the true radius is 0.5% larger.",
    ),
    Assumption(
        id="no_radiation",
        statement="The energy a turning charge gives off as radiation is left out; at these "
        "speeds it is tiny.",
    ),
]

E_CHARGE = 1.602176634e-19  # C, exact since 2019 (SI definition)
ATOMIC_MASS = 1.66053906892e-27  # kg, CODATA 2022
C_LIGHT = 299_792_458.0  # m/s, exact
CIRCLES = 2
POINTS_PER_CIRCLE = 90
RTOL = 1e-11
ATOL = 1e-13
PATH_TOL = 1e-8  # of the radius: an engineering allowance, about 1000 times rtol
SPEED_TOL = 1e-9


@dataclass(frozen=True)
class ChargedComputation:
    motion: ChargedOut
    curves: ChargedCurves
    speed_curve: SpeedCurve
    checks: list[ValidationCheck]
    summary: dict[str, Any]
    elapsed_ms: float


def circle(r: float, w: float, t: FloatArray) -> tuple[FloatArray, FloatArray]:
    """The exact path from (0, 0) moving up (+y), turning at rate w (rad/s, anticlockwise > 0)."""
    s = math.copysign(1.0, w)
    # The centre is a radius to the left for an anticlockwise turn, to the right for a clockwise.
    return -s * r * (1.0 - np.cos(w * t)), s * r * np.sin(w * t)


def integrate(w: float, t: FloatArray) -> FloatArray:
    """(x, y, vx, vy) at times t from dv/dt = (q/m) v × B, in units of the radius and |w|:
    lengths are x/r and times |w|t, so one tolerance suits an electron and an ion alike."""
    s = math.copysign(1.0, w)

    def rhs(_t: float, y: FloatArray) -> list[float]:
        return [y[2], y[3], -s * y[3], s * y[2]]

    tau = abs(w) * t
    sol = solve_ivp(
        rhs, (0.0, float(tau[-1])), [0.0, 0.0, 0.0, 1.0],
        method="DOP853", t_eval=tau, rtol=RTOL, atol=ATOL,
    )  # fmt: skip
    if not sol.success:
        raise SolverError(f"DOP853 failed: {sol.message}")
    return np.asarray(sol.y)


def run(request: ChargedRequest) -> ChargedComputation:
    start = time.perf_counter()
    q, m = request.charge * E_CHARGE, request.mass * ATOMIC_MASS
    v, b = request.speed, request.field
    w = -q * b / m  # rad/s, anticlockwise positive
    r = v / abs(w)
    period = 2.0 * math.pi / abs(w)
    t = np.linspace(0.0, CIRCLES * period, CIRCLES * POINTS_PER_CIRCLE + 1)
    xe, ye = circle(r, w, t)
    xf, yf = circle(2.0 * r, w, t)
    x, y, vx, vy = integrate(w, t)
    speeds = np.linspace(0.0, 2.0 * v, 41)

    gap = float(np.max(np.hypot(x - xe / r, y - ye / r)))
    checks = [
        ValidationCheck(
            id="CHG-PATH",
            label="The step-by-step path is the circle",
            value=gap,
            threshold=PATH_TOL,
            passed=gap <= PATH_TOL,
            kind="numerical_diagnostic",
            note="Tested. Largest distance between the two over both circles, as a share of the "
            "radius. The step-by-step solution knows only the force. The allowance is an "
            "engineering choice, not a proved bound.",
        ),
        ValidationCheck(
            id="CHG-SPEED",
            label="The magnetic force never changes the speed",
            value=(dv := float(np.max(np.abs(np.hypot(vx, vy) - 1.0)))),
            threshold=SPEED_TOL,
            passed=dv <= SPEED_TOL,
            kind="numerical_diagnostic",
            note="Proved for the true motion, because the force is at right angles to the velocity "
            "and so does no work. Tested here on the step-by-step solution, as a share of v.",
        ),
        ValidationCheck(
            id="CHG-FORCE",
            label="The magnetic force is the force a circle needs: |q|vB = mv²/r",
            value=(df := abs(abs(q) * v * abs(b) * r / (m * v * v) - 1.0)),
            threshold=1e-14,
            passed=df <= 1e-14,
            kind="exact_identity",
            note="An identity of the formulas: only rounding is allowed.",
        ),
    ]
    beta2 = (v / C_LIGHT) ** 2
    motion = ChargedOut(
        radius=r,
        period=period,
        frequency=1.0 / period,
        force=abs(q) * v * abs(b),
        acceleration=v * v / r,
        kinetic_energy=0.5 * m * v * v,
        direction="anticlockwise" if w > 0 else "clockwise",
        # γ − 1 = β²/(√(1 − β²)(1 + √(1 − β²))), which keeps its digits at small speeds.
        mass_error=beta2 / (math.sqrt(1.0 - beta2) * (1.0 + math.sqrt(1.0 - beta2))),
    )
    return ChargedComputation(
        motion=motion,
        curves=ChargedCurves(
            t=t.tolist(),
            x=(r * x).tolist(),
            y=(r * y).tolist(),
            vx=(v * vx).tolist(),
            vy=(v * vy).tolist(),
            x_exact=xe.tolist(),
            y_exact=ye.tolist(),
            x_fast=xf.tolist(),
            y_fast=yf.tolist(),
        ),
        speed_curve=SpeedCurve(
            speed=speeds.tolist(),
            radius=(speeds / abs(w)).tolist(),
            period=[period] * len(speeds),
        ),
        checks=checks,
        summary=motion.model_dump(),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
