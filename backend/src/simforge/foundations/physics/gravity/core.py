"""The physics core of IB module P9: gravitational fields and circular orbits (IB Physics D.1).

One formula per function, written as in the IB guide (first assessment 2025, D.1, re-checked
against the author's copy on 2026-12-05). Units: SI. G is the CODATA 2018 value used by the 4.3
orbit model. Bodies are point masses, or spheres of uniform density treated as point masses at
their centres (D.1 guidance); orbits are circular (D.1 guidance).

SL: Newton's law of gravitation, field strength g = GM/r², Kepler's third law for circular orbits.
HL: potential energy Ep = −GMm/r, potential V = −GM/r, escape speed √(2GM/r), orbital speed
√(GM/r), and the energy of an orbit.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.physics.orbits.two_body import G

FOUR_PI_SQ = 4.0 * math.pi * math.pi


def force(m1: float, m2: float, r: float) -> float:
    """F = Gm₁m₂/r², the attraction between two point masses, in N."""
    return G * m1 * m2 / (r * r)


def field_strength(big_m: float, r: float) -> float:
    """g = F/m = GM/r², in N/kg (= m/s²), towards the mass."""
    return G * big_m / (r * r)


def orbital_speed(big_m: float, r: float) -> float:
    """v = √(GM/r): gravity supplies the centripetal force, GMm/r² = mv²/r. In m/s."""
    return math.sqrt(G * big_m / r)


def period(big_m: float, r: float) -> float:
    """T = 2πr/v = 2π√(r³/GM), Kepler's third law for a circular orbit. In s."""
    return 2.0 * math.pi * math.sqrt(r * r * r / (G * big_m))


def potential(big_m: float, r: float) -> float:
    """V = −GM/r, the work per unit mass to bring a mass from infinity (HL). In J/kg."""
    return -G * big_m / r


def potential_energy(big_m: float, m: float, r: float) -> float:
    """Ep = −GMm/r (HL), in J."""
    return -G * big_m * m / r


def orbital_kinetic_energy(big_m: float, m: float, r: float) -> float:
    """Ek = ½mv² = GMm/(2r) on a circular orbit, in J."""
    return G * big_m * m / (2.0 * r)


def orbital_total_energy(big_m: float, m: float, r: float) -> float:
    """E = Ek + Ep = −GMm/(2r) on a circular orbit (HL), in J."""
    return -G * big_m * m / (2.0 * r)


def escape_speed(big_m: float, r: float) -> float:
    """v_esc = √(2GM/r): kinetic energy just enough to reach infinity (HL). In m/s."""
    return math.sqrt(2.0 * G * big_m / r)


def field_on_line(m1: float, m2: float, d: float, x: float) -> float:
    """Resultant g at distance x from body 1 on the line to body 2 (d apart), + towards body 2."""
    return G * m2 / ((d - x) * (d - x)) - G * m1 / (x * x)


def potential_on_line(m1: float, m2: float, d: float, x: float) -> float:
    """V = −GM₁/x − GM₂/(d − x) on the line joining the bodies (HL), in J/kg."""
    return -G * m1 / x - G * m2 / (d - x)


def null_point(m1: float, m2: float, d: float) -> float:
    """Where the two fields cancel: GM₁/x² = GM₂/(d − x)², so x = d/(1 + √(M₂/M₁)). In m."""
    return d / (1.0 + math.sqrt(m2 / m1))
