"""Rolling-origin evaluation (roadmap 5.6): origins, scores by hand, and no look-ahead."""

from __future__ import annotations

import math

import numpy as np
import pytest

from simforge.quant.series import evaluate as ev
from simforge.quant.series import forecast as fc

HAND = np.array([1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8], dtype=np.float64)


@pytest.mark.parametrize(
    ("t_total", "h", "initial", "k", "expected"),
    [
        (12, 2, 6, 3, [6, 8, 10]),  # span 4: 6 + 0, 6 + 2, 6 + 4
        (12, 2, 6, 1, [6]),  # K = 1 is the initial window alone
        (12, 2, 10, 5, [10]),  # no room: the only origin is T - h
        (20, 3, 5, 4, [5, 9, 13, 17]),  # span 12 / 3 = 4 exactly
        (20, 3, 5, 5, [5, 8, 11, 14, 17]),  # floor(i·12/4) = 0, 3, 6, 9, 12
        (11, 1, 5, 4, [5, 6, 8, 10]),  # floor(i·5/3) = 0, 1, 3, 5
        (10, 1, 7, 5, [7, 8, 9]),  # duplicates (span 2 over 4 gaps) removed
    ],
)
def test_origin_positions_by_hand(
    t_total: int, h: int, initial: int, k: int, expected: list[int]
) -> None:
    assert ev.origin_positions(t_total, h, initial, k) == expected


def test_naive_scores_by_hand() -> None:
    # Origins 6, 8, 10; naive forecasts y_t twice; each actual pair is y_t - 1, y_t + 1, so the
    # errors are -1, +1 at every origin. In-sample naive MAE: 8/5, 11/7, 14/9.
    out = ev.evaluate(HAND, HAND, False, ["naive"], 2, None, None, 6, 3)
    assert out.origins == [6, 8, 10]
    s = out.scores["naive"]
    assert s.mae == pytest.approx(1.0, rel=1e-15)
    assert s.rmse == pytest.approx(1.0, rel=1e-15)
    assert s.step_mae == [pytest.approx(1.0), pytest.approx(1.0)]
    expected_mase = (5 / 8 + 7 / 11 + 9 / 14) / 3
    assert s.mase == pytest.approx(expected_mase, rel=1e-14)
    assert (s.forecasts, s.failed, s.mase_dropped) == (3, 0, 0)
    assert out.benchmark == "naive"


def test_mean_scores_by_hand() -> None:
    # Origin 6 only (K = 1), h = 2: mean of 1,3,2,4,3,5 is 3; actuals 4, 6 -> errors 1, 3.
    out = ev.evaluate(HAND, HAND, False, ["mean"], 2, None, None, 6, 1)
    s = out.scores["mean"]
    assert s.mae == pytest.approx(2.0)
    assert s.rmse == pytest.approx(math.sqrt(5.0))
    assert s.step_mae == [pytest.approx(1.0), pytest.approx(3.0)]
    assert s.mase == pytest.approx((1 + 3) / 2 / (8 / 5))


def test_seasonal_scale_and_benchmark() -> None:
    # Period 2: the scale is the in-sample MAE of y_t - y_{t-2}: 1,1,1,1 on 1,3,2,4,3,5 -> 1.
    out = ev.evaluate(HAND, HAND, False, ["seasonal_naive"], 2, 2, None, 6, 1)
    s = out.scores["seasonal_naive"]
    # Seasonal naive from origin 6 repeats 3, 5; actuals 4, 6 -> errors 1, 1.
    assert s.mae == pytest.approx(1.0)
    assert s.mase == pytest.approx(1.0)
    assert out.benchmark == "seasonal_naive"


def test_flat_window_drops_mase_only() -> None:
    y = np.array([2.0] * 6 + [3.0, 4.0, 5.0])
    s = ev.evaluate(y, y, False, ["naive"], 1, None, None, 6, 1).scores["naive"]
    assert (s.mase, s.mase_dropped) == (None, 1)
    assert s.mae == pytest.approx(1.0)


def test_log_errors_are_on_original_scale() -> None:
    # Naive on log values forecasts log y_t; exp gives back y_t (the median), so the errors equal
    # the plain naive errors.
    y = np.exp(np.linspace(0.0, 1.0, 12)) + np.array([0.0, 0.1] * 6)
    plain = ev.evaluate(y, y, False, ["naive"], 2, None, None, 6, 3).scores["naive"]
    logged = ev.evaluate(np.log(y), y, True, ["naive"], 2, None, None, 6, 3).scores["naive"]
    assert logged.mae == pytest.approx(plain.mae, rel=1e-12)
    assert logged.mase == pytest.approx(plain.mase, rel=1e-12)


METHODS: list[fc.Method] = ["mean", "naive", "seasonal_naive", "drift", "ar"]


@pytest.mark.parametrize("log", [False, True])
@pytest.mark.parametrize("ar_order", [None, 2])
def test_no_look_ahead(monkeypatch: pytest.MonkeyPatch, log: bool, ar_order: int | None) -> None:
    """Changing every value from origin t on leaves every forecast made at t unchanged, and the
    training data each method sees at t is exactly y_1..y_t."""
    rng = np.random.default_rng(5)
    y = np.exp(np.cumsum(rng.normal(0.0, 0.05, 120)) + 1.0)
    h, initial, k = 4, 60, 6
    origins = ev.origin_positions(len(y), h, initial, k)
    seen: list[tuple[int, str, np.ndarray, np.ndarray | None]] = []
    real = ev.forecast_with

    def spy(method, train, h_, period, order):  # type: ignore[no-untyped-def]
        f, used = real(method, train, h_, period, order)
        seen.append((len(train), method, train.copy(), None if f is None else f.point.copy()))
        return f, used

    monkeypatch.setattr(ev, "forecast_with", spy)

    def run(values: np.ndarray) -> list[tuple[int, str, np.ndarray, np.ndarray | None]]:
        seen.clear()
        work = np.log(values) if log else values
        ev.evaluate(work, values, log, METHODS, h, 4, ar_order, initial, k)
        return list(seen)

    base = run(y)
    for t in origins:
        changed = y.copy()
        changed[t:] = changed[t:] * rng.uniform(0.2, 5.0, len(y) - t)
        after = run(changed)
        assert len(after) == len(base)
        for (n0, m0, tr0, p0), (n1, m1, tr1, p1) in zip(base, after, strict=True):
            assert (n0, m0) == (n1, m1)
            expected = np.log(y[:n0]) if log else y[:n0]
            np.testing.assert_array_equal(tr0, expected)
            if n0 <= t:  # trained on values the change did not touch
                np.testing.assert_array_equal(tr1, tr0)
                if p0 is None:
                    assert p1 is None
                else:
                    assert p1 is not None
                    np.testing.assert_array_equal(p1, p0)


def test_ar_rank_deficient_counts_as_failed() -> None:
    y = np.arange(1.0, 31.0)  # a straight line: lags are collinear with the intercept
    s = ev.evaluate(y, y, False, ["ar"], 1, None, 2, 20, 3).scores["ar"]
    assert (s.failed, s.forecasts, s.mae) == (3, 0, None)


def test_fit_units_upper_bound_is_data_free() -> None:
    assert ev.fit_units("naive", 100, None) == 100 * ev.COST_PER_ROW
    assert ev.fit_units("ar", 100, 3) == 97 * (3 + 2 + ev.COST_PER_ROW)
    limit = fc.auto_order_limit(100)
    assert (
        ev.fit_units("ar", 100, None)
        == 2 * (100 - limit) * (limit + 2 + ev.COST_PER_ROW) + 100 * ev.COST_PER_ROW
    )


def test_values_near_the_float_limit() -> None:
    rng = np.random.default_rng(9)
    walk = np.cumsum(rng.standard_normal(40))
    y = walk / np.max(np.abs(walk)) * 1.5e308
    big = ev.evaluate(y, y, False, ["naive", "mean"], 2, None, None, 20, 3).scores
    unit = walk / np.max(np.abs(walk))
    small = ev.evaluate(unit, unit, False, ["naive", "mean"], 2, None, None, 20, 3).scores
    for m in ("naive", "mean"):
        # The scale cancels in MASE; MAE scales by 1.5e308.
        assert big[m].mase == pytest.approx(small[m].mase, rel=1e-12)
        assert big[m].mae == pytest.approx(small[m].mae * 1.5e308, rel=1e-12)
        assert all(math.isfinite(v) for v in big[m].step_mae if v is not None)
