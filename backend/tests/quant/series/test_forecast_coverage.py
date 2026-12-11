"""Forecast-interval coverage by simulation (roadmap 5.6).

The known-sigma and known-parameter rows must cover at the nominal level; naive and drift with
sigma_hat at the exact Student-t level. Each check uses the central 99.9 % binomial range
(``binomial_band``). With about 25 such checks, a correct implementation would fail one of
them for roughly 2.5 % of seed choices; the seeds are fixed, so the run is deterministic."""

from __future__ import annotations

import numpy as np
import pytest

from simforge.quant.series import forecast as fc
from simforge.quant.series import forecast_coverage as cov
from simforge.quant.stats.coverage import binomial_band

REPS = 20_000


@pytest.mark.parametrize(
    ("scenario", "n", "h"),
    [
        ("random_walk", 30, 1),
        ("random_walk", 30, 5),
        ("random_walk", 300, 3),
        ("ar1", 30, 1),
        ("ar1", 300, 4),
    ],
)
@pytest.mark.parametrize("level", [0.8, 0.95])
def test_exact_rows_inside_band(scenario: cov.Scenario, n: int, h: int, level: float) -> None:
    result = cov.simulate(scenario, n, h, REPS, level, seed=101 + n + h)
    for row in cov.ROWS[scenario]:
        target = cov.exact_coverage(row, n, level)
        if target is None:
            continue
        lo, hi = binomial_band(target, REPS)
        assert lo <= result.hits[row] / REPS <= hi, (row, result.hits[row] / REPS, target)


def test_exact_targets_are_below_nominal_for_small_n() -> None:
    # Student-t tails are heavier: z-based intervals with sigma_hat under-cover at n = 10.
    assert cov.exact_coverage("naive", 10, 0.95) < 0.95
    assert cov.exact_coverage("drift", 10, 0.95) < cov.exact_coverage("naive", 10, 0.95)
    assert cov.exact_coverage("ar1_fitted", 10, 0.95) is None


def test_fitted_ar1_undercovers_at_small_n() -> None:
    # Observed, not proved: the plug-in ignores estimation error, so at n = 30, h = 4 it should
    # fall short of 95 %.
    result = cov.simulate("ar1", 30, 4, REPS, 0.95, seed=7)
    assert result.hits["ar1_fitted"] / REPS < binomial_band(0.95, REPS)[0]


def test_ar1_fit_forecast_matches_forecast_module() -> None:
    rng = np.random.default_rng(11)
    hist = np.cumsum(rng.standard_normal((6, 40)), axis=1) * 0.3 + rng.normal(0, 1, (6, 40))
    point, sd = cov.ar1_fit_forecast(hist, 5)
    for i in range(len(hist)):
        fit = fc.fit_ar(hist[i], 1)
        assert fit is not None
        f = fc.ar_forecast(hist[i], fit, 5)
        assert point[i] == pytest.approx(f.point[-1], rel=1e-10, abs=1e-12)
        assert sd[i] == pytest.approx(f.sd[-1], rel=1e-10)


def test_naive_drift_match_forecast_module() -> None:
    rng = np.random.default_rng(12)
    hist = np.cumsum(rng.standard_normal((6, 25)), axis=1)
    naive_sd, drift_point, drift_sd = cov.naive_drift_forecast(hist, 4)
    for i in range(len(hist)):
        naive = fc.naive_method(hist[i], 4)
        drift = fc.drift_method(hist[i], 4)
        assert naive_sd[i] == pytest.approx(naive.sd[-1], rel=1e-12)
        assert drift_point[i] == pytest.approx(drift.point[-1], rel=1e-12, abs=1e-12)
        assert drift_sd[i] == pytest.approx(drift.sd[-1], rel=1e-12)


def test_seeded() -> None:
    a = cov.simulate("random_walk", 30, 2, 3_000, 0.95, seed=3)
    assert a == cov.simulate("random_walk", 30, 2, 3_000, 0.95, seed=3)
    assert a != cov.simulate("random_walk", 30, 2, 3_000, 0.95, seed=4)
