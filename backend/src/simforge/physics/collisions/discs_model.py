"""One run of discs in a box (roadmap 4.2): budget, engine, samples, bookkeeping and checks.

Pure computation: no HTTP, no database. The API layer validates the request
(:class:`discs_schemas.DiscsRequest`) and adds run metadata and persistence.

Check bounds (plan D10) are **engineering** bounds, as in 4.1: a generous constant times the
unit roundoff ε = 2⁻⁵², the number of events and the scale of the quantity, not derived error
bounds. Each check reports the largest measured error over its bound and passes at or below 1.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.physics.collisions import engine_discs
from simforge.physics.collisions.discs_schemas import DiscsRequest
from simforge.physics.collisions.engine_discs import EPS, JAM_CAP, DiscEvent, Jam, Vec
from simforge.physics.collisions.model import _ratio_check

MODEL_INFO = ModelInfo(
    id="physics.collisions.discs",
    version="1.1.0",
    name="Discs in a box (event-driven)",
    description="Up to eight smooth discs in a rectangular box, with a coefficient of "
    "restitution between discs and one at the walls. The motion between collisions is exact "
    "(straight lines), and each collision time is the root of a quadratic, so no time step is "
    "used.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "radius": "m",
    "position": "m",
    "velocity": "m/s",
    "time": "s",
    "impulse": "N s",
    "momentum": "kg m/s",
    "angular_momentum": "kg m²/s",
    "energy": "J",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="rigid_smooth_discs",
        statement="Discs are rigid and smooth: a collision is instantaneous and pushes only "
        "along the line joining the centres, so the velocity components along the contact "
        "(tangential) do not change and the discs never spin.",
    ),
    Assumption(
        id="restitution",
        statement="Newton's experimental law along the line of centres: the normal closing speed "
        "after a collision is e times the one before. One e for every pair of discs "
        "(0.01 ≤ e ≤ 1) and one for the walls, which reverse only the velocity component "
        "normal to the wall.",
    ),
    Assumption(
        id="no_friction_no_gravity",
        statement="No friction, no gravity and no forces between collisions, so each disc moves "
        "in a straight line at constant velocity between collisions.",
    ),
    Assumption(
        id="pairwise_order",
        statement="Collisions at the same instant are resolved one at a time: pairs in order of "
        "their disc numbers, then walls by disc, x before y. A real three-body contact depends on "
        "this rule, so touching starts are refused.",
    ),
    Assumption(
        id="resting_contact",
        statement="Discs squeezed against a wall can collide without end at one instant, each "
        "round only shrinking their speeds. Once the last 10 closing speeds are all below a "
        "thousandth of the largest, one push at every touching contact replaces the rest: the "
        "smallest kinetic energy that pushes (never pulls) can reach, so nothing approaches "
        "afterwards. If a fast contact is kept waiting meanwhile, the fastest collides first. "
        "This is a modelling rule, not a law derived from the collisions it replaces, and it can "
        "be switched off.",
    ),
    Assumption(
        id="no_position_correction",
        statement="Rounding can leave two discs a hair inside contact. They are not pushed "
        "apart; only an approaching pair can collide, and the deepest overlap is measured and "
        "reported (check CD-C3).",
    ),
]

# BUILDER MAY SET: the work limit, from the worst valid request's measured time (plan D7).
# 20,000 events times (28 pairs + 16 wall candidates) for 8 discs = 880,000 units: every valid
# request fits. Measured 2026-12-04 on the cloud machine: 0.9-1.1 s in this function for the
# worst requests (8 fast discs, a corner jam at e = 0.01), 1.2 s through the API, under the
# plan's 2 s target, so no valid request needs refusing.
WORK_LIMIT_DISCS = 880_000
# END BUILDER MAY SET
EVENT_ROWS = 2000
FRAME_EVENTS = 2000
CHECK_FACTOR = 8.0  # engineering constant in the check bounds (plan D10)


def work_cost(request: DiscsRequest) -> int:
    """Plan D7: the event cap times the candidates per event, N(N − 1)/2 + 2N."""
    n = len(request.discs)
    return request.max_events * (n * (n - 1) // 2 + 2 * n)


@dataclass(frozen=True)
class DiscsComputation:
    events: list[DiscEvent]
    events_total: int
    wall_events: int
    jams: list[Jam]
    simultaneous_events: int
    stopped_reason: str
    t_end: float
    collapse_flag: bool
    samples_t: list[float]
    samples_x: list[list[float]]
    samples_y: list[list[float]]
    samples_vx: list[list[float]]
    samples_vy: list[list[float]]
    frames_skip_collisions: bool
    p0: list[float]
    p_end: list[float]
    v_end: list[list[float]]
    ke0: float
    ke_end: float
    angular_momentum0: float
    wall_impulse_total: list[float]
    dke_total: float
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _ke(m: list[float], v: tuple[Vec, ...] | list[Vec]) -> float:
    return math.fsum(0.5 * a * (b * b + c * c) for a, (b, c) in zip(m, v, strict=True))


def _p(m: list[float], v: tuple[Vec, ...] | list[Vec]) -> Vec:
    return (
        math.fsum(a * b for a, (b, _) in zip(m, v, strict=True)),
        math.fsum(a * c for a, (_, c) in zip(m, v, strict=True)),
    )


def _angular(
    m: list[float], r: list[Vec], v: tuple[Vec, ...] | list[Vec], centre: Vec
) -> tuple[float, float]:
    """Σ m (r − c) × v about the centre c, and its scale Σ m |r − c| |v| (for the bound)."""
    terms = []
    scale = []
    for a, (x, y), (vx, vy) in zip(m, r, v, strict=True):
        rx, ry = x - centre[0], y - centre[1]
        terms.append(a * (rx * vy - ry * vx))
        scale.append(a * math.hypot(rx, ry) * math.hypot(vx, vy))
    return math.fsum(terms), math.fsum(scale)


def run(request: DiscsRequest) -> DiscsComputation:
    start = time.perf_counter()
    try:
        WorkBudget(WORK_LIMIT_DISCS).charge(work_cost(request))  # refuses before any work
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"{len(request.discs)} discs and {request.max_events:,} events are too much for one "
            f"run: lower max_events or use fewer discs (work {err.total}, limit {err.limit})"
        ) from err
    d = request.discs
    m = [a.mass for a in d]
    rad = [a.radius for a in d]
    r0: list[Vec] = [(a.x0, a.y0) for a in d]
    v0: list[Vec] = [(a.vx0, a.vy0) for a in d]
    lx, ly = request.box_width, request.box_height
    res = engine_discs.simulate(
        m,
        rad,
        r0,
        v0,
        box=(lx, ly),
        e=request.restitution,
        e_wall=request.wall_restitution,
        duration=request.duration,
        max_events=request.max_events,
        jam_rule=request.jam_rule,
    )
    events = res.events
    n_ev = len(events)

    # Samples: the even grid plus every event time while there are few enough (plan D9).
    ns = request.n_samples
    t_end = res.t_end
    grid = [t_end * k / (ns - 1) for k in range(ns)]
    grid[-1] = t_end
    skip = n_ev > FRAME_EVENTS
    times = sorted(set(grid) | ({ev.t for ev in events} if not skip else set()))
    sx: list[list[float]] = [[] for _ in d]
    sy: list[list[float]] = [[] for _ in d]
    svx: list[list[float]] = [[] for _ in d]
    svy: list[list[float]] = [[] for _ in d]
    for t in times:
        for k, ((x, y), (vx, vy)) in enumerate(
            zip(res.positions(t), res.velocities(t), strict=True)
        ):
            sx[k].append(x)
            sy[k].append(y)
            svx[k].append(vx)
            svy[k].append(vy)

    # Bookkeeping (plan D9, D10).
    v_end: list[Vec] = list(events[-1].v_after) if events else v0
    p0, p_end = _p(m, v0), _p(m, v_end)
    ke0, ke_end = _ke(m, v0), _ke(m, v_end)
    walls = [ev for ev in events if ev.kind not in ("pair", "jam")]
    # A jam's impulse is the walls' share of its pushes, so it belongs in the walls' total.
    from_walls = [ev for ev in events if ev.kind != "pair"]
    wall_imp = (
        math.fsum(ev.impulse[0] for ev in from_walls),
        math.fsum(ev.impulse[1] for ev in from_walls),
    )
    dke_total = math.fsum(ev.dke for ev in events)
    p_scale = max(
        math.fsum(a * math.hypot(*q) for a, q in zip(m, vs, strict=True))
        for vs in [tuple(v0)] + [ev.v_after for ev in events]
    )
    ke_scale = max([ke0] + [_ke(m, ev.v_after) for ev in events])
    kb = CHECK_FACTOR * EPS * (n_ev + 1)
    c1 = _ratio_check(
        "CD-C1",
        "Momentum bookkeeping: P_end − P_0 = Σ wall impulses (each component)",
        [abs(p_end[c] - p0[c] - wall_imp[c]) for c in (0, 1)],
        [kb * p_scale] * 2,
        "Collisions between discs conserve momentum; only the walls change it.",
    )
    c2 = _ratio_check(
        "CD-C2",
        "Energy bookkeeping: KE_end − KE_0 = Σ ΔKE of the events",
        [abs(ke_end - ke0 - dke_total)],
        [kb * ke_scale],
        "Each event's ΔKE comes from its formula, not from a difference of kinetic energies: "
        "−½μ(1 − e²)u² for a pair, ½m(e_w² − 1)v_n² at a wall, −½ Σ |push|²/m in a jam.",
    )
    m_min = min(m)
    v_bound = math.sqrt(2.0 * ke0 / m_min)  # no speed can exceed it: KE never grows (plan D5)
    delta_g = CHECK_FACTOR * EPS * (max(lx, ly) + max(rad) + v_bound * t_end)
    c3 = _ratio_check(
        "CD-C3",
        "No overlap: after every event, no disc is deeper than δ_g in another disc or a wall",
        [res.max_overlap],
        [delta_g],
        "The deepest overlap after any event, over the rounding allowance "
        "δ_g = 8ε(L + R_max + V t), with V = √(2KE₀/m_min) a bound on every speed.",
    )
    centre = (0.5 * lx, 0.5 * ly)
    l0, _ = _angular(m, r0, v0, centre)
    err4: list[float] = []
    bnd4: list[float] = []
    prev_v: tuple[Vec, ...] = tuple(v0)
    prev_p = p0
    jam_at = {jam.event: jam for jam in res.jams}
    for k, ev in enumerate(events):
        if ev.kind in ("pair", "jam"):
            r = res.positions(ev.t)
            la, sa = _angular(m, r, prev_v, centre)
            lb, sb = _angular(m, r, ev.v_after, centre)
            # What the walls add: nothing in a pair's collision; in a jam, their pushes and torque.
            px, py = ev.impulse if ev.kind == "jam" else (0.0, 0.0)
            torque = math.fsum(
                -c.push
                * ((r[c.i][0] - centre[0]) * c.normal[1] - (r[c.i][1] - centre[1]) * c.normal[0])
                for c in (jam_at[k].contacts if ev.kind == "jam" else ())
                if c.j is None
            )
            err4 += [
                abs(ev.momentum[0] - prev_p[0] - px),
                abs(ev.momentum[1] - prev_p[1] - py),
                abs(lb - la - torque),
            ]
            bnd4 += [CHECK_FACTOR * EPS * p_scale] * 2 + [CHECK_FACTOR * EPS * max(sa, sb)]
        prev_v = ev.v_after
        prev_p = ev.momentum
    c4 = _ratio_check(
        "CD-C4",
        "Collisions between discs: momentum and angular momentum unchanged",
        err4 or [0.0],
        bnd4 or [1.0],
        "The momentum vector and the angular momentum Σ m r × v about the box's centre, just "
        "before and just after each collision between discs: the impulse acts along the line "
        "through both centres, so it exerts no torque. In a jam only the walls' pushes and their "
        "torque may change them.",
    )
    checks = [c1, c2, c3, c4]
    if request.jam_rule == "resting_contact":
        contacts = [(c, jam.floor) for jam in res.jams for c in jam.contacts]
        checks.append(
            _ratio_check(
                "CD-C5",
                "Jams: every contact pushes or lets go, and nothing approaches afterwards",
                # A contact that pushes must stay closed; one that does not may only open.
                [
                    math.inf if c.push < 0 else abs(c.separating) if c.push else -c.separating
                    for c, _ in contacts
                    if c.push or c.separating < 0
                ],
                [floor for c, floor in contacts if c.push or c.separating < 0],
                "The conditions that make a jam's velocities the least-energy ones, over the "
                "rounding allowance f = 8ε × contacts × the fastest disc before or after "
                "the jam. A run without a jam passes with nothing to check.",
            )
        )

    notes: list[str] = []
    if res.simultaneous_events:
        notes.append(
            f"{res.simultaneous_events} collisions happened at the same instant as another; they "
            "were resolved one at a time (pairs by disc number, then walls), which is a "
            "modelling rule."
        )
    if res.jams:
        when = ", ".join(f"{jam.t:.4g}" for jam in res.jams[:3])
        count = f"{len(res.jams)} jams" if len(res.jams) > 1 else "1 jam"
        notes.append(
            f"{count} settled by the resting-contact rule (a modelling rule), at t = {when}"
            f"{', …' if len(res.jams) > 3 else ''} s: discs squeezed against a wall stopped "
            "pressing into it."
        )
    if res.collapse_flag:
        notes.append(
            "Looks like inelastic collapse: the collisions crowd together faster and faster. "
            "This is a heuristic label, not a proof."
        )
    if skip:
        notes.append(
            f"{n_ev} collisions are more than the {FRAME_EVENTS} drawn frame by frame, so the "
            "animation and the paths show the even grid only, and frames may skip collisions."
        )
    if res.collapse_flag and res.stopped_reason == "event_cap":
        notes.append(
            "Discs pressed into each other against a wall or into a corner collide again and "
            "again at one instant, each round only shrinking their speeds; the true motion is "
            "the limit of infinitely many collisions. "
            + (
                "The resting-contact rule is off, so such a jam can use up the event cap before "
                "the duration."
                if request.jam_rule == "none"
                else "The resting-contact rule waits until almost no speed is left and a wall is "
                "touched; a heavy disc squeezing a much lighter one dies out too slowly."
            )
        )
    if res.stopped_reason == "event_cap":
        notes.append(
            f"The run stopped at the event cap ({request.max_events}) at t = {t_end:.6g} s."
        )
    if res.stopped_reason == "jam_cap":
        notes.append(
            f"The run stopped after {JAM_CAP} jams, the most in one run, at t = {t_end:.6g} s."
        )

    wall_events = len(walls)
    v_end_list = [list(q) for q in v_end]
    summary: dict[str, Any] = {
        "events_total": n_ev,
        "wall_events": wall_events,
        "jam_events": len(res.jams),
        "simultaneous_events": res.simultaneous_events,
        "stopped_reason": res.stopped_reason,
        "t_end": t_end,
        "v_end": v_end_list,
        "p_end": list(p_end),
        "ke_end": ke_end,
        "wall_impulse_total": list(wall_imp),
        "dke_total": dke_total,
        "collapse_flag": res.collapse_flag,
    }
    return DiscsComputation(
        events=events[:EVENT_ROWS],
        events_total=n_ev,
        wall_events=wall_events,
        jams=res.jams,
        simultaneous_events=res.simultaneous_events,
        stopped_reason=res.stopped_reason,
        t_end=t_end,
        collapse_flag=res.collapse_flag,
        samples_t=times,
        samples_x=sx,
        samples_y=sy,
        samples_vx=svx,
        samples_vy=svy,
        frames_skip_collisions=skip,
        p0=list(p0),
        p_end=list(p_end),
        v_end=v_end_list,
        ke0=ke0,
        ke_end=ke_end,
        angular_momentum0=l0,
        wall_impulse_total=list(wall_imp),
        dke_total=dke_total,
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
