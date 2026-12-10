"""ADF, KPSS and STL wrappers (roadmap 5.5).

References: our own OLS (5.4) for the Dickey-Fuller statistic at lag 0; seeded size and power
counts against binomial bounds; a noiseless line plus a centred season for STL; degenerate and
extreme series that must not crash."""

from __future__ import annotations

import numpy as np
import pytest
from scipy import stats
from statsmodels.tsa.stattools import adfuller

from simforge.quant.series.autocorrelation import acf, ljung_box
from simforge.quant.series.decompose import stl
from simforge.quant.series.stationarity import (
    UNAVAILABLE,
    Adf,
    Kpss,
    adf,
    adf_maxlag,
    joint_reading,
    kpss_rejects,
    kpss_test,
)
from simforge.quant.stats.ols import fit

# Binomial 99.9 % band around 5 % for 2,000 replications: 3.45 % to 6.65 %.
REPS = 2000
LOW, HIGH = (stats.binom.ppf(q, REPS, 0.05) / REPS for q in (0.0005, 0.9995))


def _ar1(rng: np.random.Generator, n: int, phi: float) -> np.ndarray:
    e = rng.standard_normal(n + 100)
    x = np.zeros(n + 100)
    for t in range(1, n + 100):
        x[t] = phi * x[t - 1] + e[t]
    return x[100:]


def test_band() -> None:
    assert (round(LOW, 4), round(HIGH, 4)) == (0.0345, 0.0665)


@pytest.mark.parametrize("deterministic", ["c", "ct"])
def test_dickey_fuller_at_lag_0_is_our_ols_t(deterministic: str) -> None:
    rng = np.random.default_rng(5)
    x = np.cumsum(rng.standard_normal(300))
    res = adfuller(x, maxlag=0, autolag=None, regression=deterministic, result_object=True)
    predictors = x[:-1, None]
    if deterministic == "ct":
        predictors = np.column_stack([x[:-1], np.arange(1.0, 300.0)])
    ours = fit(predictors, np.diff(x), True)
    assert ours.t[1] == pytest.approx(res.statistic, rel=1e-12)


def test_adf_maxlag_rule() -> None:
    assert adf_maxlag(100, "c") == 12
    assert adf_maxlag(50_000, "c") == 24
    assert adf_maxlag(50, "c") == 11  # ceil(12·0.5^0.25) = 11 <= 25 - 1 - 1
    assert adf_maxlag(20, "ct") == 7  # statsmodels' cap: 10 - 2 - 1
    for n in range(50, 54):
        for det in ("c", "ct"):
            assert adf(np.cumsum(np.random.default_rng(n).standard_normal(n)), det).statistic


def test_size_under_the_null() -> None:
    # Seeded; each count within the binomial 99.9 % band around 5 %: a correct test fails this
    # about 1 time in 1,000 per count.
    rng = np.random.default_rng(20261211)
    n = 200
    hits = {"adf0": 0, "kpss_c": 0, "kpss_ct": 0, "ljung_box": 0}
    # No warning is suppressed: none may reach pytest.
    for _ in range(REPS):
        walk = np.cumsum(rng.standard_normal(n))
        # The wrapper always searches lags by AIC, so this checks statsmodels' p-value
        # surface at lag 0 directly; the wrapper's AIC size is stated as observed.
        r = adfuller(walk, maxlag=0, autolag=None, regression="c", result_object=True)
        hits["adf0"] += r.pvalue < 0.05
        noise = rng.standard_normal(n)
        kp = kpss_test(noise, "c")
        hits["kpss_c"] += kp.p_bound == "below" or (kp.p_value is not None and kp.p_value < 0.05)
        hits["ljung_box"] += ljung_box(acf(noise, 10), n, 10)[2] < 0.05
        trend = rng.standard_normal(n) + 0.1 * np.arange(n)
        kt = kpss_test(trend, "ct")
        hits["kpss_ct"] += kt.p_bound == "below" or (kt.p_value is not None and kt.p_value < 0.05)
    # Four counts at 99.9 %: a family-wise false-fail rate of about 0.4 % for a new seed.
    for name, count in hits.items():
        assert LOW <= count / REPS <= HIGH, (name, count)


def test_power_by_construction() -> None:
    # 200 replications, n = 2,000: ADF rejects at least 95 % on a stationary AR(1) (phi 0.5)
    # and KPSS at most 12 % (a binomial bound above 5 %); the reverse on a random walk.
    rng = np.random.default_rng(42)
    reps, n = 200, 2000
    a_ar = k_ar = a_rw = k_rw = 0

    def rejects(a: Adf) -> bool:
        return a.p_below is not None or (a.p_value is not None and a.p_value < 0.05)

    for _ in range(reps):
        x = _ar1(rng, n, 0.5)
        a_ar += rejects(adf(x, "c"))
        k_ar += bool(kpss_rejects(kpss_test(x, "c")))
        w = np.cumsum(rng.standard_normal(n))
        a_rw += rejects(adf(w, "c"))
        k_rw += bool(kpss_rejects(kpss_test(w, "c")))
    assert a_ar >= 0.95 * reps
    assert k_ar <= 0.12 * reps
    assert k_rw >= 0.90 * reps
    assert a_rw <= 0.12 * reps


def test_kpss_bounds_outside_its_table() -> None:
    rng = np.random.default_rng(1)
    walk = kpss_test(np.cumsum(rng.standard_normal(500)), "c")
    assert (walk.p_value, walk.p_bound) == (None, "below")
    flat = kpss_test(np.tile([1.0, -1.0], 250), "c")
    assert (flat.p_value, flat.p_bound) == (None, "above")


def test_joint_reading_cells() -> None:
    def a(p: float) -> Adf:
        return Adf(-1.0, p, 0, 1, {}, None)

    def k(p: float | None, bound: str | None = None) -> Kpss:
        return Kpss(0.1, p, bound, 1, {}, None)  # type: ignore[arg-type]

    assert joint_reading(a(0.01), k(0.08)) == "stationary"
    assert joint_reading(a(0.5), k(None, "below")) == "unit_root"
    assert joint_reading(a(0.01), k(0.02)) == "conflicting"
    assert joint_reading(a(0.5), k(None, "above")) == "inconclusive"
    assert joint_reading(Adf(None, None, None, 1, {}, UNAVAILABLE), k(0.5)) is None
    assert joint_reading(Adf(-30.0, None, 0, 1, {}, None, 0.001), k(0.5)) == "stationary"


def test_adf_p_beyond_mackinnon_is_a_bound() -> None:
    # White noise of 500 values: the DF statistic is about -22, beyond MacKinnon's smallest
    # tabulated value with a constant (about -19), where statsmodels returns p = 0 exactly.
    x = np.random.default_rng(3).standard_normal(500)
    a = adf(x, "c")
    assert a.statistic is not None
    assert a.statistic < -19
    assert (a.p_value, a.p_below) == (None, 0.001)
    # An explosive series: the statistic is far above the table, where statsmodels returns 1.
    grow = np.exp(0.05 * np.arange(200)) + np.random.default_rng(3).standard_normal(200)
    b = adf(grow, "c")
    assert b.statistic is not None
    assert b.statistic > 3
    assert (b.p_value, b.p_above) == (None, 0.99)
    assert joint_reading(b, Kpss(1.0, None, "below", 5, {}, None)) == "unit_root"


@pytest.mark.parametrize(
    "x",
    [
        np.arange(100.0),
        np.exp(np.arange(100.0) / 10),
        np.cumsum(np.random.default_rng(2).standard_normal(200)) * 1e160,
        np.cumsum(np.random.default_rng(2).standard_normal(200)) * 1e-160,
        np.cumsum(np.random.default_rng(2).standard_normal(200)) * 5e-320,
    ],
    ids=["line", "exponential", "huge", "tiny", "subnormal"],
)
@pytest.mark.parametrize("deterministic", ["c", "ct"])
def test_degenerate_and_extreme_series_never_crash(x: np.ndarray, deterministic: str) -> None:
    a = adf(x, deterministic)
    k = kpss_test(x, deterministic)
    for value in (a.statistic, a.p_value, k.statistic, k.p_value):
        assert value is None or np.isfinite(value)
    assert (a.statistic is None) == (a.note == UNAVAILABLE)
    assert (k.statistic is None) == (k.note == UNAVAILABLE)


@pytest.mark.parametrize("factor", [1e160, 1e-160, 5e-320])
@pytest.mark.parametrize("deterministic", ["c", "ct"])
def test_scaling_makes_extreme_series_testable(factor: float, deterministic: str) -> None:
    # Both statistics are scale-free; the power-of-two scaling must make them computable and
    # equal to the unscaled ones. Values near 1e-318 keep about 17 bits (about 5 digits), so
    # the tolerance is 1e-4 relative.
    walk = np.cumsum(np.random.default_rng(2).standard_normal(200))
    for test in (adf, kpss_test):
        plain = test(walk, deterministic)  # type: ignore[operator]
        extreme = test(walk * factor, deterministic)  # type: ignore[operator]
        assert extreme.statistic is not None
        assert extreme.statistic == pytest.approx(plain.statistic, rel=1e-4)


def test_stl_recovers_a_line_and_a_centred_season() -> None:
    t = np.arange(120.0)
    season = np.tile([3, 1, -2, 0, 2, -1, -3, 1, 0, 2, -1, -2.0], 10)  # sums to 0
    d = stl(5 + 0.3 * t + season, 12, robust=False)
    # LOESS fits of degree 1 reproduce a line and constant sub-series; with jumps the
    # interpolation between evaluated points is linear too. 1e-11 allows other CPUs.
    assert d.trend == pytest.approx(5 + 0.3 * t, abs=1e-11)
    assert d.seasonal == pytest.approx(season, abs=1e-11)
    assert np.max(np.abs(d.remainder)) <= 1e-11


def test_stl_adds_up_and_rescales() -> None:
    x = 1e200 * (np.sin(np.arange(200) / 3) + np.random.default_rng(4).standard_normal(200))
    d = stl(x, 7, robust=True)
    assert np.max(np.abs(d.trend + d.seasonal + d.remainder - x)) <= 64 * 2**-52 * np.max(np.abs(x))
