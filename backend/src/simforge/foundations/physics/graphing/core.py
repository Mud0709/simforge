"""Pure numerics of IB module P11, part 2 (plan D10-D12, docs/plans/TRACK_A_P11_PLAN.md).

Ordinary least squares, and the steepest and shallowest straight lines through every error
bar. Those lines satisfy y_i − Δy_i ≤ m·x_i + c ≤ y_i + Δy_i for every i: a convex polygon in
the (m, c) plane whose extreme gradients are at vertices, and every vertex is the line through
one end of bar i and one end of bar j with x_i ≠ x_j. So enumerating those lines and keeping
the ones that pass through every bar finds the exact maximum and minimum gradients.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

ALLOWANCE = 1e-9  # pass-through allowance, relative to the size of the numbers (plan D11)


@dataclass(frozen=True)
class LeastSquares:
    gradient: float
    intercept: float
    gradient_se: float
    intercept_se: float
    residuals: np.ndarray


def least_squares(x: np.ndarray, y: np.ndarray) -> LeastSquares:
    """m = Sxy/Sxx, c = ȳ − m·x̄, with standard errors from the residuals (n ≥ 3)."""
    n = x.size
    x_bar, y_bar = float(x.mean()), float(y.mean())
    dx = x - x_bar
    sxx = float(np.dot(dx, dx))
    m = float(np.dot(dx, y - y_bar)) / sxx
    c = y_bar - m * x_bar
    r = y - (m * x + c)
    s2 = float(np.dot(r, r)) / (n - 2)
    return LeastSquares(
        gradient=m,
        intercept=c,
        gradient_se=math.sqrt(s2 / sxx),
        intercept_se=math.sqrt(s2 * (1.0 / n + x_bar * x_bar / sxx)),
        residuals=r,
    )


def tolerances(x: np.ndarray, y: np.ndarray, dy: np.ndarray, m: float, c: float) -> np.ndarray:
    """Per-point rounding allowance: 1e-9 of the size of the numbers compared (plan D11)."""
    return np.asarray(ALLOWANCE * np.maximum(np.abs(y) + dy, np.abs(m * x) + abs(c)), dtype=float)


def excess(x: np.ndarray, y: np.ndarray, dy: np.ndarray, m: float, c: float) -> np.ndarray:
    """How far the line passes outside each bar (0 inside)."""
    return np.asarray(np.maximum(np.abs(m * x + c - y) - dy, 0.0), dtype=float)


def passes_all(x: np.ndarray, y: np.ndarray, dy: np.ndarray, m: float, c: float) -> bool:
    return bool(np.all(excess(x, y, dy, m, c) <= tolerances(x, y, dy, m, c)))


def extreme_lines(
    x: np.ndarray, y: np.ndarray, dy: np.ndarray
) -> tuple[tuple[float, float], tuple[float, float]] | None:
    """(m, c) of the steepest and the shallowest lines through every bar, or None if none."""
    i, j = np.triu_indices(x.size, k=1)
    keep = x[i] != x[j]
    i, j = i[keep], j[keep]
    ends = np.array([-1.0, 1.0])
    si, sj = np.meshgrid(ends, ends, indexing="ij")
    si, sj = si.ravel(), sj.ravel()
    yi = (y[i][:, None] + si[None, :] * dy[i][:, None]).ravel()
    yj = (y[j][:, None] + sj[None, :] * dy[j][:, None]).ravel()
    xi = np.repeat(x[i], 4)
    xj = np.repeat(x[j], 4)
    m = (yj - yi) / (xj - xi)
    c = yi - m * xi
    fitted = m[:, None] * x[None, :] + c[:, None]
    out = np.maximum(np.abs(fitted - y[None, :]) - dy[None, :], 0.0)
    tol = ALLOWANCE * np.maximum(
        (np.abs(y) + dy)[None, :], np.abs(m[:, None] * x[None, :]) + np.abs(c)[:, None]
    )
    ok = np.all(out <= tol, axis=1)
    if not ok.any():
        return None
    m_ok, c_ok = m[ok], c[ok]
    order = np.lexsort((c_ok, m_ok))  # by m, ties by c
    lo, hi = order[0], order[-1]
    return (float(m_ok[hi]), float(c_ok[hi])), (float(m_ok[lo]), float(c_ok[lo]))


def fallback_lines(
    x: np.ndarray, y: np.ndarray, dy: np.ndarray
) -> tuple[tuple[float, float], tuple[float, float]]:
    """The by-eye construction when no line fits: through opposite ends of the first and last
    bars by x (the first and last in a stable sort)."""
    order = np.argsort(x, kind="stable")
    f, last = order[0], order[-1]
    run = float(x[last] - x[f])
    m_hi = float((y[last] + dy[last]) - (y[f] - dy[f])) / run
    m_lo = float((y[last] - dy[last]) - (y[f] + dy[f])) / run
    c_hi = float(y[f] - dy[f]) - m_hi * float(x[f])
    c_lo = float(y[f] + dy[f]) - m_lo * float(x[f])
    return (m_hi, c_hi), (m_lo, c_lo)
