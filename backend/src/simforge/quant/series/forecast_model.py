"""Forecasting against baselines, model ``quant.series.forecast`` (roadmap 5.6).

Loads one column in time order with 5.5's loader (gaps refused, never bridged), optionally takes
logs, forecasts h steps ahead with the four baselines and an AR(p), and scores every method by
rolling-origin evaluation against the naive (or seasonal naive) benchmark. Intervals are labelled
approximate (normal quantiles with an estimated sigma); accuracy is observed on this series only.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.numerics.sweep import WorkBudget, WorkBudgetExceededError
from simforge.quant.data.clean import show
from simforge.quant.data.explore import every_kth
from simforge.quant.data.explore_model import iso
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.series import autocorrelation as ac
from simforge.quant.series import evaluate as ev
from simforge.quant.series import forecast as fc
from simforge.quant.series.load import load_series
from simforge.quant.series.numerics import is_constant, rounding_floor
from simforge.quant.series.schemas import (
    ArCoefficient,
    ArDetails,
    ForecastEvaluation,
    ForecastMethod,
    ForecastPlot,
    ForecastRequest,
    ForecastResolved,
    ForecastSettings,
    Interval,
    MethodForecast,
    MethodScore,
    SeriesColumn,
)
from simforge.quant.stats import ols

FloatArray = npt.NDArray[np.float64]
PLOT_CAP = 5000
MIN_VALUES = 20
DEFAULT_HORIZON = 10
# Work units (Σ over fits of n_eff·(columns + 4), plan "Review changes"); set at build so the
# costliest accepted request stays under 4 s (measured: see SCIENTIFIC_VALIDATION).
WORK_LIMIT = 150_000_000
PSI_REL = 1e-12
PSI_FLOOR = 1e-300
ALL_METHODS: tuple[ForecastMethod, ...] = ("mean", "naive", "seasonal_naive", "drift", "ar")

MODEL_INFO = ModelInfo(
    id="quant.series.forecast",
    version="1.0.0",
    name="Forecasting against baselines",
    description="Forecasts one column h steps ahead with the mean, naive, seasonal naive and "
    "drift baselines and an AR(p), with 80 % and 95 % intervals, and scores each method by "
    "rolling-origin evaluation against the naive benchmark.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="order",
        statement="The rows are equally spaced in time, in date order (or the file's order "
        "without a date column). Missing values, rows without a date and repeated dates are "
        "refused, never bridged; uneven spacing between dates is not detected.",
    ),
    Assumption(
        id="intervals",
        statement="Intervals use normal quantiles with an estimated sigma: approximate. Each "
        "method's interval is right only if its own model is right (mean: independent values "
        "around a constant level; naive: a random walk; seasonal naive: a seasonal random walk; "
        "drift: a random walk with drift; AR: the fitted AR(p) with its estimates taken as "
        "known). With few values they are slightly too narrow.",
    ),
    Assumption(
        id="log",
        statement="With log, every method forecasts ln y; exp maps the point back to the median "
        "of y (not its mean) and the interval ends back exactly, since exp keeps order.",
    ),
    Assumption(
        id="evaluation",
        statement="At every origin each method is refitted on the values up to that origin "
        "only and forecasts the next h. MAE, RMSE and MASE are observed on this series and "
        "period: evidence about it, not a general ranking of methods.",
    ),
    Assumption(
        id="ar_se",
        statement="AR coefficient SEs are the classical least-squares SEs given the first p "
        "values (conditional) and are valid only for large samples (asymptotic): the t "
        "distribution is not exact for an autoregression.",
    ),
]

METHOD_NOTE = (
    "Every method works on the series scaled by an exact power of two. Baselines as in FPP3 "
    "§5.2 (drift with T - 1); AR(p) by conditional least squares through one QR, the order by "
    "AIC on a common sample; intervals point ± z·sigma_hat·√(Σψ²). Rolling origins refit on "
    "y_1..y_t only. Tested against hand-worked fractions, statsmodels' AutoReg and "
    "ar_select_order, AR(1) theory and simulated coverage."
)


@dataclass(frozen=True, slots=True)
class ForecastComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: ForecastSettings
    resolved: ForecastResolved
    plot: ForecastPlot
    forecasts: list[MethodForecast]
    ar: ArDetails | None
    evaluation: ForecastEvaluation | None
    notes: list[str]
    checks: list[ValidationCheck]
    elapsed_ms: float


@dataclass(frozen=True, slots=True)
class _Plan:
    t: int
    h: int
    methods: list[ForecastMethod]
    eval_methods: list[ForecastMethod]
    origins: list[int]
    initial: int | None


def _finite(x: float) -> float | None:
    return x if math.isfinite(x) else None


def _resolve(request: ForecastRequest, t: int) -> _Plan:
    """Every bound that depends on T (plan D1 and "Review changes"), checked before any fit."""
    if t < MIN_VALUES:
        raise DatasetError(f"The series has {t} value(s); forecasting needs at least {MIN_VALUES}.")
    m = request.period
    if m is not None and m > t // 2:
        raise DatasetError(
            f"A period of {m} needs at least two full cycles: at most {t // 2} for {t} values."
        )
    if request.methods is None:
        methods = [x for x in ALL_METHODS if x != "seasonal_naive" or m is not None]
    else:
        methods = [x for x in ALL_METHODS if x in request.methods]
        if "seasonal_naive" in methods and m is None:
            raise DatasetError("Seasonal naive needs a period: give one or leave it out.")
    h = request.horizon if request.horizon is not None else min(DEFAULT_HORIZON, -(-t // 2) - 1)
    if 2 * h >= t:
        raise DatasetError(
            f"A horizon of {h} is too long for {t} values: it must be below T/2 "
            f"(at most {(t - 1) // 2})."
        )
    p = request.ar_order
    if p is not None and "ar" in methods and t - p <= 2 * (p + 1):
        raise DatasetError(
            f"An AR({p}) needs more than {3 * p + 2} values ({t - p} rows left after the first "
            f"{p} lags must exceed 2(p + 1)); lower the order."
        )
    benchmark: ForecastMethod = "naive" if m is None else "seasonal_naive"
    eval_methods = methods if benchmark in methods else [*methods, benchmark]
    eval_methods = [x for x in ALL_METHODS if x in eval_methods]
    if request.origins == 0:
        return _Plan(t, h, methods, eval_methods, [], None)
    has_ar = "ar" in methods
    if request.initial is None:
        half = -(-t // 2)
        p0 = p if p is not None else fc.auto_order_limit(half)
        initial = max(half, (m or 0) + 1, 3 * p0 + 3 if has_ar else 0)
    else:
        initial = request.initial
        p_max = p if p is not None else fc.auto_order_limit(initial)
        need = max(10, (m or 0) + 1, 3 * p_max + 3 if has_ar else 0)
        if initial < need:
            raise DatasetError(
                f"The first training window ({initial} values) is too short: at least {need} "
                "(10, the period + 1, and 3p + 3 for the AR)."
            )
    if initial + h > t:
        raise DatasetError(
            f"The evaluation needs the first window ({initial}) plus the horizon ({h}) within "
            f"the {t} values: lower the initial window or the horizon, or set origins to 0."
        )
    origins = ev.origin_positions(t, h, initial, request.origins)
    return _Plan(t, h, methods, eval_methods, origins, initial)


def work_units(plan: _Plan, ar_order: int | None) -> int:
    """An upper bound that depends only on T and the settings, never on the values."""
    total = sum(ev.fit_units(x, plan.t, ar_order) for x in plan.methods)
    if "ar" in plan.methods:  # the full-series OLS for the SEs
        p = ar_order if ar_order is not None else fc.auto_order_limit(plan.t)
        total += plan.t * (p + 1 + ev.COST_PER_ROW)
    for t in plan.origins:
        total += sum(ev.fit_units(x, t, ar_order) for x in plan.eval_methods)
    return total


def _intervals(f: fc.Forecast, log: bool) -> tuple[list[float | None], list[Interval]]:
    def out(v: FloatArray) -> list[float | None]:
        with np.errstate(over="ignore", invalid="ignore"):
            w = np.exp(v) if log else v
        return [_finite(float(x)) for x in w]

    point = out(f.point)
    ivs: list[Interval] = []
    for level in fc.LEVELS:
        with np.errstate(over="ignore", invalid="ignore"):
            half = fc.Z[level] * f.sd
            lo, hi = f.point - half, f.point + half
        ivs.append(Interval(level=level, lower=out(lo), upper=out(hi)))
    return point, ivs


def _ar_details(
    y: FloatArray,
    fit: fc.ArFit,
    chosen_by: str,
    aics: list[float | None] | None,
    period: int | None,
) -> tuple[ArDetails, list[str]]:
    order = fit.order
    notes: list[str] = []
    lags = np.column_stack([y[order - i : len(y) - i] for i in range(1, order + 1)])
    target = y[order:]
    names = ["intercept", *[f"lag {i}" for i in range(1, order + 1)]]
    try:
        full = ols.fit(lags, target, intercept=True)
        estimates: list[float | None] = list(full.beta)
        ses: list[float | None] = list(full.se)
        resid = full.resid_scaled / full.y_scale
        perfect = full.perfect
    except ValueError:  # rank: fit_ar already passed 5.4's rule, so this is only a safeguard
        estimates = [fit.intercept, *[float(v) for v in fit.phi]]
        ses = [None] * (order + 1)
        resid = np.zeros(len(target))
        perfect = True
    n_eff = fit.n_eff
    lb_h = ac.ljung_box_lags(n_eff, period)
    lb_df = lb_h - order
    stat = p_val = None
    if perfect or fit.sigma == 0.0:
        notes.append(
            "The AR fits the series exactly (sigma_hat = 0): its intervals have width 0 and the "
            "Ljung-Box test on its residuals is not defined."
        )
    elif lb_df > 0 and lb_h < n_eff:
        r = ac.acf(resid, lb_h)
        stat, _, p_val = ac.ljung_box(r, n_eff, lb_h, fitted=order)
    root = fc.largest_root(fit.phi)
    stationary = fc.stationary(fit.phi)
    if not stationary:
        notes.append(
            f"The fitted AR has a root of size {root:.6g} ≥ 1 - 1e-8: not stationary, so its "
            "intervals grow without bound (linearly for a unit root, faster if explosive)."
        )
    details = ArDetails(
        order=order,
        chosen_by="aic" if chosen_by == "aic" else "given",
        aics=aics,
        n_eff=n_eff,
        coefficients=[
            ArCoefficient(
                name=nm,
                estimate=None if b is None else _finite(b),
                se=None if s is None else _finite(s),
            )
            for nm, b, s in zip(names, estimates, ses, strict=True)
        ],
        sigma=_finite(fit.sigma),
        largest_root=_finite(root),
        stationary=stationary,
        ljung_box_h=lb_h,
        ljung_box_df=lb_df if lb_df > 0 else None,
        ljung_box_statistic=stat,
        ljung_box_p=p_val,
    )
    return details, notes


def _psi_gap(fit: fc.ArFit, h: int) -> float:
    """Largest relative gap between the ψ-weights and the impulse response of the forecast
    recursion (c = 0, zero history, a unit shock at step 0)."""
    psi = fc.psi_weights(fit.phi, h)
    p = len(fit.phi)
    history = np.zeros(p)
    history[-1] = 1.0
    response = np.concatenate([[1.0], fc.ar_points(history, 0.0, fit.phi, h - 1)])[:h]
    both = np.isfinite(psi) & np.isfinite(response)
    one = np.isfinite(psi) ^ np.isfinite(response)
    if bool(np.any(one)):
        return 1.0  # one recursion overflowed where the other did not: a mismatch
    if not bool(np.any(both)):
        return 0.0
    gap = np.abs(psi[both] - response[both]) / np.maximum(np.abs(psi[both]), PSI_FLOOR)
    return float(np.max(gap))


def _checks(
    forecasts: dict[str, fc.Forecast],
    ar_fit: fc.ArFit | None,
    h: int,
    evaluation: ev.Evaluation | None,
) -> list[ValidationCheck]:
    nested = 0
    for f in forecasts.values():
        with np.errstate(over="ignore", invalid="ignore"):
            w80, w95 = fc.Z[0.8] * f.sd, fc.Z[0.95] * f.sd
        nested += int(np.count_nonzero(~(w80 <= w95)))
    checks = [
        ValidationCheck(
            id="intervals_nested",
            label="Every 80 % interval lies inside its 95 % interval",
            value=float(nested),
            threshold=0.0,
            passed=nested == 0,
            kind="exact_identity",
            note="Both share the point and the error SD; z(80 %) < z(95 %). Counted: steps where "
            "the 80 % half-width is not at most the 95 % one.",
        )
    ]
    shrink = 0
    for name in ("naive", "drift", "ar"):
        if name in forecasts:
            sd = forecasts[name].sd
            shrink += int(np.count_nonzero(sd[1:] < sd[:-1]))
    checks.append(
        ValidationCheck(
            id="variance_monotone",
            label="Naive, drift and AR intervals never narrow with the horizon",
            value=float(shrink),
            threshold=0.0,
            passed=shrink == 0,
            kind="exact_identity",
            note="Their error variances are sums of non-negative terms that gain a term per "
            "step. Counted: steps where the SD falls.",
        )
    )
    if ar_fit is not None:
        gap = _psi_gap(ar_fit, h)
        checks.append(
            ValidationCheck(
                id="ar_psi_matches",
                label="The interval's ψ-weights equal the forecast recursion's impulse response",
                value=gap,
                threshold=PSI_REL,
                passed=gap <= PSI_REL,
                kind="numerical_diagnostic",
                note="ψ_j computed by its own recursion against the point-forecast recursion "
                "run with c = 0, zero history and a unit shock; relative, floor 1e-300. For an "
                "explosive AR, steps where both overflow are not compared; a step where only "
                "one overflows counts as a gap of 1.",
            )
        )
    if evaluation is not None:
        wrong = sum(
            int(a != b) for a, b in zip(evaluation.origins, evaluation.trained_on, strict=True)
        )
        checks.append(
            ValidationCheck(
                id="evaluation_no_future",
                label="Each origin's fits saw only the values up to that origin",
                value=float(wrong),
                threshold=0.0,
                passed=wrong == 0,
                kind="exact_identity",
                note="The training length recorded at every origin equals the origin t.",
            )
        )
    return checks


def _plot(
    series_rows: npt.NDArray[np.int64],
    dates: npt.NDArray[np.int64] | None,
    levels: FloatArray,
    h: int,
) -> ForecastPlot:
    shown, k = every_kth(np.ones(len(levels), dtype=bool), PLOT_CAP)
    tail = np.arange(max(0, len(levels) - 2 * h), len(levels))
    pick = sorted(set(shown.tolist()) | set(tail.tolist()))
    return ForecastPlot(
        k=k,
        cap=PLOT_CAP,
        positions=pick,
        source_rows=[int(series_rows[i]) for i in pick],
        dates=None if dates is None else [iso(int(dates[i])) for i in pick],
        values=[float(levels[i]) for i in pick],
    )


def _scores(evaluation: ev.Evaluation, initial: int) -> ForecastEvaluation:
    bench = evaluation.scores[evaluation.benchmark]
    out: list[MethodScore] = []
    for name in ALL_METHODS:
        if name not in evaluation.scores:
            continue
        s = evaluation.scores[name]
        comparable = (
            s.mase is not None
            and bench.mase is not None
            and s.failed == 0
            and bench.failed == 0
            and name != evaluation.benchmark
        )
        out.append(
            MethodScore(
                method=name,
                mae=s.mae,
                rmse=s.rmse,
                mase=s.mase,
                step_mae=s.step_mae,
                forecasts=s.forecasts,
                failed=s.failed,
                mase_dropped=s.mase_dropped,
                worse_than_benchmark=(s.mase > bench.mase)  # type: ignore[operator]
                if comparable
                else None,
            )
        )
    return ForecastEvaluation(
        origins=evaluation.origins,
        initial=initial,
        scores=out,
        benchmark="naive" if evaluation.benchmark == "naive" else "seasonal_naive",
    )


def run(request: ForecastRequest) -> ForecastComputation:
    start = time.perf_counter()
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    series = load_series(table, request.column, request.time_column)
    levels = series.values
    name = show(request.column)
    if request.log:
        bad = np.flatnonzero(~(levels > 0.0))
        if len(bad):
            raise DatasetError(
                f"Log needs every value above 0, but {len(bad)} value(s) of {name!r} are 0 or "
                f"below (first: data row {int(series.source_rows[bad[0]])})."
            )
        y = np.log(levels)
    else:
        y = levels
    plan = _resolve(request, len(y))
    if is_constant(y, rounding_floor(levels, "log" if request.log else "none")):
        raise DatasetError(
            "The series does not vary (its spread is at the level of rounding), so there is "
            "nothing to forecast."
        )
    try:
        WorkBudget(WORK_LIMIT).charge(work_units(plan, request.ar_order))
    except WorkBudgetExceededError as err:
        raise DatasetError(
            f"This forecast needs about {err.total:,} work units, above the limit of "
            f"{err.limit:,}: use fewer origins, a smaller initial window, or a given AR order."
        ) from err

    notes: list[str] = []
    forecasts: dict[str, fc.Forecast] = {}
    ar: ArDetails | None = None
    ar_fit: fc.ArFit | None = None
    for method in plan.methods:
        if method != "ar":
            f, _ = ev.forecast_with(method, y, plan.h, request.period, None)
            assert f is not None
            forecasts[method] = f
            continue
        if request.ar_order is not None:
            order: int | None = request.ar_order
            aics = None
            ar_fit = fc.fit_ar(y, request.ar_order)
            if ar_fit is None:
                raise DatasetError(
                    f"AR({request.ar_order}) cannot be fitted: its lags are collinear on this "
                    "series (a straight line or a short repeating cycle). Lower the order or let "
                    "AIC choose."
                )
        else:
            order, aics = fc.select_order(y, fc.auto_order_limit(len(y)))
        if order is not None and ar_fit is None:
            ar_fit = fc.fit_ar(y, order)
        if order is None or ar_fit is None:
            notes.append("No AR order could be fitted (every order was collinear): AR left out.")
            continue
        ar, ar_notes = _ar_details(
            y, ar_fit, "given" if request.ar_order is not None else "aic", aics, request.period
        )
        notes.extend(ar_notes)
        forecasts["ar"] = fc.ar_forecast(y, ar_fit, plan.h)

    out: list[MethodForecast] = []
    overflowed = False
    for method in plan.methods:
        if method not in forecasts:
            continue
        f = forecasts[method]
        point, ivs = _intervals(f, request.log)
        overflowed |= any(v is None for v in point) or any(
            v is None for iv in ivs for v in [*iv.lower, *iv.upper]
        )
        out.append(
            MethodForecast(
                method=method,
                point=point,
                point_label="median" if request.log else "mean",
                intervals=ivs,
                sigma=_finite(f.sigma),
            )
        )
    if overflowed:
        notes.append(
            "Some forecasts or interval ends are too large to represent (overflow) and are "
            "shown as empty."
        )

    evaluation: ev.Evaluation | None = None
    scored: ForecastEvaluation | None = None
    if plan.origins:
        assert plan.initial is not None
        evaluation = ev.evaluate(
            y,
            levels,
            request.log,
            plan.eval_methods,
            plan.h,
            request.period,
            request.ar_order,
            plan.initial,
            request.origins,
        )
        scored = _scores(evaluation, plan.initial)
        if len(plan.origins) < request.origins:
            notes.append(
                f"{len(plan.origins)} distinct origins fit between the initial window and T - h "
                f"(asked for {request.origins})."
            )
        failed = evaluation.scores["ar"].failed if "ar" in evaluation.scores else 0
        if failed:
            notes.append(
                f"The AR could not be fitted (collinear lags) or overflowed at {failed} origin(s); "
                "they are left out of its scores."
            )
        if any(s.mase_overflow for s in evaluation.scores.values()):
            notes.append(
                "MASE is too large to represent for some method (its errors dwarf the in-sample "
                "naive error of a training window) and is shown as empty."
            )
        dropped = max(s.mase_dropped for s in evaluation.scores.values())
        if dropped:
            notes.append(
                f"{dropped} origin(s) have a training window that is flat to rounding, so MASE "
                "(which divides by its in-sample naive error) leaves them out."
            )
    if request.time_column is None:
        notes.append("No date column: the file's row order is taken as the time order.")
    if request.log:
        notes.append("sigma_hat is on the log scale; points are medians on the original scale.")

    return ForecastComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=len(table.rows),
        column=SeriesColumn(index=series.position, name=request.column),
        time_column=None
        if series.time_position is None or request.time_column is None
        else SeriesColumn(index=series.time_position, name=request.time_column),
        settings=ForecastSettings(
            log=request.log,
            horizon=request.horizon,
            period=request.period,
            methods=request.methods,
            ar_order=request.ar_order,
            origins=request.origins,
            initial=request.initial,
        ),
        resolved=ForecastResolved(
            t=plan.t,
            horizon=plan.h,
            methods=[x for x in plan.methods if x in forecasts],
            initial=plan.initial,
            origins_used=len(plan.origins),
            benchmark="naive" if request.period is None else "seasonal_naive",
        ),
        plot=_plot(series.source_rows, series.dates, levels, plan.h),
        forecasts=out,
        ar=ar,
        evaluation=scored,
        notes=notes,
        checks=_checks(forecasts, ar_fit, plan.h, evaluation),
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
