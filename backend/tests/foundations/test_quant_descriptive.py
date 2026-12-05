"""IB Foundations Q1 (describing data): tests against independent references.

References: values worked by hand (shown in comments), closed forms for the data 1..n, the
definitions applied to small sets, and Python's ``statistics`` module run on exact
fractions (an independent implementation of the median, the variances and the type 7
"inclusive" quantiles). None of the expected values comes from the code under test.
"""

from __future__ import annotations

import math
import random
import statistics
from decimal import Decimal, localcontext
from fractions import Fraction
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from simforge.foundations.quant.descriptive import model
from simforge.foundations.quant.descriptive.schemas import DescriptiveRequest

URL = "/api/v1/foundations/quant/descriptive/run"


def run(
    values: list[float], scale: float = 1.0, shift: float = 0.0
) -> model.DescriptiveComputation:
    return model.run(DescriptiveRequest(values=values, scale=scale, shift=shift))


U = 2.0**-53


def exact_sqrt(q: Fraction) -> Decimal:
    """sqrt of an exact rational to 60 digits: an independent reference for sigma and s."""
    with localcontext() as ctx:
        ctx.prec = 60
        return (Decimal(q.numerator) / Decimal(q.denominator)).sqrt()


def assert_sd_close(reported: float, variance: Fraction) -> None:
    # sqrt of the correctly rounded variance, then rounded: within 1.5u (first order) of the
    # exact sd while the variance is a normal number; 2u allows the second-order terms.
    ref = exact_sqrt(variance)
    assert abs(Decimal(reported) - ref) <= Decimal(2 * U) * ref


def all_checks_pass(r: model.DescriptiveComputation) -> bool:
    return all(c.passed for c in r.checks)


# --- Worked by hand -------------------------------------------------------------------------


def test_even_set_worked_by_hand() -> None:
    # 12 15 15 17 18 | 20 21 23 24 41: sum 206, mean 20.6; median (18 + 20) / 2 = 19.
    # IB: Q1 = median(12 15 15 17 18) = 15, Q3 = median(20 21 23 24 41) = 23, IQR 8,
    # fences 15 - 12 = 3 and 23 + 12 = 35, so 41 is an outlier; whiskers 12 and 24.
    # Type 7: h = 9/4 = 2.25 -> 15 + 0.25 (17 - 15) = 15.5; h = 6.75 -> 21 + 0.75 (2) = 22.5.
    # Squared deviations sum to 590.4 (sum x^2 = 4834, n mean^2 = 4243.6), so
    # sigma^2 = 59.04 and s^2 = 65.6.
    r = run([41, 12, 15, 23, 15, 17, 24, 18, 21, 20])
    assert (r.mean, r.median, r.modes, r.mode_count) == (20.6, 19.0, [15.0], 2)
    assert (r.min, r.max, r.range) == (12.0, 41.0, 29.0)
    assert (r.ib.q1, r.ib.q3, r.ib.iqr) == (15.0, 23.0, 8.0)
    assert (r.ib.lower_fence, r.ib.upper_fence, r.ib.outliers) == (3.0, 35.0, [41.0])
    assert (r.ib.whisker_low, r.ib.whisker_high) == (12.0, 24.0)
    assert (r.interpolated.q1, r.interpolated.q3, r.interpolated.iqr) == (15.5, 22.5, 7.0)
    # Exact rationals rounded once: equal to the correctly rounded decimal values.
    assert r.ib.variance == 59.04
    assert r.interpolated.variance == 65.6
    assert r.ib.standard_deviation == math.sqrt(59.04)
    assert r.sorted_values == [12, 15, 15, 17, 18, 20, 21, 23, 24, 41]
    assert all_checks_pass(r)


def test_odd_set_leaves_the_median_out_of_both_halves() -> None:
    # 1 3 5 [7] 9 11 13: halves 1 3 5 and 9 11 13, so Q1 = 3, Q3 = 11 (IB).
    # Type 7: h = 1.5 -> 3 + 0.5 (5 - 3) = 4; h = 4.5 -> 9 + 0.5 (11 - 9) = 10.
    r = run([13, 1, 11, 3, 9, 5, 7])
    assert r.median == 7.0
    assert (r.ib.q1, r.ib.q3) == (3.0, 11.0)
    assert (r.interpolated.q1, r.interpolated.q3) == (4.0, 10.0)
    assert r.modes == []
    assert r.mode_count == 1


def test_two_values() -> None:
    # Halves are [x1] and [x2]; sigma = half the gap; s = gap / sqrt 2.
    r = run([3.0, 7.0])
    assert (r.median, r.ib.q1, r.ib.q3) == (5.0, 3.0, 7.0)
    assert (r.interpolated.q1, r.interpolated.q3) == (4.0, 6.0)
    assert r.ib.standard_deviation == 2.0
    assert r.interpolated.variance == 8.0


def test_three_values() -> None:
    # 2 [4] 9: halves [2] and [9].
    r = run([9.0, 2.0, 4.0])
    assert (r.ib.q1, r.median, r.ib.q3) == (2.0, 4.0, 9.0)


def test_identical_values_have_no_spread() -> None:
    r = run([0.1, 0.1, 0.1])
    assert r.mean == 0.1
    assert r.ib.standard_deviation == 0.0
    assert r.interpolated.standard_deviation == 0.0
    assert r.ib.iqr == 0.0
    assert r.ib.outliers == []
    assert r.modes == [0.1]
    assert r.mode_count == 3
    assert all_checks_pass(r)


def test_modes_tie_and_none() -> None:
    assert run([1, 2, 2, 3, 3, 4]).modes == [2.0, 3.0]
    assert run([1, 2, 3, 4]).modes == []


# --- Closed forms ----------------------------------------------------------------------------


@pytest.mark.parametrize("n", [2, 3, 4, 7, 8, 100, 999, 1000])
def test_integers_one_to_n(n: int) -> None:
    # mean (n + 1)/2, sigma^2 = (n^2 - 1)/12, s^2 = n(n + 1)/12: standard results.
    r = run([float(k) for k in range(n, 0, -1)])
    assert r.mean == (n + 1) / 2
    assert r.median == (n + 1) / 2
    assert r.ib.variance == float(Fraction(n * n - 1, 12))
    assert r.interpolated.variance == float(Fraction(n * (n + 1), 12))
    if n % 4 == 0:
        k = n // 4  # halves are 1..2k and 2k+1..4k, each of even length 2k
        assert (r.ib.q1, r.ib.q3) == (k + 0.5, 3 * k + 0.5)
    assert all_checks_pass(r)


# --- Outlier fences --------------------------------------------------------------------------


def test_a_value_on_the_fence_is_not_an_outlier() -> None:
    # 1..7 and X >= 7: Q1 = 2.5, Q3 = median(5 6 7 X) = 6.5, IQR 4, upper fence 12.5.
    on = run([1, 2, 3, 4, 5, 6, 7, 12.5])
    assert on.ib.upper_fence == 12.5
    assert on.ib.outliers == []
    assert on.ib.whisker_high == 12.5
    beyond = run([1, 2, 3, 4, 5, 6, 7, math.nextafter(12.5, 13)])
    assert beyond.ib.outliers == [math.nextafter(12.5, 13)]
    assert beyond.ib.whisker_high == 7.0


def test_low_outliers() -> None:
    # -50 1 2 3 | 4 5 6 7 (n = 8): Q1 = 1.5, Q3 = 5.5, IQR 4, lower fence -4.5.
    r = run([-50, 1, 2, 3, 4, 5, 6, 7])
    assert r.ib.lower_fence == -4.5
    assert r.ib.outliers == [-50.0]
    assert r.ib.whisker_low == 1.0


def test_fence_uses_the_decimals_as_written() -> None:
    # Sorted 0.1 0.1 0.1 0.3 0.3 0.3 0.6 (n = 7), median 0.3, halves 0.1 0.1 0.1 and
    # 0.3 0.3 0.6: Q1 = 0.1, Q3 = 0.3, IQR 0.2, upper fence
    # 0.3 + 1.5 (0.2) = 0.6 exactly in decimals, so 0.6 is on the fence: not an outlier.
    # (In binary the doubles nearest 0.1 and 0.3 put the fence just below the double 0.6.)
    on = run([0.1, 0.1, 0.1, 0.3, 0.3, 0.3, 0.6])
    assert on.ib.upper_fence == 0.6
    assert on.ib.outliers == []
    above = math.nextafter(0.6, 1.0)
    assert run([0.1, 0.1, 0.1, 0.3, 0.3, 0.3, above]).ib.outliers == [above]
    # The binary reading would disagree, which is why the decimals are used:
    assert Fraction(0.6) > Fraction(0.3) + Fraction(3, 2) * (Fraction(0.3) - Fraction(0.1))


def test_decimal_sums_are_exact() -> None:
    # 0.1, 0.2, 0.3, 0.4: mean exactly 0.25 and sigma^2 exactly 0.0125 (= 0.05 / 4).
    r = run([0.1, 0.2, 0.3, 0.4])
    assert r.mean == 0.25
    assert r.ib.variance == 0.0125


# --- Independent implementation: the statistics module on exact fractions --------------------


def _random_sets() -> list[list[float]]:
    rng = random.Random(20261205)  # fixed seed: the sets are fixed test data
    sets: list[list[float]] = []
    for n in (2, 3, 5, 10, 31, 200, 1000):
        sets.append([rng.uniform(-100, 100) for _ in range(n)])
        sets.append([round(rng.gauss(50, 10)) for _ in range(n)])  # integers with ties
        sets.append([1e12 - rng.random() * 1e-3 for _ in range(n)])  # tiny spread, big mean
        sets.append([rng.choice([-1, 1]) * 10 ** rng.uniform(-99.9, 12) for _ in range(n)])
    return sets


@pytest.mark.parametrize("values", _random_sets())
def test_matches_the_statistics_module_on_exact_fractions(values: list[float]) -> None:
    exact = [Fraction(repr(v)) for v in values]  # each value as the decimal it was written as
    r = run(values)
    assert r.mean == float(statistics.mean(exact))
    assert r.median == float(statistics.median(exact))
    pvar = statistics.pvariance(exact)
    var = statistics.variance(exact)
    assert isinstance(pvar, Fraction)
    assert isinstance(var, Fraction)  # exact, not rounded
    assert r.ib.variance == float(pvar)
    assert r.interpolated.variance == float(var)
    assert_sd_close(r.ib.standard_deviation, pvar)
    assert_sd_close(r.interpolated.standard_deviation, var)
    q = statistics.quantiles(exact, n=4, method="inclusive")
    assert (r.interpolated.q1, r.interpolated.q3) == (float(q[0]), float(q[2]))
    # IB quartiles: the median (statistics module) of each half.
    s = sorted(exact)
    n = len(s)
    lower, upper = s[: n // 2], s[n - n // 2 :]
    assert r.ib.q1 == float(statistics.median(lower))
    assert r.ib.q3 == float(statistics.median(upper))
    assert all_checks_pass(r)


# --- Transformations -------------------------------------------------------------------------


@pytest.mark.parametrize(("scale", "shift"), [(1, 0), (2, 5), (-2, 3), (0.1, -7.3), (0, 4)])
def test_transformation_rules(scale: float, shift: float) -> None:
    values = [12, 15, 15, 17, 18, 20, 21, 23, 24, 41]
    r = run(values, scale, shift)
    # Independent: transform exactly, then statistics module on the result.
    a, b = Fraction(repr(float(scale))), Fraction(repr(float(shift)))
    y = sorted(a * Fraction(v) + b for v in values)
    assert r.transformed.mean == float(statistics.mean(y))
    assert r.transformed.median == float(statistics.median(y))
    assert r.transformed.q1 == float(statistics.median(y[:5]))
    assert r.transformed.q3 == float(statistics.median(y[5:]))
    assert_sd_close(r.transformed.standard_deviation, statistics.pvariance(y))
    assert r.predicted == r.transformed
    assert all_checks_pass(r)


def test_negative_scale_swaps_the_quartiles() -> None:
    # Q1 = 15, Q3 = 23; y = -x: the new Q1 is -23 and the new Q3 is -15.
    r = run([12, 15, 15, 17, 18, 20, 21, 23, 24, 41], -1.0, 0.0)
    assert (r.transformed.q1, r.transformed.q3) == (-23.0, -15.0)
    assert r.transformed.iqr == 8.0


# --- Per-run checks catch a wrong result -----------------------------------------------------


def test_checks_fail_when_a_statistic_is_wrong() -> None:
    from simforge.foundations.quant.descriptive import statistics as st

    xs = [1.0, 2.0, 3.0, 4.0, 10.0]
    s = st.summarise([Fraction(x) for x in xs])
    bad = st.ExactSummary(**{**{f: getattr(s, f) for f in s.__slots__}, "mean": s.mean + 1})
    t = st.summarise([Fraction(2 * x) for x in xs])
    checks = {c.id: c for c in model.per_run_checks(xs, bad, t, Fraction(2), Fraction(0))}
    assert checks["mean_fsum"].passed is False
    assert checks["transform_location"].passed is False


# --- Boundaries ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {"values": [1.0]},
        {"values": []},
        {"values": [1.0, 1.0e13]},
        {"values": [1.0] * 1001},
        {"values": [1.0, 2.0], "scale": 1001.0},
        {"values": [1.0, 2.0], "shift": 2e12},
        {"values": [1.0, float("nan")]},
        {"values": [1.0, float("inf")]},
        {"values": [1.0, 9.9e-101]},
        {"values": [0.0, -5e-324]},
        {"values": [1.0, 2.0], "scale": 1e-320},
        {"values": [1.0, 2.0], "shift": -1e-200},
    ],
)
def test_invalid_requests_are_rejected(body: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        DescriptiveRequest.model_validate(body)


def test_the_largest_allowed_inputs_run() -> None:
    values = [1e12 if k % 2 else -1e12 for k in range(1000)]
    r = run(values, -1000.0, 1e12)
    assert r.ib.standard_deviation == 1e12
    assert all_checks_pass(r)


def test_the_smallest_allowed_magnitudes_keep_every_bound() -> None:
    # 1e-100 and 3e-100: sigma is exactly 1e-100 (half the gap); the variance 1e-200 is normal.
    r = run([1e-100, 3e-100, 0.0], 1e-100, 1e-100)
    assert_sd_close(
        r.ib.standard_deviation,
        statistics.pvariance([Fraction("1e-100"), Fraction("3e-100"), Fraction(0)]),
    )
    assert all_checks_pass(r)
    two = run([1e-100, 3e-100])
    assert two.ib.standard_deviation == 1e-100
    assert all_checks_pass(two)


def test_error_message_shows_the_value_as_sent() -> None:
    with pytest.raises(ValidationError, match=r"1000000000000\.1"):
        DescriptiveRequest(values=[1.0, 1000000000000.1])


def test_api_runs_and_records(client: TestClient) -> None:
    body = {"values": [41, 12, 15, 23, 15, 17, 24, 18, 21, 20], "scale": 2, "shift": 1}
    res = client.post(URL, json=body)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["model"]["id"] == "quant.foundations.descriptive"
    assert data["ib"]["outliers"] == [41.0]
    assert data["metadata"]["experiment_saved"] is True
    assert all(c["passed"] for c in data["checks"])
    assert client.post(URL, json={"values": [1]}).status_code == 422
