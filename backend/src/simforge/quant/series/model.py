"""Time-series analysis of one column, model ``quant.series.analyse`` (roadmap 5.5).

Loads the 5.1 cleaned table, reads one numeric column in time order (``load.py``: gaps are
refused, never bridged), applies one transform, then the rolling SD, the ACF and PACF with their
bands, Ljung-Box, ADF and KPSS side by side, and (with a period) an STL decomposition. Every
inferential number carries its label: the bands approximate, the tests asymptotic.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from importlib.metadata import version

import numpy as np
import numpy.typing as npt

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.data.clean import show
from simforge.quant.data.explore import every_kth
from simforge.quant.data.explore_model import iso
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.series import autocorrelation as ac
from simforge.quant.series import stationarity as st
from simforge.quant.series.decompose import Decomposition, stl
from simforge.quant.series.load import load_series
from simforge.quant.series.numerics import EPS, centred, is_constant, pow2_scale, rounding_floor
from simforge.quant.series.schemas import (
    AdfOut,
    Autocorrelation,
    KpssOut,
    LjungBox,
    SeriesColumn,
    SeriesPlot,
    SeriesRequest,
    SeriesSettings,
    SeriesSummary,
    Stationarity,
    TransformKind,
)
from simforge.quant.series.transforms import NEEDS_POSITIVE, rolling_sd, transform, window_sd_fsum
from simforge.quant.stats.correlation import P_FLOOR

FloatArray = npt.NDArray[np.float64]
PLOT_CAP = 5000
MIN_VALUES = 20
DEFAULT_WINDOW = 20
RETURNS: frozenset[str] = frozenset({"simple_return", "log_return"})
ACF_SLACK = 4.0 * EPS
STL_LIMIT = 64.0 * EPS
ROLLING_LIMIT = 1e-12

MODEL_INFO = ModelInfo(
    id="quant.series.analyse",
    version="1.0.0",
    name="Time-series analysis",
    description="One column in time order: a transform, the rolling standard deviation, "
    "autocorrelation (ACF, PACF, Ljung-Box), ADF and KPSS stationarity tests side by side and "
    "an STL decomposition, each labelled by its assumptions.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="order",
        statement="The rows are equally spaced in time, in date order (or the file's order "
        "without a date column). Missing values, rows without a date and repeated dates are "
        "refused, never bridged; uneven spacing between dates is not detected.",
    ),
    Assumption(
        id="bands",
        statement="The ±1.96/√n band is approximate and assumes white noise (independent "
        "values); Bartlett's band at lag k assumes the autocorrelations from lag k on are "
        "zero. About 1 lag in 20 crosses a 95 % band by chance alone.",
    ),
    Assumption(
        id="tests",
        statement="Ljung-Box, ADF and KPSS p-values are asymptotic (large n). ADF's null is a "
        "unit root, KPSS's is stationarity; both use the same deterministic part. Neither "
        "proves its null: failing to reject is not evidence for it.",
    ),
    Assumption(
        id="stl",
        statement="STL splits the series additively into trend + seasonal + remainder with a "
        "fixed period. It describes the data; it is not a model of how they were made.",
    ),
    Assumption(
        id="annualise",
        statement="Annualising multiplies the SD by √a: exact for log returns that are "
        "uncorrelated with constant variance, an approximation for simple returns.",
    ),
]

METHOD_NOTE = (
    "Values scaled by exact powers of two; returns computed from differences; rolling SD by "
    "corrected two-pass centring of each trailing window; ACF in its biased form by BLAS dots; "
    "PACF by Durbin-Levinson; ADF (AIC lag search), KPSS (automatic bandwidth) and STL by "
    "statsmodels. Tested against NIST's lag-1 autocorrelation, worked examples, AR(1) theory, "
    "statsmodels and simulated size and power."
)

TRANSFORM_WORDS: dict[str, str] = {
    "log": "the natural log",
    "difference": "the change from the previous value",
    "simple_return": "the simple return",
    "log_return": "the log return",
}


@dataclass(frozen=True, slots=True)
class SeriesComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    transform: TransformKind
    settings: SeriesSettings
    summary: SeriesSummary
    plot: SeriesPlot
    autocorrelation: Autocorrelation
    ljung_box: LjungBox
    stationarity: Stationarity
    decomposed: bool
    statsmodels_version: str
    pandas_version: str
    notes: list[str]
    checks: list[ValidationCheck]
    elapsed_ms: float


def _first(mask: npt.NDArray[np.bool_], rows: npt.NDArray[np.int64]) -> tuple[int, int]:
    bad = np.flatnonzero(mask)
    return (len(bad), int(rows[bad[0]])) if len(bad) else (0, 0)


def _check_request(request: SeriesRequest) -> None:
    if request.annualise is not None and request.transform not in RETURNS:
        raise DatasetError(
            "Annualising is only for returns: choose the simple or log return transform, or "
            "leave annualise empty."
        )


def _check_n(request: SeriesRequest, n: int) -> None:
    """The bounds that depend on n, with n counted after the transform (plan D1)."""
    if n < MIN_VALUES:
        raise DatasetError(
            f"The series has {n} value(s) after the transform; the analysis needs at least "
            f"{MIN_VALUES}."
        )
    if request.lags is not None and request.lags > n // 2 - 1:
        raise DatasetError(
            f"{request.lags} lags is too many for {n} values: at most {n // 2 - 1} "
            "(half the series, less one)."
        )
    if request.period is not None and request.period > n // 2:
        raise DatasetError(
            f"A period of {request.period} needs at least two full cycles: at most {n // 2} "
            f"for {n} values."
        )
    if request.window is not None and request.window > n:
        raise DatasetError(f"The window ({request.window}) is longer than the series ({n}).")


def _scaled_mean_sd(y: FloatArray) -> tuple[float, float]:
    scale = pow2_scale(y)
    ys = y * scale
    mean = math.fsum(ys.tolist()) / len(y) / scale
    d = centred(ys)
    sd = math.sqrt(math.fsum((d * d).tolist()) / (len(y) - 1)) / scale
    return mean, sd


def _p(p: float) -> tuple[float | None, float | None]:
    return (None, P_FLOOR) if p < P_FLOOR else (p, None)


def _stationarity(y: FloatArray, request: SeriesRequest) -> tuple[Stationarity, list[str]]:
    n = len(y)
    det = request.deterministic
    if n < st.MIN_TEST_VALUES:
        return (
            Stationarity(
                deterministic=det,
                run=False,
                adf=None,
                kpss=None,
                reading=None,
                note=f"ADF and KPSS need at least {st.MIN_TEST_VALUES} values: below that ADF "
                "rejects a true unit root far more often than 5 % (24 % at n = 20, measured), "
                "so the joint reading would mislead.",
            ),
            [],
        )
    a = st.adf(y, det)
    k = st.kpss_test(y, det)
    notes: list[str] = []
    size_note = None
    if n < 100:
        size_note = (
            "With fewer than 100 values ADF rejects a true unit root more often than its "
            "nominal 5 % (measured at n = 50: about 8 % with a constant, 13 % with a "
            "trend), so read a rejection with care."
        )
    if k.p_bound is not None:
        notes.append("KPSS's p-value table spans 0.01 to 0.10; outside it only a bound is shown.")
    return (
        Stationarity(
            deterministic=det,
            run=True,
            adf=AdfOut(
                statistic=a.statistic,
                p_value=a.p_value,
                p_below=a.p_below,
                p_above=a.p_above,
                lags=a.lags,
                maxlag=a.maxlag,
                critical=a.critical,
                note=a.note,
            ),
            kpss=KpssOut(
                statistic=k.statistic,
                p_value=k.p_value,
                p_bound=k.p_bound,
                bandwidth=k.bandwidth,
                critical=k.critical,
                note=k.note,
            ),
            reading=st.joint_reading(a, k),
            note=size_note,
        ),
        notes,
    )


def _checks(
    r: FloatArray,
    phi: FloatArray,
    y: FloatArray,
    rolling: FloatArray,
    window: int,
    dec: Decomposition | None,
) -> list[ValidationCheck]:
    acf_max = float(np.max(np.abs(r[1:])))
    finite_phi = phi[np.isfinite(phi)]
    pacf_max = float(np.max(np.abs(finite_phi))) if len(finite_phi) else 0.0
    last = y[-window:]
    ref = window_sd_fsum(last)
    denom = ref if ref > 0.0 else max(float(np.max(np.abs(last))), 1.0)
    rolling_bad = abs(float(rolling[-1]) - ref) / denom
    checks = [
        ValidationCheck(
            id="acf_bounded",
            label="Every autocorrelation lies in [-1, 1]",
            value=acf_max,
            threshold=1.0 + ACF_SLACK,
            passed=acf_max <= 1.0 + ACF_SLACK,
            kind="numerical_diagnostic",
            note="|r_k| ≤ 1 by the Cauchy-Schwarz inequality; shown is the largest |r_k|, "
            "allowed 4ε over 1 for rounding.",
        ),
        ValidationCheck(
            id="pacf_bounded",
            label="Every partial autocorrelation lies in [-1, 1]",
            value=pacf_max,
            threshold=1.0 + ACF_SLACK,
            passed=pacf_max <= 1.0 + ACF_SLACK,
            kind="numerical_diagnostic",
            note="A Durbin-Levinson step from a positive-definite ACF gives |φ_kk| < 1; shown is "
            "the largest defined |φ_kk|, allowed 4ε over 1 for rounding.",
        ),
        ValidationCheck(
            id="rolling_sd_matches",
            label="The last rolling SD matches an exactly summed recomputation",
            value=rolling_bad,
            threshold=ROLLING_LIMIT,
            passed=rolling_bad <= ROLLING_LIMIT,
            kind="numerical_diagnostic",
            note="The last window recomputed with math.fsum in two passes; shown is the "
            "relative difference (before any annualising).",
        ),
    ]
    if dec is not None:
        value = dec.gap
        checks.append(
            ValidationCheck(
                id="stl_adds_up",
                label="Trend + seasonal + remainder gives back the series",
                value=value,
                threshold=STL_LIMIT,
                passed=value <= STL_LIMIT,
                kind="numerical_diagnostic",
                note="The remainder is defined as what is left, so the parts add up to "
                "rounding; shown is max |T + S + R - x| / max |x|, on the values scaled by a "
                "power of two (so subnormal data lose no digits before the check).",
            )
        )
    return checks


def run(request: SeriesRequest) -> SeriesComputation:
    start = time.perf_counter()
    _check_request(request)
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    series = load_series(table, request.column, request.time_column)
    levels = series.values
    kind = request.transform
    name = show(request.column)
    if kind in NEEDS_POSITIVE:
        count, row = _first(~(levels > 0.0), series.source_rows)
        if count:
            raise DatasetError(
                f"{TRANSFORM_WORDS[kind].capitalize()} needs every value above 0, but {count} "
                f"value(s) of {name!r} are 0 or below (first: data row {row})."
            )
    y = transform(levels, kind)
    offset = len(levels) - len(y)  # 1 for a difference or a return: y starts at the 2nd point
    rows = series.source_rows[offset:]
    count, row = _first(~np.isfinite(y), rows)
    if count:
        raise DatasetError(
            f"{count} value(s) of {TRANSFORM_WORDS.get(kind, 'the series')} are too large to "
            f"represent (first: data row {row})."
        )
    n = len(y)
    _check_n(request, n)
    if is_constant(y, rounding_floor(levels, kind)):
        raise DatasetError(
            "The series does not vary (its spread is at the level of rounding), so there is "
            "nothing to analyse."
        )
    mean, sd = _scaled_mean_sd(y)
    window = request.window if request.window is not None else min(DEFAULT_WINDOW, n)
    raw_sd = rolling_sd(y, window)
    rolling = raw_sd * math.sqrt(request.annualise) if request.annualise else raw_sd
    shown_sd = rolling[window - 1 :]
    if not (math.isfinite(mean) and math.isfinite(sd) and bool(np.all(np.isfinite(shown_sd)))):
        raise DatasetError(
            "The spread of the series is too large to represent as a number (overflow); "
            "rescale the column first."
        )

    lags = request.lags if request.lags is not None else ac.default_lags(n)
    h = ac.ljung_box_lags(n, request.period)
    r = ac.acf(y, max(lags, h))
    phi = ac.pacf(r, lags)
    q, df, lb_p = ac.ljung_box(r, n, h)
    p_value, p_below = _p(lb_p)
    stationarity, notes = _stationarity(y, request)

    dec = stl(y, request.period, request.stl_robust) if request.period is not None else None
    if dec is not None and not all(
        bool(np.all(np.isfinite(part))) for part in (dec.trend, dec.seasonal, dec.remainder)
    ):
        raise DatasetError(
            "The decomposition of the series is too large to represent as numbers (overflow); "
            "rescale the column first."
        )

    shown, k = every_kth(np.ones(n, dtype=bool), PLOT_CAP)
    pick = shown.tolist()
    dates = None if series.dates is None else series.dates[offset:]
    plot = SeriesPlot(
        k=k,
        cap=PLOT_CAP,
        positions=pick,
        source_rows=[int(rows[i]) for i in pick],
        dates=None if dates is None else [iso(int(dates[i])) for i in pick],
        values=[float(levels[offset + i]) for i in pick],
        transformed=None if kind == "none" else [float(y[i]) for i in pick],
        rolling_sd=[None if i < window - 1 else float(rolling[i]) for i in pick],
        trend=None if dec is None else [float(dec.trend[i]) for i in pick],
        seasonal=None if dec is None else [float(dec.seasonal[i]) for i in pick],
        remainder=None if dec is None else [float(dec.remainder[i]) for i in pick],
    )

    if offset:
        notes.insert(
            0,
            f"The analysed series is {TRANSFORM_WORDS[kind]}, so it has one value fewer than the "
            "column and starts at its second time point.",
        )
    if request.time_column is None:
        notes.append("No date column: the file's row order is taken as the time order.")
    if request.annualise:
        notes.append(
            f"The rolling SD is annualised (multiplied by √{request.annualise}); see the "
            "assumption on annualising."
        )
    if dec is not None and request.stl_robust:
        notes.append("STL used robust weights, so outliers move the trend and season less.")
    if bool(np.any(~np.isfinite(phi))):
        notes.append(
            "The PACF stops where the autocorrelations stop being positive definite to "
            "rounding; later lags are not shown."
        )

    statsmodels_version = version("statsmodels")
    pandas_version = version("pandas")
    return SeriesComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=len(table.rows),
        column=SeriesColumn(index=series.position, name=request.column),
        time_column=None
        if series.time_position is None or request.time_column is None
        else SeriesColumn(index=series.time_position, name=request.time_column),
        transform=kind,
        settings=SeriesSettings(
            window=request.window,
            annualise=request.annualise,
            lags=request.lags,
            period=request.period,
            stl_robust=request.stl_robust,
            deterministic=request.deterministic,
        ),
        summary=SeriesSummary(
            n_levels=len(levels),
            n=n,
            mean=mean,
            sd=sd,
            window=window,
            annualise=request.annualise,
            lags=lags,
            period=request.period,
            stl_robust=request.stl_robust,
            trend_window=None if dec is None else dec.trend_window,
            low_pass_window=None if dec is None else dec.low_pass_window,
        ),
        plot=plot,
        autocorrelation=Autocorrelation(
            acf=[float(v) for v in r[1 : lags + 1]],
            pacf=[None if not math.isfinite(v) else float(v) for v in phi.tolist()],
            white_noise_band=ac.white_noise_band(n),
            bartlett_band=[float(v) for v in ac.bartlett_band(r[: lags + 1], n)],
        ),
        ljung_box=LjungBox(h=h, statistic=q, df=df, p_value=p_value, p_below=p_below),
        stationarity=stationarity,
        decomposed=dec is not None,
        statsmodels_version=statsmodels_version,
        pandas_version=pandas_version,
        notes=notes,
        checks=_checks(r, phi, y, raw_sd, window, dec),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
