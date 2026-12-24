"""Request and response of three stars sharing one figure-eight path.

Sizes are entered in solar masses and astronomical units (au), the scale of real star systems.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck


class FigureEightRequest(StrictModel):
    star_mass: float = Field(
        default=1.0, ge=0.1, le=100.0, description="Mass of each star, in solar masses."
    )
    size: float = Field(
        default=1.0,
        ge=0.1,
        le=100.0,
        description="Distance from the middle of the eight to the two outer stars at the start, "
        "in au.",
    )
    nudge: float = Field(
        default=0.0,
        ge=-20.0,
        le=20.0,
        description="How much further from the middle star 1 starts, as a percentage of the size. "
        "0 is the perfect figure eight.",
    )
    mass_ratio: float = Field(
        default=1.0,
        ge=0.5,
        le=2.0,
        description="Star 1's mass divided by each of the others'. 1 is the perfect figure eight.",
    )
    loops: int = Field(
        default=5,
        ge=1,
        le=20,
        description="How long to follow the stars, in times round the perfect figure eight.",
    )
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "perfect_figure_eight": {},
    "small_nudge": {"nudge": 1.0, "loops": 15},
    "big_nudge": {"nudge": 5.0, "loops": 20},
    "one_heavy_star": {"mass_ratio": 2.0},
    "four_times_the_size": {"size": 4.0},
}
PRESET_NOTES: dict[str, str] = {
    "perfect_figure_eight": "Three equal stars, started exactly right.",
    "small_nudge": "Star 1 starts 1% too far out. The stars stay together, but the eight turns.",
    "big_nudge": "Star 1 starts 5% too far out. Watch how long the eight lasts.",
    "one_heavy_star": "Star 1 is twice as heavy as the others. The eight falls apart at once.",
    "four_times_the_size": "Four times as big: each loop takes eight times as long.",
}

Ending = Literal["completed", "flew_apart", "too_close", "unpredictable"]


class FigureEightOut(StrictModel):
    period: float = Field(description="Time round the perfect figure eight, in years.")
    followed: float = Field(description="Time the stars were followed for, in years.")
    loops_followed: float = Field(description="The same time, in times round the perfect eight.")
    ending: Ending = Field(
        description="Why the run stopped: completed; flew_apart (a star passed 5 times the size "
        "from the middle); too_close (two stars came within 0.0001 of the size, or following them "
        "would take too long); unpredictable (two solutions of different accuracy no longer agree)."
    )
    loops_on_the_eight: int = Field(
        description="Whole times round, from the start, in which every star stayed within a "
        "quarter of the size of a figure eight, which may have turned."
    )
    kept_the_eight: bool = Field(description="That holds for every whole time round.")
    turned: float | None = Field(
        description="How far the figure eight had turned by the last of those, in degrees, "
        "anticlockwise positive; null if there was none."
    )
    closest: float = Field(
        description="The smallest distance between two stars, in au. 0.0001 of the size if "
        "the run ended because they came at least that near."
    )
    top_speed: float = Field(description="The fastest any star moved, in km/s.")


class FigureEightCurves(StrictModel):
    """Star 2 is the other outer star and star 3 starts in the middle. Positions are seen from the
    centre of mass."""

    t: list[float] = Field(description="years")
    x1: list[float] = Field(description="au")
    y1: list[float] = Field(description="au")
    x2: list[float] = Field(description="au")
    y2: list[float] = Field(description="au")
    x3: list[float] = Field(description="au")
    y3: list[float] = Field(description="au")
    closest: list[float] = Field(description="Distance between the two nearest stars, in au.")
    kinetic: list[float] = Field(description="Kinetic energy, as a share of |total energy|.")
    potential: list[float] = Field(description="Potential energy, as a share of |total energy|.")
    eight_x: list[float] = Field(description="The perfect figure eight, in au.")
    eight_y: list[float] = Field(description="The perfect figure eight, in au.")
    loop: list[int] = Field(description="Each whole time round, counted from 1.")
    turn: list[float] = Field(
        description="How far the best-fitting figure eight had turned in that loop, in degrees."
    )
    misfit: list[float] = Field(
        description="The furthest any star was from that turned eight, in % of the size."
    )


class FigureEightResponse(StrictModel):
    model: ModelInfo
    star_mass: float
    size: float
    nudge: float
    mass_ratio: float
    loops: int
    units: dict[str, str]
    assumptions: list[Assumption]
    motion: FigureEightOut
    curves: FigureEightCurves
    checks: list[ValidationCheck]
    metadata: RunMetadata
