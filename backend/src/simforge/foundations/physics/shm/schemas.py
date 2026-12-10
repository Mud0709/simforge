"""Request and response schemas of IB module P5, simple harmonic motion (IB Physics C.1).

Units: SI (kg, N/m, m, s, rad, J); the pendulum's amplitude is entered in degrees. The bounds
are chosen limits, not physics: they cover classroom springs and pendulums with room to spare.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from typing import Annotated, Any, Literal

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput


def _mass(default: float) -> Any:
    return Field(default=default, ge=0.01, le=100.0, description="Mass m, in kg.")


def _phase() -> Any:
    return Field(
        default=0.0,
        ge=-math.pi,
        le=math.pi,
        description="Phase angle φ in x = x₀ sin(ωt + φ), in rad (HL). 0 starts at the "
        "equilibrium position moving in +x; π/2 starts at +x₀ at rest.",
    )


class SpringSHM(FoundationsInput):
    """A mass on a spring: ω = √(k/m) (SL)."""

    kind: Literal["spring"] = "spring"
    m: float = _mass(0.5)
    k: float = Field(default=20.0, ge=0.1, le=1e4, description="Spring constant k, in N/m.")
    x0: float = Field(default=0.1, ge=1e-3, le=2.0, description="Amplitude x₀, in m.")
    phi: float = _phase()


class PendulumSHM(FoundationsInput):
    """A simple pendulum at small angles: ω = √(g/l) (SL); x is the arc length lθ."""

    kind: Literal["pendulum"] = "pendulum"
    m: float = _mass(0.2)
    length: float = Field(default=1.0, ge=0.05, le=50.0, description="Length l, in m.")
    g: float = Field(
        default=9.81, ge=1.0, le=30.0, description="Gravitational field strength g, in N/kg."
    )
    theta0_deg: float = Field(
        default=10.0,
        ge=0.01,
        le=90.0,
        description="Angular amplitude θ₀, in degrees (the SHM model needs it small).",
    )
    phi: float = _phase()


Setup = Annotated[SpringSHM | PendulumSHM, Field(discriminator="kind")]


class FoundationsShmRequest(FoundationsInput):
    setup: Setup = Field(default_factory=SpringSHM)
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "spring_from_equilibrium": {"setup": {"kind": "spring"}},
    "spring_released_from_rest": {"setup": {"kind": "spring", "phi": math.pi / 2}},
    "stiffer_spring": {"setup": {"kind": "spring", "k": 80.0}},
    "pendulum_small_angle": {"setup": {"kind": "pendulum"}},
    "pendulum_large_angle": {"setup": {"kind": "pendulum", "theta0_deg": 60.0}},
    "seconds_pendulum": {"setup": {"kind": "pendulum", "length": 0.994, "theta0_deg": 5.0}},
}

PRESET_NOTES: dict[str, str] = {
    "spring_from_equilibrium": "φ = 0: it starts at x = 0 with the largest speed.",
    "spring_released_from_rest": "φ = π/2: it starts at +x₀ at rest, so x is a cosine.",
    "stiffer_spring": "Four times the spring constant: the period halves, the amplitude is "
    "unchanged.",
    "pendulum_small_angle": "10°: the SHM period is within 0.2% of the exact one.",
    "pendulum_large_angle": "60°: the small-angle formula is now about 7% too short.",
    "seconds_pendulum": "l ≈ 0.994 m: each swing (half a period) takes one second.",
}


class ShmOut(StrictModel):
    omega: float = Field(description="Angular frequency ω, in rad/s.")
    frequency: float = Field(description="f = ω/2π, in Hz.")
    period: float = Field(description="T = 2π/ω, in s (the SHM period).")
    amplitude: float = Field(description="x₀, in m (for the pendulum the arc lθ₀).")
    max_speed: float = Field(description="ωx₀, in m/s.")
    max_acceleration: float = Field(description="ω²x₀, in m/s².")
    total_energy: float = Field(description="E = ½mω²x₀², in J (HL).")
    x_start: float = Field(description="x at t = 0, x₀ sin φ, in m.")
    v_start: float = Field(description="v at t = 0, ωx₀ cos φ, in m/s.")
    period_exact: float | None = Field(
        description="Pendulum only: the exact period for release from rest at θ₀, in s (beyond IB)."
    )
    period_error: float | None = Field(
        description="Pendulum only: (T_exact − T)/T_exact, how short the SHM period is."
    )
    energy_exact: float | None = Field(
        description="Pendulum only: mgl(1 − cos θ₀), the real pendulum's energy, in J (beyond IB)."
    )


class ShmCurves(StrictModel):
    t: list[float] = Field(description="Two SHM periods, in s.")
    x: list[float] = Field(description="x = x₀ sin(ωt + φ), in m.")
    v: list[float] = Field(description="v = ωx₀ cos(ωt + φ), in m/s.")
    a: list[float] = Field(description="a = −ω²x, in m/s².")
    ek: list[float] = Field(description="½mv², in J.")
    ep: list[float] = Field(description="½mω²x², in J.")
    x_engine: list[float] = Field(
        description="x from the roadmap 2.3 oscillator engine (numerical), in m."
    )


class FoundationsShmResponse(StrictModel):
    model: ModelInfo
    setup: SpringSHM | PendulumSHM
    units: dict[str, str]
    assumptions: list[Assumption]
    shm: ShmOut
    curves: ShmCurves
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
