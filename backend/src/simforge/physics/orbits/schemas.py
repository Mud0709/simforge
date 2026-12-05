"""Request and response schemas of two-body orbits (roadmap 4.3, plan O8-O9).

Units: SI (kg, m, s). The input is the **relative** state at t = 0: the position and velocity of
body 2 seen from body 1. Bounds are limits on floating-point range and work, not claims about
realistic values.

Preset sources (each built at periapsis from its a and e by vis-viva,
v_p = √(μ(1 + e)/(a(1 − e)))):
- the Sun's mass from the IAU 2015 nominal solar mass parameter GM_⊙ = 1.3271244 × 10²⁰ m³ s⁻²
  (Resolution B3) divided by G (CODATA 2018): GM is known to about 10 digits, G to about 5;
- 1 au = 149 597 870 700 m exactly (IAU 2012, Resolution B2);
- the Earth's and the Moon's masses, the Earth's and the Moon's orbits and Halley's comet's orbit
  from the NASA planetary and lunar fact sheets and the JPL small-body database, rounded as given;
- the station's mass is about that of the International Space Station; the radius 6 771 km is
  400 km above a mean Earth radius of 6 371 km.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from typing import Any

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.physics.orbits.two_body import G

AU = 149_597_870_700.0  # m, exact (IAU 2012)
GM_SUN = 1.3271244e20  # m³ s⁻², IAU 2015 nominal
M_SUN = GM_SUN / G
M_EARTH = 5.9722e24
M_MOON = 7.346e22


def _preset(m1: float, m2: float, a: float, e: float, periods: float) -> dict[str, Any]:
    mu = G * (m1 + m2)
    v_p = math.sqrt(mu * (1.0 + e) / (a * (1.0 - e)))
    period = 2.0 * math.pi * math.sqrt(a**3 / mu)
    return {
        "m1": m1,
        "m2": m2,
        "x0": a * (1.0 - e),
        "y0": 0.0,
        "vx0": 0.0,
        "vy0": v_p,
        "duration": periods * period,
    }


PRESET_ELEMENTS: dict[str, tuple[float, float]] = {
    "earth_sun": (1.000001 * AU, 0.0167),
    "earth_moon": (3.844e8, 0.0549),
    "leo_satellite": (6.771e6, 0.0),
    "halley": (17.83 * AU, 0.967),
    "equal_binary": (AU, 0.5),
}

PRESETS: dict[str, dict[str, Any]] = {
    "earth_sun": _preset(M_SUN, M_EARTH, *PRESET_ELEMENTS["earth_sun"], 1.0),
    "earth_moon": _preset(M_EARTH, M_MOON, *PRESET_ELEMENTS["earth_moon"], 2.0),
    "leo_satellite": _preset(M_EARTH, 4.2e5, *PRESET_ELEMENTS["leo_satellite"], 2.0),
    "halley": _preset(M_SUN, 2.2e14, *PRESET_ELEMENTS["halley"], 1.0),
    "equal_binary": _preset(M_SUN, M_SUN, *PRESET_ELEMENTS["equal_binary"], 2.0),
}

PRESET_NOTES: dict[str, str] = {
    "earth_sun": "The Earth around the Sun for one year: a nearly circular orbit (e = 0.0167). "
    "The Sun moves too, on a tiny ellipse about the barycentre, inside its own surface.",
    "earth_moon": "The Moon around the Earth for two orbits (e = 0.0549). The barycentre is "
    "about 4,700 km from the Earth's centre, still inside the Earth.",
    "leo_satellite": "A space station 400 km above the Earth on a circular orbit: about 7.67 km/s "
    "and 92 minutes a lap. The Earth is a point mass here; no surface or air is modelled.",
    "halley": "Halley's comet: a long ellipse (e = 0.967) with the Sun near one end. It moves "
    "fastest at periapsis (Kepler's second law) and spends most of its 75 years far out.",
    "equal_binary": "Two stars of one solar mass each (e = 0.5): matching ellipses about a fixed "
    "barycentre, always on opposite sides of it.",
}

_EARTH_SUN = PRESETS["earth_sun"]


class TwoBodyRequest(StrictModel):
    m1: float = Field(default=_EARTH_SUN["m1"], ge=1.0, le=1e31, description="Mass m₁ in kg.")
    m2: float = Field(default=_EARTH_SUN["m2"], ge=1.0, le=1e31, description="Mass m₂ in kg.")
    x0: float = Field(
        default=_EARTH_SUN["x0"], ge=-1e14, le=1e14, description="Relative x at t = 0, in m."
    )
    y0: float = Field(
        default=_EARTH_SUN["y0"], ge=-1e14, le=1e14, description="Relative y at t = 0, in m."
    )
    vx0: float = Field(
        default=_EARTH_SUN["vx0"], ge=-1e6, le=1e6, description="Relative v_x at t = 0, in m/s."
    )
    vy0: float = Field(
        default=_EARTH_SUN["vy0"], ge=-1e6, le=1e6, description="Relative v_y at t = 0, in m/s."
    )
    duration: float = Field(
        default=_EARTH_SUN["duration"],
        gt=0.0,
        le=1e15,
        description="Run length in s (at most 1,000 periods).",
    )
    n_samples: int = Field(
        default=401, ge=2, le=2001, strict=True, description="Evenly spaced sample times."
    )
    save_experiment: bool = True


class OrbitElementsOut(StrictModel):
    mu: float = Field(description="μ = G(m₁ + m₂), in m³/s².")
    a: float = Field(description="Semi-major axis of the relative orbit, in m.")
    e: float = Field(description="Eccentricity.")
    e_vec: list[float] = Field(description="Eccentricity (Laplace-Runge-Lenz) vector.")
    omega: float = Field(description="Argument of periapsis, in rad.")
    h: float = Field(description="Specific angular momentum, in m²/s (> 0 anticlockwise).")
    energy: float = Field(description="Specific orbital energy, in J/kg.")
    period: float = Field(description="Period, in s.")
    periapsis: float = Field(description="a(1 − e), in m.")
    apoapsis: float = Field(description="a(1 + e), in m.")
    escape_speed0: float = Field(description="√(2μ/r) at t = 0, in m/s.")
    speed0: float = Field(description="The relative speed at t = 0, in m/s.")
    M0: float = Field(description="Mean anomaly at t = 0, in rad.")


class OrbitSamples(StrictModel):
    t: list[float]
    x1: list[float] = Field(description="Body 1 about the barycentre, in m.")
    y1: list[float]
    x2: list[float] = Field(description="Body 2 about the barycentre, in m.")
    y2: list[float]
    x: list[float] = Field(description="Relative position x = x₂ − x₁, in m.")
    y: list[float]
    vx: list[float] = Field(description="Relative velocity, in m/s.")
    vy: list[float]
    r: list[float] = Field(description="Separation, in m.")
    kinetic: list[float] = Field(description="½ μ_red |v|², in J (μ_red = m₁m₂/(m₁ + m₂)).")
    potential: list[float] = Field(description="−G m₁ m₂ / r, in J.")
    total: list[float] = Field(description="Kinetic plus potential, in J.")
    areal_velocity: list[float] = Field(description="½ |r × v|, in m²/s.")


class TwoBodyResponse(StrictModel):
    model: ModelInfo
    m1: float
    m2: float
    x0: float
    y0: float
    vx0: float
    vy0: float
    duration: float
    n_samples: int
    units: dict[str, str]
    assumptions: list[Assumption]
    elements: OrbitElementsOut
    third_law_period: float = Field(
        description="2π√(a³/μ), in s: how the period is computed (exact by construction)."
    )
    periods_in_run: float
    periapsis_passages: int
    apoapsis_passages: int
    few_samples_per_period: bool
    kepler_max_iterations: int
    samples: OrbitSamples
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
