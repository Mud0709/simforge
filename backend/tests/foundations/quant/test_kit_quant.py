"""The kit's maths modules (Q2, Q3) against hand-worked values, published data and independent
methods: numpy's least squares, Python's statistics module, exact fractions with math.comb, and
direct integration of the normal curve."""

from __future__ import annotations

import math
import random
import statistics
from fractions import Fraction
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy import integrate

from simforge.foundations.quant.distributions import model as distributions
from simforge.foundations.quant.distributions.schemas import DistributionsInputs
from simforge.foundations.quant.regression import model as regression
from simforge.foundations.quant.regression.schemas import FoundationsRegressionInputs


def close(x: float, tolerance: float = 1e-12) -> Any:
    return pytest.approx(x, rel=tolerance, abs=0)


# --- Q2: correlation and regression --------------------------------------------------------


def q2(**kw: Any) -> Any:
    run = regression.run(FoundationsRegressionInputs(**kw))
    assert all(c.passed for c in run.checks), run.checks
    return run.result


def test_the_starting_data_by_hand() -> None:
    # Mean x 4.5, mean y 61; Sxx 42, Sxy 151, Syy 830.
    r = q2()
    assert (r.n, r.mean_x, r.mean_y) == (8, 4.5, 61)
    assert r.y_on_x.gradient == close(151 / 42)
    assert r.y_on_x.intercept == close(61 - 4.5 * 151 / 42)
    assert r.x_on_y.gradient == close(151 / 830)
    assert r.r == close(151 / math.sqrt(42 * 830))
    assert r.prediction == close(61 + 151 / 42)
    # What is left after the fit is Syy - Sxy²/Sxx.
    assert r.typical_miss == close(math.sqrt((830 - 151**2 / 42) / 8))
    assert r.inside_data


# Anscombe (1973): four sets with nearly the same line and r, and very different pictures.
ANSCOMBE_X = [10.0, 8.0, 13.0, 9.0, 11.0, 14.0, 6.0, 4.0, 12.0, 7.0, 5.0]
ANSCOMBE = [
    (ANSCOMBE_X, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
    (ANSCOMBE_X, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]),
    (ANSCOMBE_X, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
    (
        [8.0] * 7 + [19.0] + [8.0] * 3,
        [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89],
    ),
]


@pytest.mark.parametrize(("x", "y"), ANSCOMBE)
def test_anscombes_published_values(x: list[float], y: list[float]) -> None:
    r = q2(x=x, y=y)
    # Published to these digits: y = 3.00 + 0.500x, r = 0.816 (0.817 for the last set).
    assert r.y_on_x.intercept == pytest.approx(3.00, abs=0.005)
    assert r.y_on_x.gradient == pytest.approx(0.500, abs=0.0005)
    assert r.r == pytest.approx(0.8165, abs=0.001)


def test_random_data_against_two_other_implementations() -> None:
    rng = random.Random(11)
    for _ in range(300):
        n = rng.randint(3, 60)
        x = [round(rng.uniform(-50, 50), 3) for _ in range(n)]
        y = [round(rng.uniform(-3, 3) * v + rng.gauss(0, 20), 3) for v in x]
        r = q2(x=x, y=y, predict=rng.choice("xy"), known=rng.uniform(-80, 80))
        # The slope of data of this size is lost to rounding at about 1e-13 by either method.
        slope, start = np.linalg.lstsq(np.c_[x, np.ones(n)], np.array(y), rcond=None)[0]
        assert r.y_on_x.gradient == pytest.approx(slope, abs=1e-11)
        assert r.y_on_x.intercept == pytest.approx(start, abs=1e-10)
        back = statistics.linear_regression(y, x)
        assert r.x_on_y.gradient == pytest.approx(back.slope, abs=1e-11)
        assert r.x_on_y.intercept == pytest.approx(back.intercept, abs=1e-10)
        assert r.r == pytest.approx(statistics.correlation(x, y), abs=1e-12)
        assert -1 <= r.r <= 1


def test_the_line_beats_every_other_line() -> None:
    r = q2()
    x, y = FoundationsRegressionInputs().x, FoundationsRegressionInputs().y

    def total(a: float, b: float) -> float:
        return sum((v - a * u - b) ** 2 for u, v in zip(x, y, strict=True))

    best = total(r.y_on_x.gradient, r.y_on_x.intercept)
    rng = random.Random(2)
    for _ in range(500):
        a = r.y_on_x.gradient + rng.uniform(-1, 1)
        assert total(a, r.y_on_x.intercept + rng.uniform(-5, 5)) > best


def test_r_does_not_care_about_units() -> None:
    base = q2(known=5)
    x, y = FoundationsRegressionInputs().x, FoundationsRegressionInputs().y
    moved = q2(x=[60 * v for v in x], y=[100 - v for v in y], known=300)
    assert moved.r == -base.r  # exact: the sums are fractions
    assert moved.y_on_x.gradient == close(-base.y_on_x.gradient / 60)
    assert moved.prediction == close(100 - base.prediction)


def test_level_perfect_and_unrelated_data() -> None:
    flat = q2(y=[5.0] * 8)
    assert (flat.r, flat.r_squared, flat.x_on_y) == (None, None, None)
    assert (flat.y_on_x.gradient, flat.prediction) == (0, 5)
    line = q2(x=[1, 2, 4], y=[7, 5, 1], known=3)  # y = 9 - 2x
    assert (line.r, line.prediction, line.typical_miss) == (-1, 3, 0)
    assert (line.x_on_y.gradient, line.x_on_y.intercept) == (-0.5, 4.5)
    # Decimals are read as typed: with 0.1 as a float the points would miss the line.
    tenths = q2(x=[0.1, 0.2, 0.3], y=[0.3, 0.6, 0.9], known=0.7)
    assert (tenths.r, tenths.y_on_x.gradient, tenths.typical_miss) == (1, 3, 0)
    none = q2(x=[1, 2, 3, 4], y=[2, 1, 1, 2], known=2)
    assert (none.r, none.prediction) == (0, 1.5)


@pytest.mark.parametrize(
    ("known", "inside"), [(1, True), (8, True), (0.999, False), (8.001, False)]
)
def test_inside_the_data_includes_its_ends(known: float, inside: bool) -> None:
    assert q2(known=known).inside_data is inside


@pytest.mark.parametrize(
    ("inputs", "message"),
    [
        ({"x": [1, 2, 3]}, "3 values of x but 8 of y"),
        ({"x": [2.0] * 8}, "every x is the same"),
        ({"y": [2.0] * 8, "predict": "x"}, "predict y instead"),
        ({"x": [1, 2, 3, 4, 5, 6, 7, 1e10]}, "x has 1e\\+10"),
        ({"known": 1e-10}, "the known value has 1e-10"),
        ({"x": [1, 2], "y": [1, 2]}, "at least 3"),
        ({"x": [1, 2, math.nan], "y": [1, 2, 3]}, "finite"),
    ],
)
def test_data_without_a_line_are_refused(inputs: dict[str, Any], message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        FoundationsRegressionInputs(**inputs)


# --- Q3: binomial and normal ---------------------------------------------------------------


def q3(**kw: Any) -> Any:
    run = distributions.run(DistributionsInputs(**kw))
    assert all(c.passed for c in run.checks), run.checks
    return run.result


def test_ten_coins_by_hand() -> None:
    r = q3()
    assert r.probability == close((210 + 252 + 210) / 1024)
    assert (r.mean, r.variance) == (5, 2.5)
    assert r.in_range == [4 <= k <= 6 for k in range(11)]
    assert [sum(b) for b in r.film_bars] == r.film_tries
    assert r.landed == sum(r.film_bars[-1][4:7])


def test_binomial_chances_against_exact_fractions() -> None:
    rng = random.Random(5)
    for seed in range(60):
        n = rng.choice([1, 3, 20, 200, 1000])
        a, b = sorted((rng.randint(0, n), rng.randint(0, n)))
        p = rng.choice([0.5, 0.25, 0.01, 0.875])  # exact in binary, except 0.01
        q = Fraction(p)
        want = sum(math.comb(n, k) * q**k * (1 - q) ** (n - k) for k in range(a, b + 1))
        r = q3(trials=n, chance=p, least=a, most=b, tries=50, seed=seed)
        # scipy's probabilities lose a few digits for n in the hundreds.
        assert r.probability == pytest.approx(float(want), rel=1e-11, abs=1e-300)


def test_normal_chances_against_the_area_under_the_curve() -> None:
    # The 68-95-99.7 rule to four figures.
    for k, want in ((1, 0.6827), (2, 0.9545), (3, 0.9973)):
        r = q3(kind="normal", low=170 - 8 * k, high=170 + 8 * k)
        assert r.probability == pytest.approx(want, abs=5e-5)
        assert (r.z_low, r.z_high) == (-k, k)

    def curve(x: float) -> float:
        return math.exp(-(((x - 3) / 2) ** 2) / 2) / (2 * math.sqrt(2 * math.pi))

    rng = random.Random(8)
    for _ in range(40):
        a, b = sorted((rng.uniform(-6, 12), rng.uniform(-6, 12)))
        want, _ = integrate.quad(curve, a, b, epsabs=0, epsrel=1e-12)
        got = q3(kind="normal", mean=3, spread=2, low=a, high=b, tries=50)
        assert got.probability == pytest.approx(want, rel=1e-10)
    # A far tail keeps its digits on both sides: P(Z > 10) = 7.62e-24.
    for sign in (1, -1):
        far = sorted((sign * 10.0, sign * 40.0))
        tail = q3(kind="normal", mean=0, spread=1, low=far[0], high=far[1])
        assert tail.probability == pytest.approx(7.619853e-24, rel=1e-6)


def test_the_value_with_a_share_below_it() -> None:
    # Tables: z = 1.2816 has 90% below it, z = 1.96 has 97.5%.
    assert q3(kind="normal").value_below == pytest.approx(170 + 8 * 1.281552, abs=1e-5)
    assert q3(kind="normal", mean=0, spread=1, share_below=0.975).value_below == pytest.approx(
        1.959964, abs=1e-6
    )
    assert q3(kind="normal", share_below=0.5).value_below == 170


def test_the_same_luck_twice_and_different_luck_otherwise() -> None:
    assert q3(seed=4) == q3(seed=4)
    assert q3(seed=4).film_bars != q3(seed=6).film_bars


@pytest.mark.parametrize("kind", ["binomial", "normal"])
def test_the_band_holds_as_often_as_it_says(kind: str) -> None:
    """Over 1000 runs of 100 tries the share must be in the band at least 95% of the time. The
    band is discrete, so its true chance is above 0.95; 0.927 is 0.95 less 3.3 standard errors."""
    inside = 0
    for seed in range(1000):
        r = distributions.run(DistributionsInputs(kind=kind, tries=100, seed=seed)).result  # type: ignore[arg-type]
        inside += r.band_low <= r.share <= r.band_high
    assert inside / 1000 > 0.927


def test_four_times_the_tries_halve_the_band() -> None:
    # The page's rule of thumb: the band's width goes as 1/√(tries), within a few percent.
    widths = [q3(tries=n) for n in (1000, 4000, 16000)]
    size = [w.band_high - w.band_low for w in widths]
    assert size[0] / size[1] == pytest.approx(2, rel=0.05)
    assert size[1] / size[2] == pytest.approx(2, rel=0.05)


@pytest.mark.parametrize(("chance", "share"), [(0, 0), (1, 1)])
def test_certain_and_impossible(chance: float, share: float) -> None:
    r = q3(chance=chance, least=10, most=10)
    assert (r.share, r.probability, r.band_low, r.band_high) == (share, share, share, share)
    assert r.sample_standard_deviation == 0


def test_a_broken_sampler_is_caught(monkeypatch: pytest.MonkeyPatch) -> None:
    """The statistical checks must be able to fail: here the coins are slightly unfair."""

    class Unfair:
        def __init__(self, seed: int) -> None:
            self.rng = np.random.Generator(np.random.PCG64(seed))

        def binomial(self, n: int, p: float, size: int) -> Any:
            return self.rng.binomial(n, p + 0.03, size)

        def standard_normal(self, size: int) -> Any:
            return self.rng.standard_normal(size) * 1.05 + 0.05

    monkeypatch.setattr(np.random, "default_rng", Unfair)
    for kind, wrong in (("binomial", {"all_successes"}), ("normal", {"average", "squares"})):
        run = distributions.run(DistributionsInputs(kind=kind, tries=20_000))  # type: ignore[arg-type]
        assert wrong <= {c.id for c in run.checks if not c.passed}


@pytest.mark.parametrize(
    ("inputs", "message"),
    [
        ({"least": 7, "most": 6}, "can't be larger"),
        ({"trials": 5}, "5 trials can't give 6"),
        ({"kind": "normal", "low": 180}, "must be smaller"),
        ({"chance": 1.1}, "less than or equal to 1"),
        ({"tries": 5}, "greater than or equal to 10"),
        ({"seed": 2**53}, "less than or equal to"),
    ],
)
def test_ranges_that_make_no_sense_are_refused(inputs: dict[str, Any], message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        DistributionsInputs(**inputs)


@pytest.mark.parametrize("module", [regression, distributions])
def test_every_response_explains_itself(module: Any) -> None:
    assert module.MODEL_INFO.id == f"quant.foundations.{module.__name__.split('.')[-2]}"
    assert module.ASSUMPTIONS
    assert module.EQUATIONS
    assert module.METHOD_NOTE
