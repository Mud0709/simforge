"""Long-run integrator comparison: the model, its per-run checks and refusals (roadmap 4.4,
slice 1; plan D2, D3, D7, D8, D9; Slice 1 Acceptance items 4-5 and the mutants).

Written test-first: the modules are imported inside fixtures, so the tests fail with
ModuleNotFoundError until built. One test (the 200-orbit reference) uses only 4.3's code and
passes already: it pins the claim IC5 rests on.

References: R1 and R2 (hand algebra, plan), the plan's caps and thresholds, a planted stepper
(monkeypatched factory) that forces a close encounter, Verlet with its second kick at the old
position (breaks L by (h^2/2) v x a per step, hand algebra as R1), and an independent reduction
of the mean anomaly with exact rationals (``fractions``) and a 40-digit pi.

Interface the builder implements:

``simforge.physics.orbits.integrator_schemas.OrbitIntegratorRequest`` (see the schema tests):
    m1, m2 (kg), x0, y0 (m), vx0, vy0 (m/s): the relative state, as 4.3; orbits (int,
    1-200); steps_per_orbit (list of int, each 8-20 000, 1-4 distinct values); methods
    (1-4 distinct of "euler", "rk4", "symplectic_euler", "velocity_verlet"; default all four);
    save_experiment (bool, default True).

``simforge.physics.orbits.integrator_model``:
    MODEL_INFO (id "physics.orbits.integrators"), UNITS (dict, non-empty), ASSUMPTIONS (list,
    non-empty); MAX_STEPS_PER_RUN = 100_000 (orbits x steps_per_orbit, per (method, N_o));
    MAX_TOTAL_STEPS = 800_000 (summed over methods and N_o values).
    ``run(request) -> computation`` with:
      runs: one per (method, steps_per_orbit), methods outer and N_o inner, request order;
        each with method, steps_per_orbit, stop_reason (None | "escape" | "close_encounter" |
        "diverged"), n_completed, orbits_completed;
      checks: list[ValidationCheck] with ids
        "IC1"  exact state at t = 0 equals the input, energy within 1e-10 relative (tested);
        "IC2_<method>_<steps_per_orbit>"  one per symplectic run: value max |L_n - L_0|/|L_0|
               over the KEPT nodes (up to any stop), threshold 1e2 * eps * sqrt(n_completed)
               (R1), passed True/False, never None;
        "IC3"  Euler's first-step growth of |q|^2 equals 1 + theta^2 to 1e-12 (R2), on a
               circular orbit (e = 0) with "euler" requested; absent or passed None otherwise;
        "IC4"  every reported error finite and >= 0;
        "IC5"  the exact reference one period later equals the state now (self-consistency).
    Field bounds and non-finite values are the request's (pydantic ``ValidationError``); the
    rest raise ``ModelDomainError`` from ``run`` (the schema tests pin that the request does
    not check them; the helper here accepts either) with a message naming what to change:
    e > 0.9 (the vis-viva e = 0.9
    state, which computes to 0.9 + 1 ulp, must be ACCEPTED: compare with a rounding
    allowance), unbound orbits (4.3's "not bound" message), the two step caps.
"""

from __future__ import annotations

import importlib
import math
from collections.abc import Callable
from fractions import Fraction
from types import ModuleType
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.core.errors import ModelDomainError
from simforge.numerics import fixed_step
from simforge.physics.orbits.kepler import solve_kepler
from simforge.physics.orbits.schemas import AU, M_SUN, PRESETS
from simforge.physics.orbits.two_body import G, elements, state_at, state_from_anomaly
from tests.approx import rel_approx

EPS = float(np.finfo(np.float64).eps)
SYMPLECTIC = ("symplectic_euler", "velocity_verlet")
STOPS = ("escape", "close_encounter", "diverged")
# pi to 40 digits (enough: M ~ 1.3e3 rad needs the reduction to ~1e-20 relative)
PI_40 = Fraction("3.141592653589793238462643383279502884197")


@pytest.fixture
def schemas() -> ModuleType:
    return importlib.import_module("simforge.physics.orbits.integrator_schemas")


@pytest.fixture
def model() -> ModuleType:
    return importlib.import_module("simforge.physics.orbits.integrator_model")


@pytest.fixture
def study() -> ModuleType:
    return importlib.import_module("simforge.physics.orbits.integrator_study")


def orbit(e: float, m1: float = M_SUN, m2: float = M_SUN, a: float = AU) -> dict[str, float]:
    """Periapsis on +x moving +y, speed by vis-viva."""
    mu = G * (m1 + m2)
    rp = a * (1.0 - e)
    return {"m1": m1, "m2": m2, "x0": rp, "y0": 0.0, "vx0": 0.0,
            "vy0": math.sqrt(mu * (1.0 + e) / rp)}  # fmt: skip


def circular() -> dict[str, float]:
    """4.3's LEO preset, whose eccentricity computes to exactly 0.0."""
    p = PRESETS["leo_satellite"]
    return {k: p[k] for k in ("m1", "m2", "x0", "y0", "vx0", "vy0")}


def run(schemas: ModuleType, model: ModuleType, **body: Any) -> Any:
    request = schemas.OrbitIntegratorRequest.model_validate({**body, "save_experiment": False})
    return model.run(request)


def checks(c: Any) -> dict[str, Any]:
    return {ch.id: ch for ch in c.checks}


def refusal(schemas: ModuleType, model: ModuleType, **body: Any) -> str:
    """The refusal message, whether the request or the model refuses."""
    try:
        run(schemas, model, **body)
    except (ValidationError, ModelDomainError) as exc:
        return str(exc)
    pytest.fail(f"not refused: {body}")


def digits(msg: str) -> str:
    """The message with thousands separators removed (comma, underscore, thin spaces)."""
    for sep in (",", "_", chr(0x202F), chr(0x2009)):
        msg = msg.replace(sep, "")
    return msg


# --- Identity ----------------------------------------------------------------------------


def test_model_identity_and_caps(model: ModuleType) -> None:
    assert model.MODEL_INFO.id == "physics.orbits.integrators"
    assert model.UNITS
    assert model.ASSUMPTIONS
    assert model.MAX_STEPS_PER_RUN == 100_000  # plan D8
    assert model.MAX_TOTAL_STEPS == 800_000  # plan D8


# --- IC1, IC2, IC4, IC5 on a mild run ----------------------------------------------------


def test_checks_on_a_mild_eccentric_run(schemas: ModuleType, model: ModuleType) -> None:
    """e = 0.5, 1000 steps per orbit, 20 orbits: no run stops; R1 holds (measured 36-72 eps
    against an allowance of 1e2 sqrt(20 000) = 14 142 eps)."""
    c = run(schemas, model, **orbit(0.5), orbits=20, steps_per_orbit=[1000])
    assert [(r.method, r.steps_per_orbit) for r in c.runs] == [
        ("euler", 1000),
        ("rk4", 1000),
        ("symplectic_euler", 1000),
        ("velocity_verlet", 1000),
    ]
    assert all(r.stop_reason is None and r.n_completed == 20_000 for r in c.runs)
    assert all(r.orbits_completed == 20 for r in c.runs)
    ch = checks(c)
    for cid in ("IC1", "IC4", "IC5"):
        assert ch[cid].passed is True, cid
    for m in SYMPLECTIC:
        row = ch[f"IC2_{m}_1000"]
        assert row.passed is True
        # The threshold is the plan's rule, n = steps kept; 1e-12 relative covers its own
        # rounding (a product and a square root).
        assert row.threshold == rel_approx(1e2 * EPS * math.sqrt(20_000), 1e-12)
        assert 0.0 <= row.value <= row.threshold
    assert "IC3" not in ch or ch["IC3"].passed is None  # e = 0.5: R2 does not apply
    assert not any(k.startswith("IC2_euler") or k.startswith("IC2_rk4") for k in ch)


def test_ic3_on_a_circular_orbit(schemas: ModuleType, model: ModuleType) -> None:
    """R2 (proved): on e = 0, Euler's first step multiplies |q|^2 by exactly 1 + theta^2;
    the plan's threshold 1e-12 is far above the few-eps rounding of the ratio."""
    c = run(schemas, model, **circular(), orbits=1, steps_per_orbit=[1000])
    row = checks(c)["IC3"]
    assert row.passed is True
    assert row.threshold == rel_approx(1e-12, 1e-12)
    assert 0.0 <= row.value <= 1e-12


def test_ic3_applies_when_a_typed_circular_state_rounds_to_a_tiny_eccentricity(
    schemas: ModuleType, model: ModuleType
) -> None:
    """Review fix: the circular speed sqrt(mu/r) at r = 1.5e11 m computes to e of a few eps,
    not 0. R2's residual grows only by about e * theta^2 (q and v are then perpendicular to
    within e), far below the 1e-12 threshold, so IC3 applies up to e = 1e-13."""
    body = orbit(0.0, a=1.5e11)
    c = run(schemas, model, **body, orbits=1, steps_per_orbit=[1000])
    e = c.elements.e
    assert 0.0 < e <= 1e-13  # precondition: rounding, not exactly circular
    row = checks(c)["IC3"]
    assert row.passed is True
    assert 0.0 <= row.value <= 1e-12
    far = run(schemas, model, **orbit(1e-6), orbits=1, steps_per_orbit=[1000])
    assert checks(far)["IC3"].passed is None  # e = 1e-6: R2 does not apply


def test_ic5_and_stops_over_200_orbits(schemas: ModuleType, model: ModuleType) -> None:
    """e = 0.5 at 8 steps per orbit: every method stops (escape after 1-14 steps, observed),
    while IC5 checks the reference over the full 200 orbits."""
    c = run(schemas, model, **orbit(0.5), orbits=200, steps_per_orbit=[8])
    assert all(r.stop_reason in STOPS for r in c.runs)
    assert all(r.orbits_completed == r.n_completed // 8 for r in c.runs)
    ch = checks(c)
    assert ch["IC5"].passed is True
    assert ch["IC1"].passed is True
    assert ch["IC4"].passed is True
    for m in SYMPLECTIC:
        assert ch[f"IC2_{m}_8"].passed in (True, False)  # evaluated, never hidden


def test_reference_at_200_orbits_matches_a_careful_mean_anomaly_reduction() -> None:
    """Plan D9/IC5 and R3: the exact reference after 200 orbits (e = 0.9, the worst case),
    against the state from M = M0 + n t formed EXACTLY in rationals and reduced mod 2 pi with
    a 40-digit pi, then 4.3's Kepler solver and state map. Plan tolerance 1e-9 a; R3 expects
    ~6e-12 relative (M0 + n t rounds by ~ulp(1257) ~ 2.3e-13 rad, amplified by up to
    (1 + e)/(1 - e) ~ 19 at periapsis). Uses only 4.3's code: passes today by design."""
    b = orbit(0.9)
    el = elements(b["m1"], b["m2"], (b["x0"], b["y0"]), (b["vx0"], b["vy0"]))
    for k in (199.5, 200.0):
        t = k * el.period
        m_exact = Fraction(el.M0) + Fraction(el.n) * Fraction(t)
        two_pi = 2 * PI_40
        m_red = float(m_exact - two_pi * math.floor(m_exact / two_pi))
        big_e, _ = solve_kepler(m_red, el.e)
        (xr, yr), _ = state_from_anomaly(el, big_e)
        (x, y), _ = state_at(el, t)
        assert math.hypot(x - xr, y - yr) <= 1e-9 * el.a


# --- Mutant and planted orbit (D7, R1) ---------------------------------------------------


def old_position_verlet(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
    def step(_f: Any, t: float, y: np.ndarray, h: float) -> np.ndarray:
        q, v = y[:2], y[2:]
        a0 = accel(t, q)
        q1 = q + h * v + (h * h / 2) * a0
        return np.concatenate([q1, v + (h / 2) * (a0 + accel(t + h, q))])

    return step


def test_mutant_verlet_fails_ic2(
    schemas: ModuleType, model: ModuleType, study: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    """L_1 = L_0 + (h^2/2) v x a_0 per step (hand algebra): over 2000 steps at e = 0.5 the
    relative drift is 0.045 (measured with the shared stepper replaced the same way), about
    4e10 times the allowance 1e2 eps sqrt(2000) ~ 1e-12."""
    body: dict[str, Any] = {**orbit(0.5), "orbits": 2, "steps_per_orbit": [1000],
                            "methods": ["velocity_verlet"]}  # fmt: skip
    assert checks(run(schemas, model, **body))["IC2_velocity_verlet_1000"].passed is True
    monkeypatch.setattr(study, "velocity_verlet", old_position_verlet)
    assert checks(run(schemas, model, **body))["IC2_velocity_verlet_1000"].passed is False


def test_planted_close_encounter_stops_and_ic2_covers_only_kept_nodes(
    schemas: ModuleType, model: ModuleType, study: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A stepper planted to move the body to 1e-5 of its distance (r < 3e-5 r_p < 1e-3 r_p)
    on the step from node 2 to node 3. The run stops with "close_encounter" after 2 kept
    steps; IC2 is evaluated on those only (the planted state would change L by a factor
    1e-5, so including it would fail IC2)."""

    def factory(accel: Callable[[float, np.ndarray], np.ndarray]) -> fixed_step.Stepper:
        true_step = fixed_step.symplectic_euler(accel)

        def step(f: Any, t: float, y: np.ndarray, h: float) -> np.ndarray:
            out = true_step(f, t, y, h)
            if abs(t - 2 * h) < 0.5 * h:
                return np.concatenate([1e-5 * out[:2], out[2:]])
            return out

        return step

    monkeypatch.setattr(study, "symplectic_euler", factory)
    c = run(schemas, model, **orbit(0.5), orbits=2, steps_per_orbit=[100],
            methods=["symplectic_euler"])  # fmt: skip
    (r,) = c.runs
    assert r.stop_reason == "close_encounter"
    assert r.n_completed == 2
    assert r.orbits_completed == 0
    ch = checks(c)
    assert ch["IC2_symplectic_euler_100"].passed is True
    assert ch["IC4"].passed is True


def test_e_09_is_accepted_and_both_symplectic_methods_escape(
    schemas: ModuleType, model: ModuleType
) -> None:
    """Acceptance 4 at the model: the vis-viva e = 0.9 state (computes to 0.9 + 1 ulp) is
    within the cap, and at 20 steps per orbit the first step is already unbound (hand step in
    the study tests)."""
    c = run(schemas, model, **orbit(0.9), orbits=10, steps_per_orbit=[20],
            methods=list(SYMPLECTIC))  # fmt: skip
    assert [r.stop_reason for r in c.runs] == ["escape", "escape"]


# --- Refusals (Acceptance 5) -------------------------------------------------------------


def test_refuses_eccentricity_above_0_9(schemas: ModuleType, model: ModuleType) -> None:
    msg = refusal(schemas, model, **orbit(0.905), orbits=1, steps_per_orbit=[100])
    assert "0.9" in msg


def test_refuses_an_unbound_orbit(schemas: ModuleType, model: ModuleType) -> None:
    b = orbit(0.0)
    b["vy0"] *= 1.5  # above sqrt(2) times the circular speed: unbound
    msg = refusal(schemas, model, **b, orbits=1, steps_per_orbit=[100])
    assert "not bound" in msg


@pytest.mark.parametrize(
    ("field", "value"),
    [("steps_per_orbit", [7]), ("steps_per_orbit", [20_001]), ("orbits", 201), ("orbits", 0)],
)
def test_refuses_bounds_and_names_the_field(
    schemas: ModuleType, model: ModuleType, field: str, value: Any
) -> None:
    body: dict[str, Any] = {**orbit(0.5), "orbits": 1, "steps_per_orbit": [100], field: value}
    assert field in refusal(schemas, model, **body)


@pytest.mark.parametrize("field", ["m1", "m2", "x0", "y0", "vx0", "vy0"])
@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
def test_refuses_non_finite(schemas: ModuleType, model: ModuleType, field: str, bad: float) -> None:
    body: dict[str, Any] = {**orbit(0.5), "orbits": 1, "steps_per_orbit": [100], field: bad}
    assert "finite" in refusal(schemas, model, **body)


def test_refuses_over_the_per_run_cap(schemas: ModuleType, model: ModuleType) -> None:
    """200 orbits x 1000 steps = 200 000 > 100 000 (D8): refused before any run, naming the
    cap and what to lower."""
    msg = refusal(schemas, model, **orbit(0.5), orbits=200, steps_per_orbit=[1000])
    assert "100000" in digits(msg)
    assert "orbits" in msg or "steps_per_orbit" in msg


def test_refuses_over_the_total_cap(schemas: ModuleType, model: ModuleType) -> None:
    """4 methods x 10 orbits x (10 000 + 9 000 + 8 000 + 7 000) = 1 360 000 > 800 000, while
    each run is <= 100 000 (D8)."""
    msg = refusal(
        schemas, model, **orbit(0.5), orbits=10, steps_per_orbit=[10_000, 9_000, 8_000, 7_000]
    )
    assert "800000" in digits(msg)
    assert any(word in msg for word in ("orbits", "steps_per_orbit", "methods"))


def test_accepts_a_run_exactly_at_the_per_run_cap(schemas: ModuleType, model: ModuleType) -> None:
    """10 x 10 000 = 100 000 steps: at the cap, accepted (catches < for <=). One method on the
    circular orbit, which Euler does not escape at this step (theta = 6.3e-4)."""
    c = run(schemas, model, **circular(), orbits=10, steps_per_orbit=[10_000], methods=["euler"])
    (r,) = c.runs
    assert r.stop_reason is None
    assert r.n_completed == 100_000
