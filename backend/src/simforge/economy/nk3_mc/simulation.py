"""Random AR(1) shocks through the 3.3 equations, and their exact moments (roadmap 3.6, plan
D2-D6). Pure: no HTTP, no Pydantic.

One period (shocks k = 1..K, each e^k_t = rho_k e^k_{t-1} + sigma_k eta^k_t, e^k_0 = 0):
  x_t = -a r_{t-1} + d_t,  pi_t = pi_{t-1} + kappa x_t + s_t,  r_t = phi_pi pi_t + phi_x x_t + m_t,
  u_t = -x_t / beta,
with d the sum of the demand and fiscal shocks, m the monetary one, s the cost-push one.
``step`` is written once and used two ways: on NumPy arrays of N paths (elementwise IEEE
operations only, so a path is the same on any machine with the same NumPy) and on plain floats
to read off the linear maps for the exact covariance (plan D5).
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.cancellation import stop_if_cancelled
from simforge.economy.nk3 import simulation as sim
from simforge.economy.shocks import FloatArray

SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")


@dataclass(frozen=True)
class RandomShock:
    kind: str
    persistence: float
    sigma: float


def step(
    e: sim.Nk3Economy, shocks: Sequence[RandomShock], pi: Any, r: Any, ar: Sequence[Any],
    eta: Sequence[Any],
) -> tuple[Any, Any, Any, list[Any]]:  # fmt: skip
    """One period from (pi_{t-1}, r_{t-1}, e_{t-1}) and the draws eta_t; returns
    (x_t, pi_t, r_t, e_t). Works on floats or on arrays of paths alike."""
    new = [
        sh.persistence * prev + sh.sigma * z for sh, prev, z in zip(shocks, ar, eta, strict=True)
    ]
    d = s = m = 0.0
    for sh, v in zip(shocks, new, strict=True):
        if sh.kind in (sim.DEMAND, sim.FISCAL):
            d = d + v
        elif sh.kind == sim.MONETARY:
            m = m + v
        else:
            s = s + v
    x = -e.a * r + d
    pi_new = pi + e.kappa * x + s
    r_new = e.phi_pi * pi_new + e.phi_x * x + m
    return x, pi_new, r_new, new


def draws(seed: int, n_shocks: int, horizon: int, n_paths: int) -> FloatArray:
    """eta[k, t-1, i]: PCG64(SeedSequence(seed)), one call, shape (K, H, N) (plan D3)."""
    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
    return rng.standard_normal((n_shocks, horizon, n_paths))


@dataclass(frozen=True)
class Paths:
    """Each series has shape (H, N): periods 1..H, paths 0..N-1."""

    output_gap: FloatArray
    inflation_gap: FloatArray
    rate_gap: FloatArray
    unemployment_gap: FloatArray


def simulate(e: sim.Nk3Economy, shocks: Sequence[RandomShock], eta: FloatArray) -> Paths:
    k, h, n = eta.shape
    pi = np.zeros(n)
    r = np.zeros(n)
    ar: list[Any] = [np.zeros(n) for _ in range(k)]
    out = {name: np.empty((h, n)) for name in SERIES}
    for t in range(h):
        stop_if_cancelled()
        x, pi, r, ar = step(e, shocks, pi, r, ar, [eta[j, t] for j in range(k)])
        out["output_gap"][t] = x
        out["inflation_gap"][t] = pi
        out["rate_gap"][t] = r
        out["unemployment_gap"][t] = -(x / e.beta)
    return Paths(**out)


def _linear_maps(
    e: sim.Nk3Economy, shocks: Sequence[RandomShock]
) -> tuple[list[list[float]], list[list[float]], list[float], list[float]]:
    """M, B (state z = (pi, r, e^1..e^K)), and x_t = cz . z_{t-1} + bx . eta_t, read off
    ``step`` by unit inputs (it is linear)."""
    k = len(shocks)
    dim = 2 + k

    def run(z: list[float], eta: list[float]) -> tuple[float, list[float]]:
        x, pi, r, ar = step(e, shocks, z[0], z[1], z[2:], eta)
        return float(x), [float(pi), float(r), *(float(v) for v in ar)]

    zero_z, zero_eta = [0.0] * dim, [0.0] * k

    def unit(n: int, i: int) -> list[float]:
        return [1.0 if j == i else 0.0 for j in range(n)]

    cols_m = [run(unit(dim, i), zero_eta) for i in range(dim)]
    cols_b = [run(zero_z, unit(k, j)) for j in range(k)]
    m = [[cols_m[j][1][i] for j in range(dim)] for i in range(dim)]
    b = [[cols_b[j][1][i] for j in range(k)] for i in range(dim)]
    cx = [cols_m[j][0] for j in range(dim)]
    bx = [cols_b[j][0] for j in range(k)]
    return m, b, cx, bx


def _quad(v: Sequence[float], s: Sequence[Sequence[float]]) -> float:
    return math.fsum(v[i] * s[i][j] * v[j] for i in range(len(v)) for j in range(len(v)))


def exact_sd(
    e: sim.Nk3Economy, shocks: Sequence[RandomShock], horizon: int
) -> dict[str, list[float]]:
    """Exact standard deviations at periods 1..H from Sigma_t = M Sigma_{t-1} M^T + B B^T,
    Sigma_0 = 0, in plain Python floats (plan D5). x_t depends on (z_{t-1}, eta_t), which are
    independent, so Var x_t = cz Sigma_{t-1} cz^T + |bx|^2."""
    m, b, cx, bx = _linear_maps(e, shocks)
    dim = len(m)
    bb = [[math.fsum(b[i][q] * b[j][q] for q in range(len(bx))) for j in range(dim)]
          for i in range(dim)]  # fmt: skip
    sig = [[0.0] * dim for _ in range(dim)]
    bx2 = math.fsum(v * v for v in bx)
    out: dict[str, list[float]] = {name: [] for name in SERIES}
    for _ in range(horizon):
        stop_if_cancelled()
        var_x = _quad(cx, sig) + bx2
        ms = [[math.fsum(m[i][q] * sig[q][j] for q in range(dim)) for j in range(dim)]
              for i in range(dim)]  # fmt: skip
        sig = [[math.fsum(ms[i][q] * m[j][q] for q in range(dim)) + bb[i][j] for j in range(dim)]
               for i in range(dim)]  # fmt: skip
        out["output_gap"].append(math.sqrt(max(var_x, 0.0)))
        out["inflation_gap"].append(math.sqrt(max(sig[0][0], 0.0)))
        out["rate_gap"].append(math.sqrt(max(sig[1][1], 0.0)))
        out["unemployment_gap"].append(math.sqrt(max(var_x, 0.0)) / e.beta)
    return out
