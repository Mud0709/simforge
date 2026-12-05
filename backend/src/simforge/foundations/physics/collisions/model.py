"""One run of IB module P3 (Track A2): a two-body collision or explosion, its totals and checks.

Pure computation: no HTTP, no database. The physics comes from :mod:`core`; this module adds
the bookkeeping, the force pulse, the animation frames and the per-run checks (plan D10, D11,
D16). The checks recompute totals with ``math.fsum``, separately from the core's arithmetic.

Check bounds are **engineering** bounds: a generous constant C times ε = 2⁻⁵² times a stated
scale. Every formula on a path takes at most about 8 rounded operations, each adding at most
ε relative, so C = 2 × 8 = 16 covers it with room (plan D16); the largest ratio measured on
the test grid is recorded in SCIENTIFIC_VALIDATION.md (observed, not proved).
"""

# ruff: noqa: RUF001, RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any, Literal

from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.collisions import core
from simforge.foundations.physics.collisions.schemas import (
    V_OUT_MAX,
    Collision1D,
    Collision2D,
    Explosion1D,
    FoundationsCollisionsRequest,
)
from simforge.physics.collisions import engine

MODEL_INFO = ModelInfo(
    id="physics.foundations.collisions",
    version="1.0.0",
    name="IB Foundations: momentum, impulse and collisions",
    description="Two bodies collide or push apart, on a line (SL) or in a plane (HL). The "
    "outcome comes from momentum conservation (and, for a 1-D collision, the coefficient of "
    "restitution e, an extension); the page compares momentum and kinetic energy before and "
    "after, and shows the impulse as the area under a force-time graph.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "velocity": "m/s",
    "momentum": "kg m/s",
    "impulse": "N s",
    "force": "N",
    "energy": "J",
    "time": "s",
    "position": "m",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="isolated",
        statement="No external force acts during the collision or explosion (no friction, no "
        "gravity along the motion), so the total momentum is conserved.",
    ),
    Assumption(
        id="constant_mass",
        statement="Each body keeps its mass: nothing is exchanged but momentum and energy.",
    ),
    Assumption(
        id="restitution",
        statement="1-D collisions follow Newton's experimental law: the separation speed is e "
        "times the approach speed (e = 1 elastic, e = 0 the bodies stick). This is an extension "
        "beyond the IB guide.",
    ),
    Assumption(
        id="pulse_shape",
        statement="The force during contact is drawn as a half-sine pulse lasting Δt. The "
        "shape is a modelling choice; only its area (the impulse) and the average force "
        "F = Δp/Δt come from the syllabus.",
    ),
    Assumption(
        id="given_v1_2d",
        statement="In 2-D the velocity of body 1 after is an input, as in IB HL questions; v2 "
        "follows from momentum in each component. The kinetic-energy change then says what "
        "kind of collision that would be.",
    ),
]

EPS = 2.0**-52
C = 16.0  # 2 × about 8 rounded operations per path (module docstring)
PULSE_INTERVALS = 200
FRAME_TIMES = 41  # plan D11: −1 ≤ t ≤ 1 s, contact at t = 0
ENGINE_CONTACT_T = 1.0  # the 4.1 engine cross-check places first contact at t = 1 s


@dataclass(frozen=True)
class CollisionsComputation:
    bodies: list[dict[str, Any]]
    p_before: list[float]
    p_after: list[float]
    ke_before: float
    ke_after: float
    ke_change: float
    com_velocity: list[float]
    outcome: str
    impulse_magnitude: float
    pulse: dict[str, Any]
    frames: dict[str, list[float]] | None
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
) -> ValidationCheck:
    ratio = error / bound if bound > 0 else (0.0 if error == 0 else math.inf)
    return ValidationCheck(
        id=check_id,
        label=label,
        value=ratio if math.isfinite(ratio) else 1e300,
        threshold=1.0,
        passed=ratio <= 1.0,
        kind=kind,
        note=note + " Rounding allowance C·ε·scale with C = 16, an engineering bound (not "
        "proved). Pass at or below 1.",
    )


def _pulse(j: float, dt: float) -> tuple[dict[str, Any], ValidationCheck]:
    """Half-sine F(t) = (πJ/2Δt) sin(πt/Δt) on 0 ≤ t ≤ Δt (plan D10) and its area check.

    The trapezoid rule with n intervals gives exactly J·(h/2)cot(h/2), h = π/n, because
    Σ_{k=1}^{n−1} sin(kh) = cot(h/2) (plan "Before deciding" 4): an exact expected value.
    """
    n = PULSE_INTERVALS
    peak = math.pi * j / (2.0 * dt)
    t = [dt * k / n for k in range(n + 1)]
    f = [peak * math.sin(math.pi * k / n) for k in range(n + 1)]
    f[0] = f[-1] = 0.0
    area = dt / n * math.fsum(f)  # the endpoints are 0, so the trapezoid sum is this
    h = math.pi / n
    expected = j * (h / 2.0) / math.tan(h / 2.0)
    check = _check(
        "FC-PULSE",
        "Area under the force-time graph = impulse (trapezoid rule, exact expected value)",
        abs(area - expected),
        C * EPS * abs(j),
        "The trapezoid sum of the half-sine pulse equals J·(h/2)cot(h/2) exactly in real "
        "arithmetic (h = π/n, n = 200), which is J to 4 parts in 10⁵. Each sample is off by "
        "at most about 2ε of the peak, so the area is off by at most about πε|J|. Scale: |J|.",
    )
    pulse = {"t": t, "force": f, "average_force": abs(j) / dt, "peak_force": abs(peak)}
    return pulse, check


def _frames_1d(u1: float, u2: float, v1: float, v2: float) -> dict[str, list[float]]:
    """Exact positions (plan D11): the faces meet at x = 0 at t = 0; straight lines either side."""
    ts = [-1.0 + 2.0 * k / (FRAME_TIMES - 1) for k in range(FRAME_TIMES)]
    ts[FRAME_TIMES // 2] = 0.0
    x1 = [(u1 if t < 0 else v1) * t for t in ts]
    x2 = [(u2 if t < 0 else v2) * t for t in ts]
    return {"t": ts, "x1": x1, "x2": x2}


def _engine_check(s: Collision1D, v1: float, v2: float) -> ValidationCheck:
    """Cross-check with the Phase 4 (roadmap 4.1) event-driven engine, a separate code path."""
    c = s.u1 - s.u2
    res = engine.simulate(
        [s.m1, s.m2],
        [1.0, 1.0],
        [-1.0 - s.u1 * ENGINE_CONTACT_T, -s.u2 * ENGINE_CONTACT_T],
        [s.u1, s.u2],
        left_wall=None,
        right_wall=None,
        e=s.e,
        e_wall=1.0,
        duration=2.0 * ENGINE_CONTACT_T,
        max_events=4,
    )
    pairs = [ev for ev in res.events if ev.kind == "pair"]
    scale = max(abs(s.u1), abs(s.u2), abs(v1), abs(v2), c)
    if len(pairs) != 1:
        error = math.inf
    else:
        w1, w2 = pairs[0].v_after
        error = max(abs(w1 - v1), abs(w2 - v2))
    return _check(
        "FC-ENGINE",
        "The Phase 4 collision engine gives the same velocities after",
        error,
        C * EPS * scale,
        "The roadmap 4.1 event-driven engine finds the contact from the gap and closing speed "
        "and applies its own collision rule; one collision, same v1 and v2.",
        kind="numerical_diagnostic",
    )


def _vec(a: float, b: float = 0.0) -> list[float]:
    return [a, b]


def run(request: FoundationsCollisionsRequest) -> CollisionsComputation:
    start = time.perf_counter()
    s = request.setup
    m1, m2 = s.m1, s.m2
    checks: list[ValidationCheck] = []
    notes: list[str] = []

    if isinstance(s, Collision1D):
        u1, u2 = _vec(s.u1), _vec(s.u2)
        a, b = core.collide_1d(m1, m2, s.u1, s.u2, s.e)
        v1, v2 = _vec(a), _vec(b)
        ke_change = 0.0 - core.kinetic_energy_lost(m1, m2, s.u1, s.u2, s.e)  # never -0.0
        outcome = "elastic" if s.e == 1.0 else "perfectly_inelastic" if s.e == 0.0 else "inelastic"
    elif isinstance(s, Explosion1D):
        u1, u2 = _vec(s.u), _vec(s.u)
        b = core.explosion_velocity(m1, m2, s.u, s.v1)
        v1, v2 = _vec(s.v1), _vec(b)
        ke_change = core.energy_released(m1, m2, s.u, s.v1, b)
        outcome = "explosion"
    else:
        assert isinstance(s, Collision2D)
        u1, u2, v1 = [s.u1x, s.u1y], [s.u2x, s.u2y], [s.v1x, s.v1y]
        v2 = list(core.other_velocity_2d(m1, m2, (s.u1x, s.u1y), (s.u2x, s.u2y), (s.v1x, s.v1y)))
        ke_change = math.nan  # set below, by difference
        outcome = ""

    # Plan D15: a bounded, classroom-scale output (never triggers for a 1-D collision, proved).
    for name, comp in (("v2x", v2[0]), ("v2y", v2[1])):
        if not abs(comp) <= V_OUT_MAX:
            raise ModelDomainError(
                f"the velocity after, {name} = {comp:.6g} m/s, is above the {V_OUT_MAX:g} m/s "
                "limit of this module: use closer masses or smaller velocities"
            )

    ms = [m1, m2]
    us, vs = [u1, u2], [v1, v2]
    p_before = [math.fsum(m * u[k] for m, u in zip(ms, us, strict=True)) for k in (0, 1)]
    p_after = [math.fsum(m * v[k] for m, v in zip(ms, vs, strict=True)) for k in (0, 1)]
    kes_b = [core.kinetic_energy_2d(m, (u[0], u[1])) for m, u in zip(ms, us, strict=True)]
    kes_a = [core.kinetic_energy_2d(m, (v[0], v[1])) for m, v in zip(ms, vs, strict=True)]
    ke_before, ke_after = math.fsum(kes_b), math.fsum(kes_a)
    diff = math.fsum([*kes_a, *(-k for k in kes_b)])
    p_scale = math.fsum(
        m * (abs(u[0]) + abs(u[1]) + abs(v[0]) + abs(v[1]))
        for m, u, v in zip(ms, us, vs, strict=True)
    )
    e_scale = ke_before + ke_after
    v_scale = max(abs(x) for vec in (*us, *vs) for x in vec)
    allowance = C * EPS * e_scale

    if isinstance(s, Collision2D):
        ke_change = diff
        if max(abs(v1[0] - v2[0]), abs(v1[1] - v2[1])) <= C * EPS * v_scale:
            outcome = "perfectly_inelastic"
        elif abs(diff) <= allowance:
            outcome = "elastic"
        elif diff < 0:
            outcome = "inelastic"
        else:
            outcome = "energy_gained"
            notes.append(
                "Kinetic energy is gained, so this cannot be a plain collision: it needs a "
                "stored energy source (a spring released, an explosion). Check v1."
            )
        if outcome in ("inelastic", "energy_gained") and abs(diff) <= 1e-3 * ke_before:
            notes.append(
                "The kinetic energy changes by less than 0.1%: with rounded inputs (such as "
                "1.732 for √3) this is probably an elastic collision."
            )
        checks.append(
            ValidationCheck(
                id="FC-ENERGY-2D",
                label="Kinetic-energy change classifies the collision",
                value=diff,
                threshold=None,
                passed=None,
                kind="informational",
                note=f"KE_after − KE_before = {diff:.6g} J; within ±{allowance:.3g} J (rounding "
                "allowance) counts as elastic.",
            )
        )

    impulses = [[m * (v[k] - u[k]) for k in (0, 1)] for m, u, v in zip(ms, us, vs, strict=True)]
    checks.append(
        _check(
            "FC-MOMENTUM",
            "Momentum conserved: total momentum after = before, in each component",
            max(abs(p_after[k] - p_before[k]) for k in (0, 1)),
            C * EPS * p_scale,
            "Totals from math.fsum of m·v, independent of the core's formula. "
            "Scale: Σm(|u| + |v|).",
        )
    )
    checks.append(
        _check(
            "FC-THIRD-LAW",
            "Impulses equal and opposite (Newton's third law): J₁ + J₂ = 0",
            max(abs(impulses[0][k] + impulses[1][k]) for k in (0, 1)),
            C * EPS * p_scale,
            "J = m(v − u) on each body; the centre of mass keeps its velocity.",
        )
    )
    if isinstance(s, Collision1D):
        checks.append(
            _check(
                "FC-RESTITUTION",
                "Restitution reproduced: v₂ − v₁ = e(u₁ − u₂)",
                abs((v2[0] - v1[0]) - s.e * (s.u1 - s.u2)),
                C * EPS * v_scale,
                "Newton's experimental law, which defines e (an extension).",
            )
        )
        checks.append(
            _check(
                "FC-ENERGY",
                "Kinetic energy lost: ½μ(1 − e²)(u₁ − u₂)² = KE_before − KE_after",
                abs(ke_change - diff),
                allowance,
                "The closed form (shown) has no cancellation near e = 1; the difference of the "
                "two totals is the check. Scale: KE_before + KE_after.",
            )
        )
        checks.append(_engine_check(s, v1[0], v2[0]))
    elif isinstance(s, Explosion1D):
        checks.append(
            _check(
                "FC-ENERGY",
                "Energy released: ½m₁(v₁ − u)² + ½m₂(v₂ − u)² = KE_after − KE_before",
                abs(ke_change - diff),
                allowance,
                "The released energy is a sum of squares, so never negative (proved). Scale: "
                "KE_before + KE_after.",
            )
        )

    j = math.hypot(impulses[1][0], impulses[1][1])
    pulse, pulse_check = _pulse(j, request.contact_time)
    checks.append(pulse_check)
    frames = None if isinstance(s, Collision2D) else _frames_1d(u1[0], u2[0], v1[0], v2[0])

    com = [p / (m1 + m2) for p in p_before]
    bodies = [
        {
            "mass": m,
            "u": u,
            "v": v,
            "p_before": [m * u[0], m * u[1]],
            "p_after": [m * v[0], m * v[1]],
            "ke_before": kb,
            "ke_after": ka,
            "impulse": imp,
        }
        for m, u, v, kb, ka, imp in zip(ms, us, vs, kes_b, kes_a, impulses, strict=True)
    ]
    summary: dict[str, Any] = {
        "kind": s.kind,
        "v1x": v1[0],
        "v1y": v1[1],
        "v2x": v2[0],
        "v2y": v2[1],
        "ke_before": ke_before,
        "ke_after": ke_after,
        "ke_change": ke_change,
        "impulse_magnitude": j,
        "outcome": outcome,
    }
    return CollisionsComputation(
        bodies=bodies,
        p_before=p_before,
        p_after=p_after,
        ke_before=ke_before,
        ke_after=ke_after,
        ke_change=ke_change,
        com_velocity=com,
        outcome=outcome,
        impulse_magnitude=j,
        pulse=pulse,
        frames=frames,
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
