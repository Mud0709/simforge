"""Request and response schemas of IB module P1, kinematics and motion graphs (IB Physics A.1).

Units: SI (m, s, m/s, m/s², kg, kg/s); angles in degrees. The bounds are chosen limits, not
physics: classroom and sports scales with room to spare.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput


class LineMotion(FoundationsInput):
    """Motion on a line with constant acceleration: the s-t, v-t and a-t graphs."""

    kind: Literal["line"] = "line"
    u: float = Field(default=4.0, ge=-100.0, le=100.0, description="Initial velocity u, in m/s.")
    a: float = Field(default=-2.0, ge=-50.0, le=50.0, description="Acceleration a, in m/s².")
    duration: float = Field(default=5.0, ge=0.1, le=100.0, description="Time shown T, in s.")


# Below this, a launch from the ground lasts ~1e-110 s for angles near 1e-108 degrees and the
# main lab's flight-time root finder failed to converge (a 500, found 2026-12-10). No classroom
# launch is under a thousandth of a degree.
MIN_ANGLE_DEG = 1e-3


class ProjectileMotion(FoundationsInput):
    """A projectile without fluid resistance (quantitative), with an optional drag comparison."""

    kind: Literal["projectile"] = "projectile"
    speed: float = Field(default=20.0, ge=0.1, le=200.0, description="Launch speed u, in m/s.")
    angle_deg: float = Field(
        default=45.0, ge=0.0, le=90.0, description="Launch angle above the horizontal, in degrees."
    )
    height: float = Field(default=0.0, ge=0.0, le=1000.0, description="Launch height h, in m.")
    g: float = Field(default=9.81, ge=1.0, le=30.0, description="g, in m/s² (N/kg).")
    mass: float = Field(
        default=0.5, ge=0.01, le=100.0, description="Mass m, in kg (used only for the drag curve)."
    )
    drag_coefficient: float = Field(
        default=0.0,
        ge=0.0,
        le=10.0,
        description="Linear drag b in F = −bv, in kg/s. 0 = no comparison; above 0 a second "
        "path with drag is drawn (IB: the effect of fluid resistance is qualitative only).",
    )

    @model_validator(mode="after")
    def _must_fly(self) -> Self:
        if 0 < self.angle_deg < MIN_ANGLE_DEG:
            raise ValueError(
                f"angle_deg = {self.angle_deg:.3g} is too small to compute with: use 0 (a "
                f"horizontal launch) or at least {MIN_ANGLE_DEG:g} degrees"
            )
        if self.height == 0 and self.angle_deg == 0:
            raise ValueError(
                "launched horizontally from the ground it never leaves it: raise "
                "the angle or the launch height"
            )
        return self


Setup = Annotated[LineMotion | ProjectileMotion, Field(discriminator="kind")]


class FoundationsKinematicsRequest(FoundationsInput):
    setup: Setup = Field(default_factory=LineMotion)
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "slowing_and_turning": {"setup": {"kind": "line"}},
    "speeding_up": {"setup": {"kind": "line", "u": 0.0, "a": 3.0, "duration": 4.0}},
    "steady_velocity": {"setup": {"kind": "line", "u": 5.0, "a": 0.0, "duration": 4.0}},
    "thrown_up": {"setup": {"kind": "line", "u": 15.0, "a": -9.81, "duration": 3.0}},
    "kick_at_45": {"setup": {"kind": "projectile"}},
    "off_a_cliff": {"setup": {"kind": "projectile", "angle_deg": 0.0, "height": 45.0}},
    "with_drag": {"setup": {"kind": "projectile", "drag_coefficient": 0.05}},
}

PRESET_NOTES: dict[str, str] = {
    "slowing_and_turning": "u = 4 m/s, a = −2 m/s²: it stops at t = 2 s and comes back, so the "
    "displacement (−5 m) and the distance travelled (13 m) differ.",
    "speeding_up": "From rest: the s-t graph curves up, the v-t graph is a straight line.",
    "steady_velocity": "a = 0: the s-t graph is a straight line and the v-t graph is flat.",
    "thrown_up": "A ball thrown straight up: v falls by 9.81 m/s every second.",
    "kick_at_45": "45° gives the longest range on level ground without air resistance.",
    "off_a_cliff": "Launched horizontally from 45 m: it lands after √(2h/g) ≈ 3.03 s, whatever "
    "its speed.",
    "with_drag": "The dashed path feels air resistance: shorter, lower and steeper on the way "
    "down (IB: qualitative only).",
}


class LineOut(StrictModel):
    v_end: float = Field(description="v = u + aT, in m/s.")
    s_end: float = Field(description="s = uT + ½aT², in m.")
    distance: float = Field(description="Distance travelled over [0, T], in m.")
    turnaround_time: float | None = Field(description="t at which v = 0, if inside the run, in s.")
    average_velocity: float = Field(description="s/T, in m/s.")
    area_under_vt: float = Field(description="Trapezoid area under the v-t graph, in m.")
    gradient_mid: float = Field(
        description="Gradient of the s-t graph at T/2 (central difference)."
    )
    v_mid: float = Field(description="v at T/2, in m/s.")


class ProjectileOut(StrictModel):
    ux: float = Field(description="u cos θ, in m/s.")
    uy: float = Field(description="u sin θ, in m/s.")
    time_of_flight: float = Field(description="Time to return to y = 0, in s.")
    range: float = Field(description="Horizontal distance at landing, in m.")
    max_height: float = Field(description="Highest y, in m.")
    apex_time: float = Field(description="Time of the highest point, in s.")
    impact_speed: float = Field(description="Speed at landing, in m/s.")
    impact_angle_deg: float = Field(description="Angle below the horizontal at landing.")
    drag_range: float | None = Field(description="With drag (beyond IB): the range, in m.")
    drag_time_of_flight: float | None = Field(description="With drag: time of flight, in s.")
    drag_max_height: float | None = Field(description="With drag: highest y, in m.")


class LineCurves(StrictModel):
    t: list[float]
    s: list[float] = Field(description="Displacement, in m.")
    v: list[float] = Field(description="Velocity, in m/s.")
    a: list[float] = Field(description="Acceleration, in m/s².")


class ProjectileCurves(StrictModel):
    t: list[float]
    x: list[float]
    y: list[float]
    vx: list[float]
    vy: list[float]
    drag_t: list[float] | None = None
    drag_x: list[float] | None = None
    drag_y: list[float] | None = None


class FoundationsKinematicsResponse(StrictModel):
    model: ModelInfo
    setup: LineMotion | ProjectileMotion
    units: dict[str, str]
    assumptions: list[Assumption]
    line: LineOut | None
    line_curves: LineCurves | None
    projectile: ProjectileOut | None
    projectile_curves: ProjectileCurves | None
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
