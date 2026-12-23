"""The ride down a track in module P4: heights, distance along the track and where it stops."""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass

from simforge.foundations.physics.energy.schemas import EnergyInputs

CELLS = 400
# Gauss-Legendre points and weights on [-1, 1]: exact for polynomials up to degree 9.
_A, _B = math.sqrt(5 - 2 * math.sqrt(10 / 7)) / 3, math.sqrt(5 + 2 * math.sqrt(10 / 7)) / 3
_WA, _WB = (322 + 13 * math.sqrt(70)) / 900, (322 - 13 * math.sqrt(70)) / 900
GAUSS = ((0.0, 128 / 225), (-_A, _WA), (_A, _WA), (-_B, _WB), (_B, _WB))
WAVE = 0.4  # how deep the dip is and how high the hill, as a share of the height


def height(r: EnergyInputs, x: float) -> float:
    u = x / r.length
    if r.shape == "straight":
        return r.height * (1 - u)
    if r.shape == "steep_start":
        return r.height * (1 - u) * (1 - u)
    return r.height * (1 - u - WAVE * math.sin(2 * math.pi * u))


def gradient(r: EnergyInputs, x: float) -> float:
    u, steep = x / r.length, r.height / r.length
    if r.shape == "straight":
        return -steep
    if r.shape == "steep_start":
        return -2 * steep * (1 - u)
    return -steep * (1 + 2 * math.pi * WAVE * math.cos(2 * math.pi * u))


def integral(f: Callable[[float], float], a: float, b: float) -> float:
    mid, half = (a + b) / 2, (b - a) / 2
    return half * sum(w * f(mid + half * t) for t, w in GAUSS)


@dataclass(frozen=True, slots=True)
class Ride:
    starts: bool
    x: list[float]
    kinetic: list[float]
    along: list[float]
    stops: bool


def ride(r: EnergyInputs) -> Ride:
    """Kinetic energy = start energy − mg·(height) − R·(distance along the track), point by point
    until it first runs out."""
    weight = r.mass * r.gravity
    first = r.mass * r.start_speed * r.start_speed / 2
    if r.start_speed == 0:
        slope = -gradient(r, 0.0)
        # From rest it moves only if the weight along the slope beats the resistive force.
        if weight * slope <= r.resistance * math.hypot(1.0, slope):
            return Ride(False, [0.0], [0.0], [0.0], True)

    def ds(x: float) -> float:
        return math.hypot(1.0, gradient(r, x))

    def left(x: float, s: float) -> float:
        return first + weight * (r.height - height(r, x)) - r.resistance * s

    xs, ks, ss = [0.0], [first], [0.0]
    for i in range(1, CELLS + 1):
        a, b = xs[-1], r.length * i / CELLS
        s = ss[-1] + integral(ds, a, b)
        k = left(b, s)
        if k <= 0:
            low, high = a, b
            for _ in range(80):
                mid = (low + high) / 2
                if left(mid, ss[-1] + integral(ds, a, mid)) > 0:
                    low = mid
                else:
                    high = mid
            xs.append(low)
            ss.append(ss[-1] + integral(ds, a, low))
            ks.append(0.0)
            return Ride(True, xs, ks, ss, True)
        xs.append(b)
        ks.append(k)
        ss.append(s)
    return Ride(True, xs, ks, ss, False)


def times(r: EnergyInputs, path: Ride) -> list[float]:
    """Time to each point, from the average speed over each short step."""
    speeds = [math.sqrt(2 * k / r.mass) for k in path.kinetic]
    out = [0.0]
    for i in range(1, len(path.x)):
        step = path.along[i] - path.along[i - 1]
        fast = speeds[i] + speeds[i - 1]
        out.append(out[-1] + (2 * step / fast if fast > 0 else 0.0))
    return out
