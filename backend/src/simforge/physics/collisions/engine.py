"""Event-driven motion of blocks on a line (roadmap 4.1, plan D1-D4).

Blocks move in straight lines between collisions, so the motion is exact once each collision
time is known. On a line only neighbours can touch: the candidates are the adjacent pairs and
the outer blocks with their walls, all recomputed after every event (at most 5 for 4 blocks,
so no event queue can go stale). Positions are kept as anchors (x_k, t_k, v) from each block's
last event, never stepped forward, so rounding does not build up over the events (plan D3).

Units: SI (kg, m, s). Pure: no I/O.
"""

from __future__ import annotations

import bisect
import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Literal

from simforge.core.cancellation import stop_if_cancelled

EPS = 2.0**-52
SNAP = True  # put a colliding pair exactly into contact (plan D3); a mutant test turns it off
COLLAPSE_SAME_INSTANT = 10  # consecutive events within tau of one instant (plan D4)
COLLAPSE_SHRINKING = 10  # consecutive non-zero intervals and closing speeds each shrinking ...
COLLAPSE_RATIO = 0.9  # ... by a factor below this

Kind = Literal["pair", "left_wall", "right_wall"]
Stop = Literal["duration", "event_cap", "no_more_events"]


@dataclass(frozen=True)
class Event:
    t: float
    kind: Kind
    i: int
    impulse: float  # signed: the impulse on block i (+x positive)
    dke: float  # change in kinetic energy from the event's formula (<= 0), not a KE difference
    v_after: tuple[float, ...]
    momentum: float  # total momentum after the event
    simultaneous: bool  # within tau of the previous event


@dataclass(frozen=True)
class _Snapshot:
    t: float
    x: tuple[float, ...]  # anchors x_k
    tk: tuple[float, ...]  # anchor times t_k
    v: tuple[float, ...]


@dataclass(frozen=True)
class EngineResult:
    events: list[Event]
    stopped_reason: Stop
    t_end: float
    anchors: list[tuple[float, float, float]]
    simultaneous_events: int
    collapse_flag: bool
    max_overlap: float
    _history: list[_Snapshot] = field(repr=False)
    _times: list[float] = field(repr=False)  # the history's times, for bisection

    def _snapshot(self, t: float, after: bool) -> _Snapshot:
        k = (bisect.bisect_right if after else bisect.bisect_left)(self._times, t) - 1
        return self._history[max(k, 0)]

    def positions(self, t: float) -> list[float]:
        """Exact left edges at time t (straight-line motion from the last anchor)."""
        s = self._snapshot(t, after=True)
        return [x + v * (t - tk) for x, tk, v in zip(s.x, s.tk, s.v, strict=True)]

    def velocities(self, t: float) -> list[float]:
        """Velocities at t, taken just after any event at t."""
        return list(self._snapshot(t, after=True).v)


def _ke(m: Sequence[float], v: Sequence[float]) -> float:
    return math.fsum(0.5 * mi * vi * vi for mi, vi in zip(m, v, strict=True))


def _p(m: Sequence[float], v: Sequence[float]) -> float:
    return math.fsum(mi * vi for mi, vi in zip(m, v, strict=True))


def _stuck_cluster(
    j0: int,
    sign: float,
    x: list[float],
    v: list[float],
    w: list[float],
    bound: float,
) -> list[int]:
    """The block at a wall and the neighbours stuck to it (touching, same velocity)."""
    out = [j0]
    step = 1 if sign > 0 else -1
    j = j0
    while 0 <= j + step < len(x):
        lo, hi = (j, j + step) if step > 0 else (j + step, j)
        if x[hi] - (x[lo] + w[lo]) > bound or v[j + step] != v[j]:
            break
        j += step
        out.append(j)
    return out


def simulate(
    masses: Sequence[float],
    widths: Sequence[float],
    x0: Sequence[float],
    v0: Sequence[float],
    *,
    left_wall: float | None,
    right_wall: float | None,
    e: float,
    e_wall: float,
    duration: float,
    max_events: int,
) -> EngineResult:
    n = len(masses)
    m = list(masses)
    w = list(widths)
    x = list(x0)
    tk = [0.0] * n
    v = list(v0)
    t = 0.0
    events: list[Event] = []
    history = [_Snapshot(0.0, tuple(x), tuple(tk), tuple(v))]
    scale_x = max([abs(a) for a in x] + [abs(b) for b in (left_wall, right_wall) if b is not None])
    scale_w = max(w)
    simultaneous = 0
    collapse = False
    same_instant = 0
    shrinking = 0
    last_interval: float | None = None
    last_closing: float | None = None
    dissipative = e < 1.0 or e_wall < 1.0  # an elastic system cannot collapse
    max_overlap = 0.0
    snap_moves = 0.0  # how far contact snapping moved a block (measured, plan D3)
    stop: Stop = "duration"

    def pos(i: int, at: float) -> float:
        return x[i] + v[i] * (at - tk[i])

    def gap_bound(at: float) -> float:
        return 8.0 * EPS * (scale_x + scale_w + max(abs(a) for a in v) * at)

    while True:
        stop_if_cancelled()
        cmin = 4.0 * EPS * max(abs(a) for a in v)
        # (time, order, kind, i, closing speed): order is left to right (plan D3)
        cands: list[tuple[float, int, Kind, int, float]] = []
        for i in range(n - 1):
            c = v[i] - v[i + 1]
            # approaching by more than rounding in this pair's own speeds (review fix)
            if c > 4.0 * EPS * max(abs(v[i]), abs(v[i + 1])):
                g = pos(i + 1, t) - (pos(i, t) + w[i])
                cands.append((t + max(g, 0.0) / c, i, "pair", i, c))
        if left_wall is not None and -v[0] > cmin:
            g = pos(0, t) - left_wall
            cands.append((t + max(g, 0.0) / -v[0], -1, "left_wall", 0, -v[0]))
        if right_wall is not None and v[-1] > cmin:
            g = right_wall - (pos(n - 1, t) + w[-1])
            cands.append((t + max(g, 0.0) / v[-1], n, "right_wall", n - 1, v[-1]))
        if not cands:
            stop = "no_more_events"
            break
        t_min = min(c[0] for c in cands)
        if t_min > duration:
            stop = "duration"
            break

        def tau(c: float, t_min: float = t_min) -> float:
            return 4.0 * EPS * max(t_min, 1.0) + 8.0 * EPS * (scale_x + scale_w) / c

        # The earliest candidate's closing speed bounds the window too: a slow pair far to the
        # left must not jump ahead of the true first collision (security review). Within the
        # window every chosen event happens at t_min, its gap error at most 8ε(|x| + w) + ...,
        # which the snap below absorbs and records.
        c_first = min(cands, key=lambda c: c[0])[4]
        near = [c for c in cands if c[0] <= t_min + tau(max(c[4], c_first))]
        _, _, kind, i, closing = min(near, key=lambda c: c[1])
        t_ev = max(t_min, t)
        is_simul = bool(events) and t_ev - events[-1].t <= tau(max(abs(a) for a in v) or 1.0)

        # Re-anchor every block at the event time (exact straight-line motion).
        for j in range(n):
            x[j] = pos(j, t_ev)
            tk[j] = t_ev
        t = t_ev
        if kind == "pair":
            if SNAP:
                snap_moves = max(snap_moves, abs(x[i + 1] - (x[i] + w[i])))
                x[i + 1] = x[i] + w[i]
            c = v[i] - v[i + 1]
            if e == 0.0:
                # Perfectly inelastic: the pair, and every neighbour touching it and still
                # closing on it, take the cluster's common velocity. This is the limit of the
                # infinite cascade of sticking collisions (plan D2), so it ends in one event.
                lo, hi = i, i + 1
                bound = gap_bound(t)
                grew = True
                while grew:
                    grew = False
                    common = math.fsum(m[j] * v[j] for j in range(lo, hi + 1)) / math.fsum(
                        m[lo : hi + 1]
                    )
                    if (
                        lo > 0
                        and x[lo] - (pos(lo - 1, t) + w[lo - 1]) <= bound
                        and v[lo - 1] - common > cmin
                    ):
                        lo -= 1
                        grew = True
                    if (
                        hi < n - 1
                        and pos(hi + 1, t) - (x[hi] + w[hi]) <= bound
                        and common - v[hi + 1] > cmin
                    ):
                        hi += 1
                        grew = True
                common = math.fsum(m[j] * v[j] for j in range(lo, hi + 1)) / math.fsum(
                    m[lo : hi + 1]
                )
                impulse = m[i] * (common - v[i])
                # Kinetic energy lost when bodies merge: ½Σ m_j (v_j - V)² about the common V.
                dke = -0.5 * math.fsum(m[j] * (v[j] - common) ** 2 for j in range(lo, hi + 1))
                for j in range(lo, hi + 1):
                    v[j] = common
            else:
                mu = m[i] * m[i + 1] / (m[i] + m[i + 1])
                j_ = (1.0 + e) * mu * c
                dke = -0.5 * mu * (1.0 - e * e) * c * c  # plan R1
                v[i] -= j_ / m[i]
                v[i + 1] += j_ / m[i + 1]
                impulse = -j_
        else:
            j0 = 0 if kind == "left_wall" else n - 1
            wall = left_wall if kind == "left_wall" else right_wall
            assert wall is not None
            sign = 1.0 if kind == "left_wall" else -1.0  # the wall pushes into the line
            if SNAP:
                at = wall if kind == "left_wall" else wall - w[-1]
                snap_moves = max(snap_moves, abs(x[j0] - at))
                x[j0] = at
            cluster = _stuck_cluster(j0, sign, x, v, w, gap_bound(t)) if e == 0.0 else [j0]
            mass = math.fsum(m[j] for j in cluster)
            # A sticking cluster driven into a wall: wall bounce, re-sticking, ... shrinks its
            # velocity by r = (M - (1 + e_w)m_w)/M each round. For 0 ≤ r < 1 the cascade's
            # limit is the cluster at rest, taken in one event (review fix; ASSUMPTIONS).
            r = (mass - (1.0 + e_wall) * m[j0]) / mass
            if len(cluster) > 1 and r >= 0.0:
                impulse = sign * math.fsum(m[j] * abs(v[j]) for j in cluster)
                dke = -0.5 * math.fsum(m[j] * v[j] * v[j] for j in cluster)
                for j in cluster:
                    v[j] = 0.0
            else:
                impulse = sign * (1.0 + e_wall) * m[j0] * abs(v[j0])
                dke = 0.5 * m[j0] * (e_wall * e_wall - 1.0) * v[j0] * v[j0]
                v[j0] = -e_wall * v[j0]

        # Overlaps left by rounding: measured, then clamped within the bound (plan D3).
        # The walls first, so a block moved off a wall is then checked against its neighbour.
        bound = gap_bound(t)
        if left_wall is not None and x[0] < left_wall:
            max_overlap = max(max_overlap, left_wall - x[0])
            if SNAP and left_wall - x[0] <= bound:
                x[0] = left_wall
        if right_wall is not None and x[-1] + w[-1] > right_wall:
            max_overlap = max(max_overlap, x[-1] + w[-1] - right_wall)
            if SNAP and x[-1] + w[-1] - right_wall <= bound:
                x[-1] = right_wall - w[-1]
        for j in range(n - 1):
            g = x[j + 1] - (x[j] + w[j])
            if g < 0.0:
                max_overlap = max(max_overlap, -g)
                if SNAP and -g <= bound:
                    x[j + 1] = x[j] + w[j]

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
            collapse = True
        events.append(Event(t, kind, i, impulse, dke, tuple(v), _p(m, v), is_simul))
        history.append(_Snapshot(t, tuple(x), tuple(tk), tuple(v)))
        if len(events) >= max_events:
            stop = "event_cap"
            break

    t_end = t if stop == "event_cap" else duration
    return EngineResult(
        events=events,
        stopped_reason=stop,
        t_end=t_end,
        anchors=[(x[j], tk[j], v[j]) for j in range(n)],
        simultaneous_events=simultaneous,
        collapse_flag=collapse,
        max_overlap=max(max_overlap, snap_moves),
        _history=history,
        _times=[s.t for s in history],
    )
