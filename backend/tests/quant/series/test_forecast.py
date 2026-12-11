"""Forecasting core (roadmap 5.6, slice 1) against independent references.

References: a hand-worked example in fractions (FPP3 §5.2's formulas, drift with T - 1);
statsmodels' AutoReg and ar_select_order as an independent implementation of conditional least
squares; the closed-form AR(1) h-step variance; the forecast recursion's impulse response."""

from __future__ import annotations

import math
from fractions import Fraction

import numpy as np
import pytest
from statsmodels.tsa.ar_model import AutoReg, ar_select_order

from simforge.quant.series import forecast as fc

Y = np.array([3.0, 5.0, 4.0, 6.0, 8.0])


def sqrt(f: Fraction) -> float:
    return math.sqrt(float(f))


def test_mean_by_hand() -> None:
    # ȳ = 26/5; squared deviations 4.84 + 0.04 + 1.44 + 0.64 + 7.84 = 14.8,
    # sigma_hat² = 14.8/4 = 3.7.
    f = fc.mean_method(Y, 3)
    assert f.point.tolist() == [5.2, 5.2, 5.2]
    assert f.sigma == pytest.approx(sqrt(Fraction(37, 10)), rel=1e-15)
    assert f.sd == pytest.approx([sqrt(Fraction(37, 10) * Fraction(6, 5))] * 3, rel=1e-15)


def test_naive_by_hand() -> None:
    # Changes 2, -1, 2, 2: sigma_hat² = 13/4; SD sigma√j.
    f = fc.naive_method(Y, 3)
    assert f.point.tolist() == [8.0, 8.0, 8.0]
    assert f.sd == pytest.approx([sqrt(Fraction(13, 4) * j) for j in (1, 2, 3)], rel=1e-15)


def test_seasonal_naive_by_hand() -> None:
    # m = 2: seasonal changes 4-3, 6-5, 8-4 = 1, 1, 4, sigma_hat² = 18/3 = 6. Step 1 repeats y₄ = 6,
    # step 2 repeats y₅ = 8, step 3 (k = 1) repeats y₄ again; SD √6·√(k + 1).
    f = fc.seasonal_naive_method(Y, 3, 2)
    assert f.point.tolist() == [6.0, 8.0, 6.0]
    assert f.sd == pytest.approx(
        [sqrt(Fraction(6)), sqrt(Fraction(6)), sqrt(Fraction(12))], rel=1e-15
    )


def test_seasonal_naive_beyond_two_seasons() -> None:
    # h = 5, m = 2: k = 0, 0, 1, 1, 2, so points 6, 8, 6, 8, 6 and SD √6·√(1, 1, 2, 2, 3).
    f = fc.seasonal_naive_method(Y, 5, 2)
    assert f.point.tolist() == [6.0, 8.0, 6.0, 8.0, 6.0]
    assert f.sd == pytest.approx([sqrt(Fraction(6) * k) for k in (1, 1, 2, 2, 3)], rel=1e-15)


def test_too_short_for_the_order() -> None:
    # n_eff = T - p must exceed p + 1 for sigma_hat: 4 values cannot fit an AR(2).
    y = np.array([1.0, 3.0, 2.0, 5.0])
    assert fc.fit_ar(y, 2) is None
    assert fc.select_order(y, 2) == (None, [])
    assert fc.fit_ar(np.array([1.0, 3.0, 2.0, 5.0, 4.0]), 1) is not None


def test_drift_by_hand() -> None:
    # Slope (8 - 3)/4 = 1.25; changes minus 1.25: .75, -2.25, .75, .75, squares sum 6.75,
    # sigma_hat² = 6.75/3 = 2.25; SD 1.5·√(j(1 + j/4)) (T - 1 = 4 increments).
    f = fc.drift_method(Y, 3)
    assert f.point.tolist() == [9.25, 10.5, 11.75]
    assert f.sigma == pytest.approx(1.5, rel=1e-15)
    expected = [1.5 * sqrt(Fraction(j) * (1 + Fraction(j, 4))) for j in (1, 2, 3)]
    assert f.sd == pytest.approx(expected, rel=1e-15)


def test_drift_variance_is_exact_for_a_random_walk_with_drift() -> None:
    # The forecast error is Σ_{j≤h} e_{T+j} - h·ē (ē the mean of T - 1 shocks), so its variance
    # is sigma²h(1 + h/(T - 1)): checked by simulation at T = 6 (where T and T - 1 differ most).
    rng = np.random.default_rng(1)
    t, h, reps = 6, 4, 200_000
    shocks = rng.standard_normal((reps, t - 1 + h))
    walk = np.cumsum(shocks, axis=1)
    hist, future = walk[:, : t - 1], walk[:, t - 1 + h - 1]
    y0 = np.zeros((reps, 1))
    y = np.hstack([y0, hist])
    pred = y[:, -1] + h * (y[:, -1] - y[:, 0]) / (t - 1)
    for row in range(20):  # the formula above is the one drift_method uses
        f = fc.drift_method(y[row], h)
        assert f.point[-1] == pytest.approx(pred[row], rel=1e-12, abs=1e-12)
    var = float(np.var(future - pred))
    exact = h * (1 + h / (t - 1))  # 7.2; FPP3's T would give 6.67
    # SE of a variance estimate ≈ var·√(2/reps) ≈ 0.023: 4 SEs.
    assert var == pytest.approx(exact, abs=4 * exact * math.sqrt(2 / reps))


def _series(order: int, seed: int, n: int = 400) -> np.ndarray:
    phis = {1: [0.6], 2: [0.5, 0.3], 3: [0.4, -0.3, 0.35]}[order]
    rng = np.random.default_rng(seed)
    x = np.zeros(n + 100)
    e = rng.standard_normal(n + 100)
    for t in range(3, n + 100):
        x[t] = 2.0 + sum(p * x[t - 1 - i] for i, p in enumerate(phis)) + e[t]
    return x[100:]


@pytest.mark.parametrize(("order", "seed"), [(1, 11), (2, 12), (3, 13)])
def test_ar_against_statsmodels(order: int, seed: int) -> None:
    y = _series(order, seed)
    limit = fc.auto_order_limit(len(y))
    chosen, _ = fc.select_order(y, limit)
    ref = ar_select_order(y, maxlag=limit, ic="aic", trend="c")
    assert ref.ar_lags is not None
    assert chosen == len(ref.ar_lags) == order
    # statsmodels also tries lag 0; on these series it is worse (SimForge offers 1..P only).
    assert ref.aic[0] > ref.aic[tuple(range(1, order + 1))]

    f = fc.fit_ar(y, order)
    assert f is not None
    res = AutoReg(y, order, trend="c").fit()
    assert [f.intercept, *f.phi] == pytest.approx(res.params, rel=1e-10)
    h = 12
    out = fc.ar_forecast(y, f, h)
    pred = res.get_prediction(start=len(y), end=len(y) + h - 1)
    assert out.point == pytest.approx(pred.predicted_mean, rel=1e-10)
    # statsmodels' sigma_hat² is RSS/n_eff; SimForge's RSS/(n_eff - p - 1): rescale, same plug-in.
    k = math.sqrt(f.n_eff / (f.n_eff - order - 1))
    assert out.sd == pytest.approx(np.asarray(pred.se_mean) * k, rel=1e-9)


def test_ar1_variance_matches_its_closed_form() -> None:
    # Known φ and sigma: Var = sigma²(1 - φ^{2h})/(1 - φ²), the exact h-step variance.
    phi = np.array([0.7])
    psi = fc.psi_weights(phi, 50)
    cum = np.cumsum(psi * psi)
    h = np.arange(1, 51)
    assert cum == pytest.approx((1 - 0.7 ** (2 * h)) / (1 - 0.49), rel=1e-13)


def test_psi_weights_equal_the_recursions_impulse_response() -> None:
    phi = np.array([0.4, -0.3, 0.35])
    psi = fc.psi_weights(phi, 20)
    impulse = fc.ar_points(np.array([0.0, 0.0, 1.0]), 0.0, phi, 19)
    assert psi[1:] == pytest.approx(impulse, rel=1e-12, abs=1e-300)


def test_rank_deficient_orders_are_skipped() -> None:
    line = 2.0 + 0.5 * np.arange(60.0)
    order, aics = fc.select_order(line, 6)
    # y_{t-2} = y_{t-1} - 0.5: order 2 and up are collinear; order 1 fits exactly.
    assert order == 1
    assert aics[1:] == [None] * 5
    assert fc.fit_ar(line, 2) is None
    exact = fc.fit_ar(line, 1)
    assert exact is not None
    assert exact.phi[0] == pytest.approx(1.0, abs=1e-12)
    assert exact.sigma == pytest.approx(0.0, abs=1e-12)
    assert not fc.stationary(exact.phi)
    # A constant window: the first lag duplicates the intercept, so no order is valid.
    assert fc.select_order(np.full(40, 3.0), 4)[0] is None


def test_roots() -> None:
    assert fc.largest_root(np.array([0.5])) == pytest.approx(0.5)
    assert fc.largest_root(np.array([0.5, 0.0, 0.0])) == pytest.approx(0.5)  # trailing zeros
    assert fc.stationary(np.array([0.5, 0.3]))
    assert not fc.stationary(np.array([1.0]))
    assert not fc.stationary(np.array([1.2]))


def test_scale_invariance_near_the_float_limits() -> None:
    y = _series(2, 5, 100)
    for factor in (1e300, 1e-300):
        for method in (fc.mean_method, fc.naive_method, fc.drift_method):
            a, b = method(y, 5), method(y * factor, 5)
            assert b.point == pytest.approx(a.point * factor, rel=1e-12)
            assert b.sd == pytest.approx(a.sd * factor, rel=1e-12)
        fa, fb = fc.fit_ar(y, 2), fc.fit_ar(y * factor, 2)
        assert fa is not None
        assert fb is not None
        assert fb.phi == pytest.approx(fa.phi, rel=1e-12)
        assert fb.sigma == pytest.approx(fa.sigma * factor, rel=1e-12)
