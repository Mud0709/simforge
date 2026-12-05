"""Request and response schemas of 1-D collisions (roadmap 4.1, plan D7).

Units: SI (kg, m, s). Bounds are limits on work and on floating-point range (plan D7), not
claims about realistic values: masses in [10⁻², 10⁶] kg keep every mass ratio at most 10⁸.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck

MAX_BLOCKS = 4


class Block(StrictModel):
    mass: float = Field(ge=1e-2, le=1e6, description="Mass m in kg.")
    width: float = Field(ge=1e-3, le=1e3, description="Width w in m.")
    x0: float = Field(ge=-1e6, le=1e6, description="Position of the left edge at t = 0, in m.")
    v0: float = Field(ge=-1e4, le=1e4, description="Velocity at t = 0, in m/s (+ is to the right).")


def _default_blocks() -> list[Block]:
    return [Block(mass=1.0, width=1.0, x0=0.0, v0=1.0), Block(mass=3.0, width=1.0, x0=3.0, v0=-1.0)]


class LineRequest(StrictModel):
    blocks: list[Block] = Field(
        default_factory=_default_blocks,
        min_length=1,
        max_length=MAX_BLOCKS,
        description="1-4 blocks, ordered left to right, not touching.",
    )
    left_wall: float | None = Field(
        default=None, ge=-1e6, le=1e6, description="Position of a wall on the left, in m."
    )
    right_wall: float | None = Field(
        default=None, ge=-1e6, le=1e6, description="Position of a wall on the right, in m."
    )
    restitution: float = Field(
        default=1.0, ge=0.0, le=1.0, description="e between blocks: 1 elastic, 0 they stick."
    )
    wall_restitution: float = Field(default=1.0, ge=0.0, le=1.0, description="e at the walls.")
    duration: float = Field(default=10.0, gt=0.0, le=1e6, description="Run length T in s.")
    max_events: int = Field(
        default=1000, ge=1, le=50_000, strict=True, description="The run stops at this many."
    )
    n_samples: int = Field(
        default=401, ge=2, le=2001, strict=True, description="Evenly spaced sample times."
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        b = self.blocks
        for i in range(len(b) - 1):
            gap = b[i + 1].x0 - (b[i].x0 + b[i].width)
            if gap <= 0.0:
                raise ValueError(
                    f"blocks {i + 1} and {i + 2} must start apart (gap {gap!r} m): move block "
                    f"{i + 2} to the right, or list the blocks from left to right"
                )
        if self.left_wall is not None and self.left_wall >= b[0].x0:
            raise ValueError("the left wall must be to the left of the first block, not touching")
        if self.right_wall is not None and self.right_wall <= b[-1].x0 + b[-1].width:
            raise ValueError("the right wall must be to the right of the last block, not touching")
        if (
            self.left_wall is not None
            and self.right_wall is not None
            and self.left_wall >= self.right_wall
        ):
            raise ValueError("the left wall must be to the left of the right wall")
        return self


PRESETS: dict[str, dict[str, Any]] = {
    "equal_masses": {
        "blocks": [
            {"mass": 1.0, "width": 1.0, "x0": 0.0, "v0": 2.0},
            {"mass": 1.0, "width": 1.0, "x0": 3.0, "v0": 0.0},
        ],
        "duration": 4.0,
    },
    "newtons_cradle": {
        "blocks": [
            {"mass": 1.0, "width": 1.0, "x0": 0.0, "v0": 1.0},
            {"mass": 1.0, "width": 1.0, "x0": 2.0, "v0": 0.0},
            {"mass": 1.0, "width": 1.0, "x0": 3.1, "v0": 0.0},
            {"mass": 1.0, "width": 1.0, "x0": 4.2, "v0": 0.0},
        ],
        "duration": 6.0,
    },
    **{
        f"pi_billiard_{100**n}": {
            "blocks": [
                {"mass": 1.0, "width": 1.0, "x0": 2.0, "v0": 0.0},
                {"mass": float(100**n), "width": 1.0, "x0": 4.0, "v0": -1.0},
            ],
            "left_wall": 0.0,
            "duration": 20.0,
            "max_events": 5000,
        }
        for n in range(4)
    },
    "inelastic_pair": {
        "blocks": [
            {"mass": 2.0, "width": 1.0, "x0": 0.0, "v0": 3.0},
            {"mass": 1.0, "width": 0.5, "x0": 4.0, "v0": -1.0},
        ],
        "restitution": 0.5,
        "duration": 4.0,
    },
    "three_body_collapse": {
        "blocks": [
            {"mass": 1.0, "width": 1.0, "x0": 0.0, "v0": 1.0},
            {"mass": 1.0, "width": 1.0, "x0": 2.0, "v0": 0.0},
            {"mass": 1.0, "width": 1.0, "x0": 4.86, "v0": 0.125},
        ],
        "restitution": 0.05,
        "duration": 20.0,
    },
}

PRESET_NOTES: dict[str, str] = {
    "equal_masses": "Equal masses, elastic: the velocities are exchanged.",
    "newtons_cradle": "Newton's cradle with small gaps: the velocity is passed along the line.",
    "pi_billiard_1": "Galperin's billiard, 1 : 1: 3 collisions (wall bounces included).",
    "pi_billiard_100": "Galperin's billiard, 1 : 100: 31 collisions, the digits of π.",
    "pi_billiard_10000": "Galperin's billiard, 1 : 10⁴: 314 collisions.",
    "pi_billiard_1000000": "Galperin's billiard, 1 : 10⁶: 3,141 collisions, more than are drawn "
    "frame by frame, so the animation shows the even grid only.",
    "inelastic_pair": "e = 0.5: kinetic energy ½μ(1 − e²)c² is lost, momentum is kept.",
    "three_body_collapse": "e = 0.05, below 7 − 4√3: the collisions crowd together "
    "(inelastic collapse). A float run can only suggest collapse, not show it.",
}


class EventRow(StrictModel):
    t: float
    kind: Literal["pair", "left_wall", "right_wall"]
    i: int = Field(description="The left block of a pair, or the block at the wall (from 0).")
    impulse: float = Field(
        description="Signed impulse on block i, in N s (+ is to the right); when a stuck group "
        "comes to rest at a wall, the wall's impulse on the whole group."
    )
    dke: float = Field(description="Change in kinetic energy from the event's formula, in J (≤ 0).")
    v_after: list[float]
    momentum: float = Field(description="Total momentum after the event, in kg m/s.")
    simultaneous: bool


class Samples(StrictModel):
    t: list[float]
    x: list[list[float]] = Field(description="Left edges, one list per block (exact samples).")
    v: list[list[float]] = Field(description="Velocities just after any event at that time.")


class LineResponse(StrictModel):
    model: ModelInfo
    blocks: list[Block]
    left_wall: float | None
    right_wall: float | None
    restitution: float
    wall_restitution: float
    duration: float
    max_events: int
    n_samples: int
    units: dict[str, str]
    assumptions: list[Assumption]
    events: list[EventRow] = Field(description="The first rows of the event table.")
    events_total: int
    wall_events: int
    simultaneous_events: int
    stopped_reason: Literal["duration", "event_cap", "no_more_events"]
    t_end: float
    collapse_flag: bool
    frames_skip_collisions: bool
    samples: Samples
    p0: float
    p_end: float
    v_end: list[float] = Field(description="Velocities after the last event, in m/s.")
    ke0: float
    ke_end: float
    wall_impulse_total: float
    dke_total: float
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
