"""ADF and KPSS side by side (roadmap 5.5), by statsmodels (phase plan Q4).

Their nulls are opposite: ADF's is "has a unit root", KPSS's "is stationary". One deterministic
setting serves both so the nulls stay opposite. statsmodels warns through the global warnings
filter, and requests run in a thread pool, so every call holds one lock while it records
warnings: an InterpolationWarning is expected (KPSS's table ends), a SingularMatrixWarning or a
non-finite result makes the test "not available" (with the numerical warnings that come with a
singular regression), anything else is raised again.

Accepted limitation: the lock serialises only these calls. On Python 3.12 the warnings filter is
global, so a warning raised by another request's thread during a call (at most about 0.8 s) is
recorded here and re-emitted from here. No other SimForge code records warnings, so nothing is
lost; Python 3.14's context-aware warnings would remove the overlap."""

from __future__ import annotations

import math
import threading
import warnings
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np
import numpy.typing as npt

from simforge.quant.series.numerics import pow2_scale

FloatArray = npt.NDArray[np.float64]
Deterministic = Literal["c", "ct"]
Reading = Literal["stationary", "unit_root", "conflicting", "inconclusive"]
MIN_TEST_VALUES = 50
MAX_ADF_LAGS = 24
LEVEL = 0.05
_LOCK = threading.Lock()


@dataclass(frozen=True)
class Adf:
    statistic: float | None
    p_value: float | None
    lags: int | None
    maxlag: int
    critical: dict[str, float]
    note: str | None
    p_below: float | None = None  # set when MacKinnon's approximation is clamped at 0
    p_above: float | None = None  # set when it is clamped at 1


@dataclass(frozen=True)
class Kpss:
    statistic: float | None
    p_value: float | None
    p_bound: Literal["below", "above"] | None  # p < 0.01 or p > 0.10 (outside the table)
    bandwidth: int | None
    critical: dict[str, float]
    note: str | None


UNAVAILABLE = "Not available for this series: the regression behind the test is degenerate."
# MacKinnon's p-value surface returns exactly 0 below its smallest tabulated statistic (about -19
# with a constant), where the asymptotic p is far below 0.001: shown as that bound, not as 0.
# Above its largest tabulated statistic it returns exactly 1, where the p is above 0.99.
ADF_P_BOUND = 0.001
ADF_P_UPPER = 0.99


def adf_maxlag(n: int, deterministic: Deterministic) -> int:
    """min(ceil(12 (n/100)^(1/4)) (Schwert), 24, floor(n/2) - 1 - n_trend) (statsmodels' cap)."""
    ntrend = len(deterministic)
    schwert = math.ceil(12.0 * (n / 100.0) ** 0.25)
    return max(0, min(int(schwert), MAX_ADF_LAGS, n // 2 - ntrend - 1))


def _record(call: Callable[[], Any]) -> tuple[Any, bool]:
    from statsmodels.tools.sm_exceptions import InterpolationWarning, SingularMatrixWarning

    with _LOCK, warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        try:
            out = call()
        except (ValueError, np.linalg.LinAlgError, OverflowError, ZeroDivisionError):
            return None, True
    singular = any(issubclass(w.category, SingularMatrixWarning) for w in caught)
    for w in caught:
        if issubclass(w.category, InterpolationWarning | SingularMatrixWarning):
            continue
        if singular and issubclass(w.category, RuntimeWarning):
            continue  # the numerical side effects of the singular regression already reported
        warnings.warn_explicit(w.message, w.category, w.filename, w.lineno)
    return out, singular


def adf(x: FloatArray, deterministic: Deterministic) -> Adf:
    # Slow to load, so not at the top; here, so that nothing it warns about is recorded below.
    from statsmodels.tsa.stattools import adfuller

    maxlag = adf_maxlag(len(x), deterministic)
    xs = x * pow2_scale(x)  # every ADF quantity is scale-free
    res, bad = _record(
        lambda: adfuller(
            xs, maxlag=maxlag, regression=deterministic, autolag="AIC", result_object=True
        )
    )
    if res is None or bad or not (math.isfinite(res.statistic) and math.isfinite(res.pvalue)):
        return Adf(None, None, None, maxlag, {}, UNAVAILABLE)
    crit = {k: float(v) for k, v in res.critical_values.items()}
    p = float(res.pvalue)
    if p == 0.0:
        return Adf(float(res.statistic), None, int(res.lags), maxlag, crit, None, ADF_P_BOUND)
    if p == 1.0:
        return Adf(float(res.statistic), None, int(res.lags), maxlag, crit, None, None, ADF_P_UPPER)
    return Adf(float(res.statistic), p, int(res.lags), maxlag, crit, None)


def kpss_test(x: FloatArray, deterministic: Deterministic) -> Kpss:
    from statsmodels.tsa.stattools import kpss

    xs = x * pow2_scale(x)
    res, bad = _record(lambda: kpss(xs, regression=deterministic, nlags="auto", result_object=True))
    if res is None or bad or not math.isfinite(res.statistic):
        return Kpss(None, None, None, None, {}, UNAVAILABLE)
    crit = {k: float(v) for k, v in res.critical_values.items()}
    stat = float(res.statistic)
    # The table spans p = 0.10 ("10%") to 0.01 ("1%"); outside it p is a bound, decided from
    # the statistic, not from the warning.
    if stat < crit["10%"]:
        return Kpss(stat, None, "above", int(res.lags), crit, None)
    if stat > crit["1%"]:
        return Kpss(stat, None, "below", int(res.lags), crit, None)
    return Kpss(stat, float(res.pvalue), None, int(res.lags), crit, None)


def kpss_rejects(k: Kpss) -> bool | None:
    if k.statistic is None:
        return None
    if k.p_bound is not None:
        return k.p_bound == "below"
    assert k.p_value is not None
    return k.p_value < LEVEL


def joint_reading(a: Adf, k: Kpss) -> Reading | None:
    """The four cells at 5 %, by the p-values (ADF p < 0.05; KPSS p or its bound < 0.05)."""
    kr = kpss_rejects(k)
    if kr is None or a.statistic is None:
        return None
    # A bound decides it: p_below 0.001 rejects, p_above 0.99 does not.
    ar = a.p_value < LEVEL if a.p_value is not None else a.p_below is not None
    if ar and not kr:
        return "stationary"
    if kr and not ar:
        return "unit_root"
    return "conflicting" if ar else "inconclusive"
