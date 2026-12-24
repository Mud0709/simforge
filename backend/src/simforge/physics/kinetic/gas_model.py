"""One run of the kinetic-theory gas (roadmap 4.5): start, engine, statistics and checks.

Pure computation: no HTTP, no database. The API layer validates the request
(:class:`gas_schemas.GasRequest`) and adds run metadata and persistence.

Labels (plan D6): G1-G3 are engineering bounds on rounding, as in 4.2; G4 is shown, never
pass/fail; G5 and G6 are statistical tests at stated false-alarm rates with fixed seeds.
"""

# ruff: noqa: RUF001, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from scipy import stats

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.physics.kinetic.engine_gas import EPS, GasEngine
from simforge.physics.kinetic.gas_schemas import (
    K_B,
    GasRequest,
    lattice,
    packing_fraction,
    reachable,
)
from simforge.physics.kinetic.speed_law import FloatArray, finite_n_cdf, finite_n_pdf, mb_pdf

MODEL_INFO = ModelInfo(
    id="physics.kinetic.gas",
    version="1.1.0",
    name="Kinetic-theory gas of hard discs",
    description="Up to 200 perfectly elastic hard discs in a box, run event by event. Pressure "
    "comes from the momentum given to the walls, temperature from the kinetic energy; the "
    "speeds are tested against the exact finite-N law.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "radius": "m",
    "length": "m",
    "area": "m²",
    "time": "s",
    "speed": "m/s",
    "energy": "J",
    "temperature": "K",
    "pressure": "N/m (2-D: force per length)",
    "z": "dimensionless (P A′/(N k_B T))",
    "eta": "dimensionless",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="hard_elastic_discs",
        statement="Discs are rigid, smooth and perfectly elastic (e = 1 between discs and at the "
        "walls): kinetic energy is conserved, so the gas never jams and needs no resting-contact "
        "rule.",
    ),
    Assumption(
        id="two_dimensions",
        statement="The gas is two-dimensional: each disc has two degrees of freedom, so its mean "
        "kinetic energy is k_B T (not 3/2 k_B T as in IB's 3-D gas), and pressure is a force "
        "per unit length of wall.",
    ),
    Assumption(
        id="ergodicity",
        statement="Equilibrium statistics assume the motion explores the whole energy surface "
        "(ergodicity). This is assumed, not proved; the run discards the start until every disc "
        "has had 10 collisions with other discs.",
    ),
    Assumption(
        id="reachable_area",
        statement="Pressure, density and η′ use the region the centres can reach: A′ = (L_x − 2R)"
        "(L_y − 2R) and its perimeter. With this convention discs that never meet give Z = 1 "
        "exactly, so any departure is caused by the collisions between discs.",
    ),
    Assumption(
        id="radius_model_choice",
        statement="The disc radius is a model choice of the order of an atom's size, not a "
        "measured property; the masses of the presets are argon's and helium's.",
    ),
]

# Work model (measured 2026-12-10, 4-core cloud x86_64, CPython 3.12, 10 runs from N = 40 to 200,
# η′ = 0.001 to 0.4, fit within about 15 %): a run takes about max_events × (EVENT_BASE +
# N (1 + q)) µs. Each event reschedules one disc against all N (two after a pair collision, so
# 1 + q, with q the share of pair events), plus a fixed bookkeeping cost. q is estimated before
# the run as r/(1 + r), r = PAIR_WALL_COEFF √(N η′): pair rate over wall rate grows as the
# number of discs across the box, n·2R·L ∝ √(N η′) (measured q: 0.37 at η′ = 0.0011, 0.89 at
# 0.4, N = 200; r/√(Nη′) was 0.9-1.25, so 1.3 over-estimates q). A square box has the fewest
# wall hits, so for an elongated box q is expected (not measured) to be over-estimated too.
EVENT_BASE = 20
PAIR_WALL_COEFF = 1.3
# The limit is the costliest preset's work (same_speed, 12,886,191), rounded up: no request
# costs more than a preset, about 13-14 s on the machine above. Raising it lengthens the worst
# request; lowering it below a preset would refuse that preset. Since 2026-12-24 the same work
# takes about half the time (the pair formula is written out in the engine's loop): these
# constants still rank requests and keep the limit, but a unit is now well under 1 µs.
WORK_LIMIT_GAS = 12_900_000
BLOCKS = 20
EQUILIBRATION_COLLISIONS = 10  # pair collisions every disc must have before statistics (D5)
SPACING_COLLISIONS = 5  # pair collisions per disc, on average, between speed snapshots (D5)
K_MIN = 200


def mass_ratio_factor(masses: list[float]) -> float:
    """(m₁ + m₂)² / (4 m₁ m₂) for the lightest and heaviest species (1 for one species).

    A head-on elastic collision passes at most 4 m₁ m₂ / (m₁ + m₂)² of the energy between
    unequal masses, so speeds decorrelate more slowly. Equilibration and sample spacing are
    multiplied by this factor. A heuristic, not derived, and not a full fix (measured
    2026-12-10 at the largest accepted event count): 3 + 3 discs at mass ratio 50 went from a
    failed speed test (p = 3.5e-5) to a pass; 2 + 2 at ratio 30 improved (p 2e-6 to 4e-4) but
    still fails; 1 + 1 at ratio 99 now has too few samples for a test instead of failing.
    Single-species runs are unchanged (factor 1).
    """
    lo, hi = min(masses), max(masses)
    return (lo + hi) ** 2 / (4.0 * lo * hi)


K_MAX = 2_000  # per species
ALPHA = 1e-3
HIST_BINS = 40
FRAMES = 100
G3_BOUND = 16.0 * EPS  # per pair event: a handful of roundings (slice 1's measured scale)
B3_COEFF = 3.128  # B₃ ρ² = (4/3 − √3/π)·(2η′)² ≈ 3.128 η′² for hard discs (cited)


def pair_share_estimate(n: int, eta: float) -> float:
    """q̂ = r/(1 + r), r = PAIR_WALL_COEFF √(N eta): the expected share of pair events."""
    r = PAIR_WALL_COEFF * math.sqrt(n * eta)
    return r / (1.0 + r)


def event_cost(request: GasRequest) -> float:
    """Work units (about 1 µs each on the measuring machine) per event: EVENT_BASE + N (1 + q̂)."""
    n = request.n
    eta = packing_fraction(n, request.radius, request.box_width, request.box_height)
    return EVENT_BASE + n * (1.0 + pair_share_estimate(n, eta))


def work_cost(request: GasRequest) -> int:
    return math.ceil(request.max_events * event_cost(request))


@dataclass
class SpeciesResult:
    mass: float
    count: int
    temperature: float | None
    speed_samples: list[float]
    ks_statistic: float | None
    ks_pvalue: float | None


@dataclass
class Histogram:
    edges: list[float]
    counts: list[int]
    finite_n: list[float]
    maxwell_boltzmann: list[float]


@dataclass
class GasComputation:
    n: int
    eta: float
    area: float
    perimeter: float
    ke0: float
    ke_end: float
    temperature: float
    events: int
    pair_events: int
    simultaneous_events: int
    t_end: float
    equilibrated: bool
    t_equilibrated: float | None
    pair_collisions_per_disc: float
    z: float | None
    z_se: float | None
    z_virial: float
    z_henderson: float
    block_t: list[tuple[float, float]]
    block_z: list[float]
    block_temperature: list[list[float]]
    species: list[SpeciesResult]
    histograms: list[Histogram]
    frame_t: list[float]
    frame_x: list[list[float]]
    frame_y: list[list[float]]
    disc_species: list[int]
    checks: list[ValidationCheck] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    elapsed_ms: float = 0.0


def starting_state(
    request: GasRequest,
) -> tuple[
    list[float],
    list[int],
    list[tuple[float, float]],
    list[tuple[float, float]],
    np.random.Generator,
]:
    """Plan D4: a lattice, a seeded species shuffle, seeded velocities rescaled to N k_B T₀.
    Returns (masses, species of each disc, positions, velocities, the generator, for later
    draws)."""
    n, rad = request.n, request.radius
    lx, ly = request.box_width, request.box_height
    rng = np.random.Generator(np.random.PCG64(request.seed))
    labels = np.repeat(np.arange(len(request.species)), [s.count for s in request.species])
    labels = rng.permutation(labels)
    sp = [int(k) for k in labels]
    masses = [request.species[k].mass for k in sp]
    cols, _, hx, hy = lattice(n, rad, lx, ly)
    pos = [(rad + (k % cols + 0.5) * hx, rad + (k // cols + 0.5) * hy) for k in range(n)]
    kt = K_B * request.temperature
    if request.start == "equal_speeds":
        angles = rng.uniform(0.0, 2.0 * math.pi, n)
        vel = [
            (math.sqrt(2.0 * kt / m) * math.cos(a), math.sqrt(2.0 * kt / m) * math.sin(a))
            for m, a in zip(masses, angles, strict=True)
        ]
    else:
        comps = rng.standard_normal((n, 2))
        vel = [
            (math.sqrt(kt / m) * float(c[0]), math.sqrt(kt / m) * float(c[1]))
            for m, c in zip(masses, comps, strict=True)
        ]
    ke = math.fsum(0.5 * m * (a * a + b * b) for m, (a, b) in zip(masses, vel, strict=True))
    scale = math.sqrt(n * kt / ke)
    vel = [(a * scale, b * scale) for a, b in vel]
    return masses, sp, pos, vel, rng


def run(request: GasRequest) -> GasComputation:
    try:
        WorkBudget(WORK_LIMIT_GAS).charge(work_cost(request))  # refuses before any work
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"the run needs about {work_cost(request):,} units of work (max_events × "
            f"{event_cost(request):.1f} per event for {request.n} discs at this packing), above "
            f"the limit {WORK_LIMIT_GAS:,}: lower max_events to at most "
            f"{math.floor(WORK_LIMIT_GAS / event_cost(request)):,} or use fewer discs"
        ) from err

    started = time.perf_counter()
    n, rad = request.n, request.radius
    lx, ly = request.box_width, request.box_height
    n_species = len(request.species)
    masses, sp, pos, vel, rng = starting_state(request)
    engine = GasEngine(masses, rad, pos, vel, (lx, ly))
    area, perimeter = reachable(rad, lx, ly)
    eta = packing_fraction(n, rad, lx, ly)
    ke0 = engine.kinetic_energy()
    temperature = ke0 / (n * K_B)

    disc_ke = [0.5 * m * (a * a + b * b) for m, (a, b) in zip(masses, vel, strict=True)]
    ke_species = [math.fsum(disc_ke[k] for k in range(n) if sp[k] == s) for s in range(n_species)]
    factor = mass_ratio_factor([spec.mass for spec in request.species])
    equilibration = math.ceil(EQUILIBRATION_COLLISIONS * factor)
    spacing = math.ceil(SPACING_COLLISIONS * factor * n)
    below = n  # discs with fewer than `equilibration` pair collisions
    t_eq: float | None = None
    ev_t: list[float] = []
    ev_ke: list[list[float]] = [[] for _ in range(n_species)]
    wall_t: list[float] = []
    wall_imp: list[float] = []
    samples: list[list[float]] = [[] for _ in range(n_species)]
    snapshot_speeds: list[list[float]] = [[] for _ in range(n_species)]
    last_sum = 0
    frame_every = max(request.max_events // FRAMES, 1)
    frame_t = [0.0]
    frame_x = [[p[0] for p in pos]]
    frame_y = [[p[1] for p in pos]]

    for count in range(1, request.max_events + 1):
        ev = engine.step()
        if ev is None:  # every disc at rest: impossible with KE₀ > 0, kept for safety
            break
        if ev.j is not None:
            for k in (ev.i, ev.j):
                vx, vy = engine.vx[k], engine.vy[k]
                new = 0.5 * masses[k] * (vx * vx + vy * vy)
                ke_species[sp[k]] += new - disc_ke[k]
                disc_ke[k] = new
                if engine.pair_collisions[k] == equilibration:
                    below -= 1
            if count % 10_000 == 0:  # re-sum to keep rounding drift out of the time averages
                ke_species = [
                    math.fsum(disc_ke[k] for k in range(n) if sp[k] == s) for s in range(n_species)
                ]
        if t_eq is None and below == 0:
            t_eq = ev.t
            last_sum = sum(engine.pair_collisions)
            ev_t.append(ev.t)
            for s in range(n_species):
                ev_ke[s].append(ke_species[s])
        elif t_eq is not None:
            ev_t.append(ev.t)
            for s in range(n_species):
                ev_ke[s].append(ke_species[s])
            if ev.j is None:
                wall_t.append(ev.t)
                wall_imp.append(ev.impulse)
            total = sum(engine.pair_collisions) if ev.j is not None else last_sum
            if total - last_sum >= spacing:
                last_sum = total
                k = int(rng.integers(n))
                s = sp[k]
                if len(samples[s]) < K_MAX:
                    samples[s].append(math.hypot(engine.vx[k], engine.vy[k]))
                for q in range(n):
                    snapshot_speeds[sp[q]].append(math.hypot(engine.vx[q], engine.vy[q]))
        if count % frame_every == 0 and len(frame_t) <= FRAMES:
            here = engine.positions()
            frame_t.append(ev.t)
            frame_x.append([p[0] for p in here])
            frame_y.append([p[1] for p in here])

    t_end = engine.t
    ke_end = engine.kinetic_energy()
    # The window after equilibration must be far longer than rounding, or the 20 block edges
    # could collapse onto one float (a zero block duration).
    equilibrated = t_eq is not None and t_end - t_eq > 1e3 * BLOCKS * EPS * t_end

    block_t: list[tuple[float, float]] = []
    block_z: list[float] = []
    block_temp: list[list[float]] = [[] for _ in range(n_species)]
    z = z_se = None
    if equilibrated and t_eq is not None:
        edges = np.linspace(t_eq, t_end, BLOCKS + 1)
        wt = np.asarray(wall_t)
        wi = np.asarray(wall_imp)
        cum = np.concatenate(([0.0], np.cumsum(wi)))
        idx = np.searchsorted(wt, edges, side="right")
        et = np.asarray(ev_t)
        for b in range(BLOCKS):
            t0, t1 = float(edges[b]), float(edges[b + 1])
            dur = t1 - t0
            block_t.append((t0, t1))
            impulse = float(cum[idx[b + 1]] - cum[idx[b]])
            pressure = impulse / (dur * perimeter)
            block_z.append(pressure * area / (n * K_B * temperature))
            for s in range(n_species):
                block_temp[s].append(
                    _time_average(et, np.asarray(ev_ke[s]), t0, t1)
                    / (request.species[s].count * K_B)
                )
        zb = np.asarray(block_z)
        z = float(np.mean(zb))
        z_se = float(np.std(zb, ddof=1)) / math.sqrt(BLOCKS)

    species_results: list[SpeciesResult] = []
    for s, spec in enumerate(request.species):
        v = samples[s]
        stat = pval = None
        if equilibrated and len(v) >= K_MIN:
            stat, pval = _ks(v, spec.mass, ke0, n)
        species_results.append(
            SpeciesResult(
                mass=spec.mass,
                count=spec.count,
                temperature=float(np.mean(block_temp[s])) if block_temp[s] else None,
                speed_samples=list(v),
                ks_statistic=stat,
                ks_pvalue=pval,
            )
        )

    histograms = [
        _histogram(snapshot_speeds[s], spec.mass, ke0, n, K_B * temperature)
        for s, spec in enumerate(request.species)
    ]

    comp = GasComputation(
        n=n,
        eta=eta,
        area=area,
        perimeter=perimeter,
        ke0=ke0,
        ke_end=ke_end,
        temperature=temperature,
        events=engine.events,
        pair_events=engine.pair_events,
        simultaneous_events=engine.simultaneous_events,
        t_end=t_end,
        equilibrated=equilibrated,
        t_equilibrated=t_eq,
        pair_collisions_per_disc=sum(engine.pair_collisions) / n,
        z=z,
        z_se=z_se,
        z_virial=1.0 + 2.0 * eta + B3_COEFF * eta * eta,
        z_henderson=(1.0 + eta * eta / 8.0) / (1.0 - eta) ** 2,
        block_t=block_t,
        block_z=block_z,
        block_temperature=block_temp,
        species=species_results,
        histograms=histograms,
        frame_t=frame_t,
        frame_x=frame_x,
        frame_y=frame_y,
        disc_species=sp,
    )
    comp.checks = _checks(comp, engine, masses, rad, lx, ly)
    comp.notes = _notes(comp)
    comp.elapsed_ms = (time.perf_counter() - started) * 1000.0
    return comp


def summary(comp: GasComputation) -> dict[str, Any]:
    """The stored summary (plan D7): counts, flags and the headline values."""
    return {
        "n": comp.n,
        "eta": comp.eta,
        "events": comp.events,
        "pair_events": comp.pair_events,
        "simultaneous_events": comp.simultaneous_events,
        "equilibrated": comp.equilibrated,
        "t_end": comp.t_end,
        "ke0": comp.ke0,
        "ke_end": comp.ke_end,
        "temperature": comp.temperature,
        "z": comp.z,
        "z_se": comp.z_se,
        "pair_collisions_per_disc": comp.pair_collisions_per_disc,
        "species": {
            str(k): {
                "temperature": s.temperature,
                "ks_statistic": s.ks_statistic,
                "ks_pvalue": s.ks_pvalue,
                "samples": len(s.speed_samples),
            }
            for k, s in enumerate(comp.species)
        },
    }


def _ks(samples: list[float], mass: float, energy: float, n: int) -> tuple[float, float]:
    """One-sample Kolmogorov-Smirnov test of the samples against R3's CDF."""

    def cdf(v: FloatArray) -> FloatArray:
        return finite_n_cdf(v, mass, energy, n)

    res: Any = stats.kstest(np.asarray(samples, dtype=np.float64), cdf)  # scipy is untyped here
    return float(res.statistic), float(res.pvalue)


def _time_average(t: np.ndarray, value: np.ndarray, t0: float, t1: float) -> float:
    """Average over [t0, t1] of a step function equal to value[k] on [t[k], t[k+1])."""
    if t1 <= t0:
        return float(value[-1])
    knots = np.concatenate(([t0], t[(t > t0) & (t < t1)], [t1]))
    # the value holding on each piece: the last event at or before the piece's start
    at = np.searchsorted(t, knots[:-1], side="right") - 1
    held = value[np.clip(at, 0, len(value) - 1)]
    return float(np.sum(held * np.diff(knots)) / (t1 - t0))


def _histogram(speeds: list[float], mass: float, energy: float, n: int, kt: float) -> Histogram:
    upper = min(math.sqrt(2.0 * energy / mass), 4.5 * math.sqrt(kt / mass))
    edges = np.linspace(0.0, upper, HIST_BINS + 1)
    counts, _ = np.histogram(np.asarray(speeds), bins=edges)
    centres = 0.5 * (edges[:-1] + edges[1:])
    width = float(edges[1] - edges[0])
    total = len(speeds)
    return Histogram(
        edges=[float(e) for e in edges],
        counts=[int(c) for c in counts],
        finite_n=[float(v) * total * width for v in finite_n_pdf(centres, mass, energy, n)],
        maxwell_boltzmann=[float(v) * total * width for v in mb_pdf(centres, mass, kt)],
    )


def _checks(
    comp: GasComputation,
    engine: GasEngine,
    masses: list[float],
    rad: float,
    lx: float,
    ly: float,
) -> list[ValidationCheck]:
    checks: list[ValidationCheck] = []
    g1_bound = 8.0 * EPS * (comp.events + 1) * comp.ke0
    g1 = abs(comp.ke_end - comp.ke0) / g1_bound
    checks.append(
        ValidationCheck(
            id="G1",
            label="Kinetic energy is conserved (elastic collisions)",
            value=g1,
            threshold=1.0,
            passed=g1 <= 1.0,
            kind="numerical_diagnostic",
            note="|KE_end − KE₀| over the rounding bound 8ε·(events + 1)·KE₀, an engineering "
            "bound as in 4.2.",
        )
    )
    v_bound = math.sqrt(2.0 * comp.ke0 / min(masses))
    delta_g = 8.0 * EPS * (max(lx, ly) + rad + v_bound * comp.t_end)
    g2 = engine.max_overlap / delta_g
    checks.append(
        ValidationCheck(
            id="G2",
            label="No two discs, and no disc and wall, overlap beyond rounding",
            value=g2,
            threshold=1.0,
            passed=g2 <= 1.0,
            kind="numerical_diagnostic",
            note="The deepest overlap after any event over δ_g = 8ε(L + R + V t) (4.2 D5): "
            "positions are never corrected, so rounding is measured, not hidden.",
        )
    )
    g3 = max(engine.max_pair_momentum_ratio, engine.max_pair_angular_ratio) / G3_BOUND
    checks.append(
        ValidationCheck(
            id="G3",
            label="Each collision between discs keeps the pair's momentum and angular momentum",
            value=g3,
            threshold=1.0,
            passed=g3 <= 1.0,
            kind="numerical_diagnostic",
            note="The largest change at any pair event, relative to the pair's own scale, over "
            "16ε: the impulse acts along the line of centres, so it exerts no torque.",
        )
    )
    if comp.equilibrated and comp.z is not None and comp.z_se is not None:
        g4_note = (
            f"Z = P A′/(N k_B T) = {comp.z:.4f} ± {comp.z_se:.4f} (block standard error, "
            f"{BLOCKS} blocks); dilute virial 1 + 2η′ + 3.128η′² = {comp.z_virial:.4f} (B₂ exact, "
            f"B₃ cited); Henderson (approximate) {comp.z_henderson:.4f}. Observed: a finite box "
            "also has wall layers, which shift the wall pressure by an amount that shrinks as the "
            "box grows."
        )
        g4_value = comp.z
    else:
        g4_note = "Not equilibrated: some disc had fewer than 10 collisions with other discs."
        g4_value = 0.0
    checks.append(
        ValidationCheck(
            id="G4",
            label="Pressure from the wall impulses (compressibility factor Z)",
            value=g4_value,
            threshold=None,
            passed=None,
            kind="informational",
            note=g4_note,
        )
    )
    checks.append(_g5(comp))
    if len(comp.species) == 2:
        checks.append(_g6(comp))
    return checks


def _g5(comp: GasComputation) -> ValidationCheck:
    label = "Speeds follow the exact finite-N law (Kolmogorov-Smirnov)"
    alpha_each = ALPHA / len(comp.species)  # Bonferroni: the whole check keeps a 1 in 1,000 rate
    if not comp.equilibrated:
        return ValidationCheck(
            id="G5", label=label, value=0.0, threshold=None, passed=None,
            kind="statistical_test",
            note="Not equilibrated: no speed sample was taken.",
        )  # fmt: skip
    pvals = [s.ks_pvalue for s in comp.species]
    if any(p is None for p in pvals):
        counts = ", ".join(str(len(s.speed_samples)) for s in comp.species)
        return ValidationCheck(
            id="G5", label=label, value=0.0, threshold=None, passed=None,
            kind="statistical_test",
            note=f"Not enough samples: {counts} spaced samples, at least {K_MIN} needed per "
            "species. Run more events.",
        )  # fmt: skip
    p_min = min(p for p in pvals if p is not None)
    # A finite stand-in for "far beyond the limit": a response never holds inf (as 4.1's checks).
    value = min(alpha_each / p_min, 1e300) if p_min > 0.0 else 1e300
    big_n = (
        " For N ≥ 50 this law and 2-D Maxwell-Boltzmann differ by at most 0.005 in the CDF, so a "
        "pass cannot tell them apart."
        if comp.n >= 50
        else ""
    )
    return ValidationCheck(
        id="G5",
        label=label,
        value=value,
        threshold=1.0,
        passed=value <= 1.0,
        kind="statistical_test",
        note=f"Smallest p-value {p_min:.3g} against α = {alpha_each:g} per species: a 1 in 1,000 "
        "false alarm rate if the law holds. Samples: one disc per snapshot, snapshots at least "
        f"{SPACING_COLLISIONS * mass_ratio_factor([sp.mass for sp in comp.species]):.3g} "
        "collisions per disc apart (5 times the mass-ratio factor)." + big_n,
    )


def _g6(comp: GasComputation) -> ValidationCheck:
    label = "Both species have the same temperature (equipartition)"
    if not comp.equilibrated:
        return ValidationCheck(
            id="G6", label=label, value=0.0, threshold=None, passed=None,
            kind="statistical_test", note="Not equilibrated.",
        )  # fmt: skip
    d = np.asarray(comp.block_temperature[0]) - np.asarray(comp.block_temperature[1])
    mean = float(np.mean(d))
    se = float(np.std(d, ddof=1)) / math.sqrt(BLOCKS)
    value = min(abs(mean) / (3.0 * se), 1e300) if se > 0.0 else (0.0 if mean == 0.0 else 1e300)
    return ValidationCheck(
        id="G6",
        label=label,
        value=value,
        threshold=1.0,
        passed=value <= 1.0,
        kind="statistical_test",
        note=f"T₁ − T₂ = {mean:.4g} K against 3 standard errors of the per-block difference "
        f"({3.0 * se:.4g} K); with {BLOCKS - 1} degrees of freedom that is a 0.74 % two-sided "
        "false alarm rate.",
    )


def _notes(comp: GasComputation) -> list[str]:
    notes = [
        "The animation shows 100 frames: collisions between frames are not drawn.",
    ]
    if not comp.equilibrated:
        notes.append(
            "Not equilibrated: some disc never had 10 collisions with other discs, so no "
            "statistics were taken. Run more events or make the gas denser."
        )
    if comp.simultaneous_events:
        notes.append(
            f"{comp.simultaneous_events} events happened within rounding of another and were "
            "resolved one at a time in a fixed order (a modelling rule, as in 4.2)."
        )
    return notes
