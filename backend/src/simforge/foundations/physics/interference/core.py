"""Two equal sources in step, and the waves they send to a line in front of them.

Everything uses the true path lengths; λD/d is only their small-angle approximation.
"""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Setting:
    """All in metres: the sources are at ±gap/2, the line is ``distance`` away."""

    wavelength: float
    gap: float
    distance: float
    place: float
    width: float  # of each slit; 0 for a point source


def paths(s: Setting, x: float) -> tuple[float, float]:
    """From the source on the same side as positive x, and from the other one."""
    return math.hypot(s.distance, x - s.gap / 2), math.hypot(s.distance, x + s.gap / 2)


def path_difference(s: Setting, x: float) -> float:
    """r₂ − r₁, from r₂² − r₁² = 2xd: subtracting the paths would lose most digits for light."""
    near, far = paths(s, x)
    return 2 * x * s.gap / (near + far)


def place_of(s: Setting, waves: float) -> float | None:
    """Where the path difference is this many wavelengths; None if it is nowhere.

    Such places lie on the hyperbola x²/a² − D²/c² = 1 with a = Δ/2 and c² = (d/2)² − a².
    """
    a = waves * s.wavelength / 2
    c2 = (s.gap / 2 - a) * (s.gap / 2 + a)
    return a * math.sqrt(1 + s.distance**2 / c2) if c2 > 0 else None


def one_slit(s: Setting, x: float) -> float:
    """What the width of the slits leaves of the intensity: sin²(β)/β² with β = πb sin θ/λ."""
    beta = math.pi * s.width * x / (math.hypot(x, s.distance) * s.wavelength)
    return 1.0 if beta == 0 else (math.sin(beta) / beta) ** 2


def intensity(s: Setting, x: float) -> float:
    """Relative to the middle: cos²(πΔ/λ) for two equal waves, times the one-slit factor."""
    return math.cos(math.pi * path_difference(s, x) / s.wavelength) ** 2 * one_slit(s, x)
