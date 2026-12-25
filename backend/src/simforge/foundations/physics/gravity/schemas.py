"""Request and response schemas of IB module P9, gravitational fields and circular orbits.

Units: SI (kg, m, s, N/kg, J/kg, J). The bounds are chosen limits, not physics: they cover
asteroids to stars and low orbits to the outer Solar System, and keep every product inside the
floating-point range.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput

BIG_M = (1e15, 1e32)  # kg
RADIUS = (1.0, 1e10)  # m, the central body's radius
DIST_MAX = 1e13  # m


def _big_m(default: float, what: str) -> Any:
    return Field(default=default, ge=BIG_M[0], le=BIG_M[1], description=f"{what}, in kg.")


def _radius(default: float, what: str) -> Any:
    return Field(default=default, ge=RADIUS[0], le=RADIUS[1], description=f"{what}, in m.")


class CircularOrbit(FoundationsInput):
    """A small body on a circular orbit round a planet or star (SL and HL)."""

    kind: Literal["circular_orbit"] = "circular_orbit"
    big_m: float = _big_m(5.972e24, "Mass M of the central body (default: the Earth)")
    radius: float = _radius(6.371e6, "Radius R of the central body (default: the Earth)")
    m: float = Field(
        default=420000.0,
        ge=1e-3,
        le=1e32,
        description="Mass m of the orbiting body, in kg (default: about the ISS).",
    )
    r: float = Field(
        default=6.791e6,
        gt=0.0,
        le=DIST_MAX,
        description="Orbit radius r from the centre, in m (default: about 420 km up).",
    )
    r_new: float = Field(
        default=4.2164e7,
        gt=0.0,
        le=DIST_MAX,
        description="A second orbit radius for the energy needed to change orbit (HL), in m "
        "(default: geostationary).",
    )

    @model_validator(mode="after")
    def _outside(self) -> Self:
        if not self.r > self.radius:
            raise ValueError("the orbit radius r must be larger than the body's radius R")
        if not self.r_new > self.radius:
            raise ValueError(
                "the second orbit radius r_new must be larger than the body's radius R"
            )
        if not self.m <= self.big_m:
            raise ValueError("the orbiting mass m must not exceed the central mass M")
        return self


class FieldOnLine(FoundationsInput):
    """Two bodies d apart: the resultant field along the line joining them (SL; V is HL)."""

    kind: Literal["field_on_line"] = "field_on_line"
    m1: float = _big_m(5.972e24, "Mass M₁ of body 1 (default: the Earth)")
    r1: float = _radius(6.371e6, "Radius R₁ of body 1")
    m2: float = _big_m(7.346e22, "Mass M₂ of body 2 (default: the Moon)")
    r2: float = _radius(1.737e6, "Radius R₂ of body 2")
    d: float = Field(
        default=3.844e8, gt=0.0, le=DIST_MAX, description="Distance d between the centres, in m."
    )

    @model_validator(mode="after")
    def _apart(self) -> Self:
        if not self.r1 + self.r2 < self.d:
            raise ValueError("the bodies overlap: d must be larger than R₁ + R₂")
        return self


Setup = Annotated[CircularOrbit | FieldOnLine, Field(discriminator="kind")]


class FoundationsGravityRequest(FoundationsInput):
    setup: Setup = Field(default_factory=CircularOrbit)
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "space_station": {"setup": {"kind": "circular_orbit"}},
    "geostationary": {
        "setup": {"kind": "circular_orbit", "m": 3000.0, "r": 4.2164e7, "r_new": 3.844e8}
    },
    "moon_round_earth": {
        "setup": {"kind": "circular_orbit", "m": 7.346e22, "r": 3.844e8, "r_new": 4.2164e7}
    },
    "earth_round_sun": {
        "setup": {
            "kind": "circular_orbit",
            "big_m": 1.989e30,
            "radius": 6.957e8,
            "m": 5.972e24,
            "r": 1.496e11,
            "r_new": 2.279e11,
        }
    },
    "earth_moon_line": {"setup": {"kind": "field_on_line"}},
    "sun_earth_line": {
        "setup": {
            "kind": "field_on_line",
            "m1": 1.989e30,
            "r1": 6.957e8,
            "m2": 5.972e24,
            "r2": 6.371e6,
            "d": 1.496e11,
        }
    },
}

PRESET_NOTES: dict[str, str] = {
    "space_station": "About 420 km up: a period of about 93 minutes.",
    "geostationary": "r = 42 164 km: the period is one sidereal day, so the satellite stays over "
    "one point of the equator.",
    "moon_round_earth": "The Moon is not small next to the Earth (m/M ≈ 1.2%): compare the IB "
    "period with the two-body period, which lets the Earth move too.",
    "earth_round_sun": "One year; the second radius is Mars's orbit.",
    "earth_moon_line": "Where do the Earth's and the Moon's fields cancel?",
    "sun_earth_line": "The null point is close to the Earth: the Sun is 333 000 times heavier.",
}


class OrbitOut(StrictModel):
    g_surface: float = Field(description="g = GM/R² at the surface, in N/kg.")
    g_orbit: float = Field(description="g = GM/r² at the orbit, in N/kg.")
    force: float = Field(description="F = GMm/r², in N.")
    speed: float = Field(description="v = √(GM/r), in m/s.")
    period: float = Field(description="T = 2π√(r³/GM), in s.")
    t2_over_r3: float = Field(description="T²/r³, in s²/m³.")
    four_pi_sq_over_gm: float = Field(description="4π²/(GM), in s²/m³.")
    potential: float = Field(description="V = −GM/r at the orbit, in J/kg (HL).")
    kinetic: float = Field(description="Ek = GMm/(2r), in J.")
    potential_energy: float = Field(description="Ep = −GMm/r, in J (HL).")
    total_energy: float = Field(description="E = −GMm/(2r), in J (HL).")
    escape_speed: float = Field(description="√(2GM/r) at the orbit, in m/s (HL).")
    escape_speed_surface: float = Field(description="√(2GM/R) at the surface, in m/s (HL).")
    launch_energy: float = Field(
        description="E_orbit − Ep(surface): energy to put m into this orbit from rest on a "
        "non-rotating surface, in J (HL)."
    )
    change_energy: float = Field(description="E(r_new) − E(r) = (GMm/2)(1/r − 1/r_new), in J (HL).")
    speed_new: float = Field(description="Orbital speed at r_new, in m/s.")
    engine_e: float = Field(description="4.3 engine: eccentricity when started at v = √(GM/r).")
    engine_period: float = Field(description="4.3 engine: two-body period, in s.")
    mass_ratio: float = Field(description="m/(M + m): how far from a point-mass-at-rest model.")


class OrbitCurves(StrictModel):
    r: list[float] = Field(description="Radii from R to beyond the larger orbit, in m.")
    g: list[float] = Field(description="GM/r², in N/kg.")
    potential: list[float] = Field(description="−GM/r, in J/kg.")
    period: list[float] = Field(description="2π√(r³/GM), in s.")


class OrbitSamples(StrictModel):
    t: list[float]
    x1: list[float] = Field(description="Central body about the barycentre, in m.")
    y1: list[float]
    x2: list[float] = Field(description="Orbiting body about the barycentre, in m.")
    y2: list[float]


class LineOut(StrictModel):
    null_point: float = Field(description="x₀ = d/(1 + √(M₂/M₁)) from body 1's centre, in m.")
    null_between_surfaces: bool
    g_surface_1: float = Field(description="Resultant g at body 1's surface (+ towards body 2).")
    g_surface_2: float = Field(description="Resultant g at body 2's surface (+ towards body 2).")
    potential_at_null: float = Field(description="V at the null point, in J/kg (HL).")


class LineCurves(StrictModel):
    x: list[float] = Field(description="Distance from body 1's centre, surface to surface, in m.")
    g: list[float] = Field(description="Resultant g, + towards body 2, in N/kg.")
    potential: list[float] = Field(description="V = −GM₁/x − GM₂/(d − x), in J/kg.")


class FoundationsGravityResponse(StrictModel):
    model: ModelInfo
    setup: CircularOrbit | FieldOnLine
    units: dict[str, str]
    assumptions: list[Assumption]
    orbit: OrbitOut | None
    orbit_curves: OrbitCurves | None
    samples: OrbitSamples | None
    line: LineOut | None
    line_curves: LineCurves | None
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
