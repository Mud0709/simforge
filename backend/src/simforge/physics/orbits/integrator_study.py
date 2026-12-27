"""Long-run integrator comparison on the Kepler problem: the pure core (roadmap 4.4, D1-D7).

Relative motion r'' = -mu r/|r|^3, state y = (x, y, vx, vy) in SI units (m, m/s), mu = G(m1 + m2)
from 4.3's ``two_body.elements``. Each method runs on the 2.4 fixed-step driver with
h = T / steps_per_orbit and is compared at every node t_n = n h with the EXACT orbit of 4.3
(Kepler's equation, ``two_body.state_at``; no step, never the integrators' own output).

* ``run_long``: one (method, N_o) over many orbits; position error split along and across the
  exact velocity, phase error, and the drift of E, L and the eccentricity (LRL) vector, with
  early stops (D7) on escape, close encounter or divergence.
* ``run_orders``: one orbit through ``numerics.workbench.run_convergence``; fitted orders are
  measured (observed), not proved.

No HTTP, no database, no Pydantic. ``symplectic_euler`` and ``velocity_verlet`` are looked up as
module attributes at run time (a test substitutes a planted mutant).
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from simforge.numerics.fixed_step import (
    DIVERGENCE_THRESHOLD,
    RHS,
    Accel,
    FloatArray,
    Stepper,
    euler_step,
    integrate_fixed,
    rk4_step,
    symplectic_euler,
    velocity_verlet,
)
from simforge.numerics.workbench import (
    ErrorGroup,
    MethodConvergence,
    Problem,
    invariant_error,
    run_convergence,
)
from simforge.physics.orbits.two_body import Elements, state_at

METHODS = ("euler", "rk4", "symplectic_euler", "velocity_verlet")
THEORETICAL_ORDER = {"euler": 1, "rk4": 4, "symplectic_euler": 1, "velocity_verlet": 2}
CLOSE_ENCOUNTER = 1e-3  # stop when r < this times the exact periapsis distance (D7)


def _accel(mu: float) -> Accel:
    def a(_t: float, q: FloatArray) -> FloatArray:
        r = math.hypot(q[0], q[1])
        return -mu / (r * r * r) * q

    return a


def _rhs(mu: float) -> RHS:
    a = _accel(mu)

    def f(t: float, y: FloatArray) -> FloatArray:
        return np.concatenate([y[2:], a(t, y[:2])])

    return f


def _stepper(method: str, mu: float) -> Stepper:
    if method == "euler":
        return euler_step
    if method == "rk4":
        return rk4_step
    factory = symplectic_euler if method == "symplectic_euler" else velocity_verlet
    return factory(_accel(mu))


def exact_states(el: Elements, t: FloatArray) -> FloatArray:
    return np.array([[*r, *v] for r, v in (state_at(el, float(tk)) for tk in t)])


def _guarded(step: Stepper, mu: float, r_min: float, stops: list[str]) -> Stepper:
    """D7 stops on the new state. shortcut: the shared driver has no stop hook, so a stop
    returns a NaN state, which the driver drops (as on divergence); ``stops`` keeps the reason."""

    def guarded(f: RHS, t: float, y: FloatArray, h: float) -> FloatArray:
        out = step(f, t, y, h)
        if not np.all(np.isfinite(out)) or np.max(np.abs(out)) > DIVERGENCE_THRESHOLD:
            return out  # the driver's own divergence stop
        x, yy, vx, vy = (float(c) for c in out)
        r = math.hypot(x, yy)
        if r < r_min:  # checked first: r = 0 would divide by zero below
            stops.append("close_encounter")
        elif 0.5 * (vx * vx + vy * vy) - mu / r >= 0.0:
            stops.append("escape")
        else:
            return out
        return np.full_like(out, np.nan)

    return guarded


@dataclass(frozen=True, slots=True)
class LongRun:
    method: str
    steps_per_orbit: int
    h: float  # s
    n_steps: int
    n_completed: int
    stop_reason: str | None  # None | "escape" | "close_encounter" | "diverged"
    orbits_completed: int
    t: FloatArray  # s, (n_completed + 1,)
    y: FloatArray  # (x, y, vx, vy) in m, m/s, (n_completed + 1, 4)
    position_error: FloatArray  # |r_n - r_exact(t_n)|, m
    along_track_error: FloatArray  # along the exact velocity, m (positive = ahead)
    radial_error: FloatArray  # across the exact velocity, m (positive = away from the centre)
    phase_error: FloatArray  # rad, positive = ahead along the orbit; whole turns are counted
    energy_error: FloatArray  # (E_n - E_0)/|E_0|
    angular_momentum_error: FloatArray  # (L_n - L_0)/|L_0|
    lrl_error: FloatArray  # |e_n - e_0|, dimensionless


def run_long(
    el: Elements, y0: Sequence[float], method: str, steps_per_orbit: int, orbits: int
) -> LongRun:
    mu = el.mu
    h = el.period / steps_per_orbit
    n_steps = orbits * steps_per_orbit
    stops: list[str] = []
    step = _guarded(_stepper(method, mu), mu, CLOSE_ENCOUNTER * el.a * el.one_minus_e, stops)
    sol = integrate_fixed(step, _rhs(mu), np.asarray(y0, dtype=np.float64), 0.0, h, n_steps)
    reason = stops[0] if stops else ("diverged" if sol.diverged else None)

    t = sol.t
    x, y, vx, vy = sol.y.T
    ex = exact_states(el, t)
    dx, dy = x - ex[:, 0], y - ex[:, 1]
    speed = np.hypot(ex[:, 2], ex[:, 3])
    r = np.hypot(x, y)
    energy = 0.5 * (vx * vx + vy * vy) - mu / r
    ang = x * vy - y * vx
    lrl_x = vy * ang / mu - x / r
    lrl_y = -vx * ang / mu - y / r
    n_done = len(t) - 1
    return LongRun(
        method=method,
        steps_per_orbit=steps_per_orbit,
        h=h,
        n_steps=n_steps,
        n_completed=n_done,
        stop_reason=reason,
        orbits_completed=n_done // steps_per_orbit,
        t=t,
        y=sol.y,
        position_error=np.hypot(dx, dy),
        along_track_error=(dx * ex[:, 2] + dy * ex[:, 3]) / speed,
        # el.s turns the right-hand normal of an anticlockwise orbit's velocity outward.
        radial_error=el.s * (dx * ex[:, 3] - dy * ex[:, 2]) / speed,
        # arctan2 folds at half a turn; unwrap follows the angle from step to step, so a lead
        # that keeps growing reads as one. el.s makes "ahead" the way the planet goes round.
        phase_error=el.s
        * np.unwrap(np.arctan2(ex[:, 0] * y - ex[:, 1] * x, ex[:, 0] * x + ex[:, 1] * y)),
        energy_error=invariant_error(t, energy, abs(energy[0])),
        angular_momentum_error=invariant_error(t, ang, abs(ang[0])),
        lrl_error=np.hypot(invariant_error(t, lrl_x, 1.0), invariant_error(t, lrl_y, 1.0)),
    )


def frame_orbits(orbits: int, per_orbit: int, ends: int) -> FloatArray:
    """The orbit numbers of the picture's frames, ``per_orbit`` to an orbit from 0. A run longer
    than ``2 * ends`` orbits keeps its first and its last ``ends`` orbits: whole orbits, so the
    planet is seen going round rather than jumping."""
    k = np.arange(orbits * per_orbit + 1)
    if orbits > 2 * ends:
        k = np.concatenate([k[: ends * per_orbit + 1], k[-(ends * per_orbit + 1) :]])
    return k / per_orbit


def positions_at(r: LongRun, orbit: FloatArray) -> FloatArray:
    """Where the run's planet is at these orbit numbers, up to its last kept step: (m, 2), m.

    A frame on a step is that step. Between steps it is the cubic through the two steps'
    positions and velocities (Hermite), for drawing only: every error is measured on the steps."""
    s = np.asarray(orbit, dtype=np.float64) * r.steps_per_orbit  # frames in steps
    s = s[s <= r.n_completed]
    if r.n_completed == 0:
        return np.asarray(r.y[: s.size, :2])
    i = np.minimum(np.floor(s).astype(np.int64), r.n_completed - 1)
    u = (s - i)[:, None]
    a, b = r.y[i], r.y[i + 1]
    out: FloatArray = (
        (1 + 2 * u) * (1 - u) ** 2 * a[:, :2]
        + u * (1 - u) ** 2 * r.h * a[:, 2:]
        + u**2 * (3 - 2 * u) * b[:, :2]
        - u**2 * (1 - u) * r.h * b[:, 2:]
    )
    return out


def run_orders(
    el: Elements, y0: Sequence[float], steps_per_orbit: Sequence[int], methods: Sequence[str]
) -> list[MethodConvergence]:
    """One period, N_o steps each (dt = T/N_o); fitted to max over ALL nodes of |r - r_exact|
    (not the end node: there symplectic Euler is superconvergent). The window is the caller's,
    so no run is excluded beyond divergence and the workbench's round-off floor."""
    problem = Problem(
        rhs=_rhs(el.mu),
        y0=np.asarray(y0, dtype=np.float64),
        t0=0.0,
        horizon=el.period,
        exact=lambda t: exact_states(el, t),
        groups=(ErrorGroup("position", (0, 1), el.a),),
        exclusion=lambda _m, _h, _n: None,
    )
    steppers = {m: _stepper(m, el.mu) for m in methods}
    return run_convergence(problem, steppers, [el.period / n for n in steps_per_orbit])


@dataclass(frozen=True, slots=True)
class Growth:
    slope: float | None  # s in "grows like t^s"; None with fewer than 3 points
    r_squared: float | None
    n_points: int


def per_orbit_max(error: FloatArray, r: LongRun) -> FloatArray:
    """Entry k (k = 1 … orbits_completed) is the largest |error| over the nodes of orbit k,
    (k-1)·N_o+1 … k·N_o; entry 0 is |error| at t = 0. A symplectic method's energy error swings
    within each orbit and can be near its smallest at the orbit end, so the end value alone hides
    the band (4.4 review fix; plan D6 fitted on orbit ends)."""
    a = np.abs(np.asarray(error, dtype=np.float64))
    n, k = r.steps_per_orbit, r.orbits_completed
    within = a[1 : k * n + 1].reshape(k, n).max(axis=1) if k else np.empty(0)
    return np.concatenate(([a[0]], within))


def growth_fit(orbit: FloatArray, error: FloatArray) -> Growth:
    """Plan D6, observed only: least squares of log10|error| on log10 k over the orbits
    k >= 1 where the error is finite and non-zero (the model passes each orbit's largest error)."""
    k = np.asarray(orbit, dtype=np.float64)
    err = np.abs(np.asarray(error, dtype=np.float64))
    keep = (k >= 1.0) & np.isfinite(err) & (err > 0.0)
    n = int(np.sum(keep))
    if n < 3:
        return Growth(None, None, n)
    x, y = np.log10(k[keep]), np.log10(err[keep])
    slope, intercept = np.polyfit(x, y, 1)
    ss_tot = float(np.sum((y - y.mean()) ** 2))
    ss_res = float(np.sum((y - (slope * x + intercept)) ** 2))
    return Growth(float(slope), 1.0 if ss_tot == 0.0 else 1.0 - ss_res / ss_tot, n)
