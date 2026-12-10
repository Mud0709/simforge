"""Speed laws of a 2-D hard-disc gas in a box (roadmap 4.5, plan R3, R3′, R4).

With walls the total momentum is not conserved, but the kinetic energy E is. If the motion
explores the energy surface (ergodicity, assumed and cited, not proved), the N velocities,
written in mass-weighted coordinates uᵢ = √mᵢ vᵢ, are uniform on the sphere Σ|uᵢ|²/2 = E in 2N
dimensions. One disc's velocity then has the planar density ∝ (1 − m v²/2E)^(N−2), so its speed
has, on 0 ≤ v ≤ √(2E/m),

    f_N(v) = 2(N − 1)(m/2E) v (1 − m v²/2E)^(N−2),   F_N(v) = 1 − (1 − m v²/2E)^(N−1).

With E = N k_B T and N → ∞ this tends to 2-D Maxwell-Boltzmann,
f(v) = (m v/k_BT) exp(−m v²/2k_BT), F(v) = 1 − exp(−m v²/2k_BT). Units: SI.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import overload

import numpy as np
from numpy.typing import NDArray

FloatArray = NDArray[np.float64]


def _x(v: float | FloatArray, mass: float, energy: float) -> FloatArray:
    return np.clip(mass * np.asarray(v, dtype=np.float64) ** 2 / (2.0 * energy), 0.0, 1.0)


def _out(value: FloatArray, like: float | FloatArray) -> float | FloatArray:
    return float(value) if np.ndim(like) == 0 else value


def _check_n(n: int) -> None:
    if n < 2:
        raise ValueError(f"the finite-N law needs at least 2 discs, got {n}")


@overload
def finite_n_pdf(v: float, mass: float, energy: float, n: int) -> float: ...
@overload
def finite_n_pdf(v: FloatArray, mass: float, energy: float, n: int) -> FloatArray: ...
def finite_n_pdf(v: float | FloatArray, mass: float, energy: float, n: int) -> float | FloatArray:
    """R3: speed density of one disc of mass m among n discs with total kinetic energy E."""
    _check_n(n)
    va = np.asarray(v, dtype=np.float64)
    x = _x(va, mass, energy)
    inside = (va >= 0.0) & (x < 1.0)
    dens = 2.0 * (n - 1) * (mass / (2.0 * energy)) * va * (1.0 - x) ** (n - 2)
    return _out(np.where(inside, dens, 0.0), v)


@overload
def finite_n_cdf(v: float, mass: float, energy: float, n: int) -> float: ...
@overload
def finite_n_cdf(v: FloatArray, mass: float, energy: float, n: int) -> FloatArray: ...
def finite_n_cdf(v: float | FloatArray, mass: float, energy: float, n: int) -> float | FloatArray:
    """R3: F_N(v) = 1 − (1 − m v²/2E)^(n−1), 0 below v = 0 and 1 above √(2E/m)."""
    _check_n(n)
    va = np.asarray(v, dtype=np.float64)
    x = _x(va, mass, energy)
    return _out(np.where(va <= 0.0, 0.0, 1.0 - (1.0 - x) ** (n - 1)), v)


@overload
def mb_pdf(v: float, mass: float, kt: float) -> float: ...
@overload
def mb_pdf(v: FloatArray, mass: float, kt: float) -> FloatArray: ...
def mb_pdf(v: float | FloatArray, mass: float, kt: float) -> float | FloatArray:
    """2-D Maxwell-Boltzmann speed density, kt = k_B T in J."""
    va = np.asarray(v, dtype=np.float64)
    dens = (mass * va / kt) * np.exp(-mass * va * va / (2.0 * kt))
    return _out(np.where(va >= 0.0, dens, 0.0), v)


@overload
def mb_cdf(v: float, mass: float, kt: float) -> float: ...
@overload
def mb_cdf(v: FloatArray, mass: float, kt: float) -> FloatArray: ...
def mb_cdf(v: float | FloatArray, mass: float, kt: float) -> float | FloatArray:
    """2-D Maxwell-Boltzmann CDF, 1 − exp(−m v²/2kT) (``expm1`` keeps small v accurate)."""
    va = np.asarray(v, dtype=np.float64)
    return _out(np.where(va <= 0.0, 0.0, -np.expm1(-mass * va * va / (2.0 * kt))), v)
