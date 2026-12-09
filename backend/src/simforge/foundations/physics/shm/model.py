"""One run of IB module P5: simple harmonic motion of a spring or a small-angle pendulum.

Pure computation: no HTTP, no database. The formulas come from :mod:`core`; this module adds
the curves over two periods, the roadmap 2.3 oscillator engine as a second code path, the
exact pendulum period (beyond IB) and the per-run checks.

Identity checks use **engineering** bounds: C = 16 times ε = 2⁻⁵² times a stated scale (each
quantity is a few rounded operations, not proved). The engine check uses the 2.3 oscillator's
own measured threshold; the pendulum check uses a stated tolerance of a separate integration.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np
from scipy.integrate import solve_ivp

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.shm import core
from simforge.foundations.physics.shm.schemas import FoundationsShmRequest, PendulumSHM
from simforge.physics.oscillator import analytical, numerical
from simforge.physics.oscillator import model as oscillator
from simforge.physics.projectile.schemas import SolverSettings

MODEL_INFO = ModelInfo(
    id="physics.foundations.shm",
    version="1.0.0",
    name="IB Foundations: simple harmonic motion",
    description="A mass on a spring or a small-angle pendulum: x, v and a against time, "
    "a = −ω²x, the period, and for HL the phase angle and the exchange of kinetic and "
    "potential energy; the pendulum's SHM period beside its exact period.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "displacement": "m",
    "time": "s",
    "velocity": "m/s",
    "acceleration": "m/s²",
    "angular_frequency": "rad/s",
    "frequency": "Hz",
    "energy": "J",
    "phase": "rad",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="no_damping",
        statement="No friction or air resistance: the amplitude and the total energy stay "
        "constant (damping is in the main Physics lab's oscillator).",
    ),
    Assumption(
        id="ideal_spring",
        statement="The spring obeys Hooke's law F = −kx and has no mass.",
    ),
    Assumption(
        id="small_angle",
        statement="The pendulum is a point mass on a light string, and sin θ ≈ θ (θ in rad), so "
        "its motion is SHM along the arc x = lθ. The exact period, which grows with θ₀, is "
        "shown beside it (beyond IB).",
    ),
]

EPS = 2.0**-52
C = 16.0
CURVE_POINTS = 161  # two periods, 80 intervals each
ENGINE = SolverSettings(method="DOP853", rtol=1e-10, atol=1e-10)
PENDULUM_RTOL = 1e-12  # the separate nonlinear-pendulum integration
PENDULUM_ALLOWANCE = 1e-8  # relative; about 10⁴ times the integration's tolerance


@dataclass(frozen=True)
class ShmComputation:
    shm: dict[str, Any]
    curves: dict[str, list[float]]
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _check(
    check_id: str,
    label: str,
    error: float,
    bound: float,
    note: str,
    *,
    kind: Literal["exact_identity", "numerical_diagnostic"] = "exact_identity",
    allowance: str = "Allowance C·ε·scale with C = 16, an engineering bound (not proved).",
) -> ValidationCheck:
    ratio = error / bound if bound > 0 else (0.0 if error == 0 else math.inf)
    return ValidationCheck(
        id=check_id,
        label=label,
        value=ratio if math.isfinite(ratio) else 1e300,
        threshold=1.0,
        passed=ratio <= 1.0,
        kind=kind,
        note=f"{note} {allowance} Pass at or below 1.",
    )


def nonlinear_quarter_period(length: float, g: float, theta0: float) -> float:
    """Time for a pendulum released from rest at θ₀ to reach θ = 0, by integrating
    θ'' = −(g/l) sin θ (no small-angle step), s. Four of these make the exact period."""

    def rhs(_t: float, y: np.ndarray) -> list[float]:
        return [y[1], -(g / length) * math.sin(y[0])]

    def at_bottom(_t: float, y: np.ndarray) -> float:
        return float(y[0])

    at_bottom.terminal = True  # type: ignore[attr-defined]
    at_bottom.direction = -1  # type: ignore[attr-defined]
    t_max = 4.0 * core.pendulum_period_exact(length, g, theta0)
    sol = solve_ivp(
        rhs,
        (0.0, t_max),
        [theta0, 0.0],
        method="DOP853",
        rtol=PENDULUM_RTOL,
        atol=PENDULUM_RTOL * theta0,
        events=at_bottom,
    )
    if not sol.success or len(sol.t_events[0]) == 0:
        raise RuntimeError(f"the pendulum integration did not reach the bottom: {sol.message}")
    return float(sol.t_events[0][0])


def run(request: FoundationsShmRequest) -> ShmComputation:
    start = time.perf_counter()
    s = request.setup
    m, phi = s.m, s.phi
    if isinstance(s, PendulumSHM):
        omega = core.omega_pendulum(s.length, s.g)
        theta0 = math.radians(s.theta0_deg)
        x0 = s.length * theta0
    else:
        omega = core.omega_spring(s.m, s.k)
        x0 = s.x0
    t_period = core.period(omega)
    e_total = core.total_energy(m, omega, x0)

    ts = [2.0 * t_period * j / (CURVE_POINTS - 1) for j in range(CURVE_POINTS)]
    xs = [core.displacement(x0, omega, phi, t) for t in ts]
    vs = [core.velocity(x0, omega, phi, t) for t in ts]
    acc = [core.acceleration(omega, x) for x in xs]
    ek = [core.kinetic_energy(m, v) for v in vs]
    ep = [core.potential_energy(m, omega, x) for x in xs]

    # The roadmap 2.3 oscillator engine: the same motion as m x'' + kx = 0, with k = mω².
    p = analytical.OscillatorInputs(
        mass=m,
        spring_constant=m * omega * omega,
        initial_displacement=xs[0],
        initial_velocity=vs[0],
    )
    duration = 2.0 * t_period
    x_scale = analytical.scale(p, duration)
    sol = numerical.integrate(
        p,
        duration=duration,
        scale=x_scale,
        method=ENGINE.method,
        rtol=ENGINE.rtol,
        atol=ENGINE.atol,
    )
    engine_err = max(
        abs(float(xn) - core.displacement(x0, omega, phi, float(tn)))
        for tn, xn in zip(sol.t, sol.x, strict=True)
    )
    x_engine = [float(v) for v in sol.sample(np.asarray(ts))[0]]

    half = (CURVE_POINTS - 1) // 2
    checks = [
        _check(
            "SHM-ENERGY",
            "Ek + Ep = ½mω²x₀² at every instant",
            max(abs(k + q - e_total) for k, q in zip(ek, ep, strict=True)),
            C * EPS * e_total,
            "Kinetic plus potential energy at each of the 161 times, against the total "
            "(HL); scale E.",
        ),
        _check(
            "SHM-SPEED",
            "v = ±ω√(x₀² − x²)",
            max(
                abs(v * v - omega * omega * (x0 - x) * (x0 + x))
                for v, x in zip(vs, xs, strict=True)
            ),
            C * EPS * omega * omega * x0 * x0,
            "v² from the velocity formula against ω²(x₀² − x²) from the displacement (HL); "
            "scale (ωx₀)².",
        ),
        _check(
            "SHM-PERIOD",
            "The motion repeats after T = 2π/ω",
            max(abs(xs[j + half] - xs[j]) for j in range(half + 1)),
            C * EPS * x0 * (4.0 * math.pi + abs(phi) + 1.0),
            "x(t + T) against x(t) over the first period; scale x₀ times the size of the "
            "phase ωt + φ, which is rounded.",
        ),
        _check(
            "SHM-ENGINE",
            "The 2.3 oscillator engine gives the same x(t)",
            engine_err / x_scale,
            oscillator.threshold("displacement_error", ENGINE, 2.0),
            "The roadmap 2.3 engine (a numerical solver, a separate code path) at its own step "
            "times, against x₀ sin(ωt + φ), relative to its scale X.",
            kind="numerical_diagnostic",
            allowance="Allowance: the 2.3 oscillator's displacement threshold for two cycles at "
            "rtol = atol = 10⁻¹⁰, measured there on a corner grid (not proved).",
        ),
    ]
    notes: list[str] = []
    period_exact = period_error = energy_exact = None
    if isinstance(s, PendulumSHM):
        period_exact = core.pendulum_period_exact(s.length, s.g, theta0)
        period_error = (period_exact - t_period) / period_exact
        energy_exact = core.pendulum_energy_exact(m, s.g, s.length, theta0)
        quarter = nonlinear_quarter_period(s.length, s.g, theta0)
        checks.append(
            _check(
                "SHM-PENDULUM-EXACT",
                "The exact period agrees with a direct integration of the real pendulum",
                abs(4.0 * quarter - period_exact) / period_exact,
                PENDULUM_ALLOWANCE,
                "θ'' = −(g/l) sin θ integrated without the small-angle step (time to the "
                "bottom, times 4) against 2π√(l/g)/AGM(1, cos(θ₀/2)), relative (beyond IB).",
                kind="numerical_diagnostic",
                allowance="Allowance 10⁻⁸ relative, about 10⁴ times the integration's "
                "tolerance of 10⁻¹² (a stated choice, not proved).",
            )
        )
        notes.append(
            f"x is the distance along the arc, lθ. At θ₀ = {s.theta0_deg:g}° the SHM period is "
            f"{period_error * 100:.3g}% shorter than the real pendulum's: the small-angle "
            "approximation sin θ ≈ θ."
        )
        if period_error > 0.01:
            notes.append(
                "The amplitude is not small: the real motion is periodic but not SHM, so treat "
                "the SHM numbers as an approximation."
            )
    shm = {
        "omega": omega,
        "frequency": 1.0 / t_period,
        "period": t_period,
        "amplitude": x0,
        "max_speed": omega * x0,
        "max_acceleration": omega * omega * x0,
        "total_energy": e_total,
        "x_start": xs[0],
        "v_start": vs[0],
        "period_exact": period_exact,
        "period_error": period_error,
        "energy_exact": energy_exact,
    }
    curves = {"t": ts, "x": xs, "v": vs, "a": acc, "ek": ek, "ep": ep, "x_engine": x_engine}
    summary: dict[str, Any] = {
        "kind": s.kind,
        "omega": omega,
        "period": t_period,
        "max_speed": shm["max_speed"],
        "max_acceleration": shm["max_acceleration"],
        "total_energy": e_total,
    }
    if period_exact is not None:
        summary["period_exact"] = period_exact
    return ShmComputation(shm, curves, checks, notes, summary, (time.perf_counter() - start) * 1e3)
