"""Request and response of one throw in three kinds of air. SI units, angle in degrees."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck

Air = Literal["none", "linear", "quadratic"]


class DragComparisonRequest(StrictModel):
    """The two kinds of drag are matched at launch: there each is ``drag_share`` of the weight.
    The bounds on speed and height also bound the work: below 5 m/s a fall of 100 m would pass
    thousands of drag lengths, and the page solves about 70 throws."""

    initial_speed: float = Field(
        default=30.0, ge=5.0, le=100.0, description="Launch speed v₀, in m/s."
    )
    launch_angle_deg: float = Field(
        default=45.0, ge=5.0, le=85.0, description="Launch angle above the ground, in °."
    )
    launch_height: float = Field(default=0.0, ge=0.0, le=100.0, description="Height h, in m.")
    drag_share: float = Field(
        default=1.0,
        ge=0.05,
        le=5.0,
        description="Air resistance at launch as a multiple of the weight, the same for both "
        "kinds of drag.",
    )
    gravity: float = Field(default=9.81, ge=1.0, le=30.0, description="g, in m/s².")
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "football_kick": {"initial_speed": 30.0, "drag_share": 1.0},
    "shot_put": {
        "initial_speed": 14.0,
        "launch_angle_deg": 38.0,
        "launch_height": 2.0,
        "drag_share": 0.05,
    },
    "tennis_serve": {
        "initial_speed": 50.0,
        "launch_angle_deg": 5.0,
        "launch_height": 2.7,
        "drag_share": 3.0,
    },
    "very_draggy": {"initial_speed": 30.0, "drag_share": 5.0},
}
PRESET_NOTES: dict[str, str] = {
    "football_kick": "Drag about equal to the weight at launch, roughly a hard football kick.",
    "shot_put": "Heavy and slow: air hardly matters, whichever kind you choose.",
    "tennis_serve": "Fast and light: the drag at launch is about three times the weight.",
    "very_draggy": "Drag five times the weight at launch: the two kinds give very different paths.",
}


class Flight(StrictModel):
    air: Air
    method: str = Field(description="Exact formula, or numerical (DOP853).")
    drag_rate: float = Field(description="0; b/m in 1/s for linear; c/m in 1/m for quadratic.")
    range: float = Field(description="m")
    flight_time: float = Field(description="s")
    max_height: float = Field(description="m")
    impact_speed: float = Field(description="m/s")
    best_angle_deg: float = Field(description="The angle that throws furthest, in °.")
    best_range: float = Field(description="m")
    t: list[float] = Field(description="s, from launch to landing")
    x: list[float] = Field(description="m")
    y: list[float] = Field(description="m")
    speed: list[float] = Field(description="m/s")
    range_by_angle: list[float] = Field(description="m, at the response's `angles`")


class ForceCurve(StrictModel):
    """Drag as a multiple of the weight; the two meet at the launch speed."""

    speed: list[float] = Field(description="m/s")
    linear: list[float]
    quadratic: list[float]


class DragComparisonResponse(StrictModel):
    model: ModelInfo
    initial_speed: float
    launch_angle_deg: float
    launch_height: float
    drag_share: float
    gravity: float
    units: dict[str, str]
    assumptions: list[Assumption]
    flights: list[Flight] = Field(description="No air, linear drag, quadratic drag.")
    angles: list[float] = Field(description="°")
    force_curve: ForceCurve
    checks: list[ValidationCheck]
    metadata: RunMetadata
