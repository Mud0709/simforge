"""Request and response schemas of discs in a box (roadmap 4.2, plan D8-D9).

Units: SI (kg, m, s). Positions are disc **centres** (4.1 used left edges). Bounds are limits on
work and on floating-point range, not claims about realistic values: masses in [10⁻², 10⁶] kg
keep every mass ratio at most 10⁸, as in 4.1.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck

MAX_DISCS = 8
MAX_EVENTS = 20_000


class Disc(StrictModel):
    mass: float = Field(ge=1e-2, le=1e6, description="Mass m in kg.")
    radius: float = Field(ge=1e-3, le=1e3, description="Radius R in m.")
    x0: float = Field(ge=0.0, le=1e6, description="Centre x at t = 0, in m.")
    y0: float = Field(ge=0.0, le=1e6, description="Centre y at t = 0, in m.")
    vx0: float = Field(ge=-1e4, le=1e4, description="Velocity x-component at t = 0, in m/s.")
    vy0: float = Field(ge=-1e4, le=1e4, description="Velocity y-component at t = 0, in m/s.")


def _default_discs() -> list[Disc]:
    return [
        Disc(mass=1.0, radius=0.5, x0=1.0, y0=2.5, vx0=2.0, vy0=0.0),
        Disc(mass=1.0, radius=0.5, x0=4.0, y0=2.0, vx0=0.0, vy0=0.0),
    ]


class DiscsRequest(StrictModel):
    discs: list[Disc] = Field(
        default_factory=_default_discs,
        min_length=1,
        max_length=MAX_DISCS,
        description="1-8 discs, inside the box and not touching.",
    )
    box_width: float = Field(default=8.0, gt=0.0, le=1e6, description="L_x in m.")
    box_height: float = Field(default=5.0, gt=0.0, le=1e6, description="L_y in m.")
    restitution: float = Field(
        default=1.0,
        ge=0.01,
        le=1.0,
        description="e between discs: 1 elastic; at least 0.01 (e = 0 is the line view's).",
    )
    wall_restitution: float = Field(default=1.0, ge=0.0, le=1.0, description="e at the walls.")
    duration: float = Field(default=4.0, gt=0.0, le=1e6, description="Run length T in s.")
    max_events: int = Field(
        default=1000, ge=1, le=MAX_EVENTS, strict=True, description="The run stops at this many."
    )
    n_samples: int = Field(
        default=401, ge=2, le=2001, strict=True, description="Evenly spaced sample times."
    )
    jam_rule: Literal["none", "resting_contact"] = Field(
        default="resting_contact",
        description="What happens to discs squeezed against a wall: they come to rest against it, "
        "or (none) collide on until the event cap.",
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        d = self.discs
        for k, a in enumerate(d, start=1):
            if 2.0 * a.radius >= self.box_width or 2.0 * a.radius >= self.box_height:
                raise ValueError(
                    f"disc {k} (diameter {2.0 * a.radius!r} m) does not fit in the box: make the "
                    "box larger than every diameter, or the disc smaller"
                )
            if not (
                a.radius < a.x0 < self.box_width - a.radius
                and a.radius < a.y0 < self.box_height - a.radius
            ):
                raise ValueError(
                    f"disc {k} must start inside the box, not touching a wall: its centre must be "
                    f"more than its radius ({a.radius!r} m) from every wall"
                )
        for i in range(len(d)):
            for j in range(i + 1, len(d)):
                dx, dy = d[j].x0 - d[i].x0, d[j].y0 - d[i].y0
                sigma = d[i].radius + d[j].radius
                dist = math.hypot(dx, dy)
                # The engine's own test (|Δr|² - σ² ≤ 0 means touching), so a start the engine
                # would treat as in contact is refused here too (review fix).
                if dx * dx + dy * dy - sigma * sigma <= 0.0 or dist <= sigma:
                    raise ValueError(
                        f"discs {i + 1} and {j + 1} must start apart (centres {dist!r} m apart, "
                        f"radii sum {d[i].radius + d[j].radius!r} m): touching starts make the "
                        "order of a three-body contact matter, so they are refused"
                    )
        return self


def _disc(m: float, r: float, x: float, y: float, vx: float, vy: float) -> dict[str, float]:
    return {"mass": m, "radius": r, "x0": x, "y0": y, "vx0": vx, "vy0": vy}


_V30 = math.sqrt(3.0)  # 2 m/s at 30° to the wall's normal: (2 cos 30°, 2 sin 30°) = (√3, 1)

PRESETS: dict[str, dict[str, Any]] = {
    "ninety_degrees": {
        "discs": [_disc(1.0, 0.5, 1.0, 2.5, 2.0, 0.0), _disc(1.0, 0.5, 4.0, 2.0, 0.0, 0.0)],
        "box_width": 8.0,
        "box_height": 5.0,
        "duration": 2.5,
    },
    "head_on": {
        "discs": [_disc(1.0, 0.5, 1.0, 2.5, 2.0, 0.0), _disc(2.0, 0.5, 4.0, 2.5, -1.0, 0.0)],
        "box_width": 8.0,
        "box_height": 5.0,
        "restitution": 0.8,
        "duration": 6.0,
    },
    "wall_bounce": {
        "discs": [_disc(1.0, 0.5, 2.0, 2.0, _V30, 1.0)],
        "box_width": 6.0,
        "box_height": 6.0,
        "duration": 3.0,
    },
    "inelastic_pair": {
        "discs": [_disc(2.0, 0.5, 1.0, 2.5, 3.0, 0.0), _disc(1.0, 0.4, 5.0, 2.0, -1.0, 0.0)],
        "box_width": 8.0,
        "box_height": 5.0,
        "restitution": 0.5,
        "duration": 3.0,
    },
    "wall_jam": {
        "discs": [_disc(1.0, 0.5, 2.0, 2.5, -2.0, 0.0), _disc(1.0, 0.5, 4.0, 2.7, -3.0, 0.0)],
        "box_width": 8.0,
        "box_height": 5.0,
        "restitution": 0.01,
        "wall_restitution": 0.0,
        "duration": 4.0,
    },
    "break": {
        "discs": [
            _disc(1.0, 0.25, 1.0, 3.0, 8.0, 0.0),
            _disc(1.0, 0.25, 5.0, 3.0, 0.0, 0.0),
            _disc(1.0, 0.25, 5.44, 2.74, 0.0, 0.0),
            _disc(1.0, 0.25, 5.44, 3.26, 0.0, 0.0),
            _disc(1.0, 0.25, 5.88, 2.48, 0.0, 0.0),
            _disc(1.0, 0.25, 5.88, 3.0, 0.0, 0.0),
            _disc(1.0, 0.25, 5.88, 3.52, 0.0, 0.0),
        ],
        "box_width": 8.0,
        "box_height": 6.0,
        "restitution": 0.95,
        "wall_restitution": 0.9,
        "duration": 3.0,
    },
    "box_of_eight": {
        "discs": [
            _disc(1.0, 0.3, 1.5, 1.5, 1.0, 0.5),
            _disc(1.0, 0.3, 3.0, 1.5, -0.5, 1.0),
            _disc(1.0, 0.3, 4.5, 1.5, 0.7, -0.8),
            _disc(1.0, 0.3, 1.5, 3.0, -1.0, -0.3),
            _disc(1.0, 0.3, 3.0, 3.0, 0.2, 0.9),
            _disc(1.0, 0.3, 4.5, 3.0, -0.6, 0.4),
            _disc(1.0, 0.3, 1.5, 4.5, 0.8, -1.0),
            _disc(1.0, 0.3, 3.0, 4.5, -0.9, -0.6),
        ],
        "box_width": 6.0,
        "box_height": 6.0,
        "duration": 20.0,
        "max_events": 2000,
    },
}

PRESET_NOTES: dict[str, str] = {
    "ninety_degrees": "Equal masses, elastic, the target at rest, hit half a diameter off "
    "centre: the two discs leave at 30° and 60° to the incoming line, 90° apart.",
    "head_on": "Two discs on one horizontal line, e = 0.8: the same motion as two blocks in the "
    "line view.",
    "wall_bounce": "One disc at 30° to the wall's normal, elastic: it leaves at the same angle.",
    "inelastic_pair": "e = 0.5, off centre: only the velocity along the line of centres changes; "
    "momentum is kept and ½μ(1 − e²)u² of kinetic energy is lost.",
    "wall_jam": "Two soft discs driven into the left wall. The second presses the first against "
    "it, and they would collide without end; the resting-contact rule settles it.",
    "break": "A cue disc into a triangle of 6 discs. The triangle has small gaps, because "
    "touching starts are refused: with touching discs the outcome would depend on the order "
    "the contacts are resolved.",
    "box_of_eight": "Eight equal discs, elastic: a very small gas, too few for reliable "
    "statistics. For pressure and temperature, see the Gas page.",
}


class DiscEventRow(StrictModel):
    t: float
    kind: Literal["pair", "left", "right", "bottom", "top", "jam"]
    i: int = Field(
        description="The first disc of a pair, the disc at the wall, or the first disc of a jam "
        "(from 0)."
    )
    j: int | None = Field(description="The second disc of a pair; null at a wall or in a jam.")
    impulse: list[float] = Field(
        description="Impulse vector on disc i, [x, y] in N s; in a jam, the walls' total impulse."
    )
    dke: float = Field(description="Change in kinetic energy from the event's formula, in J (≤ 0).")
    v_after: list[list[float]] = Field(description="Velocities [vx, vy] after the event, in m/s.")
    momentum: list[float] = Field(description="Total momentum [px, py] after the event, in kg m/s.")
    simultaneous: bool


class JamContactRow(StrictModel):
    kind: Literal["pair", "left", "right", "bottom", "top"]
    i: int
    j: int | None
    push: float = Field(description="Impulse along the contact, in N s (≥ 0).")
    separating: float = Field(description="How fast the contact opens afterwards, in m/s.")


class JamRow(StrictModel):
    """One use of the resting-contact rule."""

    event: int = Field(description="Its place among all events (from 0).")
    t: float
    contacts: list[JamContactRow]


class DiscSamples(StrictModel):
    t: list[float]
    x: list[list[float]] = Field(description="Centre x, one list per disc (exact samples).")
    y: list[list[float]] = Field(description="Centre y, one list per disc (exact samples).")
    vx: list[list[float]] = Field(description="Velocity x, just after any event at that time.")
    vy: list[list[float]] = Field(description="Velocity y, just after any event at that time.")


class DiscsResponse(StrictModel):
    model: ModelInfo
    discs: list[Disc]
    box_width: float
    box_height: float
    restitution: float
    wall_restitution: float
    duration: float
    max_events: int
    n_samples: int
    jam_rule: Literal["none", "resting_contact"]
    units: dict[str, str]
    assumptions: list[Assumption]
    events: list[DiscEventRow] = Field(description="The first rows of the event table.")
    events_total: int
    wall_events: int
    jam_events: int = Field(description="How often the resting-contact rule was used.")
    jams: list[JamRow]
    simultaneous_events: int
    stopped_reason: Literal["duration", "event_cap", "no_more_events", "jam_cap"]
    t_end: float
    collapse_flag: bool
    frames_skip_collisions: bool
    samples: DiscSamples
    p0: list[float]
    p_end: list[float]
    v_end: list[list[float]] = Field(description="Velocities after the last event, in m/s.")
    ke0: float
    ke_end: float
    angular_momentum0: float = Field(description="Σ m r × v about the box's centre at t = 0.")
    wall_impulse_total: list[float]
    dke_total: float
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
