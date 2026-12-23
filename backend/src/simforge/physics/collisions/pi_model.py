"""Two blocks and a wall whose collisions count the digits of π (Galperin 2003).

A small block of mass m rests between a wall and a big block of mass M = 100^(d−1) m that slides
towards it. Every collision is elastic and nothing rubs. The run is the roadmap 4.1 engine: it
finds each collision in turn and is never told about π.

Why π: put √m·v_small and √M·v_big on two axes. The energy fixes the distance from the origin, so
every collision moves the point along one circle. A bounce off the wall flips it across one axis; a
bounce between the blocks flips it across the line of fixed momentum. The two flips together turn
it by 2θ, where tan θ = √(m/M), and the collisions stop once no bounce is left: after ⌈π/θ⌉ − 1
of them. For M = 100^(d−1) m, θ is so close to 1/10^(d−1) that this is the first d digits of π
(checked here for every d the page allows; for all d it is not proved).

SI units. Pure: no I/O.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.physics.collisions import engine
from simforge.physics.collisions.pi_schemas import PiCircle, PiFrames, PiRequest

MODEL_INFO = ModelInfo(
    id="physics.collisions.pi",
    version="1.0.0",
    name="Collisions that count π",
    description="A heavy block slides at a light one beside a wall. With no energy lost, the "
    "number of collisions spells the digits of π.",
)

UNITS: dict[str, str] = {
    "position": "m from the wall",
    "speed": "m/s, positive away from the wall",
    "time": "s",
    "count": "collisions, the blocks' and the wall's together",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="elastic",
        statement="No collision loses any energy, and the wall never moves. Real blocks lose some "
        "each time, so the real count would differ. It is often larger.",
    ),
    Assumption(id="no_friction", statement="The floor is perfectly smooth."),
    Assumption(
        id="instant",
        statement="Each collision takes no time, so they can follow each other as fast as they "
        "like. In the heaviest case thousands happen within a thousandth of a second.",
    ),
]

PI_DIGITS = "31415"  # published value of π, not computed from the run
SMALL_M = 1.0  # kg; only the ratio of the masses matters
SMALL_W, BIG_W = 0.3, 0.7  # m, for the picture; a width moves no collision's order
SMALL_X, BIG_X = 1.0, 2.0  # m, left edges at the start
FRAMES = 300  # of each kind
CIRCLE_POINTS = 400
MAX_EVENTS = 40_000  # 31,415 is the most the page can ask for
ENERGY_TOL = 1e-9


@dataclass(frozen=True)
class PiComputation:
    mass_ratio: float
    collisions: int
    wall_collisions: int
    formula: int
    pi_digits: str
    last_collision: float
    closest: float
    v_end: tuple[float, float]
    frames: PiFrames
    circle: PiCircle
    checks: list[ValidationCheck]
    summary: dict[str, Any]
    elapsed_ms: float


def predicted(mass_ratio: float) -> int:
    """⌈π/arctan √(m/M)⌉ − 1. Equal masses give π/θ = 4 exactly, which rounding must not push up."""
    turns = math.pi / math.atan(1.0 / math.sqrt(mass_ratio))
    return math.ceil(turns - 1e-9) - 1


def run(request: PiRequest) -> PiComputation:
    start = time.perf_counter()
    ratio = 100.0 ** (request.digits - 1)
    masses = (SMALL_M, ratio * SMALL_M)
    sim = engine.simulate(
        masses,
        (SMALL_W, BIG_W),
        (SMALL_X, BIG_X),
        (0.0, -request.speed),
        left_wall=0.0,
        right_wall=None,
        e=1.0,
        e_wall=1.0,
        duration=1e9,
        max_events=MAX_EVENTS,
    )
    events = sim.events
    n = len(events)
    walls = sum(ev.kind == "left_wall" for ev in events)
    last = events[-1].t
    t_end = 1.6 * last

    times = np.array([ev.t for ev in events])
    even = np.linspace(0.0, t_end, FRAMES + 1)
    picked = times[np.unique(np.linspace(0, n - 1, min(n, FRAMES)).round().astype(np.int64))]
    t = np.unique(np.concatenate([even, picked]))
    x = np.array([sim.positions(float(tk)) for tk in t])
    v = np.array([sim.velocities(float(tk)) for tk in t])
    count = np.searchsorted(times, t, side="right")

    after = np.array([(0.0, -request.speed), *(ev.v_after for ev in events)])
    scaled = after * np.sqrt(np.array(masses)) / (math.sqrt(masses[1]) * request.speed)
    radius = np.hypot(scaled[:, 0], scaled[:, 1])
    every = math.ceil((n + 1) / CIRCLE_POINTS)
    circle = scaled[::every]
    if n % every:  # the end of the run is always shown
        circle = np.vstack([circle, scaled[-1]])
    closest = min(sim.positions(ev.t)[1] for ev in events if ev.kind == "pair") - SMALL_W
    formula = predicted(ratio)
    digits = PI_DIGITS[: request.digits]
    v_end = (float(after[-1, 0]), float(after[-1, 1]))

    drift = float(np.max(np.abs(radius**2 - 1.0)))
    checks = [
        ValidationCheck(
            id="PI-COUNT",
            label="The simulation counts what the geometry predicts",
            value=float(abs(n - formula)),
            threshold=0.0,
            passed=n == formula,
            kind="exact_identity",
            note=f"Tested: {n} collisions counted one by one, against ⌈π/arctan √(m/M)⌉ − 1 = "
            f"{formula}, which is proved for elastic blocks (Galperin 2003).",
        ),
        ValidationCheck(
            id="PI-DIGITS",
            label="The count spells the first digits of π",
            value=float(abs(n - int(digits))),
            threshold=0.0,
            passed=n == int(digits),
            kind="exact_identity",
            note=f"Tested against the published digits {digits}. True for every mass this page "
            "offers; that it holds for every power of 100 is believed but not proved.",
        ),
        ValidationCheck(
            id="PI-ENERGY",
            label="No collision changes the energy",
            value=drift,
            threshold=ENERGY_TOL,
            passed=drift <= ENERGY_TOL,
            kind="numerical_diagnostic",
            note="Tested after every collision, as a share of the energy at the start. The "
            "allowance is for rounding over up to 31,415 collisions, an engineering choice.",
        ),
        ValidationCheck(
            id="PI-DONE",
            label="No collision is left",
            value=0.0 if sim.stopped_reason == "no_more_events" else 1.0,
            threshold=0.0,
            passed=sim.stopped_reason == "no_more_events",
            kind="numerical_diagnostic",
            note="The run ends because both blocks move away and the small one is not the faster, "
            "not because time ran out.",
        ),
    ]
    return PiComputation(
        mass_ratio=ratio,
        collisions=n,
        wall_collisions=walls,
        formula=formula,
        pi_digits=digits,
        last_collision=last,
        closest=closest,
        v_end=v_end,
        frames=PiFrames(
            t=t.tolist(),
            x_small=x[:, 0].tolist(),
            x_big=x[:, 1].tolist(),
            v_small=v[:, 0].tolist(),
            v_big=v[:, 1].tolist(),
            count=count.tolist(),
        ),
        circle=PiCircle(small=circle[:, 0].tolist(), big=circle[:, 1].tolist(), every=every),
        checks=checks,
        summary={
            "collisions": n,
            "wall_collisions": walls,
            "formula": formula,
            "last_collision": last,
            "v_small_end": v_end[0],
            "v_big_end": v_end[1],
        },
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
