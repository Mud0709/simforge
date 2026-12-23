"""One run of IB module P2: does a block on a slope slide, and how fast does it speed up?"""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.slope import core
from simforge.foundations.physics.slope.schemas import SlopeInputs, SlopeResult, SlopeSummary

MODEL_INFO = ModelInfo(
    id="physics.foundations.slope",
    version="1.0.0",
    name="Forces on a slope (IB Foundations)",
    description="A block on a rough slope, with or without a push: the forces on it, whether it "
    "stays at rest, and its acceleration if it does not.",
)
UNITS = {"force": "N", "acceleration": "m/s²", "angle": "°", "mass": "kg"}
ASSUMPTIONS = [
    Assumption(
        id="block",
        statement="The block is a single point: it can't tip over or roll, and there is no air "
        "resistance.",
    ),
    Assumption(
        id="dry_friction",
        statement="Friction depends only on the two surfaces and on how hard they are pressed "
        "together, not on the area or the speed.",
    ),
    Assumption(id="from_rest", statement="The block starts at rest and the push is steady."),
]
EQUATIONS = [
    Equation(id="along", text="F‖ = mg sin θ", meaning="The part of the weight down the slope."),
    Equation(
        id="normal",
        text="N = mg cos θ − F sin φ",
        meaning="The slope pushes back only as hard as it is pressed.",
    ),
    Equation(id="static", text="f ≤ μs·N", meaning="At rest: friction is as large as it needs."),
    Equation(id="dynamic", text="f = μd·N", meaning="Sliding: friction against the motion."),
    Equation(id="newton", text="ΣF = ma", meaning="Newton's second law, along the slope."),
]
METHOD_NOTE = (
    "Exact formulas, rounded only in the last digits. Real coefficients of friction vary by 10% "
    "or more from one try to the next."
)


def run(r: SlopeInputs) -> KitRun[SlopeResult, SlopeSummary]:
    start = clock()
    f = core.forces(r)
    result = SlopeResult(
        state=f.state,
        weight=f.weight,
        weight_down_slope=f.down_slope,
        weight_into_slope=f.into_slope,
        push_along_slope=f.push_along,
        normal_force=f.normal,
        friction=f.friction,
        friction_limit=f.limit,
        net_force=f.net,
        acceleration=f.net / r.mass,
        slipping_angle=math.degrees(math.atan(r.static_friction)),
        push_to_hold=core.push_to_hold(r),
        push_to_move_up=core.push_to_move_up(r),
    )
    # The same forces resolved the other way: horizontally and vertically.
    theta, lean = math.radians(r.slope_angle), math.radians(r.slope_angle + r.push_angle)
    up_x, up_y = math.cos(theta), math.sin(theta)
    a = result.acceleration
    across = f.friction * up_x - f.normal * up_y + r.push * math.cos(lean)
    upwards = f.friction * up_y + f.normal * up_x + r.push * math.sin(lean) - f.weight
    size = f.weight + r.push + f.normal + abs(f.friction)
    note = "The forces added {} instead of along the slope, against mass × acceleration."
    checks = [
        check("horizontal", "ΣF = ma, horizontally", across, r.mass * a * up_x, size,
              note.format("horizontally")),
        check("vertical", "ΣF = ma, vertically", upwards, r.mass * a * up_y, size,
              note.format("vertically")),
    ]  # fmt: skip
    summary = SlopeSummary(
        state=result.state,
        normal_force=result.normal_force,
        friction=result.friction,
        friction_limit=result.friction_limit,
        net_force=result.net_force,
        acceleration=result.acceleration,
        slipping_angle=result.slipping_angle,
        push_to_move_up=result.push_to_move_up,
    )
    return KitRun(result, summary, _lines(r, result), checks, clock() - start)


NAMES = {"slides_down": "Sliding down", "rests": "Not moving", "slides_up": "Sliding up"}


def _lines(r: SlopeInputs, s: SlopeResult) -> list[Line]:
    """Friction for every push from 0, one line per kind of motion, and this run's point."""
    turns = [p for p in (s.push_to_hold, s.push_to_move_up) if p]
    end = max(1.4 * max(turns, default=s.weight), 1.3 * r.push)
    tilt = core.sin_deg(r.push_angle)
    if tilt > 0:  # beyond this the block leaves the slope
        end = min(end, max(0.98 * s.weight_into_slope / tilt, r.push))
    edges = [p * (1 + d) for p in turns for d in (-1e-9, 1e-9)]
    grid = sorted({end * i / 60 for i in range(61)} | {p for p in edges if p < end})
    out: list[Line] = []
    for push in grid:
        f = core.forces(r, push)
        if not out or out[-1].id != f.state:
            out.append(Line(id=f.state, label=NAMES[f.state], x=[], y=[]))
        out[-1].x.append(push)
        out[-1].y.append(f.friction)
    return [*out, Line(id="now", label="This run", x=[r.push], y=[s.friction])]
