"""Three stars chasing each other round one figure-eight path.

Three bodies pulling on each other have no general formula, but a few special motions repeat
for ever. In this one, three equal masses follow the same figure eight, a third of a loop apart.
Moore found it by computer in 1993; Chenciner and Montgomery proved in 2000 that it exists
(Annals of Mathematics 152, 881-901). The proof gives no formula: the starting positions and
speeds below are numbers, found numerically.

The run works in scaled units (G = 1, each star's mass 1, size 1), in which every perfect figure
eight is the same motion. Newton's law then fixes the real time: one unit of time is
sqrt(size^3 / (G m)), so T^2 grows as size^3 / m, as in Kepler's third law. Pure: no I/O.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import numpy as np
from numpy.typing import NDArray
from scipy.integrate import DOP853

from simforge.core.cancellation import stop_if_cancelled
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.physics.orbits.schemas import AU, GM_SUN
from simforge.physics.three_body.schemas import (
    Ending,
    FigureEightCurves,
    FigureEightOut,
    FigureEightRequest,
)

FloatArray = NDArray[np.float64]

MODEL_INFO = ModelInfo(
    id="physics.three_body.figure_eight",
    version="1.0.0",
    name="Three stars on a figure eight",
    description="Three equal stars that chase each other round one figure-eight path under "
    "their own gravity, and what becomes of it when one star starts out of place or is heavier.",
)

UNITS: dict[str, str] = {
    "star_mass": "solar masses",
    "size": "au",
    "nudge": "% of the size",
    "mass_ratio": "dimensionless",
    "position": "au",
    "time": "years",
    "speed": "km/s",
    "misfit": "% of the size",
    "turn": "degrees",
    "energy": "share of the total energy's size",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="point_stars",
        statement="The stars are points that attract each other by Newton's law of gravitation "
        "and never collide or lose mass.",
    ),
    Assumption(
        id="alone_in_a_plane",
        statement="Nothing else pulls on them, and they stay in one plane. No real group of "
        "stars is known to move like this.",
    ),
    Assumption(
        id="not_relativistic",
        statement="Newton's laws, not relativity: fine while the stars move far slower than light.",
    ),
    Assumption(
        id="centre_of_mass",
        statement="Everything is seen from the centre of mass. When star 1 is moved or made "
        "heavier, the others keep the perfect start, and the whole group's drift is taken out.",
    ),
    Assumption(
        id="starting_numbers",
        statement="The figure eight is proved to exist, but its starting positions and speeds "
        "are numerical, good to about 12 figures.",
    ),
]

# The perfect start in scaled units: star 1 at (X, Y), 2 at (-X, -Y), 3 in the middle with velocity
# (VX, VY), and 1 and 2 each with minus half of it. The first eight figures are the published
# ones (Simo, in Chenciner and Montgomery 2000); the rest make the motion close on itself to
# 1e-11 (tests/physics/test_figure_eight.py checks both). hypot(X, Y) = 1 to 8 figures.
X, Y = 0.97000435669734, -0.24308753153583
VX, VY = -0.93240737144104, -0.86473146092102
PERIOD = 6.32591398292621

YEAR = 365.25 * 86400.0  # s
SAMPLES_PER_LOOP = 90  # a multiple of 3, so a third of a loop is a whole number of samples
FAR = 5.0  # sizes from the middle
CLOSE = 1e-4  # sizes: two stars this near each other end the run. Energy is then the small
# difference of two numbers 10^4 times larger, and point stars stop being a fair picture.
MISFIT_LIMIT = 0.25  # of the size: beyond it the stars are no longer said to follow an eight
AGREE = 1e-3  # of the size: how closely the two solutions must agree for the run to go on
# Relative and absolute tolerance of the solution shown, and of the rougher one that tests it.
FINE, ROUGH = 1e-13, 1e-11
MAX_EVALUATIONS = 150_000
ENERGY_TOL = 1e-6  # close passes cost digits; the perfect eight needs only 1e-11
MOMENTUM_TOL = 1e-11
RETURN_TOL = 1e-6


@dataclass(frozen=True)
class FigureEightComputation:
    motion: FigureEightOut
    curves: FigureEightCurves
    checks: list[ValidationCheck]
    summary: dict[str, Any]
    elapsed_ms: float


@dataclass(frozen=True)
class Track:
    """The state [x, y of stars 1, 2, 3, then their velocities] at the first len(t) sample times."""

    states: FloatArray  # (samples, 12)
    ending: Ending
    # At every step the solver took, which are closest together where the stars pass closest:
    steps: FloatArray  # (steps, 3): time, smallest separation, fastest star's speed


def accelerations(s: list[float], m: tuple[float, float, float]) -> tuple[float, ...]:
    """Newton's gravitation with G = 1, pair by pair, in the order x, y of stars 1, 2 and 3."""
    ax, ay, bx, by, cx, cy = s[:6]
    ma, mb, mc = m
    dx, dy = bx - ax, by - ay
    q = (dx * dx + dy * dy) ** -1.5
    abx, aby = dx * q, dy * q
    dx, dy = cx - ax, cy - ay
    q = (dx * dx + dy * dy) ** -1.5
    acx, acy = dx * q, dy * q
    dx, dy = cx - bx, cy - by
    q = (dx * dx + dy * dy) ** -1.5
    bcx, bcy = dx * q, dy * q
    return (
        mb * abx + mc * acx,
        mb * aby + mc * acy,
        mc * bcx - ma * abx,
        mc * bcy - ma * aby,
        -ma * acx - mb * bcx,
        -ma * acy - mb * bcy,
    )


def start_state(nudge: float, mass_ratio: float) -> FloatArray:
    """The perfect start with star 1 moved outwards by the share ``nudge`` of its distance,
    seen from the centre of mass of the three (A's mass is ``mass_ratio``, the others' 1)."""
    out = 1.0 + nudge
    r = np.array([[X * out, Y * out], [-X, -Y], [0.0, 0.0]])
    v = np.array([[-VX / 2, -VY / 2], [-VX / 2, -VY / 2], [VX, VY]])
    if nudge != 0 or mass_ratio != 1:
        m = np.array([mass_ratio, 1.0, 1.0])
        r -= m @ r / m.sum()
        v -= m @ v / m.sum()
    return np.concatenate([r.ravel(), v.ravel()])


def _closest_and_fastest(y: FloatArray) -> tuple[float, float]:
    ax, ay, bx, by, cx, cy, *v = y.tolist()
    closest = min(
        math.hypot(ax - bx, ay - by), math.hypot(ax - cx, ay - cy), math.hypot(bx - cx, by - cy)
    )
    return closest, max(math.hypot(v[i], v[i + 1]) for i in (0, 2, 4))


def follow(
    start: FloatArray, masses: tuple[float, float, float], times: FloatArray, tolerance: float
) -> Track:
    """Solve the motion step by step (DOP853) and read it at ``times``, stopping early if a star
    passes ``FAR``, two come within ``CLOSE`` or the budget of evaluations is used up."""

    def rhs(_t: float, y: FloatArray) -> FloatArray:
        s = y.tolist()
        return np.array([*s[6:], *accelerations(s, masses)])

    solver = DOP853(rhs, 0.0, start, float(times[-1]), rtol=tolerance, atol=tolerance)
    states = [start]
    steps = [(0.0, *_closest_and_fastest(start))]
    k = 1
    ending: Ending = "completed"
    while k < len(times):
        stop_if_cancelled()
        solver.step()
        if solver.status == "failed":  # the step shrank to nothing: two stars all but met
            ending = "too_close"
            break
        steps.append((solver.t, *_closest_and_fastest(solver.y)))
        if steps[-1][1] < CLOSE:  # before reading: samples of this step are not shown
            ending = "too_close"
            break
        if times[k] <= solver.t:
            read = solver.dense_output()
            while k < len(times) and times[k] <= solver.t:
                states.append(np.asarray(read(times[k])))
                k += 1
        if float(np.max(np.hypot(solver.y[0:6:2], solver.y[1:6:2]))) > FAR:
            ending = "flew_apart"
            break
        if solver.nfev > MAX_EVALUATIONS and k < len(times):
            ending = "too_close"
            break
    return Track(np.array(states), ending, np.array(steps))


@lru_cache(maxsize=1)
def perfect_path() -> FloatArray:
    """The figure eight itself, as (x, y) points a 90th of a loop apart: star 1's path once
    round. A straight line between neighbours is within 0.2% of the size of the curve."""
    t = np.linspace(0.0, PERIOD, SAMPLES_PER_LOOP + 1)
    return follow(start_state(0.0, 1.0), (1.0, 1.0, 1.0), t, FINE).states[:, :2]


def misfits(points: FloatArray, turns: FloatArray) -> FloatArray:
    """For each turn (rad), the furthest any of the points is from the figure eight turned by it.

    All the turns are done in one go: with a call for each, another run on the same server could
    take over between the calls, and a fit of 0.04 s took 4 s."""
    c, s = np.cos(turns)[:, None], np.sin(turns)[:, None]
    x, y = points[:, 0], points[:, 1]
    # The points turned back instead, (turns, points, 1), against each piece of the path.
    back_x, back_y = (c * x + s * y)[:, :, None], (c * y - s * x)[:, :, None]
    path = perfect_path()
    (ax, ay), (dx, dy) = path[:-1].T, np.diff(path, axis=0).T
    away_x, away_y = back_x - ax, back_y - ay
    along = np.clip((away_x * dx + away_y * dy) / (dx * dx + dy * dy), 0.0, 1.0)
    gap = (away_x - along * dx) ** 2 + (away_y - along * dy) ** 2
    return np.asarray(np.sqrt(gap.min(axis=2).max(axis=1)))


def loop_fits(states: FloatArray) -> list[tuple[float, float]]:
    """For each whole loop, the turn (rad) of the figure eight that fits all three stars best,
    and how far the furthest star is from it. The eight looks the same after half a turn, so
    each turn is taken as the one nearest to the loop before. Found by trying 61 turns across
    that half turn, then 61 around the best, twice: to 3e-5 rad."""
    fits: list[tuple[float, float]] = []
    turn = off = 0.0
    for first in range(0, len(states) - SAMPLES_PER_LOOP, SAMPLES_PER_LOOP):
        stop_if_cancelled()
        points = states[first : first + SAMPLES_PER_LOOP : 3, :6].reshape(-1, 2)
        for reach in (math.pi / 2, math.pi / 60, math.pi / 1800):
            turns = turn + np.linspace(-reach, reach, 61)
            offs = misfits(points, turns)
            best = int(np.argmin(offs))
            turn, off = float(turns[best]), float(offs[best])
        fits.append((turn, off))
    return fits


def energies(states: FloatArray, m: FloatArray) -> tuple[FloatArray, FloatArray, FloatArray]:
    """Kinetic and potential energy, and the smallest separation, at every sample (G = 1)."""
    r = states[:, :6].reshape(-1, 3, 2)
    v = states[:, 6:].reshape(-1, 3, 2)
    kinetic = 0.5 * np.sum(m[None, :] * np.sum(v * v, axis=2), axis=1)
    potential = np.zeros(len(states))
    closest = np.full(len(states), math.inf)
    for i, j in ((0, 1), (0, 2), (1, 2)):
        gap = np.hypot(*(r[:, i] - r[:, j]).T)
        potential -= m[i] * m[j] / gap
        closest = np.minimum(closest, gap)
    return kinetic, potential, closest


def _diagnostic(
    check_id: str, label: str, value: float, threshold: float, note: str
) -> ValidationCheck:
    return ValidationCheck(
        id=check_id,
        label=label,
        value=value,
        threshold=threshold,
        passed=value <= threshold,
        kind="numerical_diagnostic",
        note=note,
    )


def _checks(states: FloatArray, m: FloatArray, gap: float, perfect: bool) -> list[ValidationCheck]:
    kinetic, potential, _ = energies(states, m)
    e0 = kinetic[0] + potential[0]
    r = states[:, :6].reshape(-1, 3, 2)
    v = states[:, 6:].reshape(-1, 3, 2)
    momentum = np.hypot(*np.einsum("j,ijk->ki", m, v))
    spin = np.einsum("j,ij->i", m, r[:, :, 0] * v[:, :, 1] - r[:, :, 1] * v[:, :, 0])
    checks = [
        _diagnostic(
            "F8-ENERGY",
            "Kinetic plus potential energy stays the same",
            float(np.max(np.abs(kinetic + potential - e0)) / abs(e0)),
            ENERGY_TOL,
            "Proved for the true motion; tested here on the step-by-step solution, as a share of "
            "the total energy. The solver does not use energy. The allowance is an engineering "
            "choice.",
        ),
        _diagnostic(
            "F8-MOMENTUM",
            "Total momentum stays zero",
            float(np.max(momentum)),
            MOMENTUM_TOL,
            "Proved for the true motion, because the pulls come in equal and opposite pairs. "
            "Tested here in scaled units, where each star's own momentum is about 1.",
        ),
        _diagnostic(
            "F8-SPIN",
            "Total angular momentum stays the same",
            float(np.max(np.abs(spin - spin[0]))),
            ENERGY_TOL,
            "Proved for the true motion. Tested here in scaled units. The perfect eight has "
            "none at all: its two halves are gone round in opposite directions.",
        ),
        ValidationCheck(
            id="F8-AGREE",
            label="Two solutions of different accuracy agree",
            value=gap,
            threshold=AGREE,
            passed=gap <= AGREE,
            kind="numerical_diagnostic",
            note="Largest distance between the stars of this solution and of one with 100 times "
            "looser tolerances, as a share of the size. The run is cut short where they part, so "
            "nothing shown has failed this. It is evidence that the path can be trusted, not a "
            "proof.",
        ),
    ]
    if perfect:
        third = SAMPLES_PER_LOOP // 3
        home = states[::SAMPLES_PER_LOOP]
        # Star 2 is where star 1 was a third of a loop before, 3 where 2 was, and 1 where 3 was.
        chase = max(
            float(np.max(np.abs(r[third:, j] - r[:-third, i]))) for i, j in ((0, 1), (1, 2), (2, 0))
        )
        checks += [
            _diagnostic(
                "F8-RETURN",
                "Every star comes back to its start after each loop",
                float(np.max(np.abs(home - states[0]))),
                RETURN_TOL,
                "The motion is proved to repeat exactly; this tests the numerical start and the "
                "solver together, in scaled units.",
            ),
            _diagnostic(
                "F8-CHASE",
                "All three stars share one path, a third of a loop apart",
                chase,
                RETURN_TOL,
                "Proved for the true motion. Tested here by comparing each star with the one "
                "ahead of it a third of a loop later, as a share of the size.",
            ),
        ]
    return checks


def run(request: FigureEightRequest) -> FigureEightComputation:
    start = time.perf_counter()
    nudge, ratio = request.nudge / 100.0, request.mass_ratio
    masses = (ratio, 1.0, 1.0)
    m = np.array(masses)
    y0 = start_state(nudge, ratio)
    times = np.linspace(0.0, request.loops * PERIOD, request.loops * SAMPLES_PER_LOOP + 1)

    rough = follow(y0, masses, times, ROUGH)
    fine = follow(y0, masses, times[: len(rough.states)], FINE) if len(rough.states) > 1 else rough
    n = min(len(rough.states), len(fine.states))
    ending = fine.ending if fine.ending != "completed" else rough.ending
    gaps = np.max(np.abs(fine.states[:n, :6] - rough.states[:n, :6]), axis=1)
    apart = np.flatnonzero(gaps > AGREE)
    if len(apart) > 0:
        n, ending = int(apart[0]), "unpredictable"
    states = fine.states[:n]
    t = times[:n]

    fits = loop_fits(states)
    kept = next((i for i, fit in enumerate(fits) if fit[1] > MISFIT_LIMIT), len(fits))
    kinetic, potential, closest = energies(states, m)
    total = abs(kinetic[0] + potential[0])
    steps = fine.steps[fine.steps[:, 0] <= t[-1]]
    nearest = float(min(np.min(closest), np.min(steps[:, 1])))
    if ending == "too_close" and min(rough.steps[-1, 1], fine.steps[-1, 1]) < CLOSE:
        nearest = CLOSE  # they came at least this near, just after the last sample

    gm = GM_SUN * request.star_mass
    size = request.size * AU
    unit_time = math.sqrt(size / gm) * size / YEAR  # years
    unit_speed = math.sqrt(gm / size) / 1e3  # km/s
    a = request.size
    motion = FigureEightOut(
        period=PERIOD * unit_time,
        followed=float(t[-1]) * unit_time,
        loops_followed=float(t[-1]) / PERIOD,
        ending=ending,
        loops_on_the_eight=kept,
        kept_the_eight=kept == request.loops,
        turned=math.degrees(fits[kept - 1][0]) if kept else None,
        closest=nearest * a,
        top_speed=float(np.max(steps[:, 2])) * unit_speed,
    )
    x = (states[:, :6] * a).T.tolist()
    eight = perfect_path() * a
    return FigureEightComputation(
        motion=motion,
        curves=FigureEightCurves(
            t=(t * unit_time).tolist(),
            x1=x[0],
            y1=x[1],
            x2=x[2],
            y2=x[3],
            x3=x[4],
            y3=x[5],
            closest=(closest * a).tolist(),
            kinetic=(kinetic / total).tolist(),
            potential=(potential / total).tolist(),
            eight_x=eight[:, 0].tolist(),
            eight_y=eight[:, 1].tolist(),
            loop=list(range(1, len(fits) + 1)),
            turn=[math.degrees(turn) for turn, _ in fits],
            misfit=[100.0 * off for _, off in fits],
        ),
        checks=_checks(states, m, float(np.max(gaps[:n])), nudge == 0 and ratio == 1),
        summary=motion.model_dump(),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
