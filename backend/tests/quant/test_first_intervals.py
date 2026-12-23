"""The first 100 intervals of each coverage simulation, against scipy's own intervals of the same
draws where it has them, and against the counts they must add up to."""

from __future__ import annotations

import math

import numpy as np
import pytest
from scipy import stats

from simforge.quant.backtest import sharpe_coverage
from simforge.quant.series import forecast_coverage
from simforge.quant.stats import coverage, ols_coverage
from simforge.quant.stats.first_intervals import SHOWN, FirstIntervals
from tests.approx import rel_approx

# With exactly SHOWN replications the kept intervals are all of them, so their hits are the count.


def _consistent(first: list[FirstIntervals], hits: dict[str, int]) -> None:
    for f in first:
        assert len(f.low) == len(f.high) == len(f.contains) == SHOWN
        assert sum(f.contains) == hits[f.method]
        for low, high, inside in zip(f.low, f.high, f.contains, strict=True):
            assert (low <= f.truth <= high) == inside


def test_correlation_intervals_are_scipys_on_the_same_samples() -> None:
    res = coverage.simulate(0.5, 20, SHOWN, 0.95, "normal", 7)
    assert res.spearman_hits is not None
    _consistent(res.first, {"pearson": res.pearson_hits, "spearman": res.spearman_hits})
    pearson = res.first[0]
    assert (pearson.method, pearson.truth) == ("pearson", 0.5)
    rng = np.random.default_rng(7)
    z1, z2 = rng.standard_normal((SHOWN, 20)), rng.standard_normal((SHOWN, 20))
    y = 0.5 * z1 + math.sqrt(0.75) * z2
    for k in (0, 41, 99):
        ci = stats.pearsonr(z1[k], y[k]).confidence_interval(0.95)
        # The same Fisher formula in two codes: a few rounded operations, amplified by
        # 1/(1 - r^2) in atanh, which stays below 100 here.
        assert pearson.low[k] == rel_approx(ci.low, 1e-12)
        assert pearson.high[k] == rel_approx(ci.high, 1e-12)


def test_no_spearman_intervals_when_its_truth_is_unknown() -> None:
    res = coverage.simulate(0.5, 20, SHOWN, 0.95, "t3", 7)
    assert [f.method for f in res.first] == ["pearson"]


def test_slope_intervals_are_scipys_on_the_same_samples() -> None:
    res = ols_coverage.simulate(30, SHOWN, 0.9, "unequal", 11)
    _consistent(res.first, res.hits)
    classical, robust = res.first
    assert (classical.method, robust.method, classical.truth) == ("classical", "HC3", 2.0)
    rng = np.random.default_rng(11)
    x = np.sort(rng.lognormal(0.0, ols_coverage.DESIGN_SIGMA, 30))
    y = ols_coverage.TRUE_INTERCEPT + 2.0 * x + rng.standard_normal((SHOWN, 30)) * x
    q = float(stats.t.ppf(0.95, 28))
    for k in (0, 50, 99):
        fit = stats.linregress(x, y[k])
        # Two least-squares codes on a well-conditioned design (30 points, one regressor).
        assert classical.low[k] == rel_approx(fit.slope - q * fit.stderr, 1e-10)
        assert classical.high[k] == rel_approx(fit.slope + q * fit.stderr, 1e-10)


@pytest.mark.parametrize("scenario", ["random_walk", "ar1"])
def test_forecast_intervals_are_measured_from_the_value_that_came(
    scenario: forecast_coverage.Scenario,
) -> None:
    res = forecast_coverage.simulate(scenario, 30, 4, SHOWN, 0.8, 3)
    assert [f.method for f in res.first] == list(forecast_coverage.ROWS[scenario])
    assert all(f.truth == 0.0 for f in res.first)
    _consistent(res.first, res.hits)
    known = res.first[0]
    # Closed forms: h unit steps for the walk; the AR(1) sum of phi^(2j) for j below h.
    var = 4.0 if scenario == "random_walk" else sum(0.7 ** (2 * j) for j in range(4))
    width = 2 * 1.2815515655446004 * math.sqrt(var)  # z of 80 %, from tables
    # The width is a difference of ends up to about 10 in size, so a few ulps of 10.
    assert [h - low for low, h in zip(known.low, known.high, strict=True)] == [
        rel_approx(width, 1e-13)
    ] * SHOWN


def test_sharpe_intervals_add_up_to_the_counts() -> None:
    res = sharpe_coverage.simulate("iid_t5", 0.2, 250, SHOWN, None, 5)
    assert [f.method for f in res.first] == ["lo", "mertens"]
    _consistent(res.first, {str(k): v for k, v in res.hits.items()})
    # The first interval, from the definition.
    x = 0.2 + np.random.default_rng(5).standard_t(5, size=(SHOWN, 250))[0] / math.sqrt(5 / 3)
    sr = float(x.mean() / x.std(ddof=1))
    half = 1.959963984540054 * math.sqrt((1 + sr * sr / 2) / 250)
    assert res.first[0].low[0] == rel_approx(sr - half, 1e-10)
    assert res.first[0].high[0] == rel_approx(sr + half, 1e-10)


def test_a_longer_run_keeps_the_same_first_intervals() -> None:
    short = ols_coverage.simulate(30, SHOWN, 0.95, "equal", 1)
    long = ols_coverage.simulate(30, 5000, 0.95, "equal", 1)
    assert short.first == long.first
