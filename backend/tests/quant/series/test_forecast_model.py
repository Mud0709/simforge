"""Forecast model (roadmap 5.6): references 7 and 8, resolved settings and checks."""

from __future__ import annotations

import base64
import math
from collections.abc import Sequence
from typing import Any

import numpy as np
import pytest
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.ar_model import AutoReg

from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.series import forecast_model as fm
from simforge.quant.series.schemas import ForecastRequest


def request(values: Sequence[float], **extra: Any) -> ForecastRequest:
    data = ("v\n" + "".join(f"{v!r}\n" for v in values)).encode()
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "v",
    }
    body.update(extra)
    return ForecastRequest.model_validate(body)


def ar_series(n: int, phi: Sequence[float], seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    e = rng.normal(size=n + 200)
    y = np.zeros(n + 200)
    for t in range(len(phi), len(y)):
        y[t] = 5.0 + sum(p * y[t - i - 1] for i, p in enumerate(phi)) + e[t]
    return y[200:]


@pytest.mark.parametrize(("phi", "period"), [([0.6], None), ([0.5, -0.3], None), ([0.4], 12)])
def test_ljung_box_on_ar_residuals_matches_statsmodels(
    phi: list[float], period: int | None
) -> None:
    y = ar_series(300, phi, seed=3)
    p = len(phi)
    out = fm.run(request(y.tolist(), ar_order=p, origins=0, period=period))
    assert out.ar is not None
    ref_resid = AutoReg(y, p, trend="c").fit().resid
    ref = acorr_ljungbox(ref_resid, lags=[out.ar.ljung_box_h], model_df=p)
    assert out.ar.ljung_box_df == out.ar.ljung_box_h - p
    assert out.ar.ljung_box_statistic == pytest.approx(float(ref["lb_stat"].iloc[0]), rel=1e-8)
    assert out.ar.ljung_box_p == pytest.approx(float(ref["lb_pvalue"].iloc[0]), rel=1e-7)


def test_ar_coefficients_and_ses_match_statsmodels() -> None:
    # Statsmodels' SEs use sigma² = RSS/n_eff; ours RSS/(n_eff - p - 1): rescale by that ratio.
    y = ar_series(400, [0.5, -0.3], seed=8)
    out = fm.run(request(y.tolist(), ar_order=2, origins=0))
    assert out.ar is not None
    ref = AutoReg(y, 2, trend="c").fit()
    n = out.ar.n_eff
    for c, b, se in zip(out.ar.coefficients, ref.params, ref.bse, strict=True):
        assert c.estimate == pytest.approx(b, rel=1e-10)
        assert c.se == pytest.approx(se * math.sqrt(n / (n - 3)), rel=1e-9)


def test_straight_line_is_a_perfect_ar_fit() -> None:
    out = fm.run(request([1.0 + 0.5 * t for t in range(30)], methods=["ar", "naive"]))
    assert out.ar is not None
    assert out.ar.order == 1
    assert out.ar.sigma == 0.0
    assert out.ar.ljung_box_statistic is None
    assert out.ar.stationary is False  # phi_hat = 1: also the unit-root note
    ar = next(f for f in out.forecasts if f.method == "ar")
    for iv in ar.intervals:
        assert iv.lower == iv.upper == ar.point
    assert ar.point == pytest.approx([15.5 + 0.5 * j for j in range(1, 11)], rel=1e-12)
    assert any("exactly" in n for n in out.notes)
    assert any("not stationary" in n for n in out.notes)
    assert all(c.passed for c in out.checks)


def test_given_order_collinear_is_refused() -> None:
    with pytest.raises(DatasetError, match="collinear"):
        fm.run(request([1.0 + 0.5 * t for t in range(30)], ar_order=2))


def test_flat_training_window_drops_mase() -> None:
    y = [2.0] * 15 + [2.0 + 0.3 * t + (t % 3) for t in range(15)]
    out = fm.run(request(y, origins=5, initial=12, horizon=3, methods=["naive"]))
    assert out.evaluation is not None
    s = out.evaluation.scores[0]
    assert s.mase_dropped >= 1
    assert any("flat to rounding" in n for n in out.notes)


@pytest.mark.parametrize("scale", [1e300, 1e-300])
def test_values_near_the_float_limits(scale: float) -> None:
    rng = np.random.default_rng(4)
    y = (np.cumsum(rng.normal(size=60)) + 40.0) * scale
    out = fm.run(request(y.tolist()))
    small = fm.run(request((y / scale).tolist()))
    for a, b in zip(out.forecasts, small.forecasts, strict=True):
        pa = np.array([math.nan if v is None else v for v in a.point])
        pb = np.array([math.nan if v is None else v for v in b.point]) * scale
        np.testing.assert_allclose(pa, pb, rtol=1e-9)
    assert out.evaluation is not None
    assert small.evaluation is not None
    for a, b in zip(out.evaluation.scores, small.evaluation.scores, strict=True):
        assert a.mase == pytest.approx(b.mase, rel=1e-9)
    assert all(c.passed for c in out.checks)


def test_twenty_values_and_defaults() -> None:
    y = ar_series(20, [0.5], seed=1).tolist()
    out = fm.run(request(y))
    r = out.resolved
    assert (r.t, r.horizon) == (20, 9)  # min(10, ceil(20/2) - 1)
    assert r.methods == ["mean", "naive", "drift", "ar"]  # no period: no seasonal naive
    assert r.initial == 10  # max(ceil(T/2), 3P0 + 3) with P0 = floor(10/10) = 1 -> 10
    assert r.benchmark == "naive"
    assert out.settings.horizon is None  # as sent


def test_benchmark_is_always_evaluated() -> None:
    y = ar_series(120, [0.5], seed=2).tolist()
    out = fm.run(request(y, methods=["mean"], period=12))
    assert out.evaluation is not None
    assert [s.method for s in out.evaluation.scores] == ["mean", "seasonal_naive"]
    assert [f.method for f in out.forecasts] == ["mean"]


def test_log_points_are_medians() -> None:
    y = np.exp(ar_series(100, [0.5], seed=6) / 10)
    out = fm.run(request(y.tolist(), log=True, methods=["naive"], origins=0))
    f = out.forecasts[0]
    assert f.point_label == "median"
    assert f.point == pytest.approx([float(y[-1])] * len(f.point), rel=1e-12)
    lo95 = f.intervals[1].lower
    assert all(v is not None and 0.0 < v < float(y[-1]) for v in lo95)


def test_work_charge_does_not_depend_on_values() -> None:
    a = fm._resolve(request([1.0] * 50, origins=30), 500)
    assert fm.work_units(a, None) == fm.work_units(
        fm._resolve(request([9.0], origins=30), 500), None
    )


def test_plot_keeps_the_last_two_horizons() -> None:
    y = ar_series(12_000, [0.5], seed=9).tolist()
    out = fm.run(request(y, origins=0, methods=["naive"], horizon=7))
    assert out.plot.k == 3
    assert out.plot.positions[-14:] == list(range(12_000 - 14, 12_000))


def test_explosive_ar_on_huge_values_gives_nulls_not_errors() -> None:
    # phi 1.2 at about 1e306: the AR's forecasts and psi-weights overflow within the horizon.
    rng = np.random.default_rng(2)
    x = np.zeros(80)
    for t in range(1, 80):
        x[t] = 1.2 * x[t - 1] + rng.normal()
    y = x / np.max(np.abs(x)) * 1e306
    for order in (None, 2):
        out = fm.run(request(y.tolist(), horizon=39, ar_order=order, origins=10))
        ar = next(f for f in out.forecasts if f.method == "ar")
        assert ar.point[-1] is None or abs(ar.point[-1]) > 1e306
        assert any("too large to represent" in n for n in out.notes)
        assert all(c.passed for c in out.checks)
        assert out.evaluation is not None


def test_psi_weights_overflow_without_error() -> None:
    from simforge.quant.series import forecast as fc

    for phi in ([1e4], [1e4, -1.0]):
        psi = fc.psi_weights(np.array(phi), 100)
        assert psi[1] == phi[0]
        assert not np.all(np.isfinite(psi))


def test_mase_too_large_to_represent_is_null() -> None:
    rng = np.random.default_rng(1)
    y = np.concatenate([1e-300 * rng.normal(size=100), 1e300 * rng.normal(size=100)])
    out = fm.run(request(y.tolist(), horizon=20, origins=20, initial=95, methods=["naive"]))
    assert out.evaluation is not None
    assert out.evaluation.scores[0].mase is None
    assert any("MASE is too large" in n for n in out.notes)
