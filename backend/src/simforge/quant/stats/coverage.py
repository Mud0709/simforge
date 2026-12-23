"""Coverage simulation for correlation intervals (roadmap 5.3).

Draws `replications` samples of n pairs with a known correlation, computes each sample's Pearson
and Spearman intervals with the same formulas as the correlation model (vectorised), and counts
how often each contains its true value. Under bivariate normality the Fisher z interval's exact
coverage is also computed, by integrating Hotelling's exact density of r, so the count can be
compared with an exact number rather than only with the nominal level.

Scenarios: ``normal`` (bivariate normal, every label's assumption holds) and ``t3`` (bivariate t
with 3 degrees of freedom, one shared chi-square draw per observation so the shape stays
elliptical and the correlation is still rho; heavy tails break the normality assumption on
purpose).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
from scipy import integrate, special, stats

from simforge.core.cancellation import stop_if_cancelled
from simforge.quant.stats.first_intervals import SHOWN, FirstIntervals, first_intervals

Scenario = Literal["normal", "t3"]
# Values per drawn array, bounding memory (measured peak about 194 MB at the largest request).
CHUNK_VALUES = 1_000_000
FloatArray = npt.NDArray[np.float64]


def hotelling_density(r: float, rho: float, n: int) -> float:
    """Exact density of the sample correlation r for n bivariate-normal pairs (Hotelling 1953),
    in log space so large n does not overflow the gamma functions."""
    if not -1.0 < r < 1.0:
        return 0.0
    log_f = (
        math.log(n - 2)
        + special.gammaln(n - 1)
        + (n - 1) / 2 * math.log1p(-rho * rho)
        + (n - 4) / 2 * math.log1p(-r * r)
        - 0.5 * math.log(2 * math.pi)
        - special.gammaln(n - 0.5)
        - (n - 1.5) * math.log1p(-rho * r)
        + math.log(special.hyp2f1(0.5, 0.5, n - 0.5, (1 + rho * r) / 2))
    )
    return math.exp(log_f)


def _z(confidence: float) -> float:
    return float(stats.norm.ppf(0.5 + confidence / 2))


def exact_fisher_coverage(rho: float, n: int, confidence: float) -> float | None:
    """P(the Fisher z interval contains rho) under bivariate normality: the probability that
    r lies in [tanh(atanh rho - c), tanh(atanh rho + c)], c = z / √(n - 3)."""
    if n < 4:
        return None
    zeta, c = math.atanh(rho), _z(confidence) / math.sqrt(n - 3)
    lo, hi = math.tanh(zeta - c), math.tanh(zeta + c)
    value, _ = integrate.quad(
        lambda r: hotelling_density(r, rho, n),
        lo,
        hi,
        points=[min(max(rho, lo), hi)],
        limit=200,
        epsabs=1e-12,
        epsrel=1e-10,
    )
    return float(value)


def binomial_band(p: float, trials: int) -> tuple[float, float]:
    """The central 99.9 % range of hits/trials for a method with coverage probability p."""
    lo = float(stats.binom.ppf(0.0005, trials, p)) / trials
    hi = float(stats.binom.ppf(0.9995, trials, p)) / trials
    return lo, hi


def spearman_target(rho: float) -> float:
    """Spearman's population correlation under bivariate normality, (6/π) asin(rho/2)."""
    return 6 / math.pi * math.asin(rho / 2)


@dataclass(frozen=True, slots=True)
class CoverageResult:
    pearson_hits: int
    pearson_mean: float
    pearson_sd: float
    spearman_hits: int | None  # None under t3: Spearman's true value has no closed form
    spearman_mean: float | None
    spearman_sd: float | None
    perfect_spearman: int  # samples with |r_s| = 1, whose point interval always misses
    first: list[FirstIntervals]


def _rowwise_r(x: FloatArray, y: FloatArray) -> FloatArray:
    xc = x - x.mean(axis=1, keepdims=True)
    yc = y - y.mean(axis=1, keepdims=True)
    r = (xc * yc).sum(axis=1) / np.sqrt((xc * xc).sum(axis=1) * (yc * yc).sum(axis=1))
    return np.clip(r, -1.0, 1.0)


def _contains(r: FloatArray, target: float, half: FloatArray) -> npt.NDArray[np.bool_]:
    """Fisher-type interval tanh(atanh r ± half) contains target; [r, r] at |r| = 1."""
    inner = np.abs(r) < 1.0
    out = np.zeros(r.shape, dtype=bool)
    z = np.arctanh(r[inner])
    out[inner] = np.abs(z - math.atanh(target)) <= half[inner]
    out[~inner] = r[~inner] == target
    return out


def _ends(r: FloatArray, half: FloatArray) -> tuple[FloatArray, FloatArray]:
    """The ends tanh(atanh r ± half), and [r, r] at |r| = 1, as :func:`_contains` counts them."""
    inner = np.abs(r) < 1.0
    z = np.arctanh(np.where(inner, r, 0.0))
    return np.where(inner, np.tanh(z - half), r), np.where(inner, np.tanh(z + half), r)


def simulate(
    rho: float, n: int, replications: int, confidence: float, scenario: Scenario, seed: int
) -> CoverageResult:
    rng = np.random.default_rng(seed)  # PCG64(SeedSequence(seed))
    z = _z(confidence)
    c = z / math.sqrt(n - 3)
    s_target = spearman_target(rho)
    chunk = max(1, CHUNK_VALUES // n)
    p_hits = s_hits = perfect = 0
    p_sum = p_sq = s_sum = s_sq = 0.0
    done = 0
    first: list[FirstIntervals] = []
    while done < replications:
        stop_if_cancelled()
        m = min(chunk, replications - done)
        z1 = rng.standard_normal((m, n))
        z2 = rng.standard_normal((m, n))
        x = z1
        y = rho * z1 + math.sqrt(1 - rho * rho) * z2
        if scenario == "t3":
            scale = np.sqrt(3.0 / rng.chisquare(3.0, size=(m, n)))
            x, y = x * scale, y * scale
        r = _rowwise_r(x, y)
        half_p = np.full(m, c)
        inside = _contains(r, rho, half_p)
        p_hits += int(inside.sum())
        if done == 0:
            low, high = _ends(r[:SHOWN], half_p[:SHOWN])
            first.append(first_intervals("pearson", rho, low, high, inside))
        p_sum += math.fsum(r.tolist())
        p_sq += math.fsum((r * r).tolist())
        if scenario == "normal":
            rx = stats.rankdata(x, axis=1, method="average")
            ry = stats.rankdata(y, axis=1, method="average")
            rs = _rowwise_r(rx, ry)
            half = z * np.sqrt((1 + rs * rs / 2) / (n - 3))
            inside = _contains(rs, s_target, half)
            s_hits += int(inside.sum())
            if done == 0:
                low, high = _ends(rs[:SHOWN], half[:SHOWN])
                first.append(first_intervals("spearman", s_target, low, high, inside))
            perfect += int((np.abs(rs) == 1.0).sum())
            s_sum += math.fsum(rs.tolist())
            s_sq += math.fsum((rs * rs).tolist())
        done += m

    def mean_sd(total: float, squares: float) -> tuple[float, float]:
        mean = total / replications
        var = max(0.0, (squares - replications * mean * mean) / (replications - 1))
        return mean, math.sqrt(var)

    pm, psd = mean_sd(p_sum, p_sq)
    if scenario == "normal":
        sm, ssd = mean_sd(s_sum, s_sq)
        return CoverageResult(p_hits, pm, psd, s_hits, sm, ssd, perfect, first)
    return CoverageResult(p_hits, pm, psd, None, None, None, 0, first)
