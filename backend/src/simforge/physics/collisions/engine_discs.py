"""Event-driven motion of smooth discs in a box (roadmap 4.2, plan D1-D7).

Discs move in straight lines between collisions, so the motion is exact once each collision
time is known. Every pair of discs can touch, and every disc can reach a wall in x and in y:
with at most 8 discs that is at most 44 candidates, all recomputed after every event, so no
event queue is kept and none can go stale (plan D1). Positions are re-anchored at each event
time from straight-line motion; unlike 4.1 a pair is **not** moved into contact after a
collision (plan D5): only an approaching pair can collide, and the overlap rounding leaves is
measured.

A disc squeezed against a wall by its neighbours would collide without end at one instant. With
``jam_rule="resting_contact"`` the engine replaces the rest of such a cascade by one push on
every touching contact (:mod:`resting_contact`), recorded as an event of kind ``"jam"``.

Units: SI (kg, m, s). Pure: no I/O. Only +, −, ×, /, √ and ``math.fsum`` are used, all
correctly rounded in IEEE 754, so a run is bitwise reproducible (plan D9).
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import bisect
import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Literal

from simforge.core.cancellation import stop_if_cancelled
from simforge.physics.collisions.resting_contact import Contact, bring_to_rest

EPS = 2.0**-52
COLLAPSE_SAME_INSTANT = 10  # as 4.1 (plan D7): consecutive events within τ of one instant
COLLAPSE_SHRINKING = 10  # consecutive non-zero intervals and closing speeds each shrinking ...
COLLAPSE_RATIO = 0.9  # ... by a factor below this

JAM_WINDOW = 10  # a cascade has died out when this many closing speeds in a row are all below ...
JAM_LEFT = 1e-3  # ... this fraction of its largest
JAM_GAP = 64.0  # touching: a gap of up to this many roundings of the coordinates
JAM_CAP = 100  # jams per run; the next one stops it (jam plan J4b)
JAM_FLOOR = 8.0  # engineering constant, as the check bounds' (jam plan J7)

Kind = Literal["pair", "left", "right", "bottom", "top", "jam"]
Stop = Literal["duration", "event_cap", "no_more_events", "jam_cap"]
JamRule = Literal["none", "resting_contact"]
WALLS: dict[Kind, tuple[float, float]] = {  # directions into each wall
    "left": (-1.0, 0.0),
    "right": (1.0, 0.0),
    "bottom": (0.0, -1.0),
    "top": (0.0, 1.0),
}
Vec = tuple[float, float]


@dataclass(frozen=True)
class DiscEvent:
    t: float
    kind: Kind
    i: int
    j: int | None  # the second disc of a pair, None at a wall
    impulse: Vec  # the impulse vector on disc i
    dke: float  # change in kinetic energy from the event's formula (<= 0)
    v_after: tuple[Vec, ...]
    momentum: Vec  # total momentum after the event
    simultaneous: bool  # within τ of the previous event


@dataclass(frozen=True)
class JamContact:
    kind: Kind  # "pair" or the wall
    i: int
    j: int | None
    normal: Vec  # from disc i to disc j, or into the wall
    push: float  # λ ≥ 0, N s
    separating: float  # speed at which the contact opens afterwards, m/s


@dataclass(frozen=True)
class Jam:
    """One use of the resting-contact rule: the detail behind an event of kind "jam"."""

    event: int  # its place in the event table
    t: float
    contacts: tuple[JamContact, ...]
    floor: float  # an approach slower than this counts as none, m/s


@dataclass(frozen=True)
class _Snapshot:
    t: float
    r: tuple[Vec, ...]  # centres at time t
    v: tuple[Vec, ...]  # velocities just after any event at t


@dataclass(frozen=True)
class DiscResult:
    events: list[DiscEvent]
    stopped_reason: Stop
    t_end: float
    simultaneous_events: int
    collapse_flag: bool
    max_overlap: float  # deepest pair or wall overlap after any event, measured (plan D5)
    jams: list[Jam]
    _history: list[_Snapshot] = field(repr=False)
    _times: list[float] = field(repr=False)

    def _snapshot(self, t: float) -> _Snapshot:
        k = bisect.bisect_right(self._times, t) - 1
        return self._history[max(k, 0)]

    def positions(self, t: float) -> list[Vec]:
        """Exact centres at time t (straight-line motion from the last event)."""
        s = self._snapshot(t)
        dt = t - s.t
        return [(x + vx * dt, y + vy * dt) for (x, y), (vx, vy) in zip(s.r, s.v, strict=True)]

    def velocities(self, t: float) -> list[Vec]:
        """Velocities at t, taken just after any event at t."""
        return list(self._snapshot(t).v)


def _pair(
    dr: Vec, dv: Vec, sigma: float, speed_i: float, speed_j: float
) -> tuple[float, float] | None:
    """(time to contact, the contact's normal closing speed) for an approaching pair (plan D2)."""
    dx, dy = dr
    dvx, dvy = dv
    b = dx * dvx + dy * dvy
    dist = math.sqrt(dx * dx + dy * dy)
    b_min = 4.0 * EPS * dist * (speed_i + speed_j)  # rounding in Δv comes from the discs' speeds
    if not b < -b_min:
        return None
    c = dx * dx + dy * dy - sigma * sigma
    cross = dx * dvy - dy * dvx
    d = (dvx * dvx + dvy * dvy) * sigma * sigma - cross * cross  # = b² − ac, without cancellation
    floor = b_min / dist
    if c <= 0.0:
        # A hair inside contact (rounding) and approaching: collide now (plan D2).
        closing = max(math.sqrt(max(d, 0.0)) / sigma, -b / dist, floor)
        # A closing speed that underflows to 0 is no approach at all (security review: it
        # divided by zero in the simultaneity window).
        return (0.0, closing) if closing > 0.0 else None
    if d < 0.0:
        return None
    root = math.sqrt(d)
    closing = max(root / sigma, floor)
    if not closing > 0.0:
        return None
    return c / (-b + root), closing  # the stable form of the earlier root


def contact_time(dr: Vec, dv: Vec, sigma: float, speed_i: float, speed_j: float) -> float | None:
    """Time from now until the centres are σ apart, or None if they never close to it.

    ``dr`` = r_j − r_i, ``dv`` = v_j − v_i, ``speed_i`` = |v_i|, ``speed_j`` = |v_j|.
    """
    out = _pair(dr, dv, sigma, speed_i, speed_j)
    return None if out is None else out[0]


def _ke(m: Sequence[float], v: Sequence[Vec]) -> float:
    return math.fsum(0.5 * mi * (vx * vx + vy * vy) for mi, (vx, vy) in zip(m, v, strict=True))


def _p(m: Sequence[float], v: Sequence[Vec]) -> Vec:
    return (
        math.fsum(mi * vx for mi, (vx, _) in zip(m, v, strict=True)),
        math.fsum(mi * vy for mi, (_, vy) in zip(m, v, strict=True)),
    )


def _touching(
    r: Sequence[Vec], rad: Sequence[float], box: Vec, start: int, gap: Sequence[float]
) -> list[tuple[Kind, Contact]]:
    """Every contact of the group of touching discs that ``start`` belongs to, pairs first."""
    n = len(r)
    contacts: list[tuple[Kind, Contact]] = []
    touching: dict[int, set[int]] = {k: set() for k in range(n)}
    for i in range(n):
        for j in range(i + 1, n):
            dx, dy = r[j][0] - r[i][0], r[j][1] - r[i][1]
            dist = math.sqrt(dx * dx + dy * dy)
            if dist - (rad[i] + rad[j]) <= gap[i] + gap[j]:
                contacts.append(("pair", Contact(i, j, (dx / dist, dy / dist))))
                touching[i].add(j)
                touching[j].add(i)
    group = {start}
    todo = [start]
    while todo:
        new = touching[todo.pop()] - group
        group |= new
        todo += sorted(new)
    for i in range(n):
        for kind, space in (
            ("left", r[i][0] - rad[i]),
            ("right", box[0] - rad[i] - r[i][0]),
            ("bottom", r[i][1] - rad[i]),
            ("top", box[1] - rad[i] - r[i][1]),
        ):
            if space <= gap[i]:
                contacts.append((kind, Contact(i, None, WALLS[kind])))  # type: ignore[index, arg-type]
    return [(kind, c) for kind, c in contacts if c.i in group]


def _opening(c: Contact, v: Sequence[Vec]) -> float:
    """How fast a contact opens (negative: it closes)."""
    ox, oy = (0.0, 0.0) if c.j is None else v[c.j]
    return (ox - v[c.i][0]) * c.normal[0] + (oy - v[c.i][1]) * c.normal[1]


def _dying_out(closing: Sequence[float]) -> bool:
    """Only a thousandth of the cascade's largest closing speed is left. No finite check can tell a
    jam from a cascade that would have ended by itself; this keeps the effect of a mistake small."""
    return max(closing[-JAM_WINDOW:]) < JAM_LEFT * max(closing)


def simulate(
    masses: Sequence[float],
    radii: Sequence[float],
    positions: Sequence[Vec],
    velocities: Sequence[Vec],
    *,
    box: Vec,
    e: float,
    e_wall: float,
    duration: float,
    max_events: int,
    jam_rule: JamRule = "none",
) -> DiscResult:
    n = len(masses)
    m = list(masses)
    rad = list(radii)
    lx, ly = box
    x = [p[0] for p in positions]
    y = [p[1] for p in positions]
    vx = [q[0] for q in velocities]
    vy = [q[1] for q in velocities]
    t = 0.0
    events: list[DiscEvent] = []
    history = [_Snapshot(0.0, tuple(zip(x, y, strict=True)), tuple(zip(vx, vy, strict=True)))]
    scale = max(lx, ly) + max(rad)
    simultaneous = 0
    same_instant = 0
    shrinking = 0
    last_interval: float | None = None
    last_closing: float | None = None
    dissipative = e < 1.0 or e_wall < 1.0  # an elastic system cannot collapse
    max_overlap = 0.0
    stop: Stop = "duration"
    pairs = [(i, j) for i in range(n) for j in range(i + 1, n)]
    jams: list[Jam] = []
    # Of the cascade at this instant: its closing speeds and the fastest disc when it began.
    cascade: list[float] = []
    before: list[float] = []  # every disc's speed when it began
    hit_wall = False
    fastest_first = False  # which of the contacts at one instant goes next
    # The discs of each collision that set the collapse label, until a jam settles them.
    crowded: set[tuple[int, int]] = set()

    while True:
        stop_if_cancelled()
        # |vx| + |vy| (within √2 of |v|) for the rounding floors: squaring a speed below about
        # 1e-154 m/s underflows to 0, which removed the floors and let a jam repeat at t + 0
        # until the event cap (review fix).
        speed = [abs(vx[i]) + abs(vy[i]) for i in range(n)]
        # (time, order key, kind, i, j, normal closing speed)
        cands: list[tuple[float, tuple[int, int, int], Kind, int, int | None, float]] = []
        for pi, pj in pairs:
            hit = _pair(
                (x[pj] - x[pi], y[pj] - y[pi]),
                (vx[pj] - vx[pi], vy[pj] - vy[pi]),
                rad[pi] + rad[pj],
                speed[pi],
                speed[pj],
            )
            if hit is not None:
                cands.append((t + hit[0], (0, pi, pj), "pair", pi, pj, hit[1]))
        for i in range(n):
            floor = 4.0 * EPS * speed[i]  # as 4.1's wall floor (plan D2)
            if -vx[i] > floor:
                cands.append(
                    (t + max(x[i] - rad[i], 0.0) / -vx[i], (1, i, 0), "left", i, None, -vx[i])
                )
            elif vx[i] > floor:
                cands.append(
                    (t + max(lx - rad[i] - x[i], 0.0) / vx[i], (1, i, 1), "right", i, None, vx[i])
                )
            if -vy[i] > floor:
                cands.append(
                    (t + max(y[i] - rad[i], 0.0) / -vy[i], (1, i, 2), "bottom", i, None, -vy[i])
                )
            elif vy[i] > floor:
                cands.append(
                    (t + max(ly - rad[i] - y[i], 0.0) / vy[i], (1, i, 3), "top", i, None, vy[i])
                )
        if not cands:
            stop = "no_more_events"
            break
        first = min(cands, key=lambda c: c[0])
        t_min = first[0]
        if t_min > duration:
            stop = "duration"
            break

        def tau(c: float, t_min: float = t_min) -> float:
            return 4.0 * EPS * max(t_min, 1.0) + 8.0 * EPS * scale / c

        # Candidates within τ of the earliest happen at t_min, in the stated order (plan D6);
        # the earliest candidate's speed bounds the window, as in 4.1.
        near = [c for c in cands if c[0] <= t_min + tau(max(c[5], first[5]))]
        # A cascade found to keep a fast contact waiting (below) takes the fastest first instead.
        _, _, kind, i, j, closing = min(near, key=lambda c: (-c[5] if fastest_first else 0.0, c[1]))
        t_ev = max(t_min, t)
        v_max = max(speed)
        is_simul = bool(events) and t_ev - events[-1].t <= tau(v_max or 1.0)

        dt = t_ev - t
        for k in range(n):
            x[k] += vx[k] * dt
            y[k] += vy[k] * dt
        t = t_ev

        if j is not None:
            dx, dy = x[j] - x[i], y[j] - y[i]
            dist = math.sqrt(dx * dx + dy * dy)
            nx, ny = dx / dist, dy / dist
            u = max(-((vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny), 0.0)  # normal closing speed
            mu = m[i] * m[j] / (m[i] + m[j])
            jn = (1.0 + e) * mu * u  # plan D3
            dke = -0.5 * mu * (1.0 - e * e) * u * u
            vx[i] -= jn / m[i] * nx
            vy[i] -= jn / m[i] * ny
            vx[j] += jn / m[j] * nx
            vy[j] += jn / m[j] * ny
            impulse: Vec = (-jn * nx, -jn * ny)
        elif kind in ("left", "right"):
            impulse = (-(1.0 + e_wall) * m[i] * vx[i], 0.0)
            dke = 0.5 * m[i] * (e_wall * e_wall - 1.0) * vx[i] * vx[i]
            vx[i] = -e_wall * vx[i]
        else:
            impulse = (0.0, -(1.0 + e_wall) * m[i] * vy[i])
            dke = 0.5 * m[i] * (e_wall * e_wall - 1.0) * vy[i] * vy[i]
            vy[i] = -e_wall * vy[i]

        # Overlaps left by rounding: measured, never corrected (plan D5).
        for k in range(n):
            max_overlap = max(
                max_overlap,
                rad[k] - x[k],
                x[k] + rad[k] - lx,
                rad[k] - y[k],
                y[k] + rad[k] - ly,
            )
        for a, b in pairs:
            dx, dy = x[b] - x[a], y[b] - y[a]
            max_overlap = max(max_overlap, rad[a] + rad[b] - math.sqrt(dx * dx + dy * dy))

        if not is_simul:
            cascade = []
            fastest_first = False
            before = speed
            hit_wall = False
        cascade.append(closing)
        hit_wall = hit_wall or j is None
        if is_simul:
            simultaneous += 1
            same_instant += 1
        else:
            same_instant = 0
        if events:
            interval = t - events[-1].t
            if interval > 0.0 and not is_simul:
                if (
                    last_interval is not None
                    and last_closing is not None
                    and interval < COLLAPSE_RATIO * last_interval
                    and closing < COLLAPSE_RATIO * last_closing
                ):
                    shrinking += 1
                else:
                    shrinking = 0
                last_interval = interval
                last_closing = closing
        if dissipative and (
            same_instant >= COLLAPSE_SAME_INSTANT or shrinking >= COLLAPSE_SHRINKING
        ):
            crowded.add((i, i if j is None else j))
        v_after = tuple(zip(vx, vy, strict=True))
        events.append(DiscEvent(t, kind, i, j, impulse, dke, v_after, _p(m, v_after), is_simul))
        history.append(_Snapshot(t, tuple(zip(x, y, strict=True)), v_after))
        if len(events) >= max_events:
            stop = "event_cap"
            break

        if jam_rule == "none" or not (dissipative and hit_wall):
            continue
        if same_instant < COLLAPSE_SAME_INSTANT or not _dying_out(cascade):
            continue
        # What rounding can leave open between touching discs: from the size of the coordinates and
        # the last flight (each disc's own share), and never a visible part of a disc.
        gap = [min(JAM_GAP * EPS * (scale + before[k] * t), 1e-3 * rad[k]) for k in range(n)]
        r = history[-1].r
        network = _touching(r, rad, box, i, gap)
        # A contact still closing at a real speed is a collision to come, with its own bounce. The
        # order "pairs first" can keep it waiting while slow ones die down to rounding, again and
        # again, so from here to the end of this cascade the fastest goes first.
        if max(-_opening(c, v_after) for _, c in network) >= JAM_LEFT * max(cascade):
            fastest_first = True
            continue
        if not any(c.j is None for _, c in network):
            continue
        if len(jams) == JAM_CAP:
            stop = "jam_cap"
            break
        floor = JAM_FLOOR * EPS * len(network) * max(before)
        rest = bring_to_rest(m, v_after, [c for _, c in network], floor)
        vx = [q[0] for q in rest.v]
        vy = [q[1] for q in rest.v]
        done = []
        for (name, c), push in zip(network, rest.push, strict=True):
            done.append(JamContact(name, c.i, c.j, c.normal, push, _opening(c, rest.v)))
        walls = [c for c in done if c.j is None]
        push_in = (
            -math.fsum(c.push * c.normal[0] for c in walls),
            -math.fsum(c.push * c.normal[1] for c in walls),
        )
        # The new velocities are rounded too, and a light disc can be squeezed out faster.
        out = max(abs(a) + abs(b) for a, b in rest.v)
        allowed = JAM_FLOOR * EPS * len(network) * max(*before, out)
        jams.append(Jam(len(events), t, tuple(done), allowed))
        first_disc = min(c.i for c in done)
        momentum = _p(m, rest.v)
        events.append(
            DiscEvent(t, "jam", first_disc, None, push_in, rest.dke, rest.v, momentum, True)
        )
        history.append(_Snapshot(t, r, rest.v))
        simultaneous += 1
        same_instant = 0
        cascade = []
        fastest_first = False
        group = {c.i for c in done} | {c.j for c in done}
        crowded = {p for p in crowded if not group & set(p)}  # settled: no longer a warning
        if len(events) >= max_events:
            stop = "event_cap"
            break

    return DiscResult(
        events=events,
        stopped_reason=stop,
        t_end=t if stop in ("event_cap", "jam_cap") else duration,
        simultaneous_events=simultaneous,
        collapse_flag=bool(crowded),
        max_overlap=max(max_overlap, 0.0),
        jams=jams,
        _history=history,
        _times=[s.t for s in history],
    )
