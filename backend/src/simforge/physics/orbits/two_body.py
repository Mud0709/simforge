"""Exact two-body motion on a bound orbit from Kepler's equation (roadmap 4.3, plan O1-O6).

The relative coordinate r = r₂ − r₁ obeys r̈ = −μ r/|r|³ with μ = G(m₁ + m₂): a one-body problem.
From the state at t = 0 the orbit's elements follow (Murray and Dermott, *Solar System Dynamics*,
ch. 2); the state at any t then follows from the mean anomaly M = M₀ + n t and Kepler's equation,
with no time step.

Units: SI (kg, m, s). Pure: no I/O.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.physics.orbits.kepler import reduce_mean_anomaly, solve_kepler

G = 6.67430e-11  # m³ kg⁻¹ s⁻², CODATA 2018
E_MAX = 0.99  # plan O3 and fork 2: caps the conditioning 1/(1 − e) at 100
MIN_SEPARATION = 1.0  # m
MAX_PERIODS = 1000

Vec = tuple[float, float]


@dataclass(frozen=True)
class Elements:
    mu: float  # G(m₁ + m₂), m³/s²
    a: float  # semi-major axis, m
    e: float  # eccentricity
    e_vec: Vec  # eccentricity (Laplace-Runge-Lenz) vector, dimensionless
    omega: float  # argument of periapsis, rad
    h: float  # specific angular momentum x v_y − y v_x, m²/s (> 0 anticlockwise)
    energy: float  # specific orbital energy ½|v|² − μ/r, J/kg
    n: float  # mean motion, rad/s
    period: float  # s
    M0: float  # mean anomaly at t = 0, in [0, 2π)
    s: float  # +1 anticlockwise, −1 clockwise
    one_minus_e: float  # 1 − e, computed once (plan O5)
    cos_omega: float
    sin_omega: float


def elements(m1: float, m2: float, r0: Vec, v0: Vec) -> Elements:
    """The orbit's elements from the relative state (body 2 seen from body 1) at t = 0."""
    mu = G * (m1 + m2)
    x, y = r0
    vx, vy = v0
    r = math.hypot(x, y)
    if not r >= MIN_SEPARATION:
        raise ModelDomainError(
            f"the bodies start {r!r} m apart: give a separation of at least {MIN_SEPARATION} m"
        )
    energy = 0.5 * (vx * vx + vy * vy) - mu / r
    if energy >= 0.0:
        v_esc = math.sqrt(2.0 * mu / r)
        raise ModelDomainError(
            f"the orbit is not bound: the relative speed {math.hypot(vx, vy):.6g} m/s is at or "
            f"above the escape speed √(2μ/r) = {v_esc:.6g} m/s; lower the speed"
        )
    h = x * vy - y * vx
    ex = vy * h / mu - x / r
    ey = -vx * h / mu - y / r
    e = math.hypot(ex, ey)
    if h == 0.0 or e > E_MAX:
        raise ModelDomainError(
            f"the orbit is nearly radial (eccentricity {e:.12g}, above the limit {E_MAX}): give "
            "the moving body more speed across the line joining the bodies"
        )
    a = -mu / (2.0 * energy)
    omega = math.atan2(ey, ex)
    cw, sw = math.cos(omega), math.sin(omega)
    s = 1.0 if h > 0.0 else -1.0
    ome = 1.0 - e
    # The true anomaly measured from the same ω (plan O2), so the start is reproduced even when
    # e is rounding noise and ω is arbitrary.
    xr = cw * x + sw * y
    yr = s * (-sw * x + cw * y)
    e0 = math.atan2(math.sqrt(ome * (1.0 + e)) * yr / r, e + xr / r)
    m0 = reduce_mean_anomaly(e0 - e * math.sin(e0))
    n = math.sqrt(mu / a) / a
    return Elements(
        mu=mu,
        a=a,
        e=e,
        e_vec=(ex, ey),
        omega=omega,
        h=h,
        energy=energy,
        n=n,
        period=2.0 * math.pi / n,
        M0=m0,
        s=s,
        one_minus_e=ome,
        cos_omega=cw,
        sin_omega=sw,
    )


def anomaly_at(el: Elements, t: float) -> tuple[float, float, int]:
    """(mean anomaly reduced to [0, 2π), eccentric anomaly E, Newton iterations) at time t."""
    m = reduce_mean_anomaly(el.M0 + el.n * t)
    big_e, its = solve_kepler(m, el.e)
    return m, big_e, its


def state_from_anomaly(el: Elements, big_e: float) -> tuple[Vec, Vec]:
    """Relative position and velocity at eccentric anomaly E (plan O5, cancellation-free)."""
    se, ce = math.sin(big_e), math.cos(big_e)
    s2 = math.sin(0.5 * big_e) ** 2
    ome = el.one_minus_e
    root = math.sqrt(ome * (1.0 + el.e))  # √(1 − e²)
    xp = el.a * (ome - 2.0 * s2)  # a(cos E − e)
    yp = el.s * el.a * root * se
    r = el.a * (ome + 2.0 * el.e * s2)  # a(1 − e cos E)
    f = math.sqrt(el.mu * el.a) / r
    vxp = -f * se
    vyp = el.s * f * root * ce
    cw, sw = el.cos_omega, el.sin_omega
    return (cw * xp - sw * yp, sw * xp + cw * yp), (cw * vxp - sw * vyp, sw * vxp + cw * vyp)


def state_at(el: Elements, t: float) -> tuple[Vec, Vec]:
    """Relative position (m) and velocity (m/s) at time t (s)."""
    _, big_e, _ = anomaly_at(el, t)
    return state_from_anomaly(el, big_e)


def barycentric(m1: float, m2: float, r: Vec) -> tuple[Vec, Vec]:
    """Positions of bodies 1 and 2 about the barycentre (at rest at the origin)."""
    total = m1 + m2
    f1, f2 = m2 / total, m1 / total
    return (-f1 * r[0], -f1 * r[1]), (f2 * r[0], f2 * r[1])
