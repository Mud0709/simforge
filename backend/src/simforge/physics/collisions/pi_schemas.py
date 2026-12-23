"""Request and response of the colliding blocks that count the digits of π. SI units."""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck


class PiRequest(StrictModel):
    digits: int = Field(
        default=3,
        ge=1,
        le=5,
        strict=True,
        description="Digits of π to look for: the big block is 100^(digits − 1) times as heavy.",
    )
    speed: float = Field(
        default=1.0, ge=0.1, le=100.0, description="Speed of the big block at the start, in m/s."
    )
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "equal_blocks": {"digits": 1},
    "a_hundred_times_heavier": {"digits": 2},
    "ten_thousand_times_heavier": {"digits": 3},
    "a_hundred_million_times_heavier": {"digits": 5},
}
PRESET_NOTES: dict[str, str] = {
    "equal_blocks": "Two equal blocks: 3 collisions, few enough to count by eye.",
    "a_hundred_times_heavier": "31 collisions.",
    "ten_thousand_times_heavier": "314 collisions.",
    "a_hundred_million_times_heavier": "31,415 collisions, nearly all of them while the small "
    "block is squeezed against the wall.",
}


class PiFrames(StrictModel):
    """The picture's frames. Half are evenly spaced in time and half evenly spaced in collisions,
    so the squeeze, where most collisions happen in an instant, can be watched."""

    t: list[float] = Field(description="s")
    x_small: list[float] = Field(description="Left edge of the small block, in m from the wall.")
    x_big: list[float] = Field(description="Left edge of the big block, in m from the wall.")
    v_small: list[float] = Field(description="m/s, positive away from the wall")
    v_big: list[float] = Field(description="m/s, positive away from the wall")
    count: list[int] = Field(description="Collisions so far.")


class PiCircle(StrictModel):
    """The two speeds after each collision, each times the square root of its block's mass and
    divided by the start's, so that keeping the energy means staying on a circle of radius 1."""

    small: list[float]
    big: list[float]
    every: int = Field(description="Every how many collisions a point is given.")


class PiResponse(StrictModel):
    model: ModelInfo
    digits: int
    speed: float
    units: dict[str, str]
    assumptions: list[Assumption]
    mass_ratio: float = Field(description="Big mass divided by small mass.")
    small_width: float = Field(description="m")
    big_width: float = Field(description="m")
    collisions: int = Field(description="Collisions counted by the simulation.")
    wall_collisions: int
    block_collisions: int
    formula: int = Field(description="⌈π/arctan √(m/M)⌉ − 1, the count the geometry predicts.")
    pi_digits: str = Field(description="The first digits of π, without the point.")
    last_collision: float = Field(description="Time of the last collision, in s.")
    closest: float = Field(description="Smallest distance of the big block from the wall, less the "
                           "small block's width, in m.")  # fmt: skip
    v_small_end: float = Field(description="m/s")
    v_big_end: float = Field(description="m/s")
    frames: PiFrames
    circle: PiCircle
    checks: list[ValidationCheck]
    metadata: RunMetadata
