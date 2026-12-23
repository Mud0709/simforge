"""One long-run integrator comparison on the Kepler problem (roadmap 4.4, D2, D3, D7-D9).

Pure computation: no HTTP, no database. The request (``integrator_schemas``) checks single
fields; ``run`` refuses what depends on several (eccentricity, bound orbit, step caps) with a
``ModelDomainError`` saying what to change, then runs each (method, N_o) and the checks IC1-IC5,
each labelled proved, tested or observed in its note.
"""

# ruff: noqa: RUF001, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.fixed_step import FloatArray
from simforge.numerics.workbench import energy_envelope
from simforge.physics.orbits import integrator_study as study
from simforge.physics.orbits.integrator_schemas import (
    ENVELOPE_BINS,
    FRAMES_PER_ORBIT,
    PATH_POINTS,
    SCENE_ENDS,
    EnvelopeSeries,
    GrowthFit,
    IntegratorOrbitOut,
    OrbitEndSeries,
    OrbitIntegratorRequest,
    OrbitIntegratorRun,
    PathSeries,
    PlanetTrack,
)
from simforge.physics.orbits.two_body import Elements, elements, state_at

MODEL_INFO = ModelInfo(
    id="physics.orbits.integrators",
    version="1.1.0",
    name="Long-run integrator comparison (Kepler orbits)",
    description="Forward Euler, RK4, symplectic Euler and velocity Verlet on a bound two-body "
    "orbit for many periods, compared at every step with the exact orbit from Kepler's "
    "equation: position, phase, energy, angular momentum and eccentricity-vector errors.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "position": "m",
    "velocity": "m/s",
    "time": "s",
    "h": "s (T / steps_per_orbit)",
    "steps_per_orbit": "dimensionless",
    "position_error": "m",
    "along_track_error": "m (signed, positive = ahead of the exact body)",
    "radial_error": "m (signed, positive = away from the central body)",
    "phase_error": "rad (positive = anticlockwise of the exact position)",
    "energy_error": "dimensionless ((E_n - E_0)/|E_0|, E = ½|v|² − μ/r in J/kg)",
    "angular_momentum_error": "dimensionless ((L_n - L_0)/|L_0|, L = x v_y − y v_x in m²/s)",
    "lrl_error": "dimensionless (|e_n − e_0|, eccentricity vector)",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="kepler_problem",
        statement="Two point masses under Newtonian gravity, as 4.3: the relative motion "
        "r'' = −μ r/|r|³, μ = G(m₁ + m₂), in a plane. Energy, angular momentum and the "
        "eccentricity vector are exactly conserved by the true motion, so any drift is the "
        "method's.",
    ),
    Assumption(
        id="exact_reference",
        statement="The reference at every step is the exact orbit from Kepler's equation "
        "(4.3), never an integrator's output. Its own rounding grows with time, about 10⁻¹¹ "
        "relative over 200 orbits (plan R3), far below the integrators' errors here.",
    ),
    Assumption(
        id="fixed_steps",
        statement="Each run takes steps_per_orbit equal steps h = T/N_o per period. "
        "Eccentricity is capped at 0.9: a fixed step cannot resolve a sharper periapsis "
        "(adaptive or regularised steps would; not modelled).",
    ),
    Assumption(
        id="early_stops",
        statement="A run stops, keeping the steps before, when its state is unbound (E ≥ 0: "
        "escape), closer than 10⁻³ of the periapsis distance (close encounter) or non-finite "
        "or above 10¹⁰⁰ (diverged).",
    ),
    Assumption(
        id="long_run_observed",
        statement="That symplectic methods keep the energy error bounded while RK4 and Euler "
        "drift is observed in these runs, not proved here (backward error analysis: Hairer, "
        "Lubich and Wanner, Geometric Numerical Integration, ch. IX).",
    ),
]

MAX_E = 0.9  # plan D3
# e is computed from a rounded state: the vis-viva e = 0.9 state gives 0.9 + 1 ulp. Rounding of
# e is a few eps times (1 + e)/(1 − e) ≤ 19 here, so 1e-12 covers it.
E_ALLOWANCE = 1e-12
MAX_STEPS_PER_RUN = 100_000  # plan D8: orbits × N_o per (method, N_o)
MAX_TOTAL_STEPS = 800_000  # plan D8: summed over methods and N_o values
EPS = float(np.finfo(np.float64).eps)
IC1_TOL = 1e-10  # plan D9
L_DRIFT_C = 1e2  # plan Tolerances: 1e2 eps sqrt(n), a random-walk rounding allowance
IC3_TOL = 1e-12  # plan R2
# R2 is exact at e = 0; at e <= IC3_MAX_E the residual grows by about e·θ², far below IC3_TOL, so
# a typed circular state whose e rounds to a few eps is still checked (4.4 review fix).
IC3_MAX_E = 1e-13
IC5_TOL = 1e-9  # plan D9, per orbit
SYMPLECTIC = ("symplectic_euler", "velocity_verlet")


@dataclass(frozen=True, slots=True)
class OrbitIntegratorComputation:
    elements: Elements
    runs: list[study.LongRun]  # methods outer, steps_per_orbit inner, request order
    checks: list[ValidationCheck]
    elapsed_ms: float


def _refuse_domain(el: Elements, request: OrbitIntegratorRequest) -> None:
    if el.e > MAX_E + E_ALLOWANCE:
        raise ModelDomainError(
            f"the eccentricity is {el.e:.6g}, above the limit {MAX_E} for fixed steps: give the "
            "moving body a speed closer to the circular speed √(μ/r) across the line joining "
            "the bodies"
        )
    per_run = request.orbits * max(request.steps_per_orbit)
    if per_run > MAX_STEPS_PER_RUN:
        raise ModelDomainError(
            f"one run needs {per_run} steps (orbits × steps_per_orbit); the limit is "
            f"{MAX_STEPS_PER_RUN} per run: lower orbits or the largest steps_per_orbit"
        )
    total = len(request.methods) * request.orbits * sum(request.steps_per_orbit)
    if total > MAX_TOTAL_STEPS:
        raise ModelDomainError(
            f"this comparison needs {total} steps in total; the limit is {MAX_TOTAL_STEPS}: "
            "lower orbits, use fewer or smaller steps_per_orbit, or fewer methods"
        )


def _ic1(el: Elements, y0: list[float]) -> ValidationCheck:
    (x, y), (vx, vy) = state_at(el, 0.0)
    r0, v0 = math.hypot(y0[0], y0[1]), math.hypot(y0[2], y0[3])
    e_ex = 0.5 * (vx * vx + vy * vy) - el.mu / math.hypot(x, y)
    value = max(
        math.hypot(x - y0[0], y - y0[1]) / r0,
        math.hypot(vx - y0[2], vy - y0[3]) / v0,
        abs(e_ex - el.energy) / abs(el.energy),
    )
    return ValidationCheck(
        id="IC1",
        label="The exact reference at t = 0 reproduces the input state and energy",
        value=value,
        threshold=IC1_TOL,
        passed=value <= IC1_TOL,
        kind="numerical_diagnostic",
        note="Tested. Value: the largest of |r_ref(0) − r₀|/|r₀|, |v_ref(0) − v₀|/|v₀| and "
        "|E_ref(0) − E₀|/|E₀|. Every error is measured against this reference.",
    )


def _ic2(r: study.LongRun) -> ValidationCheck:
    value = float(np.max(np.abs(r.angular_momentum_error)))
    threshold = L_DRIFT_C * EPS * math.sqrt(r.n_completed)
    stopped = (
        f" The run stopped ({r.stop_reason}) after {r.n_completed} steps: only the kept steps "
        "count, and a failure on a coarse stopped run is expected (rounding at large h)."
        if r.stop_reason
        else ""
    )
    return ValidationCheck(
        id=f"IC2_{r.method}_{r.steps_per_orbit}",
        label=f"{r.method} at {r.steps_per_orbit} steps per orbit: angular momentum conserved",
        value=value,
        threshold=threshold,
        passed=value <= threshold,
        kind="exact_identity",
        note="Proved (plan R1): this method keeps L = x v_y − y v_x exactly in real arithmetic, "
        "since the force is central. Value: max |L_n − L_0|/|L_0|; the threshold 100 ε √n "
        "is an empirical allowance for rounding as a random walk, not a bound." + stopped,
    )


def _ic3(el: Elements, y0: list[float], runs: list[study.LongRun]) -> ValidationCheck:
    euler = [r for r in runs if r.method == "euler" and r.n_completed >= 1]
    label = "Euler's first step on a circular orbit multiplies |q|² by 1 + θ²"
    if el.e > IC3_MAX_E or not euler:
        why = (
            f"the eccentricity is above {IC3_MAX_E:g}"
            if el.e > IC3_MAX_E
            else "no Euler step was kept"
        )
        return ValidationCheck(
            id="IC3",
            label=label,
            value=0.0,
            threshold=None,
            passed=None,
            kind="informational",
            note=f"Not applicable: {why} (plan R2: a circular orbit, Euler requested).",
        )
    r0sq = y0[0] ** 2 + y0[1] ** 2
    value = 0.0
    for r in euler:
        theta2 = r.h**2 * el.mu / r0sq**1.5
        q1 = r.y[1, :2]
        value = max(value, abs(float(q1[0] ** 2 + q1[1] ** 2) / r0sq - (1.0 + theta2)))
    return ValidationCheck(
        id="IC3",
        label=label,
        value=value,
        threshold=IC3_TOL,
        passed=value <= IC3_TOL,
        kind="exact_identity",
        note="Proved (plan R2): with q ⊥ v and |v| = n|q|, one Euler step gives "
        "|q₁|² = |q₀|²(1 + θ²), θ = n h. Value: the largest residual over the Euler runs; the "
        "threshold covers rounding. A first-step identity only: the orbit is no longer circular "
        "after it.",
    )


def _ic4(runs: list[study.LongRun]) -> ValidationCheck:
    bad = 0
    for r in runs:
        for s in (r.position_error, r.lrl_error):
            bad += int(np.sum(~(np.isfinite(s) & (s >= 0.0))))
        for s in (
            r.along_track_error,
            r.radial_error,
            r.phase_error,
            r.energy_error,
            r.angular_momentum_error,
        ):
            bad += int(np.sum(~np.isfinite(s)))
    return ValidationCheck(
        id="IC4",
        label="Every reported error is finite (and magnitudes are ≥ 0)",
        value=float(bad),
        threshold=0.0,
        passed=bad == 0,
        kind="numerical_diagnostic",
        note="Tested. Value: the number of reported error values that are not finite, or "
        "negative where a magnitude is reported, over all kept steps of all runs.",
    )


def _ic5(el: Elements, y0: list[float], orbits: int) -> ValidationCheck:
    (x, y), (vx, vy) = state_at(el, orbits * el.period)
    value = max(
        math.hypot(x - y0[0], y - y0[1]) / math.hypot(y0[0], y0[1]),
        math.hypot(vx - y0[2], vy - y0[3]) / math.hypot(y0[2], y0[3]),
    )
    threshold = IC5_TOL * orbits
    return ValidationCheck(
        id="IC5",
        label=f"The exact reference returns to the start after {orbits} orbits",
        value=value,
        threshold=threshold,
        passed=value <= threshold,
        kind="numerical_diagnostic",
        note="Observed self-consistency of the reference, not an independent check: the "
        "exact orbit is periodic, so its state at t = orbits × T equals the start. Value: "
        "relative position and velocity mismatch; the threshold 10⁻⁹ per orbit allows the "
        "rounding of the mean anomaly M₀ + n t, which grows with t (plan R3).",
    )


def run(request: OrbitIntegratorRequest) -> OrbitIntegratorComputation:
    start = time.perf_counter()
    y0 = [request.x0, request.y0, request.vx0, request.vy0]
    el = elements(request.m1, request.m2, (y0[0], y0[1]), (y0[2], y0[3]))
    _refuse_domain(el, request)
    runs = [
        study.run_long(el, y0, m, n_o, request.orbits)
        for m in request.methods
        for n_o in request.steps_per_orbit
    ]
    checks = [_ic1(el, y0)]
    checks += [_ic2(r) for r in runs if r.method in SYMPLECTIC]
    checks += [_ic3(el, y0, runs), _ic4(runs), _ic5(el, y0, request.orbits)]
    return OrbitIntegratorComputation(
        elements=el,
        runs=runs,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


# --- Response pieces (slice 2, plan D6, D8, D11) --------------------------------------------

_GROWTH = (
    ("position", "position_error"),
    ("energy", "energy_error"),
    ("angular_momentum", "angular_momentum_error"),
    ("lrl", "lrl_error"),
)


def _floats(a: Any) -> list[float]:
    return [float(v) for v in a]


def orbit_out(el: Elements) -> IntegratorOrbitOut:
    return IntegratorOrbitOut(
        mu=el.mu,
        a=el.a,
        e=el.e,
        period=el.period,
        energy=el.energy,
        h=el.h,
        periapsis=el.a * el.one_minus_e,
        apoapsis=el.a * (1.0 + el.e),
    )


def exact_path(el: Elements) -> PathSeries:
    """The exact orbit over one period (closed: the first and last points coincide)."""
    ex = study.exact_states(el, np.linspace(0.0, el.period, PATH_POINTS))
    return PathSeries(x=_floats(ex[:, 0]), y=_floats(ex[:, 1]))


def frames(orbits: int) -> FloatArray:
    return study.frame_orbits(orbits, FRAMES_PER_ORBIT, SCENE_ENDS)


def _track(xy: FloatArray) -> PlanetTrack:
    """7 significant figures: far finer than a pixel, and half the size to send."""
    x, y = ([float(f"{v:.7g}") for v in c] for c in (xy[:, 0], xy[:, 1]))
    return PlanetTrack(x=x, y=y)


def exact_planet(el: Elements, orbits: int) -> PlanetTrack:
    # Whole orbits change nothing on the exact orbit, so they are dropped before the rounding.
    return _track(study.exact_states(el, np.mod(frames(orbits), 1.0) * el.period)[:, :2])


def _path(r: study.LongRun) -> PathSeries:
    if r.orbits_completed >= 1:
        end = r.orbits_completed * r.steps_per_orbit
        start = end - r.steps_per_orbit
    else:
        start, end = 0, r.n_completed
    count = min(PATH_POINTS, end - start + 1)
    idx = np.unique(np.round(np.linspace(start, end, count)).astype(np.int64))
    return PathSeries(x=_floats(r.y[idx, 0]), y=_floats(r.y[idx, 1]))


def run_out(r: study.LongRun) -> OrbitIntegratorRun:
    """One run, decimated (plan D8): series at the orbit ends, an energy envelope of at most
    ENVELOPE_BINS bins over every kept node, the last kept orbit's path, the growth fits on each
    orbit's largest error (so a symplectic method's swing within an orbit is not read as growth)."""
    ends = np.arange(r.orbits_completed + 1) * r.steps_per_orbit
    orbit = np.arange(r.orbits_completed + 1, dtype=np.float64)
    env = energy_envelope(r.t, r.energy_error, ENVELOPE_BINS)
    growth = []
    for quantity, attr in _GROWTH:
        g = study.growth_fit(orbit, study.per_orbit_max(getattr(r, attr), r))
        growth.append(
            GrowthFit(quantity=quantity, slope=g.slope, r_squared=g.r_squared, n_points=g.n_points)
        )
    return OrbitIntegratorRun(
        method=r.method,
        steps_per_orbit=r.steps_per_orbit,
        h=r.h,
        n_steps=r.n_steps,
        n_completed=r.n_completed,
        stop_reason=r.stop_reason,
        orbits_completed=r.orbits_completed,
        max_position_error=float(np.max(r.position_error)),
        max_abs_energy_error=float(np.max(np.abs(r.energy_error))),
        max_abs_angular_momentum_error=float(np.max(np.abs(r.angular_momentum_error))),
        max_lrl_error=float(np.max(r.lrl_error)),
        orbit_ends=OrbitEndSeries(
            orbit=[int(k) for k in range(r.orbits_completed + 1)],
            t=_floats(r.t[ends]),
            position_error=_floats(r.position_error[ends]),
            along_track_error=_floats(r.along_track_error[ends]),
            radial_error=_floats(r.radial_error[ends]),
            phase_error=_floats(r.phase_error[ends]),
            energy_error=_floats(r.energy_error[ends]),
            angular_momentum_error=_floats(r.angular_momentum_error[ends]),
            lrl_error=_floats(r.lrl_error[ends]),
        ),
        energy_envelope=EnvelopeSeries(
            t_start=_floats(env.t_start),
            t_end=_floats(env.t_end),
            lo=_floats(env.lo),
            hi=_floats(env.hi),
        ),
        last_orbit_path=_path(r),
        planet=_track(study.positions_at(r, frames(r.n_steps // r.steps_per_orbit))),
        growth=growth,
    )


def summary(c: OrbitIntegratorComputation, outs: list[OrbitIntegratorRun]) -> dict[str, Any]:
    """The stored summary (replay compares it under the route's tolerances)."""
    return {
        "e": c.elements.e,
        "period": c.elements.period,
        "runs": {
            f"{o.method}@{o.steps_per_orbit}": {
                "n_completed": o.n_completed,
                "orbits_completed": o.orbits_completed,
                "stop_reason": o.stop_reason,
                "max_position_error": o.max_position_error,
                "max_abs_energy_error": o.max_abs_energy_error,
                "max_abs_angular_momentum_error": o.max_abs_angular_momentum_error,
                "max_lrl_error": o.max_lrl_error,
            }
            for o in outs
        },
    }
