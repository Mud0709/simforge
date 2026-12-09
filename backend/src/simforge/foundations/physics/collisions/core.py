"""The physics core of IB module P3 (Track A2): momentum, impulse and two-body collisions.

Small pure functions, one formula each, written to read like the IB equations. Units: SI
(kg, m/s, N s, J, s). Every function uses only +, −, × and ÷, so it runs unchanged on
``fractions.Fraction``: the tests use that to check the identities exactly, with no tolerance.
Constants are written as ``/ 2`` rather than ``* 0.5``, because a float constant would turn an
exact Fraction into a float.

Syllabus (IB Physics A.2, first assessment 2025): momentum p = mv, its conservation, impulse
J = FΔt = Δp, elastic and inelastic collisions and explosions, 1-D for SL and 2-D for HL. The
coefficient of restitution e and the e-formulas in :func:`collide_1d` are an **extension**: the
guide does not require solving momentum and energy together.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from fractions import Fraction
from typing import TypeVar

N = TypeVar("N", float, Fraction)


def momentum[N: (float, Fraction)](m: N, v: N) -> N:
    """p = mv, in kg m/s."""
    return m * v


def kinetic_energy[N: (float, Fraction)](m: N, v: N) -> N:
    """Ek = ½mv², in J."""
    return m * v * v / 2


def total_momentum[N: (float, Fraction)](m1: N, v1: N, m2: N, v2: N) -> N:
    return m1 * v1 + m2 * v2


def total_kinetic_energy[N: (float, Fraction)](m1: N, v1: N, m2: N, v2: N) -> N:
    return kinetic_energy(m1, v1) + kinetic_energy(m2, v2)


def centre_of_mass_velocity[N: (float, Fraction)](m1: N, v1: N, m2: N, v2: N) -> N:
    """V = (m1v1 + m2v2)/(m1 + m2): the velocity of the pair as a whole, in m/s."""
    return total_momentum(m1, v1, m2, v2) / (m1 + m2)


def collide_1d[N: (float, Fraction)](m1: N, m2: N, u1: N, u2: N, e: N) -> tuple[N, N]:
    """Velocities after a 1-D collision of body 1 (on the left) with body 2.

    e = 0 (perfectly inelastic): both leave with the centre-of-mass velocity V, from momentum
    alone (syllabus). General e (extension): Newton's law v2 − v1 = e(u1 − u2) with momentum
    conservation gives v1 = V − e·m2(u1 − u2)/(m1 + m2) and v2 = V + e·m1(u1 − u2)/(m1 + m2),
    the same as the textbook form v1 = [(m1 − e·m2)u1 + (1 + e)m2u2]/(m1 + m2).

    Raises ValueError for a mass ≤ 0, e outside [0, 1], or u1 ≤ u2 (the bodies never meet).
    """
    if not m1 > 0 or not m2 > 0:
        raise ValueError("both masses must be positive")
    if not 0 <= e <= 1:
        raise ValueError("the coefficient of restitution e must be between 0 and 1")
    if not u1 > u2:
        raise ValueError(
            "u1 must be greater than u2: body 1 starts on the left, so otherwise the bodies "
            "never meet"
        )
    big_v = centre_of_mass_velocity(m1, u1, m2, u2)
    closing = u1 - u2
    total = m1 + m2
    return big_v - e * m2 * closing / total, big_v + e * m1 * closing / total


def reduced_mass[N: (float, Fraction)](m1: N, m2: N) -> N:
    """μ = m1m2/(m1 + m2), in kg."""
    return m1 * m2 / (m1 + m2)


def kinetic_energy_lost[N: (float, Fraction)](m1: N, m2: N, u1: N, u2: N, e: N) -> N:
    """½μ(1 − e²)(u1 − u2)², in J (extension): a closed form with no cancellation near e = 1."""
    c = u1 - u2
    return reduced_mass(m1, m2) * (1 - e * e) * c * c / 2


def impulse[N: (float, Fraction)](m: N, u: N, v: N) -> N:
    """J = Δp = m(v − u), the signed impulse on one body, in N s (+ is to the right)."""
    return m * (v - u)


def average_force[N: (float, Fraction)](j: N, dt: N) -> N:
    """F = J/Δt, the average force over the contact time, in N."""
    if not dt > 0:
        raise ValueError("the contact time Δt must be positive")
    return j / dt


def explosion_velocity[N: (float, Fraction)](m1: N, m2: N, u: N, v1: N) -> N:
    """v2 from momentum: (m1 + m2)u = m1v1 + m2v2, for two parts that start together at u.

    Body 1 is the left fragment, so v1 ≤ u is required (otherwise they pass through each other).
    """
    if not m1 > 0 or not m2 > 0:
        raise ValueError("both masses must be positive")
    if not v1 <= u:
        raise ValueError(
            "v1 must not exceed u: fragment 1 is the left one, so it cannot move "
            "faster to the right than the pair did"
        )
    return ((m1 + m2) * u - m1 * v1) / m2


def energy_released[N: (float, Fraction)](m1: N, m2: N, u: N, v1: N, v2: N) -> N:
    """½m1(v1 − u)² + ½m2(v2 − u)², in J: the kinetic energy an explosion adds.

    With momentum conserved this equals KE_after − KE_before (the cross terms cancel), and it
    is a sum of squares, so it is never negative.
    """
    return kinetic_energy(m1, v1 - u) + kinetic_energy(m2, v2 - u)


Vec = tuple[N, N]


def momentum_2d[N: (float, Fraction)](m: N, v: tuple[N, N]) -> tuple[N, N]:
    """p = mv for each component (HL), in kg m/s."""
    return m * v[0], m * v[1]


def kinetic_energy_2d[N: (float, Fraction)](m: N, v: tuple[N, N]) -> N:
    """Ek = ½m(vx² + vy²), in J."""
    return m * (v[0] * v[0] + v[1] * v[1]) / 2


def other_velocity_2d[N: (float, Fraction)](
    m1: N, m2: N, u1: tuple[N, N], u2: tuple[N, N], v1: tuple[N, N]
) -> tuple[N, N]:
    """v2 from momentum conserved in each component (HL): m1u1 + m2u2 = m1v1 + m2v2."""
    if not m1 > 0 or not m2 > 0:
        raise ValueError("both masses must be positive")
    return (
        (m1 * u1[0] + m2 * u2[0] - m1 * v1[0]) / m2,
        (m1 * u1[1] + m2 * u2[1] - m1 * v1[1]) / m2,
    )
