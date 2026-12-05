"""Equations of motion for constant acceleration (IB Physics A.1), SI units, pure functions.

The suvat equations: v = u + at, s = ut + ½at², v² = u² + 2as, s = ½(u + v)t. A projectile
without fluid resistance is two of these at once: constant velocity across, constant
acceleration −g up and down.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math


def velocity(u: float, a: float, t: float) -> float:
    """v = u + at, m/s."""
    return u + a * t


def displacement(u: float, a: float, t: float) -> float:
    """s = ut + ½at², m."""
    return u * t + 0.5 * a * t * t


def turnaround_time(u: float, a: float) -> float | None:
    """The time at which v = 0, −u/a, when it is in the future (u and a opposite); else None."""
    if a == 0 or u == 0 or (u > 0) == (a > 0):
        return None
    return -u / a


def distance_travelled(u: float, a: float, t: float) -> float:
    """The path length over [0, t], m: |s| on each side of a turnaround."""
    tt = turnaround_time(u, a)
    if tt is None or tt >= t:
        return abs(displacement(u, a, t))
    return abs(displacement(u, a, tt)) + abs(displacement(u, a, t) - displacement(u, a, tt))


def components(speed: float, angle_deg: float) -> tuple[float, float]:
    """(u cos θ, u sin θ), m/s; exactly (0, u) at 90°."""
    if angle_deg == 90.0:
        return 0.0, speed
    th = math.radians(angle_deg)
    return speed * math.cos(th), speed * math.sin(th)


def flight_time(uy: float, g: float, h: float) -> float:
    """The positive root of h + uy·t − ½gt² = 0 (h ≥ 0), s, written without cancellation."""
    disc = math.sqrt(uy * uy + 2.0 * g * h)
    # The API's angles are 0° to 90°, so uy ≥ 0 there; the uy < 0 branch is for completeness.
    if uy >= 0:
        return (uy + disc) / g
    return 2.0 * h / (disc - uy)


def max_height(uy: float, g: float, h: float) -> float:
    """h + uy²/(2g) when uy > 0 (else h), m: from v² = u² + 2as with v = 0."""
    return h + uy * uy / (2.0 * g) if uy > 0 else h
