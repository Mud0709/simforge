"""The time-series model (roadmap 5.5, slice 3): order, transforms, refusals, plumbing.

References are independent of the code: the time order and the alignment from the CSV text,
autocorrelations and Ljung-Box by their textbook sums in exact fractions, rolling SDs by
``statistics.stdev``, ADF and KPSS by calling statsmodels directly on the same values."""

from __future__ import annotations

import base64
import math
import statistics
from fractions import Fraction
from typing import Any

import numpy as np
import pytest
from statsmodels.tsa.stattools import adfuller

from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.series import model
from simforge.quant.series.schemas import SeriesRequest

# 30 values given newest first, so the file order is the reverse of the time order.
VALUES = [((7 * t) % 11) + 0.5 * t for t in range(30)]
DATES = [f"2024-02-{d:02d}" if d <= 29 else "2024-03-01" for d in range(1, 31)]


def csv(values: list[Any] = VALUES, dates: list[str] = DATES, reverse: bool = True) -> bytes:
    rows = [f"{d},{v},t{i}" for i, (d, v) in enumerate(zip(dates, values, strict=True))]
    if reverse:
        rows = rows[::-1]
    return ("day,level,label\n" + "\n".join(rows) + "\n").encode()


def request(data: bytes | None = None, **extra: Any) -> SeriesRequest:
    body: dict[str, Any] = {
        "source": {
            "kind": "upload",
            "content_base64": base64.b64encode(csv() if data is None else data).decode(),
        },
        "column": "level",
        "time_column": "day",
    }
    body.update(extra)
    return SeriesRequest.model_validate(body)


def exact_acf(x: list[float], k: int) -> float:
    f = [Fraction(v) for v in x]
    m = sum(f) / len(f)
    d = [v - m for v in f]
    return float(sum(d[t] * d[t + k] for t in range(len(d) - k)) / sum(v * v for v in d))


def test_time_order_acf_and_ljung_box() -> None:
    out = model.run(request())
    assert out.summary.n == out.summary.n_levels == 30
    # Sorted by date: the values in time order, row 1 of the file being the newest.
    assert out.plot.values == VALUES
    assert out.plot.source_rows == list(range(30, 0, -1))
    assert out.plot.dates is not None
    assert out.plot.dates[0] == "2024-02-01T00:00:00"
    # Default lags min(floor(10 log10 30), 30 // 2 - 1) = min(14, 14) = 14; h = min(10, 6) = 6.
    assert out.summary.lags == 14
    assert out.ljung_box.h == 6
    for k, r in enumerate(out.autocorrelation.acf, start=1):
        assert r == pytest.approx(exact_acf(VALUES, k), rel=1e-13, abs=1e-15)
    q = 30 * 32 * sum(exact_acf(VALUES, k) ** 2 / (30 - k) for k in range(1, 7))
    assert out.ljung_box.statistic == pytest.approx(q, rel=1e-13)
    assert out.ljung_box.df == 6
    assert out.autocorrelation.white_noise_band == pytest.approx(1.959963984540054 / math.sqrt(30))
    # Default window min(20, 30) = 20: the first 19 are null, the last is the last 20 values.
    assert out.summary.window == 20
    assert out.plot.rolling_sd[:19] == [None] * 19
    assert out.plot.rolling_sd[-1] == pytest.approx(statistics.stdev(VALUES[-20:]), rel=1e-13)
    assert not out.stationarity.run  # 30 < 50
    assert out.stationarity.adf is None
    assert {c.id for c in out.checks} == {"acf_bounded", "pacf_bounded", "rolling_sd_matches"}
    assert all(c.passed for c in out.checks)
    assert out.statsmodels_version
    assert out.pandas_version


def test_difference_alignment_and_file_order() -> None:
    out = model.run(request(csv(reverse=False), time_column=None, transform="difference"))
    assert (out.summary.n_levels, out.summary.n) == (30, 29)
    assert out.plot.positions[:3] == [0, 1, 2]
    assert out.plot.source_rows[0] == 2  # the first change ends at the second row
    assert out.plot.values[0] == VALUES[1]
    assert out.plot.transformed is not None
    assert out.plot.transformed[0] == pytest.approx(VALUES[1] - VALUES[0], abs=0)
    assert out.plot.dates is None
    assert any("second time point" in n for n in out.notes)
    assert any("row order" in n for n in out.notes)


def test_returns_and_annualising() -> None:
    prices = [100.0 * 1.001**t * (1.0 + 0.01 * ((t * 5) % 7 - 3)) for t in range(30)]
    out = model.run(request(csv(prices), transform="log_return", annualise=252, window=5))
    rets = [math.log(prices[t] / prices[t - 1]) for t in range(1, 30)]
    assert out.plot.transformed == pytest.approx(rets, rel=1e-12)
    assert out.plot.rolling_sd[-1] == pytest.approx(
        statistics.stdev(rets[-5:]) * math.sqrt(252), rel=1e-12
    )
    assert out.summary.annualise == 252
    simple = model.run(request(csv(prices), transform="simple_return"))
    assert simple.plot.transformed == pytest.approx(
        [prices[t] / prices[t - 1] - 1 for t in range(1, 30)], rel=1e-12
    )


def test_stationarity_plumbing_matches_statsmodels() -> None:
    rng = np.random.default_rng(5)
    walk = np.cumsum(rng.normal(size=120)).round(6).tolist()
    dates = [f"{2000 + i // 12}-{i % 12 + 1:02d}-01" for i in range(120)]
    out = model.run(request(csv(walk, dates), deterministic="ct"))
    assert out.stationarity.run
    adf = out.stationarity.adf
    assert adf is not None
    ref = adfuller(
        np.array(walk), maxlag=adf.maxlag, regression="ct", autolag="AIC", result_object=True
    )
    # The wrapper scales by a power of two first: exact, but it changes the rounding inside
    # the regression, so agreement is to rounding of a conditioned least squares, not bitwise.
    assert adf.statistic == pytest.approx(ref.statistic, rel=1e-9)
    assert adf.lags == ref.lags
    # ceil(12 (120/100)^(1/4)) = 13
    assert adf.maxlag == 13
    assert out.stationarity.note is None  # n >= 100: no size note
    small = model.run(request(csv(walk[:60], dates[:60])))
    assert small.stationarity.run
    assert small.stationarity.note is not None
    assert "8.6 %" in small.stationarity.note


def test_stl_adds_up_on_a_sample() -> None:
    out = model.run(
        SeriesRequest.model_validate(
            {
                "source": {"kind": "sample", "sample_id": "monthly_season"},
                "column": "value",
                "time_column": "month",
                "period": 12,
            }
        )
    )
    assert out.decomposed
    assert out.plot.trend is not None
    assert out.plot.seasonal is not None
    check = {c.id: c for c in out.checks}["stl_adds_up"]
    assert check.passed
    # statsmodels' rules for period 12, seasonal 7: trend ceil(18/(1 - 1.5/7)) = 23, low pass 13.
    assert (out.summary.trend_window, out.summary.low_pass_window) == (23, 13)


def refused(**extra: Any) -> str:
    data = extra.pop("data", None)
    with pytest.raises(DatasetError) as err:
        model.run(request(data, **extra))
    return str(err.value)


def test_refusals() -> None:
    assert "no column named" in refused(column="nope")
    assert "not numeric" in refused(column="label")
    assert "not a date column" in refused(time_column="level")
    gap = list(VALUES)
    gap[4] = "NA"  # type: ignore[call-overload]
    assert "have no value" in refused(data=csv(gap))
    bad_dates = list(DATES)
    bad_dates[3] = ""
    assert "no valid date" in refused(data=csv(dates=bad_dates))
    same = list(DATES)
    same[5] = same[4]
    assert "repeat an earlier date" in refused(data=csv(dates=same))
    negative = list(VALUES)
    negative[0] = -1.0
    assert "above 0" in refused(data=csv(negative), transform="log")
    zero = list(VALUES)
    zero[0] = 0.0
    assert "above 0" in refused(data=csv(zero), transform="simple_return")
    huge = [1.7e308 * (-1) ** t for t in range(30)]
    assert "too large" in refused(data=csv(huge), transform="difference")
    assert "at least 20" in refused(data=csv(VALUES[:20], DATES[:20]), transform="difference")
    assert "does not vary" in refused(data=csv([3.25] * 30))
    assert "too many" in refused(lags=15)  # 30 // 2 - 1 = 14
    assert "two full cycles" in refused(period=16)
    assert "longer than the series" in refused(window=31)
    assert "only for returns" in refused(annualise=12)


def test_the_bounds_at_their_edges_pass() -> None:
    out = model.run(request(lags=14, period=15, window=30))
    assert (out.summary.lags, out.summary.period, out.summary.window) == (14, 15, 30)


def test_geometric_log_returns_are_constant() -> None:
    # 3 * 1.01^t: the log returns are all ln 1.01 up to rounding (plan, review M1).
    levels = [3.0 * 1.01**t for t in range(30)]
    assert "does not vary" in refused(data=csv(levels), transform="log_return")


def test_overflow_is_refused_not_a_crash() -> None:
    # Review finding: alternating ±1.7e308 has a spread (and STL parts) beyond the largest float.
    huge = [1.7e308 * (-1) ** t for t in range(60)]
    days = [f"{2000 + i // 12}-{i % 12 + 1:02d}-01" for i in range(60)]
    assert "rescale the column" in refused(data=csv(huge, days), window=2)
    # The default window's SD fits, but the STL parts do not (the review's reproduction).
    assert "decomposition" in refused(data=csv(huge, days), period=3)


def test_stl_check_holds_for_subnormal_data() -> None:
    # Review finding: un-scaling into the subnormal range lost digits before the check; the
    # check is now made on the power-of-two-scaled parts, where nothing is lost.
    tiny = (np.random.default_rng(1).normal(size=60) * 1e-310).tolist()
    days = [f"{2000 + i // 12}-{i % 12 + 1:02d}-01" for i in range(60)]
    out = model.run(request(csv([repr(v) for v in tiny], days), period=5))
    assert {c.id: c for c in out.checks}["stl_adds_up"].passed


def test_no_rows_left_is_refused() -> None:
    recipe = {"steps": [{"op": "filter_range", "column": "level", "max": "-1000"}]}
    with pytest.raises(DatasetError, match="no rows"):
        model.run(request(recipe=recipe))


def test_a_pacf_that_stops_is_shown_as_null(monkeypatch: pytest.MonkeyPatch) -> None:
    # The Durbin-Levinson stop itself is tested in test_core.py; here the model's handling.
    real = model.ac.pacf

    def stopping(r: np.ndarray, nlags: int) -> np.ndarray:
        out = real(r, nlags)
        out[3:] = np.nan
        return out

    monkeypatch.setattr(model.ac, "pacf", stopping)
    out = model.run(request())
    assert out.autocorrelation.pacf[3:] == [None] * (out.summary.lags - 3)
    assert out.autocorrelation.pacf[0] is not None
    assert any("PACF stops" in n for n in out.notes)
    assert {c.id: c for c in out.checks}["pacf_bounded"].passed
