"""Pure pieces of IB module P10: binomial survival per step, the exact band, two estimators.

Each nucleus survives one step of Δt = T½/s with probability p = 2^(−1/s), independently, so
N_{k+1} ~ Binomial(N_k, p) and, by thinning, N_k ~ Binomial(N₀, 2^(−k/s)) exactly (plan D2-D3,
docs/plans/TRACK_A_P10_PLAN.md).
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from collections.abc import Sequence

import numpy as np

DISPLAY_POINTS = 200  # intervals; at most 201 display points (plan D9)
FIT_MIN_EXPECTED = 100.0  # plan D5(c): expected total R·N₀·q at a fitted time


def survival_per_step(s: int) -> float:
    return float(2.0 ** (-1.0 / s))


def simulate(
    n0: int, half_lives: int, steps_per_half_life: int, runs: int, seed: int
) -> np.ndarray:
    """Counts N, shape (runs, H·s + 1); row r draws from its own PCG64 stream (plan D2)."""
    p = survival_per_step(steps_per_half_life)
    n_steps = half_lives * steps_per_half_life
    out = np.empty((runs, n_steps + 1), dtype=np.int64)
    out[:, 0] = n0
    for r, child in enumerate(np.random.SeedSequence(seed).spawn(runs)):
        rng = np.random.Generator(np.random.PCG64(child))
        n = n0
        row = out[r]
        for k in range(n_steps):
            n = int(rng.binomial(n, p)) if n > 0 else 0
            row[k + 1] = n
    return out


def band(n0: int, q: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Pointwise 2.5 % and 97.5 % quantiles of Binomial(N₀, q): smallest k with CDF ≥ level."""
    from scipy.stats import binom  # slow to load, and only this needs it

    return np.asarray(binom.ppf(0.025, n0, q)), np.asarray(binom.ppf(0.975, n0, q))


def display_indices(n_steps: int) -> list[int]:
    m = min(n_steps, DISPLAY_POINTS)
    return sorted({round(i * n_steps / m) for i in range(m + 1)})


def first_crossing(t: Sequence[float], n: Sequence[float], level: float) -> float | None:
    """The first time n ≤ level, linearly interpolated with the point before (the graph method)."""
    for k, nk in enumerate(n):
        if nk <= level:
            if k == 0:
                return float(t[0])
            n_prev, t_prev = float(n[k - 1]), float(t[k - 1])
            frac = (n_prev - level) / (n_prev - float(nk))
            return t_prev + frac * (float(t[k]) - t_prev)
    return None


def log_fit_half_life(
    t: Sequence[float], mean: Sequence[float], expected_total: Sequence[float]
) -> float | None:
    """Weighted least squares of ln(mean) on t where the expected total ≥ 100 (plan D5(c))."""
    idx = [k for k, e in enumerate(expected_total) if e >= FIT_MIN_EXPECTED]
    if len(idx) < 3 or any(mean[k] <= 0 for k in idx):
        return None
    w = np.array([expected_total[k] for k in idx], dtype=float)
    x = np.array([t[k] for k in idx], dtype=float)
    y = np.array([math.log(mean[k]) for k in idx], dtype=float)
    xm = float(np.sum(w * x) / np.sum(w))
    ym = float(np.sum(w * y) / np.sum(w))
    slope = float(np.sum(w * (x - xm) * (y - ym)) / np.sum(w * (x - xm) ** 2))
    if not slope < 0:
        return None
    return math.log(2.0) / -slope
