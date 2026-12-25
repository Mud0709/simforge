"""One run of IB module P21: an alpha particle flies past a nucleus that pushes it away."""
# ruff: noqa: RUF001, RUF002, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from scipy.optimize import brentq

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.gold_foil.schemas import (
    GoldFoilInputs,
    GoldFoilResult,
    GoldFoilSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.gold_foil",
    version="1.0.0",
    name="Gold foil (IB Foundations)",
    description="An alpha particle repelled by a nucleus: its path, how far it is turned, how "
    "close it gets, and the size of the nucleus.",
)
UNITS = {"distance": "fm", "energy": "MeV", "angle": "°", "speed": "10⁷ m/s"}
ASSUMPTIONS = [
    Assumption(
        id="coulomb",
        statement="Only electric repulsion acts, between two points. When the two nuclei touch, "
        "the strong nuclear force acts too and the path drawn here is wrong; the page says so.",
    ),
    Assumption(
        id="still",
        statement="The nucleus stays where it is. That is a good picture for gold, which is 49 "
        "times heavier than an alpha particle, and a poor one for light nuclei.",
    ),
    Assumption(
        id="alone",
        statement="The electrons are left out: they are too light to turn an alpha particle.",
    ),
    Assumption(
        id="newton",
        statement="Newton's mechanics. At 50 MeV the particle moves at 16% of the speed of light, "
        "so relativity would change its speed by about 1%.",
    ),
]
EQUATIONS = [
    Equation(
        id="energy",
        text="Ek = k × 2e × Ze ÷ d",
        meaning="HL: head-on, all kinetic energy becomes electric potential energy at the "
        "distance of closest approach d.",
    ),
    Equation(
        id="angle",
        text="tan(θ ÷ 2) = d ÷ (2b)",
        meaning="Rutherford's formula, beyond the course: b is how far beside the centre it aims.",
    ),
    Equation(
        id="radius",
        text="R = R₀A^(1/3), R₀ = 1.20 fm",
        meaning="HL: the volume of a nucleus grows with its nucleons, so all have one density.",
    ),
]
METHOD_NOTE = (
    "The angle and distances are exact formulas. The path is an exact hyperbola; only its timing "
    "is found by a search, to about 12 figures."
)
CHARGE = 1.602176634e-19  # C, exact
EPSILON = 8.8541878188e-12  # F/m, CODATA 2022
KE2 = CHARGE / (4 * math.pi * EPSILON) * 1e9  # e²/(4πε₀) in MeV fm
ALPHA_MASS = 6.6446573450e-27  # kg, CODATA 2022
NUCLEON = 1.66053906892e-27  # kg: the atomic mass unit, close to both nucleons
R0 = 1.20  # fm, as in the IB data booklet
STEPS = 160
#: Where the other particles of the picture aim, in head-on distances.
OTHERS = (-3.2, -1.9, -1.1, -0.55, -0.18, 0.18, 0.55, 1.1, 1.9, 3.2)


def _path(b: float, d: float, reach: float) -> tuple[list[float], list[float]]:
    """Places on the hyperbola at equal steps of time, coming from −x at height b."""
    a = d / 2
    side = abs(b) / a  # √(e² − 1)
    e = math.hypot(1.0, side)
    turn = math.atan2(side, 1.0)  # half the angle between the two straight ends
    end = reach / a

    def when(f: float) -> float:
        return e * math.sinh(f) + f

    top = math.asinh(end / e) + 1.0
    xs, ys = [], []
    for i in range(STEPS + 1):
        t = end * (2 * i / STEPS - 1)
        f = brentq(lambda v, t=t: when(v) - t, -top, top, xtol=1e-13)
        u, w = a * (e + math.cosh(f)), a * side * math.sinh(f)
        # Turned so that it comes in along x, and mirrored to the side it aims at.
        c, s = -math.cos(turn), -math.sin(turn)
        xs.append(u * c - w * s)
        ys.append(-(u * s + w * c) * (1.0 if b >= 0 else -1.0))
    return xs, ys


def _angle(b: float, d: float) -> float:
    return math.degrees(2 * math.atan2(d, 2 * b))


def run(r: GoldFoilInputs) -> KitRun[GoldFoilResult, GoldFoilSummary]:
    start = clock()
    b = r.offset
    d = 2 * r.protons * KE2 / r.energy
    closest = d / 2 + math.hypot(d / 2, b)
    joules = r.energy * 1e6 * CHARGE
    speed = math.sqrt(2 * joules / ALPHA_MASS)
    left = 1 - d / closest if b > 0 else 0.0
    radius = R0 * r.nucleons ** (1 / 3)
    touching = radius + R0 * 4 ** (1 / 3)
    result = GoldFoilResult(
        angle=_angle(b, d),
        closest=closest,
        head_on=d,
        speed=speed / 1e7,
        slowest=speed * math.sqrt(max(0.0, left)) / 1e7,
        nuclear_radius=radius,
        touching=touching,
        touches=closest <= touching,
        energy_to_touch=2 * r.protons * KE2 / touching,
        right_angle_offset=d / 2,
        density=r.nucleons * NUCLEON / (4 / 3 * math.pi * (radius * 1e-15) ** 3) / 1e17,
        neutrons=r.nucleons - r.protons,
    )
    reach = 7 * max(d, b)
    xs, ys = _path(b, d, reach)
    middle = STEPS // 2
    checks = [
        check(
            "closest",
            "The path comes as close as the energy allows",
            math.hypot(xs[middle], ys[middle]),
            closest,
            closest,
            "The middle of the drawn path against energy and angular momentum.",
            allowance=1e-11,
        ),
        check(
            "angular_momentum",
            "Angular momentum stays the same",
            closest * result.slowest,
            b * result.speed,
            closest * result.speed,
            "Distance times speed, far away and at the closest point.",
            allowance=1e-7,  # a square root of a difference that is lost to rounding near b = 0
        ),
    ]
    most = max(4 * d, 1.3 * b)
    offsets = [most * i / 120 for i in range(121)]
    lines = [Line(id="path", label="This particle", x=xs, y=ys)]
    for k, share in enumerate(OTHERS):
        ox, oy = _path(share * d, d, reach)
        lines.append(Line(id=f"other_{k}", label=f"Particle {k + 1}", x=ox, y=oy))
    lines += [
        Line(id="angles", label="Angle", x=offsets, y=[_angle(o, d) for o in offsets]),
        Line(id="here", label="This run", x=[b], y=[result.angle]),
        Line(
            id="radii",
            label="Radius of a nucleus",
            x=[float(n) for n in range(1, 301)],
            y=[R0 * n ** (1 / 3) for n in range(1, 301)],
        ),
        Line(id="nucleus", label="This nucleus", x=[float(r.nucleons)], y=[radius]),
    ]
    notes = []
    if result.touches:
        notes.append(
            "The two nuclei touch, so the strong nuclear force acts as well. Experiments at such "
            "energies no longer follow Rutherford's formula; that is how the nucleus was measured."
        )
    if r.nucleons < 40:
        notes.append(
            "A nucleus as light as this would be knocked away itself. The model holds it still, so "
            "a real alpha particle would turn by a different angle."
        )
    summary = GoldFoilSummary(angle=result.angle, closest=closest, touches=result.touches)
    return KitRun(result, summary, lines, checks, clock() - start, notes)
