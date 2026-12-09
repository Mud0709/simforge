"""Simple harmonic motion formulas (IB Physics C.1), SI units, pure functions.

SHM is motion with a = −ω²x. With the guide's phase convention every quantity follows from
x = x₀ sin(ωt + φ): v = ωx₀ cos(ωt + φ), a = −ω²x, |v| = ω√(x₀² − x²), E = ½mω²x₀².
The exact pendulum period (beyond IB) uses the arithmetic-geometric mean.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math

TWO_PI = 2.0 * math.pi


def omega_spring(m: float, k: float) -> float:
    """ω = √(k/m), rad/s, for a mass m (kg) on a spring of constant k (N/m)."""
    return math.sqrt(k / m)


def omega_pendulum(length: float, g: float) -> float:
    """ω = √(g/l), rad/s, for a simple pendulum at small angles."""
    return math.sqrt(g / length)


def period(omega: float) -> float:
    """T = 2π/ω, s."""
    return TWO_PI / omega


def displacement(x0: float, omega: float, phi: float, t: float) -> float:
    """x = x₀ sin(ωt + φ), m."""
    return x0 * math.sin(omega * t + phi)


def velocity(x0: float, omega: float, phi: float, t: float) -> float:
    """v = ωx₀ cos(ωt + φ), m/s."""
    return omega * x0 * math.cos(omega * t + phi)


def acceleration(omega: float, x: float) -> float:
    """a = −ω²x, m/s² (the defining equation of SHM)."""
    return -omega * omega * x


def speed_at(x0: float, omega: float, x: float) -> float:
    """|v| = ω√(x₀² − x²) at displacement x, m/s (|x| ≤ x₀); written (x₀ − x)(x₀ + x)."""
    return omega * math.sqrt(max(0.0, (x0 - x) * (x0 + x)))


def kinetic_energy(m: float, v: float) -> float:
    """Ek = ½mv², J."""
    return 0.5 * m * v * v


def potential_energy(m: float, omega: float, x: float) -> float:
    """Ep = ½mω²x², J (HL)."""
    return 0.5 * m * omega * omega * x * x


def total_energy(m: float, omega: float, x0: float) -> float:
    """E = ½mω²x₀², J (HL)."""
    return 0.5 * m * omega * omega * x0 * x0


def agm(a: float, b: float) -> float:
    """The arithmetic-geometric mean of a, b > 0 (quadratic convergence)."""
    for _ in range(64):
        if abs(a - b) <= 4e-16 * a:
            break
        a, b = 0.5 * (a + b), math.sqrt(a * b)
    return 0.5 * (a + b)


def pendulum_period_exact(length: float, g: float, theta0: float) -> float:
    """The exact period of a simple pendulum released from rest at θ₀ (rad), s (beyond IB).

    T = 4√(l/g)·K(k) with k = sin(θ₀/2), and K(k) = π/(2·AGM(1, √(1 − k²))) = π/(2·AGM(1,
    cos(θ₀/2))), so T = 2π√(l/g)/AGM(1, cos(θ₀/2)).
    """
    return TWO_PI * math.sqrt(length / g) / agm(1.0, math.cos(0.5 * theta0))


def pendulum_energy_exact(m: float, g: float, length: float, theta0: float) -> float:
    """mgl(1 − cos θ₀) = 2mgl·sin²(θ₀/2), J: the energy of the real pendulum (beyond IB)."""
    s = math.sin(0.5 * theta0)
    return 2.0 * m * g * length * s * s
