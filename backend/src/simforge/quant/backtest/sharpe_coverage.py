"""How often do Sharpe-ratio intervals contain the truth? A seeded simulation (plan 6.2, D8).

Each replication draws n returns with SD 1 and mean SR0 (so the true per-period Sharpe ratio
is SR0), builds the 95 % intervals of Lo, Mertens and (optionally) the stationary bootstrap,
and counts how often each contains SR0. Large-n limits per row are stated by ``limits``; the
measured coverage is observed, never exact.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import NormalDist
from typing import Literal

import numpy as np
import numpy.typing as npt

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.backtest import uncertainty as unc
from simforge.quant.stats.first_intervals import FirstIntervals, first_intervals

FloatArray = npt.NDArray[np.float64]
Scenario = Literal["iid_normal", "iid_t5", "ar1"]
Row = Literal["lo", "mertens", "bootstrap"]
PHI = 0.3  # the AR(1) scenario's autocorrelation
T_DF = 5
CHUNK_VALUES = 1_000_000
RETURN_SD = 1e-3  # scale of the returns handed to the bootstrap


def _delta_coverage(var_true: float, var_used: float) -> float:
    """Large-n coverage of SR ± 1.96 SE when SE uses var_used but the truth is var_true."""
    return 2.0 * NormalDist().cdf(unc.Z95 * math.sqrt(var_used / var_true)) - 1.0


def limits(scenario: Scenario, sr0: float) -> dict[Row, tuple[bool, float | None, str]]:
    """(limit is 95 %?, the large-n coverage where derived, statement) per row.

    Delta method for SR = mean / SD with n var(SR) -> v: i.i.d. v = 1 + SR²/2 - g3 SR +
    (g4 - 3) SR²/4 (Mertens); normal AR(1) v = (1 + phi)/(1 - phi) + SR²(1 + phi²)/(2(1 - phi²))
    (the mean's long-run variance, and var(s²) = 2 sigma⁴ (1 + phi²)/(1 - phi²) / n)."""
    lo_v = 1.0 + sr0 * sr0 / 2.0
    if scenario == "iid_normal":
        return {
            "lo": (True, 0.95, "95 %: Lo's variance is right for i.i.d. normal returns."),
            "mertens": (True, 0.95, "95 %: any i.i.d. returns with a finite fourth moment."),
            "bootstrap": (
                True,
                None,
                "About 95 % for large n (approximate; b grows like n^(1/3)).",
            ),
        }
    if scenario == "iid_t5":
        true_v = 1.0 + 2.0 * sr0 * sr0  # g3 = 0, g4 = 9
        c = _delta_coverage(true_v, lo_v)
        lo_row = (
            (True, 0.95, "95 % at a true Sharpe ratio of 0 (the kurtosis term vanishes).")
            if sr0 == 0.0
            else (
                False,
                c,
                f"{100 * c:.1f} %: fat tails (kurtosis 9) widen the true spread by "
                f"(9 - 3) SR²/4 beyond Lo's.",
            )
        )
        return {
            "lo": lo_row,
            "mertens": (
                True,
                0.95,
                "95 %, reached slowly: t with 5 df has an infinite 8th moment.",
            ),
            "bootstrap": (True, None, "About 95 % for large n (approximate)."),
        }
    true_v = (1.0 + PHI) / (1.0 - PHI) + sr0 * sr0 * (1.0 + PHI * PHI) / (2.0 * (1.0 - PHI * PHI))
    c = _delta_coverage(true_v, lo_v)
    note = (
        f"{100 * c:.1f} %: with phi = 0.3 the mean's variance is (1 + phi)/(1 - phi) = 1.86 "
        "times the i.i.d. value."
    )
    return {
        "lo": (False, c, note),
        "mertens": (
            False,
            c,
            f"As Lo here ({100 * c:.1f} %): the AR(1) returns are normal, "
            "and Mertens also assumes independence.",
        ),
        "bootstrap": (
            True,
            None,
            "About 95 % only as the block length grows with n (approximate).",
        ),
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
    from scipy import signal  # slow to load, and only this scenario needs it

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
    first: list[FirstIntervals]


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
    first: list[FirstIntervals] = []
    while done < replications:
        stop_if_cancelled()
        k = min(rows, replications - done)
        x = draw(scenario, sr0, k, n, rng)
        sr, skew, kurt = row_moments(x)
        lo = np.sqrt((1.0 + sr * sr / 2.0) / n)
        v = 1.0 + sr * sr / 2.0 - skew * sr + (kurt - 3.0) * sr * sr / 4.0
        me = np.sqrt(np.maximum(v, 0.0) / n)
        halves: list[tuple[Row, FloatArray]] = [("lo", z * lo), ("mertens", z * me)]
        for row, half in halves:
            inside = np.abs(sr - sr0) <= half
            hits[row] += int(np.count_nonzero(inside))
            if done == 0:
                first.append(first_intervals(row, sr0, sr - half, sr + half, inside))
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
            stop_if_cancelled()
            # Scaled to SD 0.001 so every value is a valid return (above -1; a t5 draw would
            # need to pass 1,290 SDs); the Sharpe ratio does not change with the scale.
            r = all_x[i] * RETURN_SD
            res = unc.bootstrap(r, float(block), bootstrap_reps, int(seeds[i]))
            if res.sharpe is not None and res.sharpe[0] <= sr0 <= res.sharpe[1]:
                count += 1
        hits["bootstrap"] = count
    return CoverageCounts(hits, block, first)
