"""One run of IB module P9: a circular orbit, or the field on the line joining two bodies.

Pure computation: no HTTP, no database. The formulas come from :mod:`core`; this module adds
curves, the orbit animation (from the roadmap 4.3 Kepler engine) and the per-run checks.

Check bounds are **engineering** bounds: C = 16 times ε = 2⁻⁵² times a stated scale. Each formula
is a handful of rounded operations plus one square root, so C = 16 leaves room (not proved); the
largest measured ratios are recorded in SCIENTIFIC_VALIDATION.md (observed).
"""

# ruff: noqa: RUF001, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any, Literal

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.gravity import core
from simforge.foundations.physics.gravity.schemas import (
    CircularOrbit,
    FieldOnLine,
    FoundationsGravityRequest,
)
from simforge.physics.orbits import two_body
from simforge.physics.orbits.two_body import G

MODEL_INFO = ModelInfo(
    id="physics.foundations.gravity",
    version="1.0.0",
    name="IB Foundations: gravitational fields and circular orbits",
    description="A small body on a circular orbit round a planet or star (field strength, "
    "orbital speed, period and Kepler's third law; for HL the potential, energies and escape "
    "speed), or the resultant field and potential on the line joining two bodies.",
)

UNITS: dict[str, str] = {
    "mass": "kg",
    "distance": "m",
    "time": "s",
    "speed": "m/s",
    "field": "N/kg",
    "force": "N",
    "potential": "J/kg",
    "energy": "J",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="point_masses",
        statement="Bodies are point masses, or spheres of uniform density treated as point masses "
        "at their centres (IB D.1 guidance). Fields inside a body are not computed.",
    ),
    Assumption(
        id="circular",
        statement="Orbits are circular and the central body stays at rest, as in IB calculations. "
        "The main orbits page (two bodies, both moving) shows how good that is: started at the IB "
        "speed, its orbit has eccentricity m/(M + m).",
    ),
    Assumption(
        id="isolated",
        statement="Only the bodies named act; no atmosphere (drag is described qualitatively "
        "only) and no rotation of the central body.",
    ),
    Assumption(
        id="potential_zero_at_infinity",
        statement="Gravitational potential and potential energy are zero at infinite "
        "separation, so every bound value is negative (IB D.1).",
    ),
]

EPS = 2.0**-52
SPEED_OF_LIGHT = 299_792_458.0  # m/s, exact by definition of the metre
C = 16.0
CURVE_POINTS = 121
LINE_POINTS = 201
ORBIT_SAMPLES = 73
H_REL = 1e-4  # step of the difference quotient, relative to the position


@dataclass(frozen=True)
class GravityComputation:
    orbit: dict[str, Any] | None
    orbit_curves: dict[str, list[float]] | None
    samples: dict[str, list[float]] | None
    line: dict[str, Any] | None
    line_curves: dict[str, list[float]] | None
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
        note=note + " Allowance C·ε·scale with C = 16, an engineering bound (not proved). Pass "
        "at or below 1.",
    )


def _geometric(lo: float, hi: float, n: int) -> list[float]:
    q = math.log(hi / lo) / (n - 1)
    out = [lo * math.exp(q * k) for k in range(n)]
    out[0], out[-1] = lo, hi
    return out


def _orbit(s: CircularOrbit) -> GravityComputation:
    big_m, m, r, big_r = s.big_m, s.m, s.r, s.radius
    v = core.orbital_speed(big_m, r)
    t = core.period(big_m, r)
    ep = core.potential_energy(big_m, m, r)
    ek = core.orbital_kinetic_energy(big_m, m, r)
    e_tot = core.orbital_total_energy(big_m, m, r)
    gm = G * big_m
    orbit = {
        "g_surface": core.field_strength(big_m, big_r),
        "g_orbit": core.field_strength(big_m, r),
        "force": core.force(big_m, m, r),
        "speed": v,
        "period": t,
        "t2_over_r3": t * t / (r * r * r),
        "four_pi_sq_over_gm": core.FOUR_PI_SQ / gm,
        "potential": core.potential(big_m, r),
        "kinetic": ek,
        "potential_energy": ep,
        "total_energy": e_tot,
        "escape_speed": core.escape_speed(big_m, r),
        "escape_speed_surface": core.escape_speed(big_m, big_r),
        "launch_energy": e_tot - core.potential_energy(big_m, m, big_r),
        "change_energy": core.orbital_total_energy(big_m, m, s.r_new) - e_tot,
        "speed_new": core.orbital_speed(big_m, s.r_new),
    }

    # The roadmap 4.3 engine: both bodies move about their barycentre, μ = G(M + m). Started at
    # the IB speed √(GM/r), the start is the apoapsis of an ellipse with, exactly,
    # e = m/(M + m) and a = r(M + m)/(M + 2m) (from the vis-viva energy).
    el = two_body.elements(big_m, m, (r, 0.0), (0.0, v))
    ratio = m / (big_m + m)
    a_exp = r * (big_m + m) / (big_m + 2.0 * m)
    t_exp = 2.0 * math.pi * math.sqrt(a_exp**3 / (G * (big_m + m)))
    orbit |= {"engine_e": el.e, "engine_period": el.period, "mass_ratio": ratio}
    ts = [el.period * k / (ORBIT_SAMPLES - 1) for k in range(ORBIT_SAMPLES)]
    samples: dict[str, list[float]] = {"t": ts, "x1": [], "y1": [], "x2": [], "y2": []}
    for tk in ts:
        rel, _ = two_body.state_at(el, tk)
        (x1, y1), (x2, y2) = two_body.barycentric(big_m, m, rel)
        samples["x1"].append(x1)
        samples["y1"].append(y1)
        samples["x2"].append(x2)
        samples["y2"].append(y2)

    hi = 1.5 * max(r, s.r_new)
    rs = _geometric(big_r, hi, CURVE_POINTS)
    curves = {
        "r": rs,
        "g": [core.field_strength(big_m, x) for x in rs],
        "potential": [core.potential(big_m, x) for x in rs],
        "period": [core.period(big_m, x) for x in rs],
    }

    h = H_REL * r
    g_num = (core.potential(big_m, r + h) - core.potential(big_m, r - h)) / (2.0 * h)
    g_exp = gm / (r * r - h * h)  # the difference quotient of −GM/r, exactly
    checks = [
        _check(
            "GF-THIRD-LAW",
            "Kepler's third law: T²/r³ = 4π²/(GM)",
            abs(orbit["t2_over_r3"] - orbit["four_pi_sq_over_gm"]),
            C * EPS * orbit["four_pi_sq_over_gm"],
            "T from 2π√(r³/GM), compared with the constant 4π²/(GM): the same for every orbit "
            "round this body.",
        ),
        _check(
            "GF-ENERGY",
            "Orbit energy: Ek = −½Ep and E = Ek + Ep = −GMm/(2r)",
            max(abs(ek + 0.5 * ep), abs(ek + ep - e_tot)),
            C * EPS * abs(ep),
            "From the separate formulas for Ek, Ep and E (HL).",
        ),
        _check(
            "GF-ESCAPE",
            "Escape speed is √2 times the orbital speed",
            abs(orbit["escape_speed"] - math.sqrt(2.0) * v),
            C * EPS * orbit["escape_speed"],
            "√(2GM/r) against √2·√(GM/r) (HL).",
        ),
        _check(
            "GF-GRADIENT",
            "Field strength is minus the potential gradient: g = −ΔV/Δr",
            abs(g_num - g_exp),
            C * EPS * abs(core.potential(big_m, r)) / h,
            "A central difference of V over ±10⁻⁴ r; its exact value is GM/(r² − h²), within 10⁻⁸ "
            "of g. The allowance is the rounding of V divided by the step (HL).",
            kind="numerical_diagnostic",
        ),
        _check(
            "GF-ENGINE",
            "The main orbits page's solution, started at √(GM/r): e = m/(M + m) and its period",
            max(abs(el.e - ratio), abs(el.period - t_exp) / t_exp),
            C * EPS * 4.0,
            "The main orbits page's solution (both bodies move) finds the orbit from its "
            "starting state, a separate code path. The closed forms follow from vis-viva.",
            kind="numerical_diagnostic",
        ),
    ]
    notes = [
        "A small atmospheric drag would make the orbit shrink and the body speed up (IB D.1, "
        "qualitative): lower orbits are faster."
    ]
    v_esc_surface = core.escape_speed(big_m, big_r)
    if v_esc_surface > 0.1 * SPEED_OF_LIGHT:
        notes.append(
            f"The escape speed from the surface is {v_esc_surface / SPEED_OF_LIGHT:.3g} of the "
            "speed of light: Newtonian gravity is no longer a good model here (general relativity "
            "is needed), so these numbers are the formulas' values, not predictions."
        )
    if ratio > 1e-3:
        notes.append(
            f"m/(M + m) = {ratio:.3g}: the central body is not at rest. The two-body period "
            f"({el.period:.6g} s) differs from the IB formula ({t:.6g} s) by "
            f"{abs(el.period / t - 1) * 100:.3g}%."
        )
    summary = {
        "kind": s.kind,
        "speed": v,
        "period": t,
        "g_orbit": orbit["g_orbit"],
        "total_energy": e_tot,
        "escape_speed": orbit["escape_speed"],
        "change_energy": orbit["change_energy"],
        "engine_e": el.e,
        "engine_period": el.period,
    }
    return GravityComputation(orbit, curves, samples, None, None, checks, notes, summary, 0.0)


def _line(s: FieldOnLine) -> GravityComputation:
    m1, m2, d = s.m1, s.m2, s.d
    lo, hi = s.r1, d - s.r2
    x0 = core.null_point(m1, m2, d)
    between = lo < x0 < hi
    xs = [lo + (hi - lo) * k / (LINE_POINTS - 1) for k in range(LINE_POINTS)]
    xs[-1] = hi
    curves = {
        "x": xs,
        "g": [core.field_on_line(m1, m2, d, x) for x in xs],
        "potential": [core.potential_on_line(m1, m2, d, x) for x in xs],
    }
    line = {
        "null_point": x0,
        "null_between_surfaces": between,
        "g_surface_1": core.field_on_line(m1, m2, d, lo),
        "g_surface_2": core.field_on_line(m1, m2, d, hi),
        "potential_at_null": core.potential_on_line(m1, m2, d, x0),
    }
    scale = G * m1 / (x0 * x0)
    # x₀ is rounded relatively, so d − x₀ carries an absolute error of about ε·d: relative to
    # d − x₀ that is ε·d/(d − x₀) = ε·(1 + x₀/(d − x₀)), doubled by the square in GM₂/(d − x)².
    kappa = 1.0 + x0 / (d - x0)
    xc = 0.5 * (lo + hi)
    h = H_REL * min(xc, d - xc)
    g_num = (
        core.potential_on_line(m1, m2, d, xc + h) - core.potential_on_line(m1, m2, d, xc - h)
    ) / (2.0 * h)
    # The exact difference quotient of each −GM/x term is GM/(x² − h²), so −ΔV/Δx is exactly:
    g_exp = G * m2 / ((d - xc) ** 2 - h * h) - G * m1 / (xc * xc - h * h)
    checks = [
        _check(
            "GF-NULL",
            "The two fields cancel at x₀ = d/(1 + √(M₂/M₁))",
            abs(core.field_on_line(m1, m2, d, x0)),
            C * EPS * scale * kappa,
            "The resultant at the null point, against the size of either field there. x₀ itself "
            "is rounded, and d − x₀ inherits an error of about ε·d, so the scale includes "
            "κ = 1 + x₀/(d − x₀).",
        ),
        _check(
            "GF-GRADIENT",
            "Field strength is minus the potential gradient: g = −ΔV/Δx",
            abs(g_num + g_exp),  # ΔV/Δx is minus the field
            # Rounding V, plus rounding the positions xc ± h and d − x (about ε·d each) times
            # the steepness of V there, all divided by the step.
            C
            * EPS
            * (
                abs(core.potential_on_line(m1, m2, d, xc))
                + d * (G * m1 / (xc * xc) + G * m2 / ((d - xc) ** 2))
            )
            / h,
            "A central difference of V at the midpoint between the surfaces, compared with its "
            "exact value; the allowance is the rounding of V, and of the positions times the "
            "field there, divided by the step (HL).",
            kind="numerical_diagnostic",
        ),
    ]
    notes = []
    if not between:
        notes.append(
            "The null point lies inside one of the bodies: on this line the field never cancels "
            "outside them."
        )
    summary = {
        "kind": s.kind,
        "null_point": x0,
        "g_surface_1": line["g_surface_1"],
        "g_surface_2": line["g_surface_2"],
        "potential_at_null": line["potential_at_null"],
    }
    return GravityComputation(None, None, None, line, curves, checks, notes, summary, 0.0)


def run(request: FoundationsGravityRequest) -> GravityComputation:
    start = time.perf_counter()
    s = request.setup
    out = _orbit(s) if isinstance(s, CircularOrbit) else _line(s)
    return GravityComputation(**{**out.__dict__, "elapsed_ms": (time.perf_counter() - start) * 1e3})
