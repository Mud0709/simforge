"""Residual diagnostics for OLS (roadmap 5.4).

Pure functions on the fit's scaled residuals (shapes do not depend on the scale). None of them is
a verdict: each is labelled with what it assumes (plan ROADMAP_5_4_PLAN.md, "Diagnostics").
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
from scipy import stats

from simforge.quant.stats.ols import LEVERAGE_ONE, ROUNDING, OlsFit, RankError, fit

FloatArray = npt.NDArray[np.float64]
IntArray = npt.NDArray[np.int64]
TOP_COOKS = 10


def _centred(v: FloatArray) -> FloatArray:
    """v minus its mean, corrected two-pass (the mean of the deviations subtracted too)."""
    n = len(v)
    d = v - math.fsum(v.tolist()) / n
    return d - math.fsum(d.tolist()) / n


def standardised_residuals(f: OlsFit) -> list[float | None]:
    """eᵢ / (s √(1 - hᵢ)); None at a perfect fit and for rows with leverage 1."""
    if f.perfect:
        return [None] * f.n
    e = f.resid_scaled
    s = math.sqrt(math.fsum((e * e).tolist()) / f.df)
    out: list[float | None] = []
    for ei, hi in zip(e.tolist(), f.leverage.tolist(), strict=True):
        out.append(None if hi >= LEVERAGE_ONE else ei / (s * math.sqrt(1.0 - hi)))
    return out


def cooks_distance(f: OlsFit, standardised: list[float | None]) -> list[float | None]:
    """Dᵢ = rᵢ² hᵢ / (p (1 - hᵢ)) (Cook 1977); None where rᵢ is None."""
    out: list[float | None] = []
    for r, h in zip(standardised, f.leverage.tolist(), strict=True):
        out.append(None if r is None else r * r * h / (f.p * (1.0 - h)))
    return out


def top_cooks(
    cooks: list[float | None], rows: IntArray, k: int = TOP_COOKS
) -> list[tuple[int, float]]:
    """The k largest distances as (source row, D), largest first, ties by row number."""
    found = [(float(d), int(r)) for d, r in zip(cooks, rows.tolist(), strict=True) if d is not None]
    found.sort(key=lambda pair: (-pair[0], pair[1]))
    return [(r, d) for d, r in found[:k]]


@dataclass(frozen=True)
class Test:
    statistic: float | None
    df: int
    p_value: float | None
    note: str | None


def breusch_pagan(predictors: FloatArray, f: OlsFit) -> Test:
    """Koenker's (1981) studentised form: n R² of e² regressed on the same predictors with an
    intercept; chi-square on p - 1 df, asymptotic. Needs an intercept and p >= 2."""
    df = f.p - 1
    if not f.intercept or f.p < 2:
        return Test(None, max(df, 0), None, "Needs an intercept and at least one predictor.")
    if f.perfect:
        return Test(
            None, df, None, "The fit is exact to rounding: there is no scatter left to measure."
        )
    e = f.resid_scaled
    try:
        aux = fit(predictors, e * e, True)
    except RankError:
        return Test(None, df, None, "The auxiliary regression is not determined.")
    if aux.r2 is None:
        return Test(None, df, None, "The squared residuals are all equal: no spread to explain.")
    lm = f.n * max(aux.r2, 0.0)
    return Test(lm, df, float(stats.chi2.sf(lm, df)), None)


def jarque_bera(f: OlsFit) -> Test:
    """n/6 (S² + (K - 3)²/4) from the residuals' skewness S and kurtosis K (biased moments,
    centred on the residuals' mean); chi-square on 2 df, asymptotic."""
    if f.perfect:
        return Test(
            None, 2, None, "The fit is exact to rounding: there is no scatter left to measure."
        )
    d = _centred(f.resid_scaled)
    n = len(d)
    m2 = math.fsum((d * d).tolist()) / n
    raw = math.fsum((f.resid_scaled * f.resid_scaled).tolist()) / n
    if m2 <= ROUNDING**2 * raw:  # spread at rounding level: no spread at all
        return Test(
            None, 2, None, "The residuals do not vary: skewness and kurtosis are undefined."
        )
    m3 = math.fsum((d * d * d).tolist()) / n
    m4 = math.fsum((d * d * d * d).tolist()) / n
    skew = m3 / m2**1.5
    kurt = m4 / (m2 * m2)
    jb = n / 6.0 * (skew * skew + (kurt - 3.0) ** 2 / 4.0)
    return Test(jb, 2, float(stats.chi2.sf(jb, 2)), None)


def durbin_watson(e: FloatArray) -> float | None:
    """d = Σ(eₜ - eₜ₋₁)² / Σeₜ², in the order given; None if every residual is 0 or n < 2."""
    if len(e) < 2:
        return None
    den = math.fsum((e * e).tolist())
    if den == 0.0:
        return None
    diff = np.diff(e)
    return math.fsum((diff * diff).tolist()) / den


def blom_positions(m: int) -> FloatArray:
    """Normal quantiles at (i - 0.375)/(m + 0.25), i = 1..m (Blom 1958)."""
    i = np.arange(1, m + 1, dtype=np.float64)
    return np.asarray(stats.norm.ppf((i - 0.375) / (m + 0.25)), dtype=np.float64)


def every_kth_sorted(m: int, cap: int) -> IntArray:
    """Positions 0, k, 2k, ... of m sorted values with the last always kept (so both tails
    show): every value when m <= cap, otherwise k = ceil((m - 1)/(cap - 1)), at most cap points."""
    if m <= cap:
        return np.arange(m, dtype=np.int64)
    k = -(-(m - 1) // (cap - 1))
    picks = np.arange(0, m, k, dtype=np.int64)
    if picks[-1] != m - 1:
        picks = np.append(picks, m - 1)
    return picks
