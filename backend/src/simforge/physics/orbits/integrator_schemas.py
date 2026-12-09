"""Request schema and presets of the long-run integrator comparison (roadmap 4.4, D2, D11).

Units: SI (kg, m, s). The orbit fields are 4.3's (``orbits.schemas.TwoBodyRequest``): the
relative state at t = 0, body 2 seen from body 1. The eccentricity cap (D3), unbound orbits and
the step caps (D8) depend on several fields, so ``integrator_model.run`` checks them.
"""

from __future__ import annotations

from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.physics.orbits.schemas import AU, M_EARTH, M_SUN, _preset
from simforge.physics.orbits.schemas import PRESETS as TWO_BODY_PRESETS

MethodName = Literal["euler", "rk4", "symplectic_euler", "velocity_verlet"]
ALL_METHODS: tuple[MethodName, ...] = ("euler", "rk4", "symplectic_euler", "velocity_verlet")
StepsPerOrbit = Annotated[int, Field(ge=8, le=20_000, strict=True)]

ORBIT_FIELDS = ("m1", "m2", "x0", "y0", "vx0", "vy0")
PRESETS: dict[str, dict[str, Any]] = {
    "earth_sun": {k: TWO_BODY_PRESETS["earth_sun"][k] for k in ORBIT_FIELDS},
    "equal_binary": {k: TWO_BODY_PRESETS["equal_binary"][k] for k in ORBIT_FIELDS},
    # An Earth-mass planet on a comet-like ellipse (a = 1 au, e = 0.7), from periapsis.
    "eccentric_0_7": {k: _preset(M_SUN, M_EARTH, AU, 0.7, 1.0)[k] for k in ORBIT_FIELDS},
}
PRESET_NOTES: dict[str, str] = {
    "earth_sun": "The Earth around the Sun (e = 0.0167): nearly circular, the easy case.",
    "equal_binary": "Two solar-mass stars (e = 0.5): the speed changes threefold each orbit.",
    "eccentric_0_7": "An Earth-mass planet on a comet-like orbit (a = 1 au, e = 0.7): a fixed "
    "step is far too coarse at periapsis and needlessly fine at apoapsis.",
}

_D = TWO_BODY_PRESETS["earth_sun"]


class OrbitIntegratorRequest(StrictModel):
    m1: float = Field(default=_D["m1"], ge=1.0, le=1e31, description="Mass m₁ in kg.")
    m2: float = Field(default=_D["m2"], ge=1.0, le=1e31, description="Mass m₂ in kg.")
    x0: float = Field(default=_D["x0"], ge=-1e14, le=1e14, description="Relative x at t = 0, m.")
    y0: float = Field(default=_D["y0"], ge=-1e14, le=1e14, description="Relative y at t = 0, m.")
    vx0: float = Field(
        default=_D["vx0"], ge=-1e6, le=1e6, description="Relative v_x at t = 0, m/s."
    )
    vy0: float = Field(
        default=_D["vy0"], ge=-1e6, le=1e6, description="Relative v_y at t = 0, m/s."
    )
    orbits: int = Field(
        default=20, ge=1, le=200, strict=True, description="Run length in orbital periods."
    )
    steps_per_orbit: list[StepsPerOrbit] = Field(
        default_factory=lambda: [100, 1000],
        min_length=1,
        max_length=4,
        description="Steps per period N_o, dimensionless; each run uses h = T/N_o (s).",
    )
    methods: list[MethodName] = Field(
        default_factory=lambda: list(ALL_METHODS), min_length=1, max_length=4
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _no_duplicates(self) -> Self:
        if len(set(self.steps_per_orbit)) != len(self.steps_per_orbit):
            raise ValueError("steps_per_orbit must not contain duplicates")
        if len(set(self.methods)) != len(self.methods):
            raise ValueError("methods must not contain duplicates")
        return self
