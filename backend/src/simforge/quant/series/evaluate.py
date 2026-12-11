"""Rolling-origin evaluation (roadmap 5.6; FPP3 §5.10, "time series cross-validation").

At each origin t every method is refitted on y_1..y_t only and forecasts t+1..t+h. The training
data are sliced here and nowhere else (``train = y[:t].copy()``): this is the single place the
no-look-ahead guarantee lives, and the test that perturbs the data after an origin checks it.
Errors are measured on the original scale; MASE divides by the in-sample one-step MAE of the
naive (or, with a period, seasonal naive) method on that origin's training data (Hyndman and
Koehler 2006)."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.quant.series import forecast as fc
from simforge.quant.series.numerics import EPS, pow2_scale, rounding_floor

FloatArray = npt.NDArray[np.float64]
COST_PER_ROW = 4  # the fixed O(n) work of any fit (copies, sums), in work units per row


def origin_positions(t_total: int, h: int, initial: int, k: int) -> list[int]:
    """t_i = T0 + floor(i(T - h - T0)/(K - 1)) for i = 0..K-1 (integer arithmetic; K = 1 is
    T0), duplicates removed; t is the number of training values."""
    last = t_total - h
    if k == 1 or last == initial:
        return [initial]
    span = last - initial
    return sorted({initial + (i * span) // (k - 1) for i in range(k)})


def forecast_with(
    method: fc.Method, y: FloatArray, h: int, period: int | None, ar_order: int | None
) -> tuple[fc.Forecast | None, int | None]:
    """One method on the training data y (working scale); for AR also the order used. None
    when the method cannot be fitted on these data (an AR with a rank-deficient design)."""
    if method == "mean":
        return fc.mean_method(y, h), None
    if method == "naive":
        return fc.naive_method(y, h), None
    if method == "seasonal_naive":
        assert period is not None
        return fc.seasonal_naive_method(y, h, period), None
    if method == "drift":
        return fc.drift_method(y, h), None
    order = ar_order
    if order is None:
        limit = fc.auto_order_limit(len(y))
        order = fc.select_order(y, limit)[0] if limit >= 1 else None
    if order is None:
        return None, None
    fit = fc.fit_ar(y, order)
    return (None, order) if fit is None else (fc.ar_forecast(y, fit, h), order)


def fit_units(method: fc.Method, t: int, ar_order: int | None) -> int:
    """Work charged for one fit on t values: an upper bound that does not depend on the data
    (with automatic order, the selection QR and a refit counted at the largest order)."""
    if method != "ar":
        return t * COST_PER_ROW
    if ar_order is not None:
        return (t - ar_order) * (ar_order + 2 + COST_PER_ROW)
    limit = fc.auto_order_limit(t)
    return 2 * (t - limit) * (limit + 2 + COST_PER_ROW) + t * COST_PER_ROW


@dataclass(frozen=True)
class Score:
    mae: float | None
    rmse: float | None
    mase: float | None
    step_mae: list[float | None]  # j = 1..h
    forecasts: int  # origins where the method produced a forecast
    failed: int  # origins with no usable forecast: not fitted (AR) or errors not finite
    mase_dropped: int  # origins left out of MASE (a flat training window)
    mase_overflow: bool = False  # the scaled errors overflowed: MASE None


@dataclass(frozen=True)
class Evaluation:
    origins: list[int]
    scores: dict[str, Score]
    benchmark: fc.Method
    trained_on: list[int]  # the training length each origin's fits received, in order


def _scale(train: FloatArray, period: int | None) -> tuple[float, float] | None:
    """In-sample one-step MAE of naive (or seasonal naive) as (q, s) with the MAE equal to q/s:
    computed on train·s (s a power of two, so exact) so that data near the float limit cannot
    overflow. None when q is at or below 8 eps times 5.5's rounding floor of the window (for
    levels, max|y|): that window is flat to rounding."""
    s = pow2_scale(train)
    ts = train * s
    lag = 1 if period is None else period
    d = np.abs(ts[lag:] - ts[:-lag])
    q = math.fsum(d.tolist()) / len(d)
    floor = rounding_floor(ts, "difference")
    return None if q <= 8.0 * EPS * floor else (q, s)


def _mean(values: list[float]) -> float:
    """Mean of finite non-negative values, summed after dividing by the largest (no overflow)."""
    biggest = max(values)
    if biggest == 0.0:
        return 0.0
    return biggest * (math.fsum(v / biggest for v in values) / len(values))


def evaluate(
    y_work: FloatArray,
    y_orig: FloatArray,
    log: bool,
    methods: list[fc.Method],
    h: int,
    period: int | None,
    ar_order: int | None,
    initial: int,
    k: int,
) -> Evaluation:
    """Every method at every origin; errors y_{t+j} - ŷ on the original scale (ŷ = exp of the
    log-scale point, the median, when ``log``)."""
    origins = origin_positions(len(y_work), h, initial, k)
    sums: dict[str, list[list[float]]] = {m: [[] for _ in range(h)] for m in methods}
    scaled: dict[str, list[float]] = {m: [] for m in methods}
    failed = dict.fromkeys(methods, 0)
    dropped = dict.fromkeys(methods, 0)
    count = dict.fromkeys(methods, 0)
    trained_on: list[int] = []
    for t in origins:
        train = y_work[:t].copy()  # the only slice of the data: nothing after t is visible
        trained_on.append(len(train))
        actual = y_orig[t : t + h]
        scale = _scale(y_orig[:t].copy(), period)
        for m in methods:
            f, _ = forecast_with(m, train, h, period, ar_order)
            if f is None:
                failed[m] += 1
                continue
            with np.errstate(over="ignore"):
                point = np.exp(f.point) if log else f.point
            with np.errstate(over="ignore", invalid="ignore"):
                err = actual - point
            if not np.all(np.isfinite(err)):
                failed[m] += 1
                continue
            count[m] += 1
            for j in range(h):
                sums[m][j].append(float(err[j]))
            if scale is None:
                dropped[m] += 1
            else:
                q, s_q = scale
                with np.errstate(over="ignore"):
                    scaled[m].extend((np.abs(err) * (s_q / q)).tolist())
    scores: dict[str, Score] = {}
    for m in methods:
        flat = [e for step in sums[m] for e in step]
        if not flat:
            scores[m] = Score(None, None, None, [None] * h, 0, failed[m], dropped[m])
            continue
        biggest = max(abs(e) for e in flat)
        s = 1.0 if biggest == 0.0 else biggest
        mae = s * (math.fsum(abs(e) / s for e in flat) / len(flat))
        rmse = s * math.sqrt(math.fsum((e / s) ** 2 for e in flat) / len(flat))
        overflow = not all(math.isfinite(v) for v in scaled[m])
        mase = None if overflow or not scaled[m] else _mean(scaled[m])
        step = [
            s * (math.fsum(abs(e) / s for e in col) / len(col)) if col else None for col in sums[m]
        ]
        scores[m] = Score(mae, rmse, mase, step, count[m], failed[m], dropped[m], overflow)
    return Evaluation(origins, scores, "naive" if period is None else "seasonal_naive", trained_on)
