"""One 1-D collision run (roadmap 4.1): budget, engine, samples, bookkeeping and checks.

Pure computation: no HTTP, no database. The API layer validates the request
(:class:`schemas.LineRequest`) and adds run metadata and persistence.

Check bounds (plan D9) are **engineering** bounds: generous constants times the unit roundoff
ε = 2⁻⁵², the number of events and the scale of the quantity, not derived error bounds. Each
check reports the largest measured error over its bound, and passes at or below 1.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.physics.collisions import engine
from simforge.physics.collisions.engine import EPS, Event
from simforge.physics.collisions.schemas import LineRequest

MODEL_INFO = ModelInfo(
    id="physics.collisions.line",
    version="1.0.0",
    name="Collisions on a line (event-driven)",
    description="Up to four blocks on a line, with optional walls and a coefficient of "
    "restitution. The motion between collisions is exact (straight lines), and each collision "
    "time is found from the gap and the closing speed, so no time step is used.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "width": "m",
    "position": "m",
    "velocity": "m/s",
    "time": "s",
    "impulse": "N s",
    "momentum": "kg m/s",
    "energy": "J",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="rigid_blocks",
        statement="Blocks are rigid and collisions are instantaneous: a collision changes the "
        "velocities at one instant, with no deformation time.",
    ),
    Assumption(
        id="restitution",
        statement="Newton's experimental law: the closing speed after a collision is e times the "
        "closing speed before it (e = 1 elastic, e = 0 the blocks move together). One e for every "
        "pair of blocks and one for the walls.",
    ),
    Assumption(
        id="no_friction_no_gravity",
        statement="No friction, no gravity and no forces between collisions, so each block moves "
        "at a constant velocity between collisions.",
    ),
    Assumption(
        id="pairwise_order",
        statement="Collisions at the same instant are resolved one pair at a time, from left to "
        "right. A real three-body contact (Newton's cradle with touching balls) depends on this "
        "rule, so touching starts are refused.",
    ),
    Assumption(
        id="sticking_cluster",
        statement="With e = 0, a colliding pair and every touching neighbour still closing on it "
        "take one common velocity: the limit of an endless cascade of sticking collisions. A stuck "
        "group driven into a wall comes to rest in one event when the cascade of wall bounces and "
        "re-sticking would shrink its velocity towards 0 (that is, when (1 + e_w) times the mass "
        "at the wall is at most the group's mass); otherwise it bounces off.",
    ),
]

WORK_LIMIT = 200_000
EVENT_ROWS = 2000
FRAME_EVENTS = 2000
CHECK_FACTOR = 8.0  # engineering constant in the check bounds (plan D9)


def work_cost(request: LineRequest) -> int:
    """Plan D6: the event cap times the number of blocks."""
    return request.max_events * len(request.blocks)


@dataclass(frozen=True)
class LineComputation:
    events: list[Event]
    events_total: int
    wall_events: int
    simultaneous_events: int
    stopped_reason: str
    t_end: float
    collapse_flag: bool
    samples_t: list[float]
    samples_x: list[list[float]]
    samples_v: list[list[float]]
    frames_skip_collisions: bool
    p0: float
    p_end: float
    ke0: float
    ke_end: float
    wall_impulse_total: float
    dke_total: float
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _ke(m: list[float], v: tuple[float, ...] | list[float]) -> float:
    return math.fsum(0.5 * a * b * b for a, b in zip(m, v, strict=True))


def _p(m: list[float], v: tuple[float, ...] | list[float]) -> float:
    return math.fsum(a * b for a, b in zip(m, v, strict=True))


def _ratio_check(
    check_id: str, label: str, errors: list[float], bounds: list[float], note: str
) -> ValidationCheck:
    ratio = max(
        (
            e / b if b > 0 else (0.0 if e == 0 else math.inf)
            for e, b in zip(errors, bounds, strict=True)
        ),
        default=0.0,
    )
    return ValidationCheck(
        id=check_id,
        label=label,
        value=ratio if math.isfinite(ratio) else 1e300,
        threshold=1.0,
        passed=ratio <= 1.0,
        kind="numerical_diagnostic",
        note=note
        + " Engineering bound (generous constant times ε), not a proved bound. Pass at or below 1.",
    )


def run(request: LineRequest) -> LineComputation:
    start = time.perf_counter()
    try:
        WorkBudget(WORK_LIMIT).charge(work_cost(request))  # refuses before any work (plan D6)
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"{len(request.blocks)} blocks and {request.max_events:,} events are too much for one "
            f"run: lower max_events or use fewer blocks (work {err.total}, limit {err.limit})"
        ) from err
    b = request.blocks
    m = [x.mass for x in b]
    w = [x.width for x in b]
    v0 = [x.v0 for x in b]
    res = engine.simulate(
        m,
        w,
        [x.x0 for x in b],
        v0,
        left_wall=request.left_wall,
        right_wall=request.right_wall,
        e=request.restitution,
        e_wall=request.wall_restitution,
        duration=request.duration,
        max_events=request.max_events,
    )
    events = res.events
    n_ev = len(events)

    # Samples: the even grid plus every event time while there are few enough (plan D5).
    n = request.n_samples
    t_end = res.t_end
    grid = [t_end * k / (n - 1) for k in range(n)]
    grid[-1] = t_end
    skip = n_ev > FRAME_EVENTS
    times = sorted(set(grid) | ({ev.t for ev in events} if not skip else set()))
    samples_x = [[] for _ in b]  # type: list[list[float]]
    samples_v = [[] for _ in b]  # type: list[list[float]]
    for t in times:
        for j, (xj, vj) in enumerate(zip(res.positions(t), res.velocities(t), strict=True)):
            samples_x[j].append(xj)
            samples_v[j].append(vj)

    # Bookkeeping (plan D8, D9).
    v_end = list(events[-1].v_after) if events else v0
    p0, p_end = _p(m, v0), _p(m, v_end)
    ke0, ke_end = _ke(m, v0), _ke(m, v_end)
    wall_imp = math.fsum(ev.impulse for ev in events if ev.kind != "pair")
    dke_total = math.fsum(ev.dke for ev in events)
    p_scale = max(
        [math.fsum(abs(a * c) for a, c in zip(m, v0, strict=True))]
        + [math.fsum(abs(a * c) for a, c in zip(m, ev.v_after, strict=True)) for ev in events]
    )
    ke_scale = max([ke0] + [_ke(m, ev.v_after) for ev in events])
    k = CHECK_FACTOR * EPS * (n_ev + 1)
    c1 = _ratio_check(
        "CL-C1",
        "Momentum bookkeeping: P_end − P_0 = Σ wall impulses",
        [abs(p_end - p0 - wall_imp)],
        [k * p_scale],
        "Collisions between blocks conserve momentum; only the walls change it.",
    )
    c2 = _ratio_check(
        "CL-C2",
        "Energy bookkeeping: KE_end − KE_0 = Σ ΔKE of the events",
        [abs(ke_end - ke0 - dke_total)],
        [k * ke_scale],
        "Each event's ΔKE comes from its formula, not from a difference of kinetic energies: "
        "−½μ(1 − e²)c² for a pair, ½m(e_w² − 1)v² at a wall, −½Σm(v − V)² when blocks stick.",
    )
    span = max(
        [abs(x.x0) for x in b]
        + [abs(a) for a in (request.left_wall, request.right_wall) if a is not None]
    )
    v_max = max([abs(a) for a in v0] + [abs(a) for ev in events for a in ev.v_after])
    delta_g = CHECK_FACTOR * EPS * (span + max(w) + v_max * t_end)
    c3 = _ratio_check(
        "CL-C3",
        "No overlap: after every event, every gap stays above −δ_g",
        [res.max_overlap],
        [delta_g],
        "The deepest overlap after any event, or the furthest contact snapping moved a block, "
        "over the rounding allowance δ_g = 8ε(|x| + w + |v|t).",
    )
    pair_err: list[float] = []
    prev_p = p0
    for ev in events:
        if ev.kind == "pair":
            pair_err.append(abs(ev.momentum - prev_p))
        prev_p = ev.momentum
    c4 = _ratio_check(
        "CL-C4",
        "Centre of mass: its velocity does not change at a collision between blocks",
        pair_err or [0.0],
        [CHECK_FACTOR * EPS * p_scale] * max(len(pair_err), 1),
        "The total momentum just before and just after each collision between blocks.",
    )

    notes: list[str] = []
    if res.simultaneous_events:
        notes.append(
            f"{res.simultaneous_events} collisions happened at the same instant as another; they "
            "were resolved one pair at a time from left to right, which is a modelling rule."
        )
    if res.collapse_flag:
        notes.append(
            "Looks like inelastic collapse: the collisions crowd together faster and faster. "
            "This is a heuristic label, not a proof."
        )
    if skip:
        notes.append(
            f"{n_ev} collisions are more than the {FRAME_EVENTS} drawn frame by frame, so the "
            "animation and the diagram show the even grid only, and frames may skip collisions."
        )
    if res.stopped_reason == "event_cap":
        notes.append(
            f"The run stopped at the event cap ({request.max_events}) at t = {t_end:.6g} s."
        )

    wall_events = sum(ev.kind != "pair" for ev in events)
    summary: dict[str, Any] = {
        "events_total": n_ev,
        "wall_events": wall_events,
        "simultaneous_events": res.simultaneous_events,
        "stopped_reason": res.stopped_reason,
        "t_end": t_end,
        "v_end": v_end,
        "p_end": p_end,
        "ke_end": ke_end,
        "wall_impulse_total": wall_imp,
        "dke_total": dke_total,
        "collapse_flag": res.collapse_flag,
    }
    return LineComputation(
        events=events[:EVENT_ROWS],
        events_total=n_ev,
        wall_events=wall_events,
        simultaneous_events=res.simultaneous_events,
        stopped_reason=res.stopped_reason,
        t_end=t_end,
        collapse_flag=res.collapse_flag,
        samples_t=times,
        samples_x=samples_x,
        samples_v=samples_v,
        frames_skip_collisions=skip,
        p0=p0,
        p_end=p_end,
        ke0=ke0,
        ke_end=ke_end,
        wall_impulse_total=wall_imp,
        dke_total=dke_total,
        checks=[c1, c2, c3, c4],
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
