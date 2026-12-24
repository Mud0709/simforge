"""The kinetic-gas event-queue engine (roadmap 4.5, slice 1).

Plan ``docs/plans/ROADMAP_4_5_PLAN.md`` (D1, R1, Tolerances, Slice 1 Acceptance). Every
reference is independent of the engine under test:

- 4.2's validated engine (``engine_discs.simulate``, recomputing every candidate after every
  event, no queue): the next event from 1,000 random states and the event sequence up to the
  first chaotic divergence;
- closed forms: R1 (one disc between two walls: wall times and impulses), the head-on exchange
  and the 90° rule for equal masses (30° impact angle);
- invariants measured here from ``positions`` and ``velocities``: energy (G1), pair momentum and
  angular momentum about the box centre (G3), overlap depth against 4.2's δ_g (G2), contact at
  every event;
- exact scaling: lengths × 2⁻²⁷ and speeds × 2¹⁰ scale every floating-point operation exactly,
  so a scale-free engine must give the same events bit for bit.

Mutants the plan requires to fail, and the tests that catch each:
- no counter check (stale events applied): ``test_every_event_is_a_contact_...`` (a stale pair
  fires when the discs are apart) and ``test_sequence_matches_4_2_...`` (diverges by event 2-7);
  the long ``test_conservation_...`` would not finish (stale entries cascade);
- the wall impulse sign flipped: ``test_r1_...`` (summed impulses, reflection, spacing) and
  ``test_next_event_matches_4_2_...`` (velocities and impulse after a wall);
- the approach floor removed: ``test_wall_floor_matches_4_2_...`` (a normal speed below
  4ε·speed schedules no wall, as 4.2 D2; without the floor a wall event appears within 3 s),
  plus, for a pair floor re-implemented here, the "no repeated pair at one instant" and
  overlap checks of ``test_conservation_...``. (In ordinary elastic motion the floor never
  binds, so only a crafted state can show it is there.);
- τ with 4.2's 1 s floor: ``test_scale_invariance_...`` (at 10⁻¹³ s between events a 1 s floor
  makes τ ≈ 9 × 10⁻¹⁶ s, about 1 % of an interval: near events are then merged and reordered).

ε = 2**-52 throughout; every tolerance is a stated multiple of ε with its reason.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
import math
import random
from collections.abc import Sequence
from typing import Any

import pytest

from simforge.physics.collisions import engine_discs
from simforge.physics.kinetic.engine_gas import GasEngine

EPS = 2.0**-52
Vec = tuple[float, float]

# K: the sequence test asserts the two engines agree in (kind, i, j) for at least this many
# events. Measured while designing this test, with a scratch anchored-queue implementation of
# the plan's D1 run against 4.2 for 400 events: first divergence at event 145 (N = 2, seed 0),
# 94 (N = 5, seed 1), 95 (N = 8, seed 2) and 104 (N = 8, seed 3); the decimal-scaling test
# below diverged at 297. Why a divergence must come at all: 4.2 advances every disc by v·Δt
# at each event, the queue engine extrapolates x_k + v(t - t_k) from each disc's own anchor,
# so positions differ by a few ε·L; each collision multiplies a position difference by about
# (mean free path / σ) (hard-disc chaos), and an event's order flips once the difference
# reaches the gap between two candidate times (ε ≈ 2e-16 growing to ~1e-3 takes ~15
# collisions per disc at λ/σ ≈ 10). K = 40 is under half the smallest measured value (94),
# so the builder's rounding may differ from the scratch one, and it is still far above any
# formula or ordering bug (the mutants tried diverged by event 2-7).
K_SEQUENCE = 40


def make_engine(
    m: Sequence[float], radius: float, p: Sequence[Vec], v: Sequence[Vec], box: Vec
) -> Any:
    return GasEngine(masses=list(m), radius=radius, positions=list(p), velocities=list(v), box=box)


def sim42(
    m: Sequence[float], radius: float, p: Sequence[Vec], v: Sequence[Vec], box: Vec, n_ev: int
) -> Any:
    return engine_discs.simulate(
        list(m),
        [radius] * len(m),
        list(p),
        list(v),
        box=box,
        e=1.0,
        e_wall=1.0,
        duration=1e300,  # never the stop: the event cap is
        max_events=n_ev,
    )


def dot(a: Vec, b: Vec) -> float:
    return a[0] * b[0] + a[1] * b[1]


def ke(m: Sequence[float], v: Sequence[Vec]) -> float:
    return math.fsum(0.5 * mi * dot(vi, vi) for mi, vi in zip(m, v, strict=True))


def delta_g(m: Sequence[float], radius: float, v: Sequence[Vec], box: Vec, t: float) -> float:
    # 4.2 D5: 8ε(L + R + V t), V = sqrt(2 KE0 / m_min) bounds every speed (KE never grows).
    big_v = math.sqrt(2.0 * ke(m, v) / min(m))
    return 8 * EPS * (max(box) + radius + big_v * t)


def random_state(
    rng: random.Random, n: int
) -> tuple[list[float], float, list[Vec], list[Vec], Vec]:
    """N equal-radius discs, varied masses, placed by rejection with a clear margin."""
    box = (rng.uniform(1.0, 2.0), rng.uniform(1.0, 2.0))
    radius = rng.uniform(0.02, 0.1)
    margin = 0.01  # no start touches a wall or another disc (the engine refuses those)
    p: list[Vec] = []
    while len(p) < n:
        q = (
            rng.uniform(radius + margin, box[0] - radius - margin),
            rng.uniform(radius + margin, box[1] - radius - margin),
        )
        if all(math.dist(q, o) > 2 * radius + margin for o in p):
            p.append(q)
    m = [rng.uniform(0.5, 5.0) for _ in range(n)]
    v = [(rng.uniform(-1.0, 1.0), rng.uniform(-1.0, 1.0)) for _ in range(n)]
    return m, radius, p, v, box


def lattice_state(
    rng: random.Random, side: int, box_l: float, eta: float, speed: float
) -> tuple[list[float], float, list[Vec], list[Vec], Vec]:
    """side² equal discs on a square lattice, equal speeds in seeded random directions."""
    n = side * side
    radius = math.sqrt(eta * box_l * box_l / (n * math.pi))  # η = N π R² / L²
    a = box_l / side
    p = [((ix + 0.5) * a, (iy + 0.5) * a) for iy in range(side) for ix in range(side)]
    v = []
    for _ in range(n):
        th = rng.uniform(0.0, 2.0 * math.pi)
        v.append((speed * math.cos(th), speed * math.sin(th)))
    return [1.0] * n, radius, p, v, (box_l, box_l)


def key(ev: Any) -> tuple[str, int, int | None]:
    return (ev.kind, ev.i, ev.j)


def run(eng: Any, n_ev: int) -> list[Any]:
    out = []
    for _ in range(n_ev):
        ev = eng.step()
        assert ev is not None
        out.append(ev)
    return out


# ---------------------------------------------------------------------------------------
# Cross-check with 4.2 (plan Tolerances (a) and (b))
# ---------------------------------------------------------------------------------------
def test_next_event_matches_4_2_over_1000_random_states() -> None:
    rng = random.Random(4501)
    for _ in range(1000):
        n = rng.randint(2, 8)
        m, radius, p, v, box = random_state(rng, n)
        eng = make_engine(m, radius, p, v, box)
        ev = eng.step()
        ref = sim42(m, radius, p, v, box, 1)
        assert ref.events, "every random state has a next event (walls at least)"
        want = ref.events[0]
        assert ev is not None
        assert key(ev) == (want.kind, want.i, want.j)
        # Same `_pair` on the same Δr, Δv at t = 0 and the same wall formula: the times are
        # computed by identical operations; 1e-12 leaves room for an equivalent rearrangement.
        assert ev.t == pytest.approx(want.t, rel=1e-12, abs=0)
        assert eng.t == ev.t
        # Velocities after: speeds are ≤ √2 m/s; the update formula is 4.2's (D3, e = 1), so
        # agreement is to rounding of a few operations, far inside 1e-12 of the speed scale.
        v_scale = max(math.hypot(*q) for q in v)
        for got, exp in zip(eng.velocities(), want.v_after, strict=True):
            assert abs(got[0] - exp[0]) <= 1e-12 * v_scale
            assert abs(got[1] - exp[1]) <= 1e-12 * v_scale
        # Positions at the event: both extrapolate from t = 0 by v·t; 1e-12 of the box size.
        for got, exp in zip(eng.positions(), ref.positions(want.t), strict=True):
            assert math.dist(got, exp) <= 1e-12 * max(box)
        # Impulse magnitude on disc i: 4.2 reports the vector.
        assert ev.impulse >= 0.0
        assert ev.impulse == pytest.approx(math.hypot(*want.impulse), rel=1e-12, abs=1e-300)
        assert eng.events == 1


@pytest.mark.parametrize(("n", "seed"), [(2, 0), (5, 1), (8, 2), (8, 3)])
def test_sequence_matches_4_2_until_chaotic_divergence(n: int, seed: int) -> None:
    rng = random.Random(seed)
    m, radius, p, v, box = random_state(rng, n)
    n_ev = 400
    ref = sim42(m, radius, p, v, box, n_ev).events
    eng = make_engine(m, radius, p, v, box)
    got = []
    for _ in range(len(ref)):
        ev = eng.step()
        assert ev is not None
        got.append(ev)
    first_diff = next(
        (k for k, (a, b) in enumerate(zip(got, ref, strict=True)) if key(a) != key(b)),
        len(ref),
    )
    print(f"N={n} seed={seed}: first divergence at event {first_diff} of {len(ref)}")
    assert first_diff >= min(K_SEQUENCE, len(ref))
    # Times before the divergence, first 20 events: each engine's time is a sum of ≤ 20
    # contact times, each correct to a few ε, but the positions they start from differ by
    # the chaotic growth above (≤ ~1e-12 L after 20 events at these densities, measured in
    # design); 1e-9 relative is a bound on that, and still catches any wrong formula.
    for a, b in list(zip(got, ref, strict=True))[: min(20, first_diff)]:
        assert a.t == pytest.approx(b.t, rel=1e-9, abs=0)


def test_wall_floor_matches_4_2_on_a_crafted_creeping_disc() -> None:
    # 4.2 D2's wall floor: a wall is a candidate only if the normal speed exceeds 4ε·(|vx| +
    # |vy|). Here vx = 4e-16 m/s towards the right wall, below 4ε·(1 + 4e-16) ≈ 8.9e-16, with
    # the centre 2⁻⁵⁰ m ≈ 8.9e-16 m from contact: with the floor no right-wall event is ever
    # scheduled (4.2 agrees); without it one comes at about 2.2 s, inside the first 6 events.
    radius, box = 0.125, (1.0, 1.0)
    p = [(0.875 - 2.0**-50, 0.5)]
    v = [(4e-16, 1.0)]
    eng = make_engine([1.0], radius, p, v, box)
    got = run(eng, 30)
    ref = sim42([1.0], radius, p, v, box, 30).events
    assert [key(e) for e in got] == [(e.kind, e.i, e.j) for e in ref]
    assert all(e.kind in ("bottom", "top") for e in got)
    for a, b in zip(got, ref, strict=True):
        # Same formula, one disc, times are sums of 30 identical intervals: 1e-12 relative.
        assert a.t == pytest.approx(b.t, rel=1e-12, abs=0)


# ---------------------------------------------------------------------------------------
# R1: one disc between two walls, exact pressure per wall pair
# ---------------------------------------------------------------------------------------
def check_wall_pair(
    events: Sequence[Any],
    vel_before: Sequence[Sequence[Vec]],
    vel_after: Sequence[Sequence[Vec]],
    disc: int,
    m: float,
    v_n: float,
    gap: float,
    axis: int,
) -> None:
    """R1 for disc ``disc`` on the walls of ``axis`` (0: left/right, 1: bottom/top).

    gap = L - 2R, the distance the centre travels between the two walls; v_n = |v| along axis.
    """
    lo, hi = ("left", "right") if axis == 0 else ("bottom", "top")
    hits = [(k, ev) for k, ev in enumerate(events) if ev.i == disc and ev.kind in (lo, hi)]
    assert len(hits) >= 20
    for k, ev in hits:
        # Reflection: the normal component flips sign exactly (negation is exact), the other
        # is untouched, and the reported impulse is 2 m |v_n| = m |Δv_n| (a magnitude, ≥ 0).
        vb, va = vel_before[k][disc], vel_after[k][disc]
        assert va[axis] == -vb[axis]
        assert va[1 - axis] == vb[1 - axis]
        sign = -1.0 if ev.kind == lo else 1.0  # moving towards the wall it hits
        assert sign * vb[axis] > 0.0
        assert ev.impulse == pytest.approx(2.0 * m * v_n, rel=4 * EPS, abs=0)
    # Successive hits on the far wall: spaced by one round trip 2·gap/|v_n|. Times are sums of
    # ≤ 200 rounded intervals: the absolute error in t grows to ~ (number of events)·ε·t, so
    # a spacing (difference of two times) is good to ~ ε·t_end/period ≤ 200ε ≈ 4e-14 relative
    # here; 1e-12 is a 20x margin.
    period = 2.0 * gap / v_n
    far = [ev.t for _, ev in hits if ev.kind == hi]
    for a, b in itertools.pairwise(far):
        assert b - a == pytest.approx(period, rel=1e-12, abs=0)
    near_ = [ev.t for _, ev in hits if ev.kind == lo]
    for a, b in itertools.pairwise(near_):
        assert b - a == pytest.approx(period, rel=1e-12, abs=0)
    # Whole round trips: from the first far-wall hit up to (not including) the last one, every
    # trip contains exactly one hit on each wall, so the summed impulse is trips · 2 · 2m|v_n|
    # (sum of equal terms: fsum is exact to one rounding; 1e-12 relative is generous).
    t0, t1 = far[0], far[-1]
    trips = len(far) - 1
    window = [ev.impulse for _, ev in hits if t0 <= ev.t < t1]
    assert len(window) == 2 * trips
    total = math.fsum(window)
    assert total == pytest.approx(trips * 2.0 * 2.0 * m * v_n, rel=1e-12, abs=0)
    # Time-averaged force on one wall = m v_n² / gap (R1), over the same whole trips.
    force_per_wall = (total / 2.0) / (t1 - t0)
    assert force_per_wall == pytest.approx(m * v_n * v_n / gap, rel=1e-12, abs=0)


def run_recording(eng: Any, n_ev: int) -> tuple[list[Any], list[list[Vec]], list[list[Vec]]]:
    events, before, after = [], [], []
    for _ in range(n_ev):
        vb = eng.velocities()
        ev = eng.step()
        assert ev is not None
        events.append(ev)
        before.append(vb)
        after.append(eng.velocities())
    return events, before, after


@pytest.mark.parametrize(("vx", "vy"), [(0.75, 0.3), (-1.3, 0.55), (0.4, -1.1)])
def test_r1_one_disc_exact_wall_impulses_and_spacing(vx: float, vy: float) -> None:
    m, radius, box = 2.5, 0.125, (2.0, 1.5)
    eng = make_engine([m], radius, [(0.7, 0.9)], [(vx, vy)], box)
    events, before, after = run_recording(eng, 200)
    assert all(ev.kind != "pair" and ev.j is None for ev in events)
    check_wall_pair(events, before, after, 0, m, abs(vx), box[0] - 2 * radius, 0)
    check_wall_pair(events, before, after, 0, m, abs(vy), box[1] - 2 * radius, 1)
    assert eng.pair_events == 0
    assert eng.kinetic_energy() == 0.5 * m * (vx * vx + vy * vy)  # walls only flip signs


def test_r1_two_discs_in_separate_lanes_never_touch() -> None:
    # Horizontal lanes |Δy| = 0.5 > σ = 0.25: the discs pass each other without touching, so
    # each obeys R1 on the left/right walls on its own.
    m, radius, box = (1.0, 3.0), 0.125, (2.0, 1.0)
    eng = make_engine(m, radius, [(0.5, 0.25), (1.5, 0.75)], [(0.9, 0.0), (-0.35, 0.0)], box)
    events, before, after = run_recording(eng, 200)
    assert all(ev.kind in ("left", "right") for ev in events)
    check_wall_pair(events, before, after, 0, m[0], 0.9, box[0] - 2 * radius, 0)
    check_wall_pair(events, before, after, 1, m[1], 0.35, box[0] - 2 * radius, 0)
    # Vertical lanes for the bottom/top walls.
    eng = make_engine(m, radius, [(0.25, 0.3), (1.75, 0.6)], [(0.0, -0.8), (0.0, 1.1)], (2.0, 1.0))
    events, before, after = run_recording(eng, 200)
    assert all(ev.kind in ("bottom", "top") for ev in events)
    check_wall_pair(events, before, after, 0, m[0], 0.8, 1.0 - 2 * radius, 1)
    check_wall_pair(events, before, after, 1, m[1], 1.1, 1.0 - 2 * radius, 1)
    assert eng.pair_events == 0


# ---------------------------------------------------------------------------------------
# G1-G3 over a long run; contact at every event; stale entries and the heap
# ---------------------------------------------------------------------------------------
def test_conservation_and_overlap_over_100000_events_at_n100() -> None:
    m, radius, p, v, box = lattice_state(random.Random(4502), 10, 1.0, 0.05, 1.0)
    eng = make_engine(m, radius, p, v, box)
    ke0 = ke(m, v)
    n_ev = 100_000
    prev: Any = None
    repeats = 0
    for _ in range(n_ev):
        ev = eng.step()
        assert ev is not None
        if prev is not None and ev.kind == "pair" and key(ev) == key(prev) and ev.t == prev.t:
            repeats += 1  # an elastic pair separates after its collision: never twice at once
        prev = ev
    assert repeats == 0
    assert eng.events == n_ev
    ke_end = ke(m, eng.velocities())  # recomputed here, not the engine's own total
    # G1 (plan D6, as 4.2 D10): 8ε per event of KE0, the rounding of each velocity update.
    assert abs(ke_end - ke0) <= 8 * EPS * (n_ev + 1) * ke0
    assert abs(eng.kinetic_energy() - ke_end) <= 8 * EPS * ke0  # two fsums of the same values
    # G3 per pair event: the plan's 8ε·(events + 1) with events = 1, i.e. 16ε of the pair's
    # momentum (or angular momentum) scale: J n̂ is added to one disc and taken from the other
    # with a few roundings each, all of size ≤ ε of quantities bounded by that scale.
    assert 0.0 <= eng.max_pair_momentum_ratio <= 16 * EPS
    assert 0.0 <= eng.max_pair_angular_ratio <= 16 * EPS
    # G2: the deepest overlap after any event, against 4.2's δ_g at the end time.
    assert 0.0 <= eng.max_overlap <= delta_g(m, radius, v, box, eng.t)
    assert eng.pair_events > 0.3 * n_ev  # η = 0.05 with 100 discs: pair events are common
    assert sum(eng.pair_collisions) == 2 * eng.pair_events
    assert eng.stale_skipped > 0


def test_every_event_is_a_contact_and_pair_invariants_hold_when_measured_here() -> None:
    m, radius, p, v, box = lattice_state(random.Random(4503), 6, 1.0, 0.2, 1.0)
    m = [1.0 + (k % 3) for k in range(len(m))]  # unequal masses: 1, 2, 3 kg
    eng = make_engine(m, radius, p, v, box)
    ke0 = ke(m, v)
    c = (box[0] / 2, box[1] / 2)
    worst_p = worst_l = deepest = 0.0
    n_ev = 3000
    for _ in range(n_ev):
        vb: list[Vec] = eng.velocities()
        ev = eng.step()
        assert ev is not None
        q: list[Vec] = eng.positions()
        va: list[Vec] = eng.velocities()
        tol_contact = delta_g(m, radius, v, box, ev.t)
        if ev.kind == "pair":
            i, j = ev.i, ev.j
            assert j is not None
            assert i < j
            # At a pair event the centres are σ apart (contact), to δ_g: a stale pair applied
            # when the discs are apart fails here.
            assert abs(math.dist(q[i], q[j]) - 2 * radius) <= tol_contact
            scale = m[i] * math.hypot(*vb[i]) + m[j] * math.hypot(*vb[j])
            for ax in (0, 1):
                dp = (m[i] * va[i][ax] + m[j] * va[j][ax]) - (m[i] * vb[i][ax] + m[j] * vb[j][ax])
                worst_p = max(worst_p, abs(dp) / scale)

            def lz(k: int, w: Sequence[Vec], q: Sequence[Vec] = q) -> float:
                return m[k] * ((q[k][0] - c[0]) * w[k][1] - (q[k][1] - c[1]) * w[k][0])

            lever = sum(m[k] * math.dist(q[k], c) * math.hypot(*vb[k]) for k in (i, j))
            dl = (lz(i, va) + lz(j, va)) - (lz(i, vb) + lz(j, vb))
            worst_l = max(worst_l, abs(dl) / lever)
            # Impulse magnitude = m_i |Δv_i| (the pair impulse on disc i).
            dvi = math.hypot(va[i][0] - vb[i][0], va[i][1] - vb[i][1])
            assert ev.impulse == pytest.approx(m[i] * dvi, rel=1e-12, abs=1e-15 * scale)
            # Only the two discs change velocity.
            assert all(va[k] == vb[k] for k in range(len(m)) if k not in (i, j))
        else:
            # At a wall event the disc touches that wall, to δ_g.
            x, y = q[ev.i]
            gap = {
                "left": x - radius,
                "right": box[0] - radius - x,
                "bottom": y - radius,
                "top": box[1] - radius - y,
            }[ev.kind]
            assert abs(gap) <= tol_contact
            assert all(va[k] == vb[k] for k in range(len(m)) if k != ev.i)
        # Overlap after the event, all pairs and walls, measured here (O(N²), N = 36).
        for a in range(len(q)):
            x, y = q[a]
            deepest = max(deepest, radius - x, radius - y, x + radius - box[0], y + radius - box[1])
            for b in range(a + 1, len(q)):
                deepest = max(deepest, 2 * radius - math.dist(q[a], q[b]))
    # Measured here, the test adds its own products and sums (~ 4 more roundings each) to the
    # engine's: 32ε as 4.2's R1 test, a 2x margin over the 16ε the engine itself must meet.
    assert worst_p <= 32 * EPS
    assert worst_l <= 32 * EPS
    bound = delta_g(m, radius, v, box, eng.t)
    assert deepest <= bound
    assert eng.max_overlap <= bound
    assert eng.max_overlap >= deepest - 8 * EPS  # the engine's measure sees what we see
    assert abs(ke(m, eng.velocities()) - ke0) <= 8 * EPS * (n_ev + 1) * ke0


def test_stale_entries_are_skipped_and_the_heap_stays_bounded() -> None:
    m, radius, p, v, box = lattice_state(random.Random(4504), 5, 1.0, 0.15, 1.0)
    n = len(m)
    eng = make_engine(m, radius, p, v, box)
    run(eng, 10_000)
    assert eng.stale_skipped > 0
    # Live entries: at most one per pair per scheduling of either disc that is still current
    # (≤ 2 per pair, allowing both discs of a pair event to push it) and two walls per disc.
    # The plan rebuilds the heap when stale entries outnumber live ones three to one, so it
    # holds ≤ 4·live, plus one event's pushes before the rebuild check (≤ 2(N - 1) + 4).
    live = n * (n - 1) + 2 * n
    bound = 4 * live + 2 * (n - 1) + 4
    assert 0 < eng.heap_peak <= bound
    # Without the rebuild, 10,000 events each pushing O(N) entries would leave ~10⁵ entries,
    # far above this bound (N = 25: bound = 2,552).
    assert isinstance(eng.heap_peak, int)


# ---------------------------------------------------------------------------------------
# Scale invariance (τ scale-free, plan D1)
# ---------------------------------------------------------------------------------------
def test_scale_invariance_power_of_two_scaling_gives_identical_events() -> None:
    # Powers of two (2⁻²⁷ ≈ 7.5e-9 in length, 2¹⁰ = 1024 in speed, so time × 2⁻³⁷ ≈ 7.3e-12)
    # scale every +, −, ×, /, √ exactly while nothing under- or overflows (lengths ~1e-9 m,
    # squares ~1e-18 m², speeds ~1e3 m/s): a scale-free engine must then give the same events
    # and the times scaled exactly. Any divergence is the engine's (a fixed scale such as a
    # 1 s floor in τ), never rounding. The unscaled run has ~1e-2 s between events, the
    # scaled one ~1e-13 s, where a 1 s floor would make τ ≈ 9e-16 s (about 1 % of an
    # interval) and merge and reorder near events.
    m, radius, p, v, box = lattice_state(random.Random(4505), 5, 1.0, 0.25, 1.0)
    m = m[:20]
    p, v = p[:20], v[:20]  # N = 20, η ≈ 0.2 (dense-ish)
    sl, sv = 2.0**-27, 2.0**10
    st = sl / sv
    a = make_engine(m, radius, p, v, box)
    b = make_engine(
        m,
        radius * sl,
        [(x * sl, y * sl) for x, y in p],
        [(x * sv, y * sv) for x, y in v],
        (box[0] * sl, box[1] * sl),
    )
    assert b.t_scale == a.t_scale * st
    n_ev = 1000
    ea, eb = run(a, n_ev), run(b, n_ev)
    assert [key(e) for e in ea] == [key(e) for e in eb]
    assert a.simultaneous_events == b.simultaneous_events
    for x, y in zip(ea, eb, strict=True):
        assert y.t == x.t * st  # exact scaling (see above)
        assert y.simultaneous == x.simultaneous
    assert b.tau(sv) == a.tau(1.0) * st


def test_scale_invariance_decimal_factors_agree_until_chaos() -> None:
    # The plan's literal factors (lengths × 1e-8, speeds × 1e3) round the start differently,
    # so the two runs separate chaotically like the 4.2 cross-check: same events for at
    # least K_SEQUENCE events (with τ carrying a 1 s floor the scaled run merges events far
    # earlier), and times scaled to 1e-9 relative over the first 20.
    m, radius, p, v, box = lattice_state(random.Random(4505), 5, 1.0, 0.25, 1.0)
    m, p, v = m[:20], p[:20], v[:20]
    sl, sv = 1e-8, 1e3
    st = sl / sv
    a = make_engine(m, radius, p, v, box)
    b = make_engine(
        m,
        radius * sl,
        [(x * sl, y * sl) for x, y in p],
        [(x * sv, y * sv) for x, y in v],
        (box[0] * sl, box[1] * sl),
    )
    ea, eb = run(a, 400), run(b, 400)
    first_diff = next(
        (k for k, (x, y) in enumerate(zip(ea, eb, strict=True)) if key(x) != key(y)), 400
    )
    print(f"decimal scaling: first divergence at event {first_diff}")
    assert first_diff >= K_SEQUENCE
    for x, y in list(zip(ea, eb, strict=True))[:20]:
        assert y.t == pytest.approx(x.t * st, rel=1e-9, abs=0)


# ---------------------------------------------------------------------------------------
# Hand checks: elastic equal-mass collisions
# ---------------------------------------------------------------------------------------
def test_head_on_equal_masses_exchange_velocities() -> None:
    eng = make_engine(
        [1.0, 1.0], 0.1, [(1.0, 1.0), (3.0, 1.0)], [(1.0, 0.0), (-1.0, 0.0)], (4.0, 2.0)
    )
    ev = eng.step()
    assert ev is not None
    assert key(ev) == ("pair", 0, 1)
    # Gap 2 - σ = 1.8 m closed at 2 m/s: t = 0.9 s (exact to a few ε of the root).
    assert ev.t == pytest.approx(0.9, rel=8 * EPS, abs=0)
    w = eng.velocities()
    # dy = 0 exactly, so n̂ = (1, 0) exactly and u = 2: J = 2 μ u = 2 exactly.
    assert w[0] == pytest.approx((-1.0, 0.0), rel=0, abs=4 * EPS)
    assert w[1] == pytest.approx((1.0, 0.0), rel=0, abs=4 * EPS)
    assert ev.impulse == pytest.approx(2.0, rel=4 * EPS, abs=0)


def test_off_centre_equal_masses_leave_at_right_angles() -> None:
    # Impact parameter b = σ/2: at contact the line of centres is at θ = asin(1/2) = 30° to
    # the incoming velocity. The target leaves along it at v cos 30°, the projectile at
    # v sin 30° perpendicular to it (equal masses, elastic, target at rest).
    radius = 0.1
    sigma = 2 * radius
    v0 = 1.0
    eng = make_engine(
        [1.0, 1.0],
        radius,
        [(0.5, 1.0), (2.0, 1.0 + sigma / 2)],
        [(v0, 0.0), (0.0, 0.0)],
        (4.0, 2.0),
    )
    ev = eng.step()
    assert ev is not None
    assert key(ev) == ("pair", 0, 1)
    w1, w2 = eng.velocities()
    c30, s30 = math.sqrt(3.0) / 2.0, 0.5
    # Far from a graze (sin θ = 1/2, the discriminant 0.75 σ² v²): the contact normal carries
    # a few ε, doubled by the update; 1e-12 of v is a wide margin.
    tol = 1e-12 * v0
    assert abs(dot(w1, w2)) <= tol * v0
    assert math.hypot(*w2) == pytest.approx(v0 * c30, rel=1e-12, abs=0)
    assert math.hypot(*w1) == pytest.approx(v0 * s30, rel=1e-12, abs=0)
    assert w2 == pytest.approx((v0 * c30 * c30, v0 * c30 * s30), rel=0, abs=tol)
    assert w1 == pytest.approx((v0 * s30 * s30, -v0 * s30 * c30), rel=0, abs=tol)


# ---------------------------------------------------------------------------------------
# Refusals at the boundary
# ---------------------------------------------------------------------------------------
GOOD: dict[str, Any] = {
    "masses": [1.0, 1.0],
    "radius": 0.1,
    "positions": [(0.5, 0.5), (1.5, 0.5)],
    "velocities": [(1.0, 0.0), (0.0, 1.0)],
    "box": (2.0, 1.0),
}


def test_a_valid_start_is_accepted() -> None:
    eng = GasEngine(**GOOD)
    assert eng.t == 0.0
    assert eng.events == 0


@pytest.mark.parametrize(
    "change",
    [
        {"positions": [(0.5, 0.5), (0.69, 0.5)]},  # centres 0.19 < σ = 0.2: overlap
        {"positions": [(0.5, 0.5), (0.7, 0.5)]},  # centres exactly σ apart: touching
        {"positions": [(0.1, 0.5), (1.5, 0.5)]},  # touching the left wall (x = R)
        {"positions": [(0.05, 0.5), (1.5, 0.5)]},  # through the left wall
        {"positions": [(0.5, 0.95), (1.5, 0.5)]},  # through the top wall
        {"positions": [(math.nan, 0.5), (1.5, 0.5)]},
        {"positions": [(0.5, math.inf), (1.5, 0.5)]},
        {"velocities": [(math.nan, 0.0), (0.0, 1.0)]},
        {"velocities": [(1.0, 0.0), (0.0, -math.inf)]},
        {"masses": [], "positions": [], "velocities": []},  # zero discs
    ],
)
def test_invalid_starts_are_refused(change: dict[str, Any]) -> None:
    # The interface fixes the exception type, not its wording (the builder's choice).
    with pytest.raises(ValueError):  # noqa: PT011
        GasEngine(**{**GOOD, **change})


def test_heap_compaction_never_changes_the_event_sequence(monkeypatch: pytest.MonkeyPatch) -> None:
    """Review finding: dropping a live entry while compacting went unnoticed, because such an
    entry is usually far in the future and turns stale before it fires. Reference: the same
    start run with compaction switched off (a huge ratio). Compaction only removes stale entries,
    which are skipped anyway, so the two runs must apply bitwise the same events."""
    from simforge.physics.kinetic import engine_gas

    state = lattice_state(random.Random(11), 6, 1.0, 0.2, 1.0)
    with_compaction = make_engine(*state)
    events = run(with_compaction, 10_000)
    monkeypatch.setattr(engine_gas, "COMPACT_RATIO", 10**9)
    without = make_engine(*state)
    reference = run(without, 10_000)
    assert [(e.t, *key(e)) for e in events] == [(e.t, *key(e)) for e in reference]
    assert with_compaction.heap_peak < without.heap_peak  # compaction did run


def scheduled_pairs(eng: Any, k: int) -> list[tuple[float, float, int, int]]:
    """Every live pair candidate of disc k in the queue: (time, closing speed, i, j)."""
    live = [e for e in eng._heap if e[4] >= 0 and k in (e[3], e[4]) and eng._valid(e)]
    return sorted((e[0], e[2], e[3], e[4]) for e in live)


def pairs_by_42(eng: Any, k: int, skip: int | None) -> list[tuple[float, float, int, int]]:
    """The same candidates from 4.2's ``_pair``, one ordered pair at a time."""
    r, v = eng.positions(), eng.velocities()
    out = []
    for o in range(eng.n):
        if o in (k, skip):
            continue
        a, b = min(k, o), max(k, o)
        hit = engine_discs._pair(
            (r[b][0] - r[a][0], r[b][1] - r[a][1]),
            (v[b][0] - v[a][0], v[b][1] - v[a][1]),
            2.0 * eng.radius,
            abs(v[a][0]) + abs(v[a][1]),
            abs(v[b][0]) + abs(v[b][1]),
        )
        if hit is not None:
            out.append((eng.t + hit[0], hit[1], a, b))
    return sorted(out)


@pytest.mark.parametrize("packing", [0.02, 0.4])
def test_the_written_out_pair_formula_is_42s_to_the_last_bit(packing: float) -> None:
    """The queue engine writes 4.2's contact formula out in its inner loop, for speed. After
    every event, what it queued for the discs that moved must equal (==, no tolerance) what
    4.2's own function gives for the same positions and velocities, and the overlap it records
    must be the largest found by looking at every distance again."""
    state = lattice_state(random.Random(5), 5, 1.0, packing, 1.0)
    eng = make_engine(*state)
    found = 0
    worst = 0.0
    sigma = 2.0 * eng.radius
    for _ in range(600):
        ev = eng.step()
        moved = [ev.i] if ev.j is None else [ev.i, ev.j]
        r = eng.positions()
        for k in moved:
            queued = scheduled_pairs(eng, k)
            assert queued == pairs_by_42(eng, k, None)
            found += len(queued)
            others = [r[o] for o in range(eng.n) if o != k]
            near = min((x - r[k][0]) ** 2 + (y - r[k][1]) ** 2 for x, y in others)
            worst = max(worst, sigma - math.sqrt(near))
            for at, length in zip(r[k], eng.box, strict=True):
                worst = max(worst, eng.radius - at, at + eng.radius - length)
        assert eng.max_overlap == worst
    assert found > 500  # the comparison had something to compare


def test_a_pair_already_in_contact_and_approaching_is_queued_for_now() -> None:
    """The branch rounding can reach: centres a hair closer than two radii. 4.2 collides them at
    once; the written-out formula must give the same time and closing speed."""
    eng = make_engine([1.0, 1.0], 0.5, [(2.0, 2.0), (3.5, 2.0)], [(1.0, 0.1), (-1.0, 0.0)], (9, 9))
    eng.x[1] = 3.0 - 1e-15
    for k in (0, 1):
        eng._heap.clear()
        eng._schedule(k)
        queued = scheduled_pairs(eng, k)
        assert queued == pairs_by_42(eng, k, None)
        assert [q[0] for q in queued] == [eng.t]


def test_the_written_out_formula_keeps_42s_rounding_rules() -> None:
    """Random pairs almost never reach the rounding branches, so these are built to: grazing
    passes (the discriminant near 0), centres at or a hair inside contact, and closing speeds
    near the rounding floor that decides "approaching". Same comparison, still exact."""
    rng = random.Random(9)
    outcomes = {"queued": 0, "queued now": 0, "not queued": 0}
    for case in range(6000):
        eng = make_engine([1.0, 1.0], 0.5, [(4.0, 4.0), (6.0, 4.0)], [(0.0, 0.0)] * 2, (9, 9))
        ulps = rng.randint(-20, 20) * EPS
        drift = rng.uniform(-1.0, 1.0)  # shared by both discs: it sets the rounding floor
        if case % 3 == 0:  # grazing: the paths pass one diameter apart, give or take rounding
            eng.y[1] = 4.0 + 1.0 + ulps
            v0, v1 = (1.0 + drift, 0.0), (drift, 0.0)
        elif case % 3 == 1:  # touching, or overlapping by rounding, at any closing speed
            eng.x[1] = 5.0 + ulps
            across = rng.choice([0.0, 1.0])  # 1: sliding past each other while in contact
            v0, v1 = (drift + 10.0 ** rng.uniform(-17, 0), across), (drift, 0.0)
        else:  # apart, hardly closing
            v0, v1 = (drift + rng.randint(-20, 20) * EPS, 0.0), (drift, 0.0)
        for k, (vx, vy) in enumerate((v0, v1)):
            eng.vx[k], eng.vy[k], eng.speed[k] = vx, vy, abs(vx) + abs(vy)
        for k in (0, 1):
            eng._heap.clear()
            eng._schedule(k)
            queued = scheduled_pairs(eng, k)
            assert queued == pairs_by_42(eng, k, None)
        now = bool(queued) and queued[0][0] == eng.t
        outcomes["queued now" if now else "queued" if queued else "not queued"] += 1
    assert min(outcomes.values()) > 300, outcomes  # every branch was reached
