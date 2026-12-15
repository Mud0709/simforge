"""Pure numerics of IB module P11, part 1 (plan D4-D8, docs/plans/TRACK_A_P11_PLAN.md).

The function f(a, b) for each operation, the IB propagation rule, the exact worst case over
the box a ± Δa, b ± Δb (a corner, because every operation is monotonic in each variable on the
allowed box), the first-order quadrature spread, the mean, variance and fourth central moment
of f by Gauss quadrature of the centred integrand, and the seeded Monte Carlo sample.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from numpy.polynomial.hermite_e import hermegauss
from numpy.polynomial.legendre import leggauss

LEGENDRE_NODES = 64  # per variable, uniform errors (plan D8)
HERMITE_NODES = 40  # per variable, normal errors: exact for polynomials of degree ≤ 79


def f(op: str, a: np.ndarray | float, b: np.ndarray | float, n: float) -> np.ndarray:
    """The operation applied elementwise."""
    a_arr = np.asarray(a, dtype=float)
    b_arr = np.asarray(b, dtype=float)
    if op == "add":
        out = a_arr + b_arr
    elif op == "subtract":
        out = a_arr - b_arr
    elif op == "multiply":
        out = a_arr * b_arr
    elif op == "divide":
        out = a_arr / b_arr
    else:
        out = np.power(a_arr, n) + 0.0 * b_arr
    return np.asarray(out, dtype=float)


def central(op: str, a: float, b: float, n: float) -> float:
    return float(f(op, a, b, n))


@dataclass(frozen=True)
class IbRule:
    fractional_a: float | None
    fractional_b: float | None
    absolute: float
    fractional: float | None


def ib_rule(op: str, a: float, da: float, b: float, db: float, n: float) -> IbRule:
    """The IB data-booklet rule: absolute Δ add for sums, fractional Δ add for products,
    and a power multiplies the fractional Δ by |n| (plan D4)."""
    value = central(op, a, b, n)
    fa = da / abs(a) if a != 0 else None
    fb = None if op == "power" else (db / abs(b) if b != 0 else None)
    if op in ("add", "subtract"):
        absolute = da + db
        fractional = absolute / abs(value) if value != 0 else None
    elif op == "power":
        assert fa is not None  # a > 0 (schema)
        fractional = abs(n) * fa
        absolute = fractional * abs(value)
    else:
        assert fa is not None  # a > 0 (schema)
        assert fb is not None  # b > 0 (schema)
        fractional = fa + fb
        absolute = fractional * abs(value)
    return IbRule(fa, fb, absolute, fractional)


def corners(op: str, a: float, da: float, b: float, db: float, n: float) -> tuple[float, float]:
    """Smallest and largest f over the box: at a corner, since f is monotonic in each variable
    there (plan D5; for power only a's two ends matter)."""
    va = np.array([a - da, a - da, a + da, a + da])
    vb = np.array([b - db, b + db, b - db, b + db])
    values = f(op, va, vb, n)
    return float(values.min()), float(values.max())


def sigmas(shape: str, da: float, db: float) -> tuple[float, float]:
    """Standard deviations of a and b: half-width/√3 for uniform, Δ itself for normal (D3)."""
    if shape == "uniform":
        return da / math.sqrt(3.0), db / math.sqrt(3.0)
    return da, db


def quadrature_sd(op: str, a: float, b: float, n: float, sa: float, sb: float) -> float:
    """First-order spread √((∂f/∂a·σa)² + (∂f/∂b·σb)²) (plan D6, an approximation)."""
    if op == "add" or op == "subtract":
        da_f, db_f = 1.0, 1.0
    elif op == "multiply":
        da_f, db_f = b, a
    elif op == "divide":
        da_f, db_f = 1.0 / b, a / (b * b)
    else:
        da_f, db_f = n * a ** (n - 1.0), 0.0
    return math.hypot(da_f * sa, db_f * sb)


@dataclass(frozen=True)
class Moments:
    mean: float
    variance: float
    fourth: float  # fourth central moment μ₄


def _nodes(shape: str, delta: float) -> tuple[np.ndarray, np.ndarray]:
    """Offsets from the measured value and their probability weights (summing to 1)."""
    if shape == "uniform":
        x, w = leggauss(LEGENDRE_NODES)
        return delta * x, w / 2.0
    x, w = hermegauss(HERMITE_NODES)
    return delta * x, w / math.sqrt(2.0 * math.pi)


def moments(op: str, a: float, da: float, b: float, db: float, n: float, shape: str) -> Moments:
    """Mean, variance and μ₄ of f by tensor Gauss quadrature of the centred integrand.

    Raw-moment formulas cancel catastrophically when Δ/|a| is small (plan D8), so the integrand
    is centred on the mean, found first and corrected once. On the allowed box every integrand
    is analytic and bounded away from its poles, so the quadrature error is far below the
    statistical tolerance of the checks that use it.
    """
    ua, wa = _nodes(shape, da)
    ub, wb = _nodes(shape, db)
    values = f(op, a + ua[:, None], b + ub[None, :], n)
    weights = wa[:, None] * wb[None, :]
    mean = float(np.sum(weights * values))
    centred = values - mean
    shift = float(np.sum(weights * centred))
    mean += shift
    centred = centred - shift
    variance = float(np.sum(weights * centred**2))
    fourth = float(np.sum(weights * centred**4))
    return Moments(mean, variance, fourth)


def sample(
    op: str, a: float, da: float, b: float, db: float, n: float, shape: str, m: int, seed: int
) -> np.ndarray:
    """M values of f from one PCG64 stream: all of a first, then all of b, so the a-draws never
    depend on the operation (plan D7)."""
    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
    if shape == "uniform":
        xa = rng.uniform(a - da, a + da, m)
        xb = rng.uniform(b - db, b + db, m)
    else:
        xa = rng.normal(a, da, m)
        xb = rng.normal(b, db, m)
    return f(op, xa, xb, n)
