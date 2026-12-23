"""Forces on a block on a slope: the pure arithmetic of module P2."""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal, Protocol


class Block(Protocol):
    @property
    def mass(self) -> float: ...
    @property
    def slope_angle(self) -> float: ...
    @property
    def static_friction(self) -> float: ...
    @property
    def dynamic_friction(self) -> float: ...
    @property
    def push(self) -> float: ...
    @property
    def push_angle(self) -> float: ...
    @property
    def gravity(self) -> float: ...


def sin_deg(angle: float) -> float:
    return math.sin(math.radians(angle))


def cos_deg(angle: float) -> float:
    return math.cos(math.radians(angle))


@dataclass(frozen=True, slots=True)
class Forces:
    weight: float
    down_slope: float
    into_slope: float
    push_along: float
    normal: float
    limit: float
    friction: float
    net: float
    state: Literal["rests", "slides_down", "slides_up"]


def forces(b: Block, push: float | None = None) -> Forces:
    """Every force along and into the slope (up the slope positive), for a block starting at
    rest: friction matches the other forces up to μs·N, and is μd·N once it slides."""
    size = b.push if push is None else push
    weight = b.mass * b.gravity
    down, into = weight * sin_deg(b.slope_angle), weight * cos_deg(b.slope_angle)
    along = size * cos_deg(b.push_angle)
    normal = into - size * sin_deg(b.push_angle)
    limit = b.static_friction * normal
    drive = along - down
    # At the exact limit the block stays; rounding in the sines must not tip it over.
    if abs(drive) <= limit + 1e-12 * (weight + size):
        return Forces(weight, down, into, along, normal, limit, -drive, 0.0, "rests")
    friction = -math.copysign(b.dynamic_friction * normal, drive)
    state: Literal["slides_down", "slides_up"] = "slides_up" if drive > 0 else "slides_down"
    return Forces(weight, down, into, along, normal, limit, friction, drive + friction, state)


def push_to_move_up(b: Block) -> float | None:
    """The push at which F cos φ = mg sin θ + μs(mg cos θ − F sin φ). It leaves the block on the
    slope only when θ + φ < 90°."""
    if b.slope_angle + b.push_angle >= 90:
        return None
    s, c = sin_deg(b.slope_angle), cos_deg(b.slope_angle)
    mu = b.static_friction
    return float(
        b.mass * b.gravity * (s + mu * c) / (cos_deg(b.push_angle) + mu * sin_deg(b.push_angle))
    )


def push_to_hold(b: Block) -> float | None:
    """The smallest push that keeps it from sliding down (0 if friction does it alone)."""
    s, c = sin_deg(b.slope_angle), cos_deg(b.slope_angle)
    mu = b.static_friction
    if s <= mu * c:
        return 0.0
    if b.slope_angle + b.push_angle >= 90:
        return None
    return float(
        b.mass * b.gravity * (s - mu * c) / (cos_deg(b.push_angle) - mu * sin_deg(b.push_angle))
    )
