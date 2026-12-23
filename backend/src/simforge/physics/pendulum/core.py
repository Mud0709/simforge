"""The pendulum at any amplitude: exact motion, numerical motion and the small-angle motion.

A bob on a light rigid rod of length l swings with no friction. Newton's second law along the arc
gives θ″ = −ω₀² sin θ with ω₀ = √(g/l). Released from rest at θ₀, with k = sin(θ₀/2), the exact
motion uses Jacobi's elliptic functions of u = ω₀t and parameter m = k² (Landau and Lifshitz,
Mechanics, §11; Abramowitz and Stegun, ch. 16):

    sin(θ/2) = k cd(u),   θ′ = −2 ω₀ k k′ sn(u)/dn(u),   k′ = cos(θ₀/2),   T = 4 K(m)/ω₀.

The small-angle motion replaces sin θ by θ: θ = θ₀ cos ω₀t, with period 2π/ω₀ at every amplitude.
SI units, angles in radians. Pure: no I/O.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math

import numpy as np
from numpy.typing import NDArray
from scipy.integrate import solve_ivp
from scipy.special import ellipj, ellipk

from simforge.core.errors import SolverError

FloatArray = NDArray[np.float64]


def omega0(length: float, g: float) -> float:
    """ω₀ = √(g/l), rad/s."""
    return math.sqrt(g / length)


def small_angle_period(length: float, g: float) -> float:
    """2π√(l/g), s: the textbook period, right only for small swings."""
    return 2.0 * math.pi / omega0(length, g)


def period_ratio(theta0: float) -> float:
    """T(θ₀)/(2π√(l/g)) = (2/π) K(sin²(θ₀/2)): it depends on the amplitude alone."""
    return float(2.0 / math.pi * ellipk(math.sin(0.5 * theta0) ** 2))


def exact_motion(theta0: float, w0: float, t: FloatArray) -> tuple[FloatArray, FloatArray]:
    """(θ, θ′) at times t after release from rest at θ₀ (0 < θ₀ < π)."""
    k, k1 = math.sin(0.5 * theta0), math.cos(0.5 * theta0)
    sn, cn, dn, _ = ellipj(w0 * np.asarray(t, dtype=np.float64), k * k)
    theta = 2.0 * np.arcsin(np.clip(k * cn / dn, -1.0, 1.0))
    return theta, -2.0 * w0 * k * k1 * sn / dn


def small_angle_motion(theta0: float, w0: float, t: FloatArray) -> FloatArray:
    """θ₀ cos ω₀t: what the small-angle formula predicts."""
    return np.asarray(theta0 * np.cos(w0 * np.asarray(t, dtype=np.float64)))


def integrate(
    theta0: float, w0: float, t: FloatArray, *, rtol: float
) -> tuple[FloatArray, FloatArray]:
    """(θ, θ′) at times t from θ″ = −ω₀² sin θ by DOP853: the motion without the closed form.

    Solved in τ = ω₀t, where every rod and planet gives the same equation, and with the absolute
    tolerance set by θ₀, so a 1° swing is solved as carefully as a large one."""

    def rhs(_tau: float, y: FloatArray) -> list[float]:
        return [y[1], -math.sin(y[0])]

    tau = w0 * np.asarray(t, dtype=np.float64)
    sol = solve_ivp(
        rhs,
        (0.0, float(tau[-1])),
        [theta0, 0.0],
        method="DOP853",
        t_eval=tau,
        rtol=rtol,
        atol=rtol * theta0,
    )
    if not sol.success:
        raise SolverError(f"DOP853 failed: {sol.message}")
    return sol.y[0], w0 * sol.y[1]
