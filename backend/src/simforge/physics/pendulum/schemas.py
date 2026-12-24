"""Request and response of the pendulum at any amplitude. SI units; angles in degrees."""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck


class PendulumRequest(StrictModel):
    """Bounds are chosen limits: past 179° a tiny change in the start changes the period a lot."""

    theta0_deg: float = Field(
        default=120.0, ge=1.0, le=179.0, description="Release angle θ₀ from straight down, in °."
    )
    length: float = Field(default=1.0, ge=0.05, le=50.0, description="Rod length l, in m.")
    g: float = Field(
        default=9.81, ge=1.0, le=30.0, description="Gravitational field strength g, in N/kg."
    )
    mass: float = Field(default=0.2, ge=0.01, le=100.0, description="Mass of the bob m, in kg.")
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "small_swing": {"theta0_deg": 10.0},
    "level_with_the_pivot": {"theta0_deg": 90.0},
    "nearly_upside_down": {"theta0_deg": 175.0},
    "on_the_moon": {"theta0_deg": 90.0, "g": 1.62},
}
PRESET_NOTES: dict[str, str] = {
    "small_swing": "10°: the small-angle formula is right to within 0.2%.",
    "level_with_the_pivot": "Released with the rod horizontal: a swing takes 18% longer.",
    "nearly_upside_down": "175°: the bob lingers near the top, so a swing takes nearly three "
    "times as long.",
    "on_the_moon": "g = 1.62 N/kg: everything is about 2.5 times slower, but the share by which a "
    "big swing is slower stays the same.",
}


class PendulumOut(StrictModel):
    omega0: float = Field(description="ω₀ = √(g/l), in rad/s.")
    period: float = Field(description="Exact period T, in s.")
    small_angle_period: float = Field(description="2π√(l/g), in s.")
    period_ratio: float = Field(description="T divided by the small-angle period.")
    max_speed: float = Field(description="Speed at the bottom, √(2gl(1 − cos θ₀)), in m/s.")
    max_height: float = Field(description="Height of the release above the bottom, in m.")
    energy: float = Field(description="mgl(1 − cos θ₀), in J, zero at the bottom.")
    rod_force_bottom: float = Field(description="Pull of the rod at the bottom, in N.")
    rod_force_release: float = Field(
        description="Pull of the rod at release, mg cos θ₀, in N; negative means it pushes."
    )


class PendulumCurves(StrictModel):
    t: list[float] = Field(description="Three exact periods, in s.")
    theta: list[float] = Field(description="Exact angle, in °.")
    theta_numerical: list[float] = Field(description="Angle from DOP853, in °.")
    theta_small: list[float] = Field(description="Small-angle prediction θ₀ cos ω₀t, in °.")
    speed: list[float] = Field(description="Speed of the bob along the arc (signed), in m/s.")
    kinetic: list[float] = Field(description="½mv², in J.")
    potential: list[float] = Field(description="mgl(1 − cos θ), in J.")


class PeriodCurve(StrictModel):
    theta0_deg: list[float] = Field(description="Release angle, in °.")
    period: list[float] = Field(description="Exact period for this rod and g, in s.")


class PendulumResponse(StrictModel):
    model: ModelInfo
    theta0_deg: float
    length: float
    g: float
    mass: float
    units: dict[str, str]
    assumptions: list[Assumption]
    pendulum: PendulumOut
    curves: PendulumCurves
    period_curve: PeriodCurve
    checks: list[ValidationCheck]
    metadata: RunMetadata
