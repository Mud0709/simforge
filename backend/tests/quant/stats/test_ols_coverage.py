"""Coverage of the OLS slope intervals (roadmap 5.4, reference 6).

References: statsmodels (an independent implementation) recounting the hits on the same draws;
the exactness of the classical t interval under equal normal errors, checked against the exact
binomial 99.9 % band with fixed seeds; nesting of the HC intervals.
"""

from __future__ import annotations

import time

import numpy as np
import pytest
import statsmodels.api as sm
from scipy import stats

from simforge.quant.stats.coverage import binomial_band
from simforge.quant.stats.ols_coverage import METHODS, simulate
from simforge.quant.stats.ols_coverage_model import run
from simforge.quant.stats.schemas import OlsCoverageRequest


@pytest.mark.parametrize("scenario", ["equal", "unequal"])
def test_hits_recounted_by_statsmodels_on_the_same_draws(scenario: str) -> None:
    n, reps, seed = 12, 300, 99
    res = simulate(n, reps, 0.95, scenario, seed)  # type: ignore[arg-type]
    rng = np.random.default_rng(seed)
    x = np.sort(rng.lognormal(0.0, 0.5, n))
    draws = rng.standard_normal((reps, n))
    spread = x if scenario == "unequal" else np.ones(n)
    design = sm.add_constant(x)
    tq = stats.t.ppf(0.975, n - 2)
    expected = dict.fromkeys(METHODS, 0)
    for z in draws:
        y = 1.0 + 2.0 * x + z * spread
        for method in METHODS:
            cov = "nonrobust" if method == "classical" else method
            fitted = sm.OLS(y, design).fit(cov_type=cov)
            expected[method] += int(abs(fitted.params[1] - 2.0) <= tq * fitted.bse[1])
    assert res.hits == expected


@pytest.mark.parametrize(("n", "seed"), [(6, 1), (30, 2), (300, 3)])
def test_classical_interval_is_exact_with_equal_variances(n: int, seed: int) -> None:
    # A 99.9 % band: a correct exact method falls outside it about 1 time in 1,000 per case.
    reps = 20_000
    res = simulate(n, reps, 0.95, "equal", seed)
    low, high = binomial_band(0.95, reps)
    assert low <= res.hits["classical"] / reps <= high


def test_unequal_spread_breaks_the_classical_interval() -> None:
    # Observed, with a fixed seed: at n = 30 the classical interval under-covers.
    reps = 20_000
    res = simulate(30, reps, 0.95, "unequal", 2)
    low, _ = binomial_band(0.95, reps)
    assert res.hits["classical"] / reps < low


@pytest.mark.parametrize("seed", range(6))
def test_hc_counts_are_nested(seed: int) -> None:
    h = simulate(8, 2_000, 0.9, "unequal", seed).hits
    assert h["HC0"] <= h["HC1"]
    assert h["HC0"] <= h["HC2"] <= h["HC3"]


def test_model_checks_and_same_seed() -> None:
    req = OlsCoverageRequest(n=20, replications=500, scenario="equal", seed=5)
    a, b = run(req), run(req)
    assert a.counts == b.counts
    assert all(c.passed is not False for c in a.checks)
    assert {c.id for c in a.checks} == {
        "counts_bounded",
        "nested_counts",
        "classical_matches_nominal",
    }
    assert run(OlsCoverageRequest(n=20, replications=500, seed=5)).checks[-1].id == "nested_counts"


def test_worst_request_time() -> None:
    start = time.perf_counter()
    run(OlsCoverageRequest(n=1000, replications=20_000, scenario="unequal", seed=1))
    assert time.perf_counter() - start < 30  # recorded separately; a guard against a blow-up only
