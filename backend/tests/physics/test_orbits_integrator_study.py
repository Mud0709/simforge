"""Long-run integrator comparison on the Kepler problem: the pure core (roadmap 4.4, slice 1).

Plan ``docs/plans/ROADMAP_4_4_PLAN.md``: D1, D4, D5, D7, R1, R2, R4, Tolerances, Slice 1
Acceptance items 1-4 and its mutants. Written test-first: the module is imported inside a
fixture, so every test here fails with ModuleNotFoundError until it is built.

References, never the code's own output:
- R1 (hand algebra): symplectic Euler and velocity Verlet conserve L = x v_y - y v_x exactly in
  real arithmetic (a is parallel to q); Euler changes it by exactly h^2 (v x a) per step;
- R2 (hand algebra): on a circular orbit Euler's FIRST step multiplies |q|^2 and |v|^2 by
  exactly 1 + theta^2, theta = n h, so E_1 = 1/2 |v|^2 (1 + theta^2) - mu / (|q| sqrt(1 + theta^2));
- one step of each symplectic method computed here in 50-digit ``decimal`` from the plan's
  formulas (catches drift-then-kick, which keeps L exactly, and Verlet's a_1 at the old q);
- the exact orbit at every node from 4.3's ``two_body.state_at`` (Kepler's equation, no step);
- invariants E, L and the LRL vector recomputed here from the run's own states with the
  textbook formulas (an identity check of the series, which catches a sign error in L);
- theoretical orders 1, 4, 1, 2 (convergence slopes, observed);
- planted steppers (monkeypatched factories) that force a close encounter, an escape and a
  non-finite state at a known step.

Interface the builder implements (``simforge.physics.orbits.integrator_study``, pure):

``METHODS = ("euler", "rk4", "symplectic_euler", "velocity_verlet")``;
``THEORETICAL_ORDER = {"euler": 1, "rk4": 4, "symplectic_euler": 1, "velocity_verlet": 2}``.
The module-level names ``symplectic_euler`` and ``velocity_verlet`` (imported from
``simforge.numerics.fixed_step``) are looked up AT RUN TIME, so a test can substitute a factory
with ``monkeypatch.setattr(integrator_study, "symplectic_euler", factory)``. ``factory(accel)``
receives a(t, q) = -mu q / |q|^3 and returns a ``Stepper``; the study wraps the stepper it
returns in its stop closure (D7).

``run_long(el: two_body.Elements, y0, method: str, steps_per_orbit: int, orbits: int) -> LongRun``
    ``el`` from ``two_body.elements(m1, m2, (x0, y0), (vx0, vy0))``; ``y0`` the same state as
    a length-4 sequence (x, y, vx, vy) in m and m/s; mu = ``el.mu``. h = el.period /
    steps_per_orbit, n_steps = orbits * steps_per_orbit, nodes t_n = n h (``integrate_fixed``).
    ``LongRun`` fields:
      method, steps_per_orbit, h (s), n_steps, n_completed (steps kept),
      stop_reason: None | "escape" | "close_encounter" | "diverged",
      orbits_completed = n_completed // steps_per_orbit,
      t: node times, shape (n_completed + 1,), s;
      y: node states (x, y, vx, vy), shape (n_completed + 1, 4);
      and per-node series, each shape (n_completed + 1,):
      position_error = |r_n - r_exact(t_n)| (m);
      along_track_error = (r_n - r_exact) . v_exact / |v_exact| (m, signed; positive = ahead);
      radial_error = the component perpendicular to v_exact (m, signed; sign convention is
        the builder's, these tests check its magnitude);
      phase_error = the angle from the exact position to the integrated one (rad, positive when
        it is ahead in the direction of travel), followed from step to step, so whole turns count;
      energy_error = (E_n - E_0) / |E_0|, E = 1/2 |v|^2 - mu / r (J/kg over J/kg);
      angular_momentum_error = (L_n - L_0) / |L_0|, L = x v_y - y v_x;
      lrl_error = |e_n - e_0| (absolute), e = (v_y L / mu - x / r, -v_x L / mu - y / r).
    Stops (D7), checked after every step on the new state: "escape" when its E >= 0;
    "close_encounter" when its r < 1e-3 * r_p (r_p = el.a * el.one_minus_e); "diverged" from
    the driver's threshold (a non-finite state). The state that triggers a stop is NOT kept
    (as ``integrate_fixed`` does on divergence): the nodes before it are.

``run_orders(el, y0, steps_per_orbit: Sequence[int], methods: Sequence[str])
        -> list[workbench.MethodConvergence]``
    One per method, in order, through ``workbench.run_convergence`` over ONE period
    (horizon = el.period, dt = el.period / N_o so each run has n_steps = N_o) against
    ``two_body.state_at``; an ``ErrorGroup`` named "position" (m): |r_n - r_exact(t_n)|,
    maximum over ALL nodes. Its exclusion rule must keep every run of the plan's windows
    (the test asserts n_points equals the window length).
"""

from __future__ import annotations

import importlib
import math
from collections.abc import Callable
from decimal import Decimal, localcontext
from types import ModuleType, SimpleNamespace
from typing import Any

import numpy as np
import pytest

from simforge.numerics import fixed_step
from simforge.physics.orbits.schemas import AU, M_SUN, PRESETS
from simforge.physics.orbits.two_body import Elements, G, elements, state_at
from tests.approx import rel_approx

EPS = float(np.finfo(np.float64).eps)
METHODS = ("euler", "rk4", "symplectic_euler", "velocity_verlet")
SYMPLECTIC = ("symplectic_euler", "velocity_verlet")
STOPS = ("escape", "close_encounter", "diverged")

Orbit = tuple[Elements, np.ndarray]


@pytest.fixture
def study() -> ModuleType:
    return importlib.import_module("simforge.physics.orbits.integrator_study")


def periapsis_orbit(e: float, m1: float = M_SUN, m2: float = M_SUN, a: float = AU) -> Orbit:
    """Start at periapsis on +x moving +y, speed by vis-viva v_p = sqrt(mu (1 + e) / r_p)."""
    mu = G * (m1 + m2)
    rp = a * (1.0 - e)
    vp = math.sqrt(mu * (1.0 + e) / rp)
    return elements(m1, m2, (rp, 0.0), (0.0, vp)), np.array([rp, 0.0, 0.0, vp])


def circular_orbit() -> Orbit:
    """4.3's LEO preset: its eccentricity computes to exactly 0.0 (checked below)."""
    p = PRESETS["leo_satellite"]
    el = elements(p["m1"], p["m2"], (p["x0"], p["y0"]), (p["vx0"], p["vy0"]))
    return el, np.array([p["x0"], p["y0"], p["vx0"], p["vy0"]])


def cross(ax: Any, ay: Any, bx: Any, by: Any) -> Any:
    return ax * by - ay * bx


# --- Hand steps in 50-digit decimal (plan D1, R1 formulas) ------------------------------


def _dec_accel(mu: Decimal, x: Decimal, y: Decimal) -> tuple[Decimal, Decimal]:
    r2 = x * x + y * y
    r3 = r2 * r2.sqrt()
    return -mu * x / r3, -mu * y / r3


def hand_step(method: str, mu: float, y0: np.ndarray, h: float) -> list[float]:
    """One step of ``method`` from the float inputs, in 50-digit decimal."""
    with localcontext() as ctx:
        ctx.prec = 50
        m, hh = Decimal(mu), Decimal(h)
        x, y, vx, vy = (Decimal(float(c)) for c in y0)
        ax, ay = _dec_accel(m, x, y)
        if method == "euler":
            out = (x + hh * vx, y + hh * vy, vx + hh * ax, vy + hh * ay)
        elif method == "symplectic_euler":  # kick then drift
            vx1, vy1 = vx + hh * ax, vy + hh * ay
            out = (x + hh * vx1, y + hh * vy1, vx1, vy1)
        elif method == "velocity_verlet":
            x1 = x + hh * vx + hh * hh / 2 * ax
            y1 = y + hh * vy + hh * hh / 2 * ay
            bx, by = _dec_accel(m, x1, y1)
            out = (x1, y1, vx + hh / 2 * (ax + bx), vy + hh / 2 * (ay + by))
        else:
            raise ValueError(method)
        return [float(c) for c in out]


def hand_energy(mu: float, s: list[float]) -> float:
    with localcontext() as ctx:
        ctx.prec = 50
        x, y, vx, vy = (Decimal(c) for c in s)
        return float((vx * vx + vy * vy) / 2 - Decimal(mu) / (x * x + y * y).sqrt())


def step_deviation(state: np.ndarray, ref: list[float], y0: np.ndarray) -> float:
    """max |state - ref| per component, over |q_0| (positions) or |v_0| (velocities)."""
    rq, rv = math.hypot(y0[0], y0[1]), math.hypot(y0[2], y0[3])
    return max(abs(float(state[i]) - ref[i]) / (rq if i < 2 else rv) for i in range(4))


# One float step does about 6 roundings on operands bounded by |q| (or |v|), plus about 3 in
# |q|^3; each <= eps/2 relative, so the float step is within ~10 eps of the 50-digit one.
# 1e-14 (about 45 eps) leaves room for a different operation order (the shared 2.4 steppers
# measured 0 and 0.66 eps here). At 32 steps per orbit from periapsis (e = 0.3) the mutants
# move the scaled state by 0.11 (drift-then-kick) and 0.053 (Verlet's old-q kick), measured.
ONE_STEP_TOL = 1e-14


# --- Mutant factories (plan, Slice 1 "Mutants that must fail") ---------------------------


def drift_then_kick(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
    """Symplectic Euler the other way round: q1 = q + h v; v1 = v + h a(q1). Keeps L exactly."""

    def step(_f: Any, t: float, y: np.ndarray, h: float) -> np.ndarray:
        q1 = y[:2] + h * y[2:]
        return np.concatenate([q1, y[2:] + h * accel(t + h, q1)])

    return step


def old_position_verlet(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
    """Velocity Verlet with the second half-kick at the OLD position."""

    def step(_f: Any, t: float, y: np.ndarray, h: float) -> np.ndarray:
        q, v = y[:2], y[2:]
        a0 = accel(t, q)
        q1 = q + h * v + (h * h / 2) * a0
        return np.concatenate([q1, v + (h / 2) * (a0 + accel(t + h, q))])

    return step


def planted(kind: str) -> Callable[..., fixed_step.Stepper]:
    """The true symplectic Euler, except the step from node 2 to node 3 returns a planted
    state: ``close`` shrinks q by 1e-5 (r < 3e-5 r_p at e = 0.5, E very negative: not an
    escape), ``escape`` multiplies v by 10 (E = 50 |v|^2 - mu/r > 0, r unchanged), ``nan``
    returns NaN (neither E >= 0 nor r < ... holds for NaN, so only the driver's check fires)."""

    def factory(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
        true_step = fixed_step.symplectic_euler(accel)

        def step(f: Any, t: float, y: np.ndarray, h: float) -> np.ndarray:
            out = true_step(f, t, y, h)
            if abs(t - 2 * h) < 0.5 * h:
                if kind == "close":
                    return np.concatenate([1e-5 * out[:2], out[2:]])
                if kind == "escape":
                    return np.concatenate([out[:2], 10.0 * out[2:]])
                return np.full_like(out, np.nan)
            return out

        return step

    return factory


# --- Shape and bookkeeping ---------------------------------------------------------------


def test_preconditions_of_the_reference_orbits() -> None:
    """The circular orbit used for R2 computes to e = 0 exactly (the R2 identity needs q
    perpendicular to v, which x0 > 0, y0 = vx0 = 0 gives exactly)."""
    el, y0 = circular_orbit()
    assert el.e == 0.0
    assert y0[1] == 0.0
    assert y0[2] == 0.0


@pytest.mark.parametrize("method", METHODS)
def test_run_bookkeeping(study: ModuleType, method: str) -> None:
    el, y0 = periapsis_orbit(0.5)
    r = study.run_long(el, y0, method, 200, 3)
    assert r.method == method
    assert r.steps_per_orbit == 200
    assert r.n_steps == 600
    # h = T / N_o: a single division, or (orbits T) / n_steps; either is within 2 eps.
    assert r.h == rel_approx(el.period / 200, 4 * EPS)
    assert r.stop_reason is None
    assert r.n_completed == 600
    assert r.orbits_completed == 3
    n = r.n_completed + 1
    for name in (
        "t",
        "position_error",
        "along_track_error",
        "radial_error",
        "phase_error",
        "energy_error",
        "angular_momentum_error",
        "lrl_error",
    ):
        assert len(getattr(r, name)) == n, name
    assert np.shape(r.y) == (n, 4)
    np.testing.assert_array_equal(r.y[0], y0)
    # t_n = n h (no repeated addition); the products differ from ours by <= 1 rounding.
    k = np.arange(n, dtype=np.float64)
    assert r.t[0] == 0.0
    assert np.max(np.abs(r.t[1:] - k[1:] * r.h) / (k[1:] * r.h)) <= 2 * EPS


# --- Series against the exact orbit and the textbook invariants (D4, D5) ----------------


@pytest.mark.parametrize("method", METHODS)
def test_series_match_the_exact_orbit_and_the_invariant_formulas(
    study: ModuleType, method: str
) -> None:
    """Every series recomputed here: the exact orbit at t_n = n h from 4.3's Kepler solution,
    E, L and e from the run's own states (an identity of the bookkeeping, not of the method).

    Tolerances. Position-type errors: 1e-12 a absolute. The reference may be evaluated by an
    equivalent but differently ordered path (numpy vs math sin/cos differ in the last bits;
    Kepler's Newton stop allows ~4 eps(|E| + M + 1) / (1 - e cos E), about 1e-14 rad here;
    M0 + n t rounds by ~eps * 31 rad over 5 orbits); each moves r by <~ 1e-14 a, so 1e-12 a is
    a 100x margin. Phase: the same 1e-12 a over r >= r_p = 0.5 a, so 1e-11 rad. Invariants: E
    is formed from terms up to ~7 |E| at periapsis (e = 0.5), L and e from products of size
    ~|L| and ~1, each with a few roundings: 1e-13 absolute on the scaled series (~450 eps)."""
    el, y0 = periapsis_orbit(0.5)
    a, mu = el.a, el.mu
    r = study.run_long(el, y0, method, 200, 5)
    n = r.n_completed + 1
    ex = np.array([np.concatenate(state_at(el, k * r.h)) for k in range(n)])
    x, y, vx, vy = r.y[:, 0], r.y[:, 1], r.y[:, 2], r.y[:, 3]
    dx, dy = x - ex[:, 0], y - ex[:, 1]
    speed_ex = np.hypot(ex[:, 2], ex[:, 3])

    pos_tol = 1e-12 * a
    np.testing.assert_allclose(r.position_error, np.hypot(dx, dy), rtol=0, atol=pos_tol)
    along = (dx * ex[:, 2] + dy * ex[:, 3]) / speed_ex
    np.testing.assert_allclose(r.along_track_error, along, rtol=0, atol=pos_tol)
    perp = np.abs(cross(ex[:, 2], ex[:, 3], dx, dy)) / speed_ex
    np.testing.assert_allclose(np.abs(r.radial_error), perp, rtol=0, atol=pos_tol)
    phase = np.arctan2(cross(ex[:, 0], ex[:, 1], x, y), ex[:, 0] * x + ex[:, 1] * y)
    wrapped = np.mod(np.asarray(r.phase_error) - phase + math.pi, 2 * math.pi) - math.pi
    assert np.max(np.abs(wrapped)) <= 1e-11

    energy = 0.5 * (vx * vx + vy * vy) - mu / np.hypot(x, y)
    np.testing.assert_allclose(
        r.energy_error, (energy - energy[0]) / abs(energy[0]), rtol=0, atol=1e-13
    )
    ang = x * vy - y * vx
    np.testing.assert_allclose(
        r.angular_momentum_error, (ang - ang[0]) / abs(ang[0]), rtol=0, atol=1e-13
    )
    rr = np.hypot(x, y)
    ex_vec = np.column_stack([vy * ang / mu - x / rr, -vx * ang / mu - y / rr])
    lrl = np.hypot(ex_vec[:, 0] - ex_vec[0, 0], ex_vec[:, 1] - ex_vec[0, 1])
    np.testing.assert_allclose(r.lrl_error, lrl, rtol=0, atol=1e-13)
    # The node-0 errors vanish: the reference reproduces the input at t = 0 (4.3, O2).
    assert r.position_error[0] <= 1e-12 * a


def test_along_track_uses_the_exact_velocity_not_the_integrated_one(study: ModuleType) -> None:
    """Mutant "along-track direction from the integrated velocity": on Euler at 200 steps per
    orbit the integrated velocity direction is far from the exact one, so the two projections
    differ by much more than the 1e-12 a tolerance above (asserted here, so the series test
    cannot pass with the mutant)."""
    el, y0 = periapsis_orbit(0.5)
    r = study.run_long(el, y0, "euler", 200, 5)
    n = r.n_completed + 1
    ex = np.array([np.concatenate(state_at(el, k * r.h)) for k in range(n)])
    dx, dy = r.y[:, 0] - ex[:, 0], r.y[:, 1] - ex[:, 1]
    wrong = (dx * r.y[:, 2] + dy * r.y[:, 3]) / np.hypot(r.y[:, 2], r.y[:, 3])
    assert np.max(np.abs(np.asarray(r.along_track_error) - wrong)) > 1e-6 * el.a


# --- R1: angular momentum (Acceptance 1) --------------------------------------------------


@pytest.mark.parametrize("e", [0.0, 0.5])
@pytest.mark.parametrize("method", SYMPLECTIC)
def test_symplectic_methods_keep_angular_momentum(study: ModuleType, method: str, e: float) -> None:
    """R1 (proved): L_1 = L_0 exactly in real arithmetic. Float rounding only, allowance
    1e2 eps sqrt(n) (Tolerances: an empirical random-walk allowance, not a bound; measured
    36-72 eps here at n = 20 000 against an allowance of 14 142 eps)."""
    el, y0 = circular_orbit() if e == 0.0 else periapsis_orbit(e)
    r = study.run_long(el, y0, method, 1000, 20)
    assert r.stop_reason is None
    assert r.n_completed == 20_000
    assert np.max(np.abs(r.angular_momentum_error)) <= 1e2 * EPS * math.sqrt(r.n_completed)


@pytest.mark.parametrize("e", [0.0, 0.5])
def test_euler_changes_angular_momentum_by_h2_v_cross_a_per_step(
    study: ModuleType, e: float
) -> None:
    """R2 first line (proved): L_{n+1} - L_n = h^2 (v_n x a(q_n)) for Euler, exactly in real
    arithmetic. Here v x a = mu L / r^3 > 0 for an anticlockwise orbit, so L grows (a sign
    error in L would make it fall). Compared scaled by |L_0| to 1e-12 (plan): the residual is
    the rounding of the stored states (a few eps |q||v| <= ~2 eps |L| / sin(flight angle))
    and of L itself, ~1e-15; the change per step is ~theta^2 ~ 4e-5."""
    el, y0 = circular_orbit() if e == 0.0 else periapsis_orbit(e)
    r = study.run_long(el, y0, "euler", 1000, 2)
    assert r.stop_reason is None
    q, v = r.y[:-1, :2], r.y[:-1, 2:]
    rn = np.hypot(q[:, 0], q[:, 1])
    acc = -el.mu * q / rn[:, None] ** 3
    predicted = r.h**2 * cross(v[:, 0], v[:, 1], acc[:, 0], acc[:, 1])
    l0 = abs(y0[0] * y0[3] - y0[1] * y0[2])
    step_change = np.diff(np.asarray(r.angular_momentum_error)) * l0
    assert np.all(predicted > 0)
    assert np.max(np.abs(step_change - predicted)) / l0 <= 1e-12


@pytest.mark.parametrize("steps_per_orbit", [16, 1000])
def test_euler_first_step_on_a_circular_orbit(study: ModuleType, steps_per_orbit: int) -> None:
    """R2 (proved): |q_1|^2 = |q_0|^2 (1 + theta^2), |v_1|^2 = |v_0|^2 (1 + theta^2), theta = n h,
    and so E_1 = 1/2 |v_0|^2 (1 + theta^2) - mu / (|q_0| sqrt(1 + theta^2)). theta from
    sqrt(mu / r^3) here (equal to n for a circular orbit). Plan tolerance 1e-12 on ratios and
    on the E change scaled by |E_0|; rounding is a few eps (theta^2 itself is known to a few
    eps relative, and multiplies a number of order 1). N_o >= 9 keeps E_1 < 0
    ((1 + theta^2)^(3/2) < 2), so the step is kept, not stopped as an escape."""
    el, y0 = circular_orbit()
    mu, r0, v0 = el.mu, y0[0], y0[3]
    r = study.run_long(el, y0, "euler", steps_per_orbit, 1)
    assert r.n_completed >= 1
    theta2 = r.h**2 * mu / r0**3
    q1, v1 = r.y[1, :2], r.y[1, 2:]
    assert abs((q1[0] ** 2 + q1[1] ** 2) / r0**2 - (1 + theta2)) <= 1e-12
    assert abs((v1[0] ** 2 + v1[1] ** 2) / v0**2 - (1 + theta2)) <= 1e-12
    e0 = 0.5 * v0 * v0 - mu / r0
    e1 = 0.5 * v0 * v0 * (1 + theta2) - mu / (r0 * math.sqrt(1 + theta2))
    assert abs(r.energy_error[1] - (e1 - e0) / abs(e0)) <= 1e-12


# --- One hand-computed step (catches drift-then-kick and Verlet's old-q kick) -------------


@pytest.mark.parametrize("method", ["euler", *SYMPLECTIC])
def test_one_step_equals_the_hand_computed_state(study: ModuleType, method: str) -> None:
    """32 steps per orbit keeps E_1 < 0 for all three (by the hand step; Euler escapes at 16)."""
    el, y0 = periapsis_orbit(0.3)
    r = study.run_long(el, y0, method, 32, 1)
    assert r.n_completed >= 1
    ref = hand_step(method, el.mu, y0, r.h)
    assert step_deviation(r.y[1], ref, y0) <= ONE_STEP_TOL


@pytest.mark.parametrize(
    ("name", "factory"),
    [("symplectic_euler", drift_then_kick), ("velocity_verlet", old_position_verlet)],
)
def test_planted_mutants_fail_the_one_step_test(
    study: ModuleType, monkeypatch: pytest.MonkeyPatch, name: str, factory: Any
) -> None:
    used: list[bool] = []

    def spy(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
        used.append(True)
        return factory(accel)

    monkeypatch.setattr(study, name, spy)
    el, y0 = periapsis_orbit(0.3)
    r = study.run_long(el, y0, name, 32, 1)
    assert used, f"integrator_study must look up {name} at run time"
    ref = hand_step(name, el.mu, y0, r.h)
    assert r.n_completed >= 1
    assert step_deviation(r.y[1], ref, y0) > 1e3 * ONE_STEP_TOL


def test_old_position_verlet_breaks_angular_momentum(
    study: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With a_1 at the old q, L_1 = L_0 + (h^2/2) v x a_0 (hand algebra as R1): the R1 test's
    allowance is exceeded by many orders of magnitude, so that test catches it too."""
    monkeypatch.setattr(study, "velocity_verlet", old_position_verlet)
    el, y0 = periapsis_orbit(0.5)
    r = study.run_long(el, y0, "velocity_verlet", 1000, 2)
    assert np.max(np.abs(r.angular_momentum_error)) > 1e6 * EPS * math.sqrt(r.n_completed)


# --- Long run (Acceptance 2; observed, tested at these values only) ----------------------


def test_long_run_energy_behaviour(study: ModuleType) -> None:
    """e = 0.5, 200 steps per orbit, 100 orbits. Observed values (scratch run of the shared
    2.4 steppers against these formulas, x86_64): Verlet max |dE/E0| 2.69e-3, flat (first-10
    and last-10 maxima equal to 3 digits); RK4 grows from 9.9e-6 (first 10 orbits) to 9.3e-5
    (last 10); Euler escapes near orbit 77 with |dE/E0| ~ 1 at its last kept node.

    The plan (Acceptance 2, as revised) compares Verlet with Euler, not RK4: RK4, order 4, ends
    smaller than Verlet's band over 100 orbits (9.3e-5 vs 2.69e-3), so no claim is made for it."""
    el, y0 = periapsis_orbit(0.5)
    n_o = 200
    runs = {m: study.run_long(el, y0, m, n_o, 100) for m in ("euler", "rk4", "velocity_verlet")}
    verlet, rk4, euler = runs["velocity_verlet"], runs["rk4"], runs["euler"]
    assert verlet.stop_reason is None
    assert rk4.stop_reason is None

    def window_max(run: Any, lo_orbit: int, hi_orbit: int) -> float:
        err = np.abs(np.asarray(run.energy_error))
        return float(err[lo_orbit * n_o : hi_orbit * n_o + 1].max())

    verlet_max = float(np.max(np.abs(verlet.energy_error)))
    assert verlet_max * 1e2 <= abs(euler.energy_error[-1])
    assert window_max(rk4, 90, 100) > window_max(rk4, 0, 10)
    assert window_max(verlet, 90, 100) <= 2 * window_max(verlet, 0, 10)


# --- Convergence through run_convergence (Acceptance 3; observed) ------------------------

# Per-method windows of the plan's Tolerances. RK4's is {128 ... 1024} (measured 4.15 with
# fit_order on this orbit; at {32 ... 256} it is 4.43, pre-asymptotic: local orders 4.63, 4.42,
# 4.25), as the revised plan records. Errors at RK4's finest step
# (~1.5e-9 a) stay far above the round-off floor 100 N eps a (~2.3e-11 a at N = 1024).
WINDOWS = {
    "euler": [1024, 2048, 4096, 8192, 16384],
    "rk4": [128, 256, 512, 1024],
    "symplectic_euler": [64, 128, 256, 512, 1024],
    "velocity_verlet": [64, 128, 256, 512, 1024],
}
THEORY = {"euler": 1, "rk4": 4, "symplectic_euler": 1, "velocity_verlet": 2}


@pytest.mark.parametrize("method", METHODS)
def test_fitted_orders_on_one_mild_orbit(study: ModuleType, method: str) -> None:
    """One orbit, e = 0.3, from periapsis; slope of max-over-nodes position error vs h within
    0.25 of the theoretical order (plan Tolerances, observed). Max over ALL nodes: at the
    period end symplectic Euler is superconvergent (slope ~2), which this test would catch."""
    assert study.THEORETICAL_ORDER[method] == THEORY[method]
    el, y0 = periapsis_orbit(0.3)
    window = WINDOWS[method]
    (mc,) = study.run_orders(el, y0, window, [method])
    assert mc.method == method
    assert [run.n_steps for run in mc.runs] == sorted(window)
    fit = mc.fits["position"]
    assert fit is not None
    assert fit.n_points == len(window)
    assert abs(fit.order - THEORY[method]) <= 0.25


# --- Stops (Acceptance 4, D7) -------------------------------------------------------------


@pytest.mark.parametrize("method", SYMPLECTIC)
def test_e_09_with_20_steps_per_orbit_escapes_at_the_first_step(
    study: ModuleType, method: str
) -> None:
    """The hand-computed first step (50 digits) already has E_1 >= 0, so the run must stop with
    "escape" and keep node 0 only. With the escape stop removed the run would go on."""
    el, y0 = periapsis_orbit(0.9)
    h = el.period / 20
    assert hand_energy(el.mu, hand_step(method, el.mu, y0, h)) > 0  # precondition, by hand
    r = study.run_long(el, y0, method, 20, 200)
    assert r.stop_reason == "escape"
    assert r.n_completed == 0
    assert r.orbits_completed == 0
    assert len(r.energy_error) == 1


@pytest.mark.parametrize("method", METHODS)
def test_e_05_with_8_steps_per_orbit_is_stopped_with_its_reason(
    study: ModuleType, method: str
) -> None:
    """Euler and both symplectic methods escape at step 1 (E_1 > 0 by the hand step, checked);
    RK4 escapes a few steps later (observed: step 14). Every run is stopped with a reason and
    keeps only nodes before the stop."""
    el, y0 = periapsis_orbit(0.5)
    r = study.run_long(el, y0, method, 8, 200)
    assert r.stop_reason in STOPS
    assert r.n_completed < r.n_steps
    assert r.orbits_completed == r.n_completed // 8
    assert len(r.t) == r.n_completed + 1
    if method != "rk4":
        assert hand_energy(el.mu, hand_step(method, el.mu, y0, el.period / 8)) > 0
        assert r.stop_reason == "escape"
        assert r.n_completed == 0
    # Every kept node is bound: (E - E0)/|E0| < 1 <=> E < 0 (E0 < 0).
    assert np.all(np.asarray(r.energy_error) < 1.0)


@pytest.mark.parametrize(
    ("kind", "reason"),
    [("close", "close_encounter"), ("escape", "escape"), ("nan", "diverged")],
)
def test_planted_states_stop_the_run_before_they_are_kept(
    study: ModuleType, monkeypatch: pytest.MonkeyPatch, kind: str, reason: str
) -> None:
    """D7: a planted orbit through r < 1e-3 r_p, a planted unbound state, a planted non-finite
    state, each at the step from node 2 to node 3: the run stops with that reason and keeps
    nodes 0-2 (the triggering state is not kept)."""
    monkeypatch.setattr(study, "symplectic_euler", planted(kind))
    el, y0 = periapsis_orbit(0.5)
    r = study.run_long(el, y0, "symplectic_euler", 100, 1)
    assert r.stop_reason == reason
    assert r.n_completed == 2
    assert r.orbits_completed == 0
    assert np.shape(r.y) == (3, 4)
    assert np.all(np.isfinite(r.y))
    for name in ("position_error", "energy_error", "angular_momentum_error", "lrl_error"):
        assert len(getattr(r, name)) == 3
        assert np.all(np.isfinite(getattr(r, name)))


def test_per_orbit_max_takes_each_orbits_largest_absolute_error(study: ModuleType) -> None:
    # Hand values: 2 orbits of 3 steps, nodes 0..6, then 2 kept nodes of an unfinished orbit.
    # Orbit 1 is nodes 1..3, orbit 2 is nodes 4..6; the unfinished nodes 7..8 are ignored.
    err = np.array([0.5, -1.0, 4.0, 0.25, -3.0, 2.0, 1.0, 99.0, -99.0])
    run = SimpleNamespace(steps_per_orbit=3, orbits_completed=2)
    assert study.per_orbit_max(err, run).tolist() == [0.5, 4.0, 3.0]
    none = SimpleNamespace(steps_per_orbit=3, orbits_completed=0)
    assert study.per_orbit_max(err[:3], none).tolist() == [0.5]


def test_the_phase_error_counts_whole_turns_and_points_along_the_orbit(
    study: ModuleType,
) -> None:
    """On a circular orbit the exact planet has turned by exactly n t, so the phase error is the
    angle the integrated planet has swept (summed step by step here, each step well under half a
    turn) minus n t. Euler spirals outward and slows down, so it falls behind for good, by more
    than one turn in 20 orbits. The mirror image goes round clockwise and must fall behind by as
    much. Tolerance: the exact position's own error of about 1e-12 a, over some 800 steps: 1e-9."""
    el, y0 = circular_orbit()
    r = study.run_long(el, y0, "euler", 40, 20)
    x, y = r.y[:, 0], r.y[:, 1]
    steps = np.arctan2(cross(x[:-1], y[:-1], x[1:], y[1:]), x[:-1] * x[1:] + y[:-1] * y[1:])
    swept = np.concatenate([[0.0], np.cumsum(steps)])
    behind = swept - 2 * math.pi * r.t / el.period
    np.testing.assert_allclose(r.phase_error, behind, rtol=0, atol=1e-9)
    assert r.phase_error[-1] < -2 * math.pi
    assert np.all(np.diff(r.phase_error[1:]) < 0)

    p = PRESETS["leo_satellite"]
    mirror = elements(p["m1"], p["m2"], (p["x0"], -p["y0"]), (p["vx0"], -p["vy0"]))
    flipped = study.run_long(mirror, y0 * np.array([1, -1, 1, -1]), "euler", 40, 20)
    np.testing.assert_allclose(flipped.phase_error, r.phase_error, rtol=0, atol=1e-9)
