"""One run of two-body orbits (roadmap 4.3): elements, exact samples, energy split and checks.

Pure computation: no HTTP, no database. The API layer validates the request
(:class:`schemas.TwoBodyRequest`) and adds run metadata and persistence.

Check bounds (plan O7) are **engineering** bounds: a generous constant times ε = 2⁻⁵² and the
cancellation factor κ = (1 + e)/(1 − e) of the energy at periapsis. They check the arithmetic of
the exact solution, not the physics, which the tests check against independent references.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.physics.collisions.model import _ratio_check
from simforge.physics.orbits.kepler import EPS, TWO_PI
from simforge.physics.orbits.schemas import TwoBodyRequest
from simforge.physics.orbits.two_body import (
    MAX_PERIODS,
    Elements,
    G,
    anomaly_at,
    barycentric,
    elements,
    state_from_anomaly,
)

MODEL_INFO = ModelInfo(
    id="physics.orbits.two_body",
    version="1.0.0",
    name="Two-body orbits (Kepler's equation)",
    description="Two point masses under their mutual gravity on a bound orbit. The position at "
    "any time comes from Kepler's equation, so the motion is exact (no time step); both bodies "
    "move about their fixed centre of mass.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "position": "m",
    "velocity": "m/s",
    "time": "s",
    "energy": "J",
    "specific_energy": "J/kg",
    "specific_angular_momentum": "m²/s",
    "areal_velocity": "m²/s",
    "angle": "rad",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="point_masses",
        statement="The bodies are point masses (or spheres that never touch): no surface, no "
        "atmosphere and no tides are modelled, so an orbit may pass through a real body's radius.",
    ),
    Assumption(
        id="newtonian_gravity",
        statement="Newton's law of gravitation, F = G m₁ m₂ / r², with G = 6.67430 × 10⁻¹¹ "
        "m³ kg⁻¹ s⁻² (CODATA 2018); no relativity and no other bodies.",
    ),
    Assumption(
        id="barycentre_at_rest",
        statement="The centre of mass (barycentre) is at rest at the origin; a uniform drift "
        "would add nothing to the motion relative to it.",
    ),
    Assumption(
        id="bound_planar",
        statement="Bound orbits only (eccentricity e ≤ 0.99), in a plane. Unbound (parabolic or "
        "hyperbolic) orbits are refused, with the escape speed given.",
    ),
]

CHECK_FACTOR = 16.0  # engineering constant in the invariant checks (plan O7)
KEPLER_FACTOR = 8.0  # engineering constant in the Kepler residual check
MIN_PERIODS = 1e-9  # a shorter run shows no motion, and its anomalies approach underflow
FEW_SAMPLES = 50  # samples per period below which the animation skips through the orbit


@dataclass(frozen=True)
class TwoBodyComputation:
    elements: Elements
    samples_t: list[float]
    x1: list[float]
    y1: list[float]
    x2: list[float]
    y2: list[float]
    x: list[float]
    y: list[float]
    vx: list[float]
    vy: list[float]
    r: list[float]
    kinetic: list[float]
    potential: list[float]
    total: list[float]
    areal_velocity: list[float]
    periods_in_run: float
    periapsis_passages: int
    apoapsis_passages: int
    few_samples_per_period: bool
    kepler_max_iterations: int
    escape_speed0: float
    speed0: float
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _passages(m0: float, sweep: float, offset: float) -> int:
    """Number of k with m0 < offset + 2πk ≤ m0 + sweep (passages strictly after t = 0)."""
    return math.floor((m0 + sweep - offset) / TWO_PI) - math.floor((m0 - offset) / TWO_PI)


def run(request: TwoBodyRequest) -> TwoBodyComputation:
    start = time.perf_counter()
    m1, m2 = request.m1, request.m2
    el = elements(m1, m2, (request.x0, request.y0), (request.vx0, request.vy0))
    periods = request.duration / el.period
    if not periods >= MIN_PERIODS:
        raise ModelDomainError(
            f"the run lasts {request.duration:.6g} s, under {MIN_PERIODS:g} of a period "
            f"(one period is {el.period:.6g} s): lengthen the duration"
        )
    if periods > MAX_PERIODS:
        raise ModelDomainError(
            f"the run lasts {periods:.6g} periods (one period is {el.period:.6g} s), above the "
            f"limit of {MAX_PERIODS}: shorten the duration"
        )
    n = request.n_samples
    mu_red = m1 * m2 / (m1 + m2)
    gm1m2 = G * m1 * m2
    ts = [request.duration * k / (n - 1) for k in range(n)]
    names: tuple[str, ...] = ("x1", "y1", "x2", "y2", "x", "y", "vx", "vy", "r")
    names += ("kinetic", "potential", "total", "areal_velocity")
    cols: dict[str, list[float]] = {k: [] for k in names}
    max_its = 0
    e_err: list[float] = []
    h_err: list[float] = []
    lrl_err: list[float] = []
    kep_err: list[float] = []
    ex0, ey0 = el.e_vec
    for t in ts:
        mean, big_e, its = anomaly_at(el, t)
        max_its = max(max_its, its)
        kep_err.append(abs(big_e - el.e * math.sin(big_e) - mean))
        (x, y), (vx, vy) = state_from_anomaly(el, big_e)
        (x1, y1), (x2, y2) = barycentric(m1, m2, (x, y))
        r = math.hypot(x, y)
        v2 = vx * vx + vy * vy
        h = x * vy - y * vx
        kin = 0.5 * mu_red * v2
        pot = -gm1m2 / r
        for key, val in (
            ("x1", x1), ("y1", y1), ("x2", x2), ("y2", y2), ("x", x), ("y", y),
            ("vx", vx), ("vy", vy), ("r", r), ("kinetic", kin), ("potential", pot),
            ("total", kin + pot), ("areal_velocity", 0.5 * abs(h)),
        ):  # fmt: skip
            cols[key].append(val)
        e_err.append(abs(0.5 * v2 - el.mu / r - el.energy))
        h_err.append(abs(h - el.h))
        lrl_err.append(math.hypot(vy * h / el.mu - x / r - ex0, -vx * h / el.mu - y / r - ey0))

    kappa = (1.0 + el.e) / el.one_minus_e
    bound = CHECK_FACTOR * EPS * kappa
    checks = [
        _ratio_check(
            "KP-C1",
            "Energy: ½|v|² − μ/r stays at its starting value",
            e_err,
            [bound * abs(el.energy)] * n,
            "The specific orbital energy is conserved; the bound is 16ε·κ relative, "
            "κ = (1 + e)/(1 − e) being the cancellation of ½v² against μ/r at periapsis.",
        ),
        _ratio_check(
            "KP-C2",
            "Angular momentum: x v_y − y v_x stays at its starting value",
            h_err,
            [bound * abs(el.h)] * n,
            "A central force exerts no torque, so h is conserved (Kepler's second law).",
        ),
        _ratio_check(
            "KP-C3",
            "Laplace-Runge-Lenz vector: the eccentricity vector stays fixed",
            lrl_err,
            [bound] * n,
            "The eccentricity vector points to periapsis and is conserved for an inverse-square "
            "force: the ellipse does not turn.",
        ),
        _ratio_check(
            "KP-C4",
            "Kepler's equation: |E − e sin E − M| at every sample",
            kep_err,
            [KEPLER_FACTOR * EPS * TWO_PI] * n,
            "The residual of the solved Kepler equation, against 8ε·2π.",
        ),
    ]

    # A passage within 10⁻⁹ of a period of the end is counted (plan O9): n carries the energy's
    # κ-fold cancellation, so a run of exactly k periods can fall short of 2πk in the last bits.
    sweep = el.n * request.duration + 1e-9 * TWO_PI
    peri = _passages(el.M0, sweep, 0.0)
    apo = _passages(el.M0, sweep, math.pi)
    few = (n - 1) < FEW_SAMPLES * periods  # no division: periods can underflow to 0
    r0 = math.hypot(request.x0, request.y0)
    v_esc = math.sqrt(2.0 * el.mu / r0)
    speed0 = math.hypot(request.vx0, request.vy0)
    phase = TWO_PI * periods * (1.0 + 1.5 * kappa) * EPS
    notes = [
        f"Kepler's third law: T = 2π√(a³/μ) = {el.period:.9g} s. This is how the period is "
        "computed, so it is exact by construction; the independent check is in the tests "
        "(a numerical integration closes the orbit at T).",
        f"Rounding in the mean anomaly grows with time: the phase error after this run is "
        f"about {phase:.2g} rad.",
    ]
    if few:
        notes.append(
            f"Only {(n - 1) / periods:.3g} samples per period (fewer than {FEW_SAMPLES}): the "
            "paths are drawn through the samples and the animation skips through the orbit."
        )
    if el.e < 1e-9:
        notes.append(
            "The orbit is circular to rounding: the eccentricity vector is rounding noise, so "
            "the argument of periapsis has no meaning here."
        )
    last = -1
    summary: dict[str, Any] = {
        "a": el.a,
        "e": el.e,
        "period": el.period,
        "energy": el.energy,
        "h": el.h,
        "x_end": cols["x"][last],
        "y_end": cols["y"][last],
        "vx_end": cols["vx"][last],
        "vy_end": cols["vy"][last],
        "periapsis_passages": peri,
        "apoapsis_passages": apo,
    }
    return TwoBodyComputation(
        elements=el,
        samples_t=ts,
        **cols,
        periods_in_run=periods,
        periapsis_passages=peri,
        apoapsis_passages=apo,
        few_samples_per_period=few,
        kepler_max_iterations=max_its,
        escape_speed0=v_esc,
        speed0=speed0,
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - start) * 1000.0,
    )
