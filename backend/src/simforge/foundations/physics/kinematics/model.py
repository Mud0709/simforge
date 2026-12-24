"""One run of IB module P1: motion on a line, or a projectile without fluid resistance.

Pure computation: no HTTP, no database. The suvat formulas come from :mod:`core`; this module
adds the graphs, the gradient and area read-outs, the roadmap 1.x projectile solution as a
second code path, an optional drag comparison (beyond IB) and the per-run checks.

Check bounds are **engineering** bounds: C = 16 times ε = 2⁻⁵² times a stated scale (each
quantity is a few rounded operations; not proved). Observed ratios are in
SCIENTIFIC_VALIDATION.md.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.kinematics import core
from simforge.foundations.physics.kinematics.schemas import (
    FoundationsKinematicsRequest,
    LineMotion,
    ProjectileMotion,
)
from simforge.physics.projectile import analytical

MODEL_INFO = ModelInfo(
    id="physics.foundations.kinematics",
    version="1.0.0",
    name="IB Foundations: kinematics and motion graphs",
    description="Motion on a line with constant acceleration (s-t, v-t and a-t graphs, with "
    "gradient and area read-outs) or a projectile without fluid resistance (independent "
    "horizontal and vertical motions), with an optional qualitative drag comparison.",
)

UNITS: dict[str, str] = {
    "time": "s",
    "displacement": "m",
    "velocity": "m/s",
    "acceleration": "m/s²",
    "angle": "degrees",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="constant_acceleration",
        statement="The acceleration is constant (on a line, as entered; for a projectile, g "
        "downwards), so the suvat equations hold exactly.",
    ),
    Assumption(
        id="point_object",
        statement="The object is a point: no size, no spin, no lift.",
    ),
    Assumption(
        id="no_fluid_resistance",
        statement="No air resistance in the projectile's numbers (IB A.1 treats it "
        "quantitatively only without fluid resistance). The optional drag path uses linear drag "
        "F = −bv from the main Physics Lab, to show its effect qualitatively.",
    ),
]

EPS = 2.0**-52
C = 16.0
LINE_POINTS = 201
PROJECTILE_POINTS = 121


@dataclass(frozen=True)
class KinematicsComputation:
    line: dict[str, Any] | None
    line_curves: dict[str, list[float]] | None
    projectile: dict[str, Any] | None
    projectile_curves: dict[str, Any] | None
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _check(
    check_id: str,
    label: str,
    error: float,
    bound: float,
    note: str,
    *,
    kind: Literal["exact_identity", "numerical_diagnostic"] = "exact_identity",
) -> ValidationCheck:
    ratio = error / bound if bound > 0 else (0.0 if error == 0 else math.inf)
    return ValidationCheck(
        id=check_id,
        label=label,
        value=ratio if math.isfinite(ratio) else 1e300,
        threshold=1.0,
        passed=ratio <= 1.0,
        kind=kind,
        note=note + " Allowance C·ε·scale with C = 16, an engineering bound (not proved). Pass "
        "at or below 1.",
    )


def _line(s: LineMotion) -> KinematicsComputation:
    u, a, dur = s.u, s.a, s.duration
    ts = [dur * j / (LINE_POINTS - 1) for j in range(LINE_POINTS)]
    ts[-1] = dur
    ss = [core.displacement(u, a, t) for t in ts]
    vs = [core.velocity(u, a, t) for t in ts]
    v_scale = abs(u) + abs(a) * dur  # bounds |v| on [0, T]
    s_scale = abs(u) * dur + 0.5 * abs(a) * dur * dur  # bounds |s| on [0, T]
    # Area under v-t by the trapezoid rule: exact for a straight line, so only rounding remains.
    area = sum(0.5 * (vs[j] + vs[j + 1]) * (ts[j + 1] - ts[j]) for j in range(LINE_POINTS - 1))
    # Gradient of s-t at T/2 by a central difference: exact for a quadratic in real arithmetic.
    tm, h = 0.5 * dur, 0.01 * dur
    grad = (core.displacement(u, a, tm + h) - core.displacement(u, a, tm - h)) / (2.0 * h)
    v_mid = core.velocity(u, a, tm)
    s_end, v_end = ss[-1], vs[-1]
    turn = core.turnaround_time(u, a)
    checks = [
        _check(
            "KIN-SUVAT",
            "v² = u² + 2as at every time",
            max(abs(v * v - (u * u + 2.0 * a * x)) for v, x in zip(vs, ss, strict=True)),
            C * EPS * v_scale * v_scale,
            "v from v = u + at and s from s = ut + ½at², then the third suvat equation, at "
            "201 times; scale (|u| + |a|T)².",
        ),
        _check(
            "KIN-AREA",
            "The area under the v-t graph is the displacement",
            abs(area - s_end),
            C * EPS * LINE_POINTS * v_scale * dur,
            "Trapezoid area under v-t (exact for a straight line) against s = uT + ½aT²; "
            "scale: 201 rounded terms of size (|u| + |a|T)·T/200.",
        ),
        _check(
            "KIN-GRADIENT",
            "The gradient of the s-t graph is the velocity",
            abs(grad - v_mid),
            C * EPS * (s_scale / h + v_scale),
            "Central difference of s at T/2 with step T/100 (exact for a quadratic) against "
            "v = u + aT/2; scale: rounding of s divided by the step.",
        ),
    ]
    notes = []
    if turn is not None and turn < dur:
        notes.append(
            f"It stops and turns back at t = {turn:.4g} s: from then on the displacement and the "
            "distance travelled differ."
        )
    line = {
        "v_end": v_end,
        "s_end": s_end,
        "distance": core.distance_travelled(u, a, dur),
        "turnaround_time": turn if turn is not None and turn < dur else None,
        "average_velocity": s_end / dur,
        "area_under_vt": area,
        "gradient_mid": grad,
        "v_mid": v_mid,
    }
    curves = {"t": ts, "s": ss, "v": vs, "a": [a] * LINE_POINTS}
    summary = {
        "kind": s.kind,
        "v_end": v_end,
        "s_end": s_end,
        "distance": line["distance"],
        "area_under_vt": area,
    }
    return KinematicsComputation(line, curves, None, None, checks, notes, summary, 0.0)


def _projectile(s: ProjectileMotion) -> KinematicsComputation:
    g, h = s.g, s.height
    ux, uy = core.components(s.speed, s.angle_deg)
    t_flight = core.flight_time(uy, g, h)
    apex = uy / g if uy > 0 else 0.0
    ts = [t_flight * j / (PROJECTILE_POINTS - 1) for j in range(PROJECTILE_POINTS)]
    ts[-1] = t_flight
    xs = [ux * t for t in ts]
    ys = [h + core.displacement(uy, -g, t) for t in ts]
    vxs = [ux] * PROJECTILE_POINTS
    vys = [core.velocity(uy, -g, t) for t in ts]
    vy_land = vys[-1]

    # The roadmap 1.x projectile solution (linear drag, exact) with b = 0: a separate code path.
    setup0 = analytical.ProjectileSetup(
        initial_speed=s.speed,
        launch_angle_rad=math.pi / 2 if s.angle_deg == 90.0 else math.radians(s.angle_deg),
        launch_height=h,
        mass=s.mass,
        drag_coefficient=0.0,
        gravity=g,
    )
    ex, ey, evx, evy = analytical.state(setup0, np.asarray(ts))
    pos_scale = abs(ux) * t_flight + core.max_height(uy, g, h) + h
    vel_scale = s.speed + g * t_flight
    engine_err = max(
        max(abs(float(a) - b) for a, b in zip(ex, xs, strict=True)) / pos_scale,
        max(abs(float(a) - b) for a, b in zip(ey, ys, strict=True)) / pos_scale,
        max(abs(float(a) - b) for a, b in zip(evx, vxs, strict=True)) / vel_scale,
        max(abs(float(a) - b) for a, b in zip(evy, vys, strict=True)) / vel_scale,
    )
    engine_t = analytical.flight_time(setup0)
    checks = [
        _check(
            "PROJ-ENGINE",
            "The main lab's projectile solution (b = 0) gives the same motion",
            engine_err,
            C * EPS,
            "x, y, vx and vy from the main projectile page's exact solution at b = 0 (separate "
            "code) at 121 times; position relative to the range plus the heights, velocity "
            "relative to u + gT.",
        ),
        _check(
            "PROJ-LANDING",
            "It lands at the computed time of flight",
            max(abs(engine_t - t_flight) / t_flight, abs(ys[-1]) / pos_scale),
            C * EPS * 4.0,
            "The time of flight from the quadratic against the main lab's root-finder, and y "
            "at that time against 0; relative.",
        ),
        _check(
            "PROJ-SUVAT",
            "v_y² = u_y² − 2g(y − h) at every time",
            max(
                abs(vy * vy - (uy * uy - 2.0 * g * (y - h))) for vy, y in zip(vys, ys, strict=True)
            ),
            C * EPS * vel_scale * vel_scale,
            "The vertical motion obeys the third suvat equation at 121 times; scale (u + gT)².",
        ),
    ]
    notes = [
        f"The horizontal velocity stays {ux:.4g} m/s all the way: no force acts across. Only "
        "the vertical velocity changes, by g every second."
    ]
    drag_range = drag_t = drag_h = None
    curves: dict[str, Any] = {"t": ts, "x": xs, "y": ys, "vx": vxs, "vy": vys}
    if s.drag_coefficient > 0:
        setup_d = analytical.ProjectileSetup(
            initial_speed=s.speed,
            launch_angle_rad=setup0.launch_angle_rad,
            launch_height=h,
            mass=s.mass,
            drag_coefficient=s.drag_coefficient,
            gravity=g,
        )
        drag_t = analytical.flight_time(setup_d)
        td = np.linspace(0.0, drag_t, PROJECTILE_POINTS)
        dx, dy, _, _ = analytical.state(setup_d, td)
        drag_range = float(dx[-1])
        # The highest point at the apex time, not the largest sample (a sample can miss it).
        drag_h = max(
            h, float(analytical.state(setup_d, np.array([analytical.apex_time(setup_d)]))[1][0])
        )
        curves |= {
            "drag_t": [float(v) for v in td],
            "drag_x": [float(v) for v in dx],
            "drag_y": [float(v) for v in dy],
        }
        notes.append(
            f"With air resistance (b = {s.drag_coefficient:g} kg/s, beyond IB) the range falls "
            f"from {xs[-1]:.4g} m to {drag_range:.4g} m and the path is no longer symmetric."
        )
    projectile = {
        "ux": ux,
        "uy": uy,
        "time_of_flight": t_flight,
        "range": xs[-1],
        "max_height": core.max_height(uy, g, h),
        "apex_time": apex,
        "impact_speed": math.hypot(ux, vy_land),
        "impact_angle_deg": math.degrees(math.atan2(-vy_land, ux)),
        "drag_range": drag_range,
        "drag_time_of_flight": drag_t,
        "drag_max_height": drag_h,
    }
    summary: dict[str, Any] = {
        "kind": s.kind,
        "time_of_flight": t_flight,
        "range": xs[-1],
        "max_height": projectile["max_height"],
        "impact_speed": projectile["impact_speed"],
    }
    if drag_range is not None:
        summary["drag_range"] = drag_range
    return KinematicsComputation(None, None, projectile, curves, checks, notes, summary, 0.0)


def run(request: FoundationsKinematicsRequest) -> KinematicsComputation:
    start = time.perf_counter()
    s = request.setup
    out = _line(s) if isinstance(s, LineMotion) else _projectile(s)
    return KinematicsComputation(
        **{**out.__dict__, "elapsed_ms": (time.perf_counter() - start) * 1e3}
    )
