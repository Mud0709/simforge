"""One run of IB module P17: a charged particle flies between two charged plates.

The path is a closed form, also with a magnetic field across it. When it ends is found by looking
along the path for the first place where it leaves the space between the plates.
"""

# ruff: noqa: RUF002, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from scipy.optimize import brentq

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.deflection.schemas import (
    E_CHARGE,
    MOST_LOOPS,
    PARTICLES,
    DeflectionInputs,
    DeflectionResult,
    DeflectionSummary,
    loops,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.deflection",
    version="1.0.0",
    name="A charge between two plates (IB Foundations)",
    description="An electron, proton or alpha particle flies between charged plates: how far it is "
    "bent, whether it gets through, and the magnetic field that keeps it straight.",
)
UNITS = {"speed": "10⁶ m/s", "voltage": "V", "length": "cm", "magnetic field": "mT", "time": "s"}
ASSUMPTIONS = [
    Assumption(
        id="uniform",
        statement="The fields are the same everywhere between the plates and zero outside. Real "
        "fields bulge out at the edges.",
    ),
    Assumption(
        id="middle", statement="The particle enters halfway between the plates, parallel to them."
    ),
    Assumption(
        id="no_gravity",
        statement="Its weight is left out: here it is less than a billionth of a "
        "typical electric force.",
    ),
    Assumption(
        id="slow",
        statement="Speeds stay well below that of light, so relativity is left out. At 30 million "
        "m/s that is wrong by about half a percent.",
    ),
]
EQUATIONS = [
    Equation(id="field", text="E = V ÷ d", meaning="The field between plates a distance d apart."),
    Equation(
        id="force",
        text="a = qE ÷ m",
        meaning="The same push all the way, so the path is a parabola, as for a thrown ball.",
    ),
    Equation(
        id="straight",
        text="qvB = qE, so v = E ÷ B",
        meaning="When the magnetic force balances the electric one, the particle goes straight.",
    ),
]
METHOD_NOTE = (
    "Exact formulas for the path. The moment it hits or leaves is found on them by a search, right "
    "to about 12 figures."
)
POINTS = 240


def _parts(turned: float) -> tuple[float, float]:
    """(1 − cos θ)/θ² and (θ − sin θ)/θ², also where θ is so small that both are 0 over 0."""
    if abs(turned) < 1e-2:
        s = turned * turned
        return 0.5 - s / 24 + s * s / 720, turned * (1 / 6 - s / 120 + s * s / 5040)
    return (
        2 * math.sin(turned / 2) ** 2 / turned**2,
        (turned - math.sin(turned)) / turned**2,
    )


def run(r: DeflectionInputs) -> KitRun[DeflectionResult, DeflectionSummary]:
    start = clock()
    units, mass = PARTICLES[r.particle]
    q = units * E_CHARGE
    v, d, end = r.speed * 1e6, r.gap / 100, r.length / 100
    field = -r.voltage / d  # up is positive: a positive top plate makes a field that points down
    b = -r.magnetic / 1000  # out of the page is positive
    push, spin = q * field / mass, q * b / mass
    first = push - spin * v  # the acceleration as it enters

    # From vx' = ω vy and vy' = a − ω vx.
    def place(t: float) -> tuple[float, float]:
        up, along = _parts(spin * t)
        return v * t + first * t * t * along, first * t * t * up

    def velocity(t: float) -> tuple[float, float]:
        half = spin * t / 2
        sinc = math.sin(half) / half if half else 1.0
        up = first * t * sinc * math.cos(half)
        return v + first * t * sinc * math.sin(half), up

    # How far past an edge it is: 0 as it hits a plate, comes back, or reaches the far end.
    def beyond(t: float) -> float:
        x, y = place(t)
        return max(x - end, -x, abs(y) - d / 2)

    # Steps short enough that neither a turn nor the parabola can jump over an edge.
    step = min(end / v, math.sqrt(d / abs(first)) if first else math.inf) / 60
    if spin:
        step = min(step, 2 * math.pi / abs(spin) / 60)
    late = step
    if spin:
        drift = push / spin
        turns, width = loops(v, drift, spin, d, end)
        if turns > MOST_LOOPS:
            # A straight line but for loops too small to see: look only near the far end.
            late = max(step, (end - width / 2) / drift - step)
    while beyond(late) < 0:
        late += step
    leaves = brentq(beyond, late - step, late, xtol=1e-13 * late, rtol=1e-14)
    x, y = place(leaves)
    vx, vy = velocity(leaves)
    ends = {"through": abs(x - end) / end, "back": abs(x) / end, "side": abs(abs(y) - d / 2) / d}
    how = min(ends, key=lambda k: ends[k])
    outcome = ("top" if y > 0 else "bottom") if how == "side" else how
    speed_out = math.hypot(vx, vy)
    result = DeflectionResult(
        field=abs(field),
        electric_force=q * field,
        magnetic_force=-q * v * b,
        acceleration=first,
        outcome=outcome,
        time=leaves,
        deflection=100 * y,
        distance=100 * x,
        angle=math.degrees(math.atan2(vy, vx)) if outcome == "through" else None,
        speed_out=speed_out / 1e6,
        straight_field=1000 * r.voltage / d / v,
        gun_voltage=mass * v * v / (2 * abs(q)),
    )

    gained = mass * (speed_out**2 - v * v) / 2
    checks = [
        check(
            "energy",
            "The kinetic energy gained is the work of the electric field alone",
            gained,
            q * field * y,
            mass * max(speed_out, v) ** 2 / 2 + abs(q * field * d),
            "The magnetic force does no work, because it pushes at right angles to the motion.",
            allowance=1e-10,
        ),
    ]
    if not spin:
        checks.append(
            check(
                "parabola",
                "The school formula y = qEx² ÷ (2mv²) gives the same place",
                push * x * x / (2 * v * v),
                y,
                d,
                "The path without the time.",
                allowance=1e-10,
            )
        )
    times = [leaves * i / POINTS for i in range(POINTS + 1)]
    path = [place(t) for t in times]
    speeds = [velocity(t) for t in times]
    xs, ys = [100 * p[0] for p in path], [100 * p[1] for p in path]
    forward = [s[0] / 1e6 for s in speeds]
    clock_ns = [1e9 * t for t in times]
    lines = [
        Line(id="path", label="Path", x=xs, y=ys),
        Line(id="end", label="Where it ends", x=[xs[-1]], y=[ys[-1]]),
        Line(id="top", label="Top plate", x=[0.0, r.length], y=[r.gap / 2] * 2),
        Line(id="bottom", label="Bottom plate", x=[0.0, r.length], y=[-r.gap / 2] * 2),
        Line(id="along", label="Speed along the plates", x=clock_ns, y=forward),
        Line(id="up", label="Speed upwards", x=clock_ns, y=[s[1] / 1e6 for s in speeds]),
    ]
    notes = []
    if result.speed_out > 30.5:
        notes.append(
            f"It reaches {result.speed_out:.3g} million m/s, a tenth of the speed of light or "
            "more. Relativity would change this path by a percent or so."
        )
    summary = DeflectionSummary(
        outcome=outcome,
        deflection=result.deflection,
        time=leaves,
        speed_out=result.speed_out,
        straight_field=result.straight_field,
    )
    return KitRun(result, summary, lines, checks, clock() - start, notes)
