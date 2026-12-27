# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the notation)
"""Request schema and presets of the long-run integrator comparison (roadmap 4.4, D2, D11).

Response (slice 2, plan D6, D8): per run, the series at the orbit ends (at most 201 nodes), an
energy-error envelope of at most ``ENVELOPE_BINS`` bins over every kept step, the last kept orbit's
path decimated to at most ``PATH_POINTS`` points, and the observed growth fits.

Units: SI (kg, m, s). The orbit fields are 4.3's (``orbits.schemas.TwoBodyRequest``): the
relative state at t = 0, body 2 seen from body 1. The eccentricity cap (D3), unbound orbits and
the step caps (D8) depend on several fields, so ``integrator_model.run`` checks them.
"""

from __future__ import annotations

from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import (
    Assumption,
    ModelInfo,
    RunMetadata,
    StrictModel,
    ValidationCheck,
)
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


ENVELOPE_BINS = 200  # plan D8: 200 bins, each a min and a max, so at most 400 envelope points
FRAMES_PER_ORBIT = 48  # of the picture: 7.5° apart on a circle, smooth to watch
SCENE_ENDS = 10  # orbits kept at each end of a run of more than 20, so the answer stays small
PATH_POINTS = 200  # nodes of the last kept orbit sent for the path overlay (D11), at most
GrowthQuantity = Literal["position", "energy", "angular_momentum", "lrl"]
StopReason = Literal["escape", "close_encounter", "diverged"]


class IntegratorOrbitOut(StrictModel):
    mu: float = Field(description="μ = G(m₁ + m₂), m³/s²")
    a: float = Field(description="Semi-major axis, m")
    e: float = Field(description="Eccentricity, dimensionless")
    period: float = Field(description="T = 2π √(a³/μ), s")
    energy: float = Field(description="Specific orbital energy E₀ = −μ/(2a), J/kg")
    h: float = Field(description="Specific angular momentum L₀ = x v_y − y v_x, m²/s")
    periapsis: float = Field(description="a(1 − e), m")
    apoapsis: float = Field(description="a(1 + e), m")


class OrbitEndSeries(StrictModel):
    """Every error at the orbit ends t = kT, k = 0 … orbits_completed (node k·N_o)."""

    orbit: list[int]
    t: list[float] = Field(description="s")
    position_error: list[float] = Field(description="m")
    along_track_error: list[float] = Field(description="m, positive = ahead")
    radial_error: list[float] = Field(description="m, positive = away from the centre")
    phase_error: list[float] = Field(
        description="rad, positive ahead along the orbit; whole turns are counted"
    )
    energy_error: list[float] = Field(description="(E_n − E_0)/|E_0|")
    angular_momentum_error: list[float] = Field(description="(L_n − L_0)/|L_0|")
    lrl_error: list[float] = Field(description="|e_n − e_0|")


class EnvelopeSeries(StrictModel):
    """Min and max of (E_n − E_0)/|E_0| in at most ENVELOPE_BINS contiguous bins of kept nodes,
    so spikes between orbit ends (periapsis passages) survive the decimation."""

    t_start: list[float] = Field(description="s")
    t_end: list[float] = Field(description="s")
    lo: list[float]
    hi: list[float]


class PathSeries(StrictModel):
    """The last kept orbit of the integrated relative position, at most PATH_POINTS nodes."""

    x: list[float] = Field(description="m")
    y: list[float] = Field(description="m")


class PlanetTrack(StrictModel):
    """Relative position at the response's ``frames``, to 7 significant figures; shorter than
    ``frames`` when the run stopped early. A frame between two steps is the cubic through their
    positions and velocities, for drawing only."""

    x: list[float] = Field(description="m")
    y: list[float] = Field(description="m")


class GrowthFit(StrictModel):
    """Observed (fitted), not proved: least squares of log₁₀ of each orbit's largest |error| on
    log₁₀ k over the orbits k ≥ 1 where it is finite and non-zero (plan D6, fitted on the largest
    error in each orbit since the 4.4 review). Null slope: fewer than 3 points."""

    quantity: GrowthQuantity
    slope: float | None = Field(description="s in 'grows like t^s'; null if not fitted")
    r_squared: float | None
    n_points: int
    label: Literal["observed (fitted)"] = "observed (fitted)"


class OrbitIntegratorRun(StrictModel):
    method: MethodName
    steps_per_orbit: int
    h: float = Field(description="Step T/N_o, s")
    n_steps: int = Field(description="Steps requested, orbits × N_o")
    n_completed: int = Field(description="Steps kept (fewer if the run stopped)")
    stop_reason: StopReason | None
    orbits_completed: int
    max_position_error: float = Field(description="Max over kept nodes, m")
    max_abs_energy_error: float = Field(description="Max |E_n − E_0|/|E_0| over kept nodes")
    max_abs_angular_momentum_error: float = Field(description="Max |L_n − L_0|/|L_0|")
    max_lrl_error: float = Field(description="Max |e_n − e_0| over kept nodes")
    orbit_ends: OrbitEndSeries
    energy_envelope: EnvelopeSeries
    last_orbit_path: PathSeries
    planet: PlanetTrack
    growth: list[GrowthFit]


class OrbitIntegratorResponse(StrictModel):
    model: ModelInfo
    m1: float
    m2: float
    x0: float
    y0: float
    vx0: float
    vy0: float
    orbits: int
    steps_per_orbit: list[int]
    methods: list[MethodName]
    units: dict[str, str]
    assumptions: list[Assumption]
    orbit: IntegratorOrbitOut
    exact_path: PathSeries = Field(description="The exact orbit over one period, PATH_POINTS nodes")
    frames: list[float] = Field(
        description="Orbit number of each picture frame; a long run keeps its first and last "
        "orbits only"
    )
    exact_planet: PlanetTrack = Field(description="The exact orbit at the same frames")
    runs: list[OrbitIntegratorRun] = Field(description="Methods outer, steps_per_orbit inner")
    checks: list[ValidationCheck]
    metadata: RunMetadata
