"""Request and response schemas of IB module P3, momentum and collisions.

Plan TRACK_A_A2, decisions D4, D7-D9 and D15.

Units: SI (kg, m/s, s, N s, N, J). The bounds are chosen limits (plan D15), not physics: masses in
[0.01, 1000] kg keep every mass ratio at most 10⁵, velocity components in [−100, 100] m/s.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput

M_MIN, M_MAX = 1e-2, 1e3
V_MAX = 100.0
V_OUT_MAX = 1000.0  # plan D15: the cap on any final velocity component, in m/s


def _mass(default: float, which: str) -> Any:
    return Field(default=default, ge=M_MIN, le=M_MAX, description=f"Mass of {which}, in kg.")


def _vel(default: float, what: str) -> Any:
    return Field(default=default, ge=-V_MAX, le=V_MAX, description=f"{what}, in m/s.")


class Collision1D(FoundationsInput):
    """Two bodies on a line; body 1 starts on the left (SL, IB A.2)."""

    kind: Literal["collision_1d"] = "collision_1d"
    m1: float = _mass(1.0, "body 1 (on the left)")
    m2: float = _mass(3.0, "body 2 (on the right)")
    u1: float = _vel(4.0, "Velocity of body 1 before (+ is to the right)")
    u2: float = _vel(0.0, "Velocity of body 2 before")
    e: float = Field(
        default=1.0,
        ge=0.0,
        le=1.0,
        description="Coefficient of restitution (extension): 1 elastic, 0 perfectly inelastic "
        "(they stick), in between inelastic.",
    )

    @model_validator(mode="after")
    def _meet(self) -> Self:
        if not self.u1 > self.u2:
            raise ValueError(
                "u1 must be greater than u2: body 1 starts on the left, so otherwise the bodies "
                "never meet"
            )
        return self


class Explosion1D(FoundationsInput):
    """Two parts that move together at u, then push apart (SL, IB A.2)."""

    kind: Literal["explosion_1d"] = "explosion_1d"
    m1: float = _mass(1.0, "fragment 1 (on the left)")
    m2: float = _mass(3.0, "fragment 2 (on the right)")
    u: float = _vel(0.0, "Common velocity before (0: from rest)")
    v1: float = _vel(-3.0, "Velocity of fragment 1 after")

    @model_validator(mode="after")
    def _apart(self) -> Self:
        if not self.v1 <= self.u:
            raise ValueError(
                "v1 must not exceed u: fragment 1 is the left one, so it cannot move faster to "
                "the right than the pair did"
            )
        return self


class Collision2D(FoundationsInput):
    """Two bodies in a plane: given u1, u2 and v1, momentum in each component gives v2 (HL)."""

    kind: Literal["collision_2d"] = "collision_2d"
    m1: float = _mass(1.0, "body 1")
    m2: float = _mass(1.0, "body 2")
    u1x: float = _vel(4.0, "x-component of body 1's velocity before")
    u1y: float = _vel(0.0, "y-component of body 1's velocity before")
    u2x: float = _vel(0.0, "x-component of body 2's velocity before")
    u2y: float = _vel(0.0, "y-component of body 2's velocity before")
    v1x: float = _vel(2.0, "x-component of body 1's velocity after")
    v1y: float = _vel(2.0, "y-component of body 1's velocity after")


Setup = Annotated[Collision1D | Explosion1D | Collision2D, Field(discriminator="kind")]


class FoundationsCollisionsRequest(FoundationsInput):
    setup: Setup = Field(default_factory=Collision1D)
    contact_time: float = Field(
        default=0.1,
        ge=1e-4,
        le=10.0,
        description="Contact time Δt in s, for the average force and the force-time graph.",
    )
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "elastic_light_on_heavy": {
        "setup": {"kind": "collision_1d", "m1": 1.0, "m2": 3.0, "u1": 4.0, "u2": 0.0, "e": 1.0}
    },
    "elastic_equal": {
        "setup": {"kind": "collision_1d", "m1": 1.0, "m2": 1.0, "u1": 2.0, "u2": 0.0, "e": 1.0}
    },
    "perfectly_inelastic": {
        "setup": {"kind": "collision_1d", "m1": 2.0, "m2": 3.0, "u1": 5.0, "u2": 0.0, "e": 0.0}
    },
    "inelastic_head_on": {
        "setup": {"kind": "collision_1d", "m1": 2.0, "m2": 1.0, "u1": 3.0, "u2": -1.0, "e": 0.5}
    },
    "explosion_from_rest": {
        "setup": {"kind": "explosion_1d", "m1": 1.0, "m2": 3.0, "u": 0.0, "v1": -3.0}
    },
    "glancing_right_angle": {
        "setup": {
            "kind": "collision_2d",
            "m1": 1.0,
            "m2": 1.0,
            "u1x": 4.0,
            "u1y": 0.0,
            "u2x": 0.0,
            "u2y": 0.0,
            "v1x": 2.0,
            "v1y": 2.0,
        }
    },
    "crossroads_lock": {
        "setup": {
            "kind": "collision_2d",
            "m1": 2.0,
            "m2": 1.0,
            "u1x": 3.0,
            "u1y": 0.0,
            "u2x": 0.0,
            "u2y": 6.0,
            "v1x": 2.0,
            "v1y": 2.0,
        }
    },
}

PRESET_NOTES: dict[str, str] = {
    "elastic_light_on_heavy": "A light body hits a heavier one at rest, elastically: predict the "
    "light body's direction afterwards. The outcome uses the e-formula with e = 1 (an extension).",
    "elastic_equal": "Equal masses, elastic: the velocities are swapped.",
    "perfectly_inelastic": "The bodies stick: momentum is kept, but only 40% of "
    "the kinetic energy (15 J of 25 J is lost).",
    "inelastic_head_on": "Head-on, e = 0.5: some kinetic energy is lost, momentum is not.",
    "explosion_from_rest": "From rest: the momenta are equal and opposite; 6 J is released.",
    "glancing_right_angle": "HL: equal masses, one at rest, no kinetic energy lost: the bodies "
    "leave at 90° to each other.",
    "crossroads_lock": "HL: two bodies meet at right angles and move off together (v1 = v2).",
}


class BodyOut(StrictModel):
    mass: float
    u: list[float] = Field(description="Velocity before [x, y], in m/s (1-D: y = 0).")
    v: list[float] = Field(description="Velocity after [x, y], in m/s.")
    p_before: list[float] = Field(description="Momentum before [x, y], in kg m/s.")
    p_after: list[float]
    ke_before: float = Field(description="Kinetic energy before, in J.")
    ke_after: float
    impulse: list[float] = Field(description="Impulse on this body m(v − u) [x, y], in N s.")


class ForcePulse(StrictModel):
    t: list[float] = Field(description="Times from first contact, in s.")
    force: list[float] = Field(description="Half-sine force on body 2, in N (modelling choice).")
    average_force: float = Field(description="|J|/Δt, in N (the syllabus F = Δp/Δt).")
    peak_force: float = Field(description="π/2 times the average, in N (pulse-shape choice).")


class Frames(StrictModel):
    t: list[float] = Field(description="Times, in s; contact at t = 0.")
    x1: list[float] = Field(description="Front (right) face of body 1, in m.")
    x2: list[float] = Field(description="Back (left) face of body 2, in m.")


class FoundationsCollisionsResponse(StrictModel):
    model: ModelInfo
    setup: Collision1D | Explosion1D | Collision2D
    contact_time: float
    units: dict[str, str]
    assumptions: list[Assumption]
    bodies: list[BodyOut]
    p_before: list[float] = Field(description="Total momentum before [x, y], in kg m/s.")
    p_after: list[float]
    ke_before: float = Field(description="Total kinetic energy before, in J.")
    ke_after: float
    ke_change: float = Field(
        description="KE_after − KE_before, in J, from a closed form for the 1-D kinds "
        "(−½μ(1 − e²)(u1 − u2)², or +½m1(v1 − u)² + ½m2(v2 − u)²) and by difference in 2-D."
    )
    com_velocity: list[float] = Field(description="Centre-of-mass velocity [x, y], in m/s.")
    outcome: Literal["elastic", "inelastic", "perfectly_inelastic", "explosion", "energy_gained"]
    impulse_magnitude: float = Field(description="|J| on each body, in N s.")
    pulse: ForcePulse
    frames: Frames | None = Field(description="Exact positions for the 1-D animation, else null.")
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
