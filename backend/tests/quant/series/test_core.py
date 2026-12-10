"""Series core (roadmap 5.5): loader, transforms, rolling SD, ACF, PACF, Ljung-Box.

References: NIST StRD univariate certified lag-1 autocorrelations; hand-worked fractions; AR(1)
theory with its exact asymptotic variance; statsmodels as an independent implementation;
`statistics.stdev` (exact rational arithmetic inside) per window; 60-digit logarithms."""

from __future__ import annotations

import base64
import math
import statistics
from decimal import Decimal, localcontext
from fractions import Fraction

import numpy as np
import pytest
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.stattools import acf as sm_acf
from statsmodels.tsa.stattools import pacf as sm_pacf

from simforge.quant.data.explore import lag1_autocorrelation
from simforge.quant.data.schemas import Recipe
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import ParseOptions, UploadSource
from simforge.quant.series.autocorrelation import (
    acf,
    bartlett_band,
    default_lags,
    ljung_box,
    ljung_box_lags,
    pacf,
    white_noise_band,
)
from simforge.quant.series.load import load_series
from simforge.quant.series.numerics import is_constant, rounding_floor
from simforge.quant.series.transforms import rolling_sd, transform, window_sd_fsum
from tests.quant.data.test_explore import UNIVARIATE, exact_stats, lre, read_nist

EPS = 2.0**-52


# --- NIST lag 1 ------------------------------------------------------------------------------
@pytest.mark.parametrize("name", UNIVARIATE)
def test_nist_lag1(name: str) -> None:
    certified, data = read_nist(name)
    floats = [float(v) for v in data]
    exact = exact_stats([Fraction(f) for f in floats])["r1"]
    x = np.array(floats)
    r1 = float(acf(x, 1)[1])
    ceiling = lre(float(exact), certified["r1"])
    assert lre(r1, certified["r1"]) >= min(13.0, ceiling - 0.5), ceiling
    assert lre(r1, exact) >= 12.5
    # The explore page's r1 (fsum, gaps skipped) agrees on gap-free data.
    mean = float(sum(Fraction(f) for f in floats) / len(floats))
    old = lag1_autocorrelation(x, np.ones(len(x), dtype=bool), mean).value
    assert old is not None
    assert abs(r1 - old) <= 1e-12


# --- hand-worked -----------------------------------------------------------------------------
HAND = [1, 3, 2, 5, 4, 6]


def _hand_r(k: int) -> Fraction:
    xs = [Fraction(v) for v in HAND]
    m = sum(xs) / len(xs)
    den = sum((v - m) ** 2 for v in xs)
    return sum((xs[t] - m) * (xs[t + k] - m) for t in range(len(xs) - k)) / den


def test_hand_worked_acf_pacf_ljung_box() -> None:
    # mean 3.5; deviations -2.5, -0.5, -1.5, 1.5, 0.5, 2.5; sum of squares 17.5.
    # lag 1: 1.25 + 0.75 - 2.25 + 0.75 + 1.25 = 1.75 -> r1 = 0.1
    # lag 2: 3.75 - 0.75 - 0.75 + 3.75 = 6 -> r2 = 6/17.5 = 12/35
    assert _hand_r(1) == Fraction(1, 10)
    assert _hand_r(2) == Fraction(12, 35)
    x = np.array(HAND, dtype=float)
    r = acf(x, 2)
    assert r[1] == pytest.approx(0.1, abs=1e-15)
    assert r[2] == pytest.approx(12 / 35, abs=1e-15)
    # Yule-Walker for k = 2: phi22 = (r2 - r1^2)/(1 - r1^2).
    r1, r2 = _hand_r(1), _hand_r(2)
    phi22 = (r2 - r1**2) / (1 - r1**2)
    assert pacf(r, 2) == pytest.approx([0.1, float(phi22)], abs=1e-15)
    # Q = n(n+2) (r1^2/(n-1) + r2^2/(n-2)) with n = 6.
    q = 6 * 8 * (r1**2 / 5 + r2**2 / 4)
    got_q, df, p = ljung_box(r, 6, 2)
    assert got_q == pytest.approx(float(q), rel=1e-14)
    assert df == 2
    assert p == pytest.approx(math.exp(-float(q) / 2), rel=1e-12)  # chi-square(2) tail


def test_lag_rules() -> None:
    assert default_lags(1000) == 30
    assert default_lags(20) == 9  # floor(10 log10 20) = 13, clamped to floor(20/2) - 1
    assert ljung_box_lags(200, None) == 10
    assert ljung_box_lags(200, 12) == 24
    assert ljung_box_lags(30, 12) == 6
    assert ljung_box_lags(4, None) == 1
    assert ljung_box_lags(10_000, 400) == 200


def test_bands() -> None:
    assert white_noise_band(100) == pytest.approx(0.1959964, rel=1e-6)
    r = np.array([1.0, 0.5, 0.25])
    assert bartlett_band(r, 100) == pytest.approx([0.1959964, 0.1959964 * math.sqrt(1.5)], rel=1e-6)


# --- AR(1) theory ----------------------------------------------------------------------------
def test_ar1_theory() -> None:
    phi, n = 0.7, 20_000
    rng = np.random.default_rng(20261210)
    e = rng.standard_normal(n + 200)
    x = np.zeros(n + 200)
    for t in range(1, n + 200):
        x[t] = phi * x[t - 1] + e[t]
    x = x[200:]
    r = acf(x, 10)
    for k in range(1, 11):
        # Exact asymptotic variance of r_k for an AR(1) (Bartlett's formula summed in closed
        # form); ten comparisons at 4 standard errors.
        var = ((1 + phi**2) * (1 - phi ** (2 * k)) / (1 - phi**2) - 2 * k * phi ** (2 * k)) / n
        assert abs(r[k] - phi**k) <= 4 * math.sqrt(var), k
    p = pacf(r, 10)
    assert p[1:] == pytest.approx(np.zeros(9), abs=4 / math.sqrt(n))


# --- statsmodels -----------------------------------------------------------------------------
@pytest.mark.parametrize("offset", [0.0, 1e3])
def test_against_statsmodels(offset: float) -> None:
    rng = np.random.default_rng(7)
    x = offset + np.cumsum(rng.standard_normal(500)) * 0.1 + rng.standard_normal(500)
    r = acf(x, 40)
    assert r == pytest.approx(sm_acf(x, nlags=40, fft=False), abs=1e-12)
    assert pacf(r, 40) == pytest.approx(sm_pacf(x, nlags=40, method="ldb")[1:], abs=1e-12)
    h = ljung_box_lags(500, 12)
    q, df, p = ljung_box(r, 500, h)
    ref = acorr_ljungbox(x, lags=[h])
    assert q == pytest.approx(float(ref["lb_stat"].iloc[0]), rel=1e-9)
    assert p == pytest.approx(float(ref["lb_pvalue"].iloc[0]), rel=1e-9)
    assert df == h


# --- transforms ------------------------------------------------------------------------------
def test_transforms_by_hand() -> None:
    x = np.array([100.0, 110.0, 99.0])
    assert transform(x, "difference").tolist() == [10.0, -11.0]
    assert transform(x, "simple_return") == pytest.approx([0.1, -0.1], abs=1e-17)
    assert transform(x, "log_return") == pytest.approx([math.log(1.1), math.log(0.9)], rel=1e-15)
    assert transform(x, "log").tolist() == [math.log(v) for v in x]
    assert transform(x, "none").tolist() == x.tolist()


def test_small_returns_are_accurate() -> None:
    # Returns of about 1e-6: against exact Fractions and 60-digit logarithms.
    rng = np.random.default_rng(3)
    p = 100.0 + rng.standard_normal(1000)
    x = p * (1.0 + 1e-6 * rng.standard_normal(1000))
    prices = np.empty(2000)
    prices[0::2], prices[1::2] = p, x
    simple = transform(prices, "simple_return")[0::2]
    logged = transform(prices, "log_return")[0::2]
    with localcontext() as ctx:
        ctx.prec = 60
        for i in range(1000):
            exact = Fraction(float(x[i])) / Fraction(float(p[i])) - 1
            assert abs(Fraction(float(simple[i])) - exact) <= abs(exact) * Fraction(EPS)
            ln = (Decimal(float(x[i])) / Decimal(float(p[i]))).ln()
            assert abs(Decimal(float(logged[i])) - ln) <= abs(ln) * Decimal(4 * EPS)


def test_overflowing_difference_is_infinite() -> None:
    assert np.isinf(transform(np.array([1.7e308, -1.7e308]), "difference")).all()


@pytest.mark.parametrize(
    ("levels", "kind"),
    [
        (2.0 ** np.arange(60), "log_return"),
        (3.0 * 1.01 ** np.arange(60), "log_return"),  # scatter ~45 eps of the return itself
        (3.0 * 1.0001 ** np.arange(60), "simple_return"),
        (3.0 + 0.1 * np.arange(60), "difference"),  # SD 2.4e-15 from the levels' rounding
        (np.full(30, 0.1), "none"),
        (np.exp(np.full(30, 0.7)), "log"),
    ],
)
def test_constant_to_the_input_rounding(levels: np.ndarray, kind: str) -> None:
    # Exact geometric and arithmetic series stored as doubles: the transformed values scatter
    # only by the levels' rounding (about eps·|x| each), which rounding_floor bounds.
    y = transform(levels, kind)  # type: ignore[arg-type]
    assert is_constant(y, rounding_floor(levels, kind))


def test_real_variation_is_not_constant() -> None:
    x = 100.0 * np.exp(np.cumsum(1e-6 * np.random.default_rng(8).standard_normal(60)))
    assert not is_constant(transform(x, "log_return"), rounding_floor(x, "log_return"))
    assert not is_constant(np.array([1.0, 1.0 + 2**-40, 1.0]))


# --- rolling SD ------------------------------------------------------------------------------
@pytest.mark.parametrize("offset", [0.0, 1e6, 1e12])
def test_rolling_sd_against_statistics(offset: float) -> None:
    rng = np.random.default_rng(11)
    x = offset + rng.standard_normal(300)
    w = 25
    out = rolling_sd(x, w)
    assert np.isnan(out[: w - 1]).all()
    for t in range(w - 1, 300):
        ref = statistics.stdev(x[t - w + 1 : t + 1].tolist())  # exact rational inside
        # Corrected two-pass on power-of-two-scaled values: the second pass removes the mean's
        # rounding, leaving a few eps relative (measured 1.2e-16 up to offset 1e12).
        assert out[t] == pytest.approx(ref, rel=1e-13), t
    assert window_sd_fsum(x[-w:]) == pytest.approx(statistics.stdev(x[-w:].tolist()), rel=1e-13)


def test_rolling_sd_extremes() -> None:
    big = np.array([1e300, -1e300, 2e300, 0.0])
    assert rolling_sd(big, 2)[1] == pytest.approx(math.sqrt(2) * 1e300, rel=1e-15)
    tiny = np.array([5e-324, 1e-323, 0.0, 5e-324])
    assert np.isfinite(rolling_sd(tiny, 2)[1:]).all()


# --- loader ----------------------------------------------------------------------------------
def _table(csv: bytes):  # type: ignore[no-untyped-def]
    source = UploadSource(kind="upload", content_base64=base64.b64encode(csv).decode())
    return load_table(source, ParseOptions(), Recipe(steps=[]))[1]


def test_loader_orders_by_date() -> None:
    t = _table(b"d,x\n2024-01-03,3\n2024-01-01,1\n2024-01-02,2\n")
    s = load_series(t, "x", "d")
    assert s.values.tolist() == [1.0, 2.0, 3.0]
    assert s.source_rows.tolist() == [2, 3, 1]
    assert (s.position, s.time_position) == (1, 0)
    plain = load_series(t, "x", None)
    assert plain.values.tolist() == [3.0, 1.0, 2.0]
    assert plain.dates is None


@pytest.mark.parametrize(
    ("csv", "message"),
    [
        (
            b"d,x\n2024-01-01,1\nNA,2\n2024-01-03,3\n",
            "1 row(s) have no valid date in 'd' (first: data row 2)",
        ),
        (
            b"d,x\n2024-01-01,1\n2024-01-01,2\n2024-01-03,3\n",
            "1 row(s) repeat an earlier date in 'd' (first: data row 2)",
        ),
        (
            b"d,x\n2024-01-01,1\n2024-01-02,NA\n2024-01-03,NA\n",
            "2 row(s) have no value in 'x' (first: data row 2)",
        ),
    ],
)
def test_loader_refuses_gaps(csv: bytes, message: str) -> None:
    with pytest.raises(DatasetError) as err:
        load_series(_table(csv), "x", "d")
    assert message in str(err.value)
    assert "never bridges" in str(err.value)


def test_loader_refusals() -> None:
    t = _table(b"d,x,s\n2024-01-01,1,a\n2024-01-02,2,b\n")
    with pytest.raises(DatasetError, match="no column named"):
        load_series(t, "y", None)
    with pytest.raises(DatasetError, match="not numeric"):
        load_series(t, "s", None)
    with pytest.raises(DatasetError, match="not a date column"):
        load_series(t, "x", "x")
