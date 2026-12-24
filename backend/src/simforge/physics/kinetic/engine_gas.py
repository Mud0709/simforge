"""Event-queue engine for a perfectly elastic hard-disc gas (roadmap 4.5, plan D1).

4.2's engine recomputes every candidate after every event (O(N²) per event), which is right for
8 discs and far too slow for 200. Here every candidate event sits in a binary heap with the
collision counts of its discs when it was scheduled; after an event only the discs involved are
rescheduled (O(N log N)), and an entry whose counts no longer match is stale and skipped
(Rapaport, *The Art of Molecular Dynamics Simulation*, ch. 14).

The contact time and closing speed use 4.2's ``_pair`` formula, written out in ``_schedule`` for
speed and tested to be equal to the last bit. The elastic impulse, the wall times and floors, τ
and the overlap measure are short and inline in 4.2's ``simulate``, so they are re-implemented
here with the same formulas and e = e_w = 1; 4.2's engine is not changed. One change: 4.2's τ
has a floor of 4ε·1 s, far larger than the time between events of an argon-like gas (about 10⁻¹³
s), so here the floor is 4ε·t_s with t_s = L/V, which makes the engine scale-free (plan D1).

Positions are anchors, x(t) = x_k + v (t − t_k) per disc, never corrected (4.2 D5). Units: SI.
Pure: no I/O. Only +, −, ×, /, √ and ``math.fsum``, so a run is bitwise reproducible.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import heapq
import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from simforge.core.cancellation import stop_if_cancelled

EPS = 2.0**-52
Kind = Literal["pair", "left", "right", "bottom", "top"]
_WALLS: tuple[Kind, ...] = ("left", "right", "bottom", "top")
COMPACT_RATIO = 3  # rebuild the heap when stale entries outnumber live ones three to one

# heap entry: (time, order key, closing speed, i, j or -1, side or -1, count_i, count_j)
_Entry = tuple[float, tuple[int, int, int], float, int, int, int, int, int]


@dataclass(frozen=True, slots=True)
class GasEvent:
    t: float  # s
    kind: Kind
    i: int
    j: int | None  # the second disc of a pair (i < j), None at a wall
    impulse: float  # magnitude of the impulse on disc i, N·s
    simultaneous: bool  # within τ of the previous event (4.2's rule)


class GasEngine:
    """N equal-radius, perfectly elastic discs in the box [0, L_x] × [0, L_y]."""

    def __init__(
        self,
        masses: Sequence[float],
        radius: float,
        positions: Sequence[tuple[float, float]],
        velocities: Sequence[tuple[float, float]],
        box: tuple[float, float],
    ) -> None:
        n = len(masses)
        if n < 1 or len(positions) != n or len(velocities) != n:
            raise ValueError("need at least one disc, with one position and velocity each")
        values = [*masses, radius, *box]
        values += [c for p in positions for c in p] + [c for v in velocities for c in v]
        if not all(math.isfinite(v) for v in values):
            raise ValueError("every mass, radius, length, position and velocity must be finite")
        if radius <= 0.0 or min(masses) <= 0.0 or min(box) <= 2.0 * radius:
            raise ValueError("masses and the radius must be positive and the box wider than a disc")
        self.n = n
        self.m = [float(v) for v in masses]
        self.radius = float(radius)
        self.box = (float(box[0]), float(box[1]))
        self.x = [float(p[0]) for p in positions]
        self.y = [float(p[1]) for p in positions]
        self.vx = [float(v[0]) for v in velocities]
        self.vy = [float(v[1]) for v in velocities]
        lx, ly = self.box
        rad = self.radius
        for k in range(n):
            if not (rad < self.x[k] < lx - rad and rad < self.y[k] < ly - rad):
                raise ValueError(f"disc {k} touches or crosses a wall at the start")
        sigma2 = 4.0 * rad * rad
        for a in range(n):
            for b in range(a + 1, n):
                dx, dy = self.x[b] - self.x[a], self.y[b] - self.y[a]
                if dx * dx + dy * dy - sigma2 <= 0.0:  # 4.2's own touching test
                    raise ValueError(f"discs {a} and {b} touch or overlap at the start")
        # |vx| + |vy|: 4.2's speed in the rounding floors (no underflow from squaring)
        self.speed = [abs(a) + abs(b) for a, b in zip(self.vx, self.vy, strict=True)]
        self.tl = [0.0] * n  # anchor times
        self.count = [0] * n
        self.pair_collisions = [0] * n
        self.t = 0.0
        self.events = 0
        self.pair_events = 0
        self.simultaneous_events = 0
        self.stale_skipped = 0
        self.heap_peak = 0
        self.max_overlap = 0.0
        self.max_pair_momentum_ratio = 0.0
        self.max_pair_angular_ratio = 0.0
        self._scale = max(lx, ly) + rad
        ke0 = self.kinetic_energy()
        v_scale = math.sqrt(2.0 * ke0 / min(self.m)) if ke0 > 0.0 else 0.0
        self.t_scale = max(lx, ly) / v_scale if v_scale > 0.0 else 1.0
        self._last_t: float | None = None
        self._heap: list[_Entry] = []
        self._next_compact = 0  # set after the first schedule
        for k in range(n):
            self._schedule(k, exclude_below=k)
        self._next_compact = (COMPACT_RATIO + 1) * max(len(self._heap), n)

    # --- state -------------------------------------------------------------------------------

    def positions(self, t: float | None = None) -> list[tuple[float, float]]:
        """Exact centres at t ≥ self.t (straight-line motion from each disc's anchor)."""
        at = self.t if t is None else t
        return [
            (self.x[k] + self.vx[k] * (at - self.tl[k]), self.y[k] + self.vy[k] * (at - self.tl[k]))
            for k in range(self.n)
        ]

    def velocities(self) -> list[tuple[float, float]]:
        return list(zip(self.vx, self.vy, strict=True))

    def kinetic_energy(self) -> float:
        return math.fsum(
            0.5 * mk * (a * a + b * b) for mk, a, b in zip(self.m, self.vx, self.vy, strict=True)
        )

    def tau(self, closing: float) -> float:
        """4.2 D6's simultaneity window with a scale-free floor (plan D1)."""
        return 4.0 * EPS * max(self.t, self.t_scale) + 8.0 * EPS * self._scale / closing

    # --- scheduling --------------------------------------------------------------------------

    def _at(self, k: int, t: float) -> tuple[float, float]:
        dt = t - self.tl[k]
        return self.x[k] + self.vx[k] * dt, self.y[k] + self.vy[k] * dt

    def _schedule(self, i: int, exclude_below: int = -1, skip: int = -1) -> float:
        """Push disc i's wall candidates and its pair candidates with every other disc k
        (k > exclude_below, k ≠ skip), positions taken at the current time t. Returns the
        smallest squared distance between disc i's centre and theirs, for the overlap measure.

        Nearly all of a run is spent in this loop, so 4.2's ``_pair`` is written out in it, and
        the discs that never meet i leave before the square roots. Every operation that decides
        a kept candidate is ``_pair``'s own, in its order, so the numbers are the same to the
        last bit (``test_gas_engine.py`` compares the two). ``_pair`` takes the pair as (a, b)
        with a < b; swapping them only flips the signs of Δr and Δv together, which cancel.
        """
        t = self.t
        heap = self._heap
        push = heapq.heappush
        sqrt = math.sqrt
        count = self.count
        ci = count[i]
        xi, yi = self._at(i, t)
        vxi, vyi = self.vx[i], self.vy[i]
        si = self.speed[i]
        sigma = 2.0 * self.radius
        sigma2 = sigma * sigma
        nearest = math.inf
        discs = zip(self.x, self.y, self.vx, self.vy, self.tl, self.speed, strict=True)
        for k, (xk, yk, vxk, vyk, tk, sk) in enumerate(discs):
            if k in (i, skip) or k <= exclude_below:
                continue
            dt = t - tk
            dx = xk + vxk * dt - xi
            dy = yk + vyk * dt - yi
            dist2 = dx * dx + dy * dy
            if dist2 < nearest:
                nearest = dist2
            dvx = vxk - vxi
            dvy = vyk - vyi
            b = dx * dvx + dy * dvy
            if b >= 0.0:
                continue  # moving apart
            c = dist2 - sigma2
            cross = dx * dvy - dy * dvx
            d = (dvx * dvx + dvy * dvy) * sigma * sigma - cross * cross
            if d < 0.0 < c:
                continue  # passes by
            dist = sqrt(dist2)
            b_min = 4.0 * EPS * dist * (si + sk)
            if not b < -b_min:
                continue
            floor = b_min / dist
            if c <= 0.0:
                wait = 0.0
                closing = max(sqrt(max(d, 0.0)) / sigma, -b / dist, floor)
            else:
                root = sqrt(d)
                wait = c / (-b + root)
                closing = max(root / sigma, floor)
            if not closing > 0.0:
                continue
            if i < k:
                push(heap, (t + wait, (0, i, k), closing, i, k, -1, ci, count[k]))
            else:
                push(heap, (t + wait, (0, k, i), closing, k, i, -1, count[k], ci))
        floor = 4.0 * EPS * si
        lx, ly = self.box
        rad = self.radius
        if -vxi > floor:
            push(heap, (t + max(xi - rad, 0.0) / -vxi, (1, i, 0), -vxi, i, -1, 0, ci, 0))
        elif vxi > floor:
            push(heap, (t + max(lx - rad - xi, 0.0) / vxi, (1, i, 1), vxi, i, -1, 1, ci, 0))
        if -vyi > floor:
            push(heap, (t + max(yi - rad, 0.0) / -vyi, (1, i, 2), -vyi, i, -1, 2, ci, 0))
        elif vyi > floor:
            push(heap, (t + max(ly - rad - yi, 0.0) / vyi, (1, i, 3), vyi, i, -1, 3, ci, 0))
        if len(heap) > self.heap_peak:  # the heap only grows in here
            self.heap_peak = len(heap)
        return nearest

    def _valid(self, e: _Entry) -> bool:
        _, _, _, i, j, _, ci, cj = e
        return ci == self.count[i] and (j < 0 or cj == self.count[j])

    def _pop_valid(self) -> _Entry | None:
        while self._heap:
            e = heapq.heappop(self._heap)
            if self._valid(e):
                return e
            self.stale_skipped += 1
        return None

    def _compact(self) -> None:
        """Drop stale entries. Run when the heap has grown to (COMPACT_RATIO + 1) times its live
        size at the last compaction, so stale entries never outnumber live ones by much more than
        three to one and the O(heap) scan is amortised over the pushes that grew it."""
        live = [e for e in self._heap if self._valid(e)]
        self.stale_skipped += len(self._heap) - len(live)
        heapq.heapify(live)
        self._heap = live
        self._next_compact = (COMPACT_RATIO + 1) * max(len(live), self.n)

    # --- one event -----------------------------------------------------------------------------

    def step(self) -> GasEvent | None:
        """Apply the next event; None only when no event can ever occur."""
        stop_if_cancelled()
        first = self._pop_valid()
        if first is None:
            return None
        t_min = first[0]
        # 4.2 D6: every valid candidate within τ of the earliest happens at t_min; the one with
        # the smallest order key goes first, the rest go back on the heap.
        near = [first]
        window = t_min + self.tau(first[2])  # τ(max(c, c_first)) ≤ τ(c_first): a superset
        while self._heap and self._heap[0][0] <= window:
            e = heapq.heappop(self._heap)
            if not self._valid(e):
                self.stale_skipped += 1
                continue
            near.append(e)
        chosen = min(
            (e for e in near if e[0] <= t_min + self.tau(max(e[2], first[2]))),
            key=lambda e: e[1],
        )
        for e in near:
            if e is not chosen:
                heapq.heappush(self._heap, e)
        _, _, _, i, j, side, _, _ = chosen
        t_ev = max(t_min, self.t)
        v_max = max(self.speed)
        simultaneous = self._last_t is not None and t_ev - self._last_t <= self.tau(v_max or 1.0)
        self.t = t_ev

        if j >= 0:
            impulse = self._collide(i, j, t_ev)
            moved: tuple[int, ...] = (i, j)
            kind: Kind = "pair"
        else:
            impulse = self._wall(i, side, t_ev)
            moved = (i,)
            kind = _WALLS[side]

        for k in moved:
            self.count[k] += 1
            self.speed[k] = abs(self.vx[k]) + abs(self.vy[k])
        nearest = self._schedule(i, skip=j)
        if j >= 0:
            nearest = min(nearest, self._schedule(j))
        self._measure_overlap(moved, nearest)
        if len(self._heap) > self._next_compact:
            self._compact()

        self.events += 1
        if simultaneous:
            self.simultaneous_events += 1
        self._last_t = t_ev
        return GasEvent(t_ev, kind, i, None if j < 0 else j, impulse, simultaneous)

    def _collide(self, i: int, j: int, t: float) -> float:
        xi, yi = self._at(i, t)
        xj, yj = self._at(j, t)
        self.x[i], self.y[i], self.tl[i] = xi, yi, t
        self.x[j], self.y[j], self.tl[j] = xj, yj, t
        mi, mj = self.m[i], self.m[j]
        vxi, vyi, vxj, vyj = self.vx[i], self.vy[i], self.vx[j], self.vy[j]
        dx, dy = xj - xi, yj - yi
        dist = math.sqrt(dx * dx + dy * dy)
        nx, ny = dx / dist, dy / dist
        u = max(-((vxj - vxi) * nx + (vyj - vyi) * ny), 0.0)  # normal closing speed
        mu = mi * mj / (mi + mj)
        jn = 2.0 * mu * u  # 4.2 D3 with e = 1
        self.vx[i] = vxi - jn / mi * nx
        self.vy[i] = vyi - jn / mi * ny
        self.vx[j] = vxj + jn / mj * nx
        self.vy[j] = vyj + jn / mj * ny
        # G3 (plan D6): the pair's momentum and angular momentum about the box centre are
        # unchanged by an impulse along the line of centres; the change rounding leaves is
        # measured relative to the pair's own scale.
        p_scale = mi * math.hypot(vxi, vyi) + mj * math.hypot(vxj, vyj)
        if p_scale > 0.0:
            dpx = (mi * self.vx[i] + mj * self.vx[j]) - (mi * vxi + mj * vxj)
            dpy = (mi * self.vy[i] + mj * self.vy[j]) - (mi * vyi + mj * vyj)
            self.max_pair_momentum_ratio = max(
                self.max_pair_momentum_ratio, math.hypot(dpx, dpy) / p_scale
            )
            cx, cy = 0.5 * self.box[0], 0.5 * self.box[1]
            rix, riy, rjx, rjy = xi - cx, yi - cy, xj - cx, yj - cy

            def lz(vix: float, viy: float, vjx: float, vjy: float) -> float:
                return mi * (rix * viy - riy * vix) + mj * (rjx * vjy - rjy * vjx)

            l_scale = mi * math.hypot(rix, riy) * math.hypot(vxi, vyi) + mj * math.hypot(
                rjx, rjy
            ) * math.hypot(vxj, vyj)
            if l_scale > 0.0:
                dl = lz(self.vx[i], self.vy[i], self.vx[j], self.vy[j]) - lz(vxi, vyi, vxj, vyj)
                self.max_pair_angular_ratio = max(self.max_pair_angular_ratio, abs(dl) / l_scale)
        self.pair_events += 1
        self.pair_collisions[i] += 1
        self.pair_collisions[j] += 1
        return jn

    def _wall(self, i: int, side: int, t: float) -> float:
        xi, yi = self._at(i, t)
        self.x[i], self.y[i], self.tl[i] = xi, yi, t
        if side < 2:
            impulse = 2.0 * self.m[i] * abs(self.vx[i])
            self.vx[i] = -self.vx[i]
        else:
            impulse = 2.0 * self.m[i] * abs(self.vy[i])
            self.vy[i] = -self.vy[i]
        return impulse

    def _measure_overlap(self, moved: tuple[int, ...], nearest: float) -> None:
        """Overlaps left by rounding: measured, never corrected (4.2 D5). ``nearest`` is the
        smallest squared distance from a moved disc to any other, from ``_schedule``."""
        lx, ly = self.box
        rad = self.radius
        worst = max(self.max_overlap, 2.0 * rad - math.sqrt(nearest))
        for k in moved:
            xk, yk = self.x[k], self.y[k]
            worst = max(worst, rad - xk, xk + rad - lx, rad - yk, yk + rad - ly)
        self.max_overlap = worst
