"""How often do Sharpe-ratio intervals contain the truth? A seeded simulation (plan 6.2, D8).

Each replication draws n returns with SD 1 and mean SR0 (so the true per-period Sharpe ratio
is SR0), builds the 95 % intervals of Lo, Mertens and (optionally) the stationary bootstrap,
and counts how often each contains SR0. Large-n limits per row are stated in ``LIMITS``; the
measured coverage is observed, never exact.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from scipy import signal

from simforge.quant.backtest import uncertainty as unc

FloatArray = npt.NDArray[np.float64]
Scenario = Literal["iid_normal", "iid_t5", "ar1"]
Row = Literal["lo", "mertens", "bootstrap"]
PHI = 0.3  # the AR(1) scenario's autocorrelation
T_DF = 5
CHUNK_VALUES = 1_000_000
RETURN_SD = 1e-3  # scale of the returns handed to the bootstrap

# (limit is 95 %?, statement) per scenario and row (Review changes, D8).
LIMITS: dict[Scenario, dict[Row, tuple[bool, str]]] = {
    "iid_normal": {
        "lo": (True, "Exact large-n limit 95 %: Lo's variance is right for i.i.d. normal data."),
        "mertens": (True, "Large-n limit 95 %: any i.i.d. returns with a finite fourth moment."),
        "bootstrap": (True, "About 95 % for large n (approximate; b grows like n^(1/3))."),
    },
    "iid_t5": {
        "lo": (False, "Not 95 %: fat tails (kurtosis 9) widen the true spread beyond Lo's."),
        "mertens": (
            True,
            "Large-n limit 95 %, reached slowly: t with 5 df has an infinite 8th moment.",
        ),
        "bootstrap": (True, "About 95 % for large n (approximate)."),
    },
    "ar1": {
        "lo": (
            False,
            "Not 95 %: with phi = 0.3 the mean's variance is about (1 + phi)/(1 - phi) = 1.86 "
            "times the i.i.d. value, so roughly 85 %.",
        ),
        "mertens": (False, "Not 95 %: it also assumes independent returns."),
        "bootstrap": (
            True,
            "About 95 % only as the block length grows with n (approximate).",
        ),
    },
}


def draw(scenario: Scenario, sr0: float, rows: int, n: int, rng: np.random.Generator) -> FloatArray:
    """rows x n returns, SD 1, mean sr0. Normal and t: one call each. AR(1): e_0 ~ N(0, 1)
    (the stationary distribution), then e_t = phi e_{t-1} + sqrt(1 - phi^2) z_t."""
    if scenario == "iid_normal":
        return sr0 + rng.standard_normal((rows, n))
    if scenario == "iid_t5":
        return sr0 + rng.standard_t(T_DF, size=(rows, n)) / math.sqrt(T_DF / (T_DF - 2))
    z = rng.standard_normal((rows, n))
    e = np.empty((rows, n))
    e[:, 0] = z[:, 0]
    # The recursion by scipy's linear filter: its state phi e_0 seeds e_1 = phi e_0 + s z_1.
    s = math.sqrt(1.0 - PHI * PHI)
    e[:, 1:] = signal.lfilter([s], [1.0, -PHI], z[:, 1:], axis=1, zi=PHI * z[:, :1])[0]
    return sr0 + e


def row_moments(x: FloatArray) -> tuple[FloatArray, FloatArray, FloatArray]:
    """Per row: Sharpe (mean / SD, ddof 1), skew and raw kurtosis (population moments)."""
    n = x.shape[1]
    mean = x.mean(axis=1)
    d = x - mean[:, None]
    d2 = d * d
    m2 = d2.mean(axis=1)
    m3 = (d2 * d).mean(axis=1)
    m4 = (d2 * d2).mean(axis=1)
    return mean / np.sqrt(m2 * n / (n - 1)), m3 / m2**1.5, m4 / (m2 * m2)


@dataclass(frozen=True, slots=True)
class CoverageCounts:
    hits: dict[Row, int]
    block: int | None


def simulate(
    scenario: Scenario,
    sr0: float,
    n: int,
    replications: int,
    bootstrap_reps: int | None,
    seed: int,
) -> CoverageCounts:
    """Draw order: per chunk of rows, the returns; after all returns, one bootstrap seed per
    replication (integers below 2^63), each bootstrap from its own seeded stream."""
    rng = np.random.default_rng(seed)
    z = unc.Z95
    hits: dict[Row, int] = {"lo": 0, "mertens": 0}
    rows = max(1, CHUNK_VALUES // n)
    kept: list[FloatArray] = []
    done = 0
    while done < replications:
        k = min(rows, replications - done)
        x = draw(scenario, sr0, k, n, rng)
        sr, skew, kurt = row_moments(x)
        lo = np.sqrt((1.0 + sr * sr / 2.0) / n)
        v = 1.0 + sr * sr / 2.0 - skew * sr + (kurt - 3.0) * sr * sr / 4.0
        me = np.sqrt(np.maximum(v, 0.0) / n)
        hits["lo"] += int(np.count_nonzero(np.abs(sr - sr0) <= z * lo))
        hits["mertens"] += int(np.count_nonzero(np.abs(sr - sr0) <= z * me))
        if bootstrap_reps is not None:
            kept.append(x)
        done += k
    block: int | None = None
    if bootstrap_reps is not None:
        block = min(unc.default_block(n), max(1, n // 4))
        seeds = rng.integers(0, 2**63, size=replications)
        all_x = np.concatenate(kept)
        count = 0
        for i in range(replications):
            # Scaled to SD 0.001 so every value is a valid return (above -1; a t5 draw would
            # need to pass 1,290 SDs); the Sharpe ratio does not change with the scale.
            r = all_x[i] * RETURN_SD
            res = unc.bootstrap(r, float(block), bootstrap_reps, int(seeds[i]))
            if res.sharpe is not None and res.sharpe[0] <= sr0 <= res.sharpe[1]:
                count += 1
        hits["bootstrap"] = count
    return CoverageCounts(hits, block)
