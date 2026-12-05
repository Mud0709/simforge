"""Kepler's equation M = E − e sin E for elliptic orbits (roadmap 4.3, plan O4).

Safeguarded Newton's method: start at E = π (Charles and Tatum 1998 show Newton's method from π
converges for every e < 1 and every M), keep a bracket [lo, hi] from the sign of
f(E) = E − e sin E − M (f is increasing, f′ = 1 − e cos E > 0), stop when the Newton step is
below the rounding noise of f divided by f′, 4ε(|E| + M + 1)/(1 − e cos E), and replace a step
that leaves the closed bracket by bisection. The stopping test comes before the bracket test: the
other order stalls at the last bit (plan O4). Build change: the plan's 4ε·max(|E|, 1) ignored
that the noise of f is amplified by 1/f′, so near periapsis at e ≥ 0.9 the iteration flipped
between two neighbouring floats until the cap.

Pure: no I/O.
"""

# ruff: noqa: RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math

EPS = 2.0**-52
TWO_PI = 2.0 * math.pi
MAX_ITER = 64  # bisection alone shrinks a bracket of 2π below ε·2π in 54 steps
TINY = 2.0**-1022  # the smallest normal float


def reduce_mean_anomaly(m: float) -> float:
    """M reduced into [0, 2π) (``math.fmod`` keeps the sign, so a negative result gains 2π)."""
    r = math.fmod(m, TWO_PI)
    if abs(r) < TINY:
        return 0.0  # a subnormal M would slow Newton's method down (up to 29 iterations)
    if r < 0.0:
        r += TWO_PI
    return r if r < TWO_PI else 0.0  # -tiny + 2π can round to 2π


def solve_kepler(m: float, e: float) -> tuple[float, int]:
    """(E, iterations) with E − e sin E = M, for M in [0, 2π) and 0 ≤ e < 1."""
    big_e = math.pi
    lo, hi = 0.0, TWO_PI
    for k in range(1, MAX_ITER + 1):
        f = big_e - e * math.sin(big_e) - m
        if f > 0.0:
            hi = big_e
        elif f < 0.0:
            lo = big_e
        else:
            return big_e, k
        slope = 1.0 - e * math.cos(big_e)
        step = f / slope
        nxt = big_e - step
        if abs(step) <= 4.0 * EPS * (abs(big_e) + m + 1.0) / slope:
            return min(max(nxt, lo), hi), k  # inside the bracket, so E stays in [0, 2π]
        if not lo <= nxt <= hi:
            nxt = 0.5 * (lo + hi)
        big_e = nxt
    return big_e, MAX_ITER
