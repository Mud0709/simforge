"""Coverage simulation (roadmap 5.3): Hotelling's density, exact coverage, simulated coverage.

Hotelling's exact density of r is checked independently of its own formula: it integrates to 1,
at rho = 0 it equals the closed form r² ~ Beta(1/2, (n - 2)/2), and its mean matches a large
simulation drawn here with NumPy directly (not through the code under test). The simulated
coverage must lie within the exact binomial 99.9 % band of the exact coverage (fixed seeds, never
re-seeded to pass; such a check is expected to miss 1 time in 1,000).
"""

from __future__ import annotations

import math

import numpy as np
import pytest
from scipy import integrate, stats

from simforge.quant.stats.coverage import (
    binomial_band,
    exact_fisher_coverage,
    hotelling_density,
    simulate,
)


@pytest.mark.parametrize("n", [4, 10, 50, 300])
@pytest.mark.parametrize("rho", [0.0, 0.5, 0.9, -0.7])
def test_hotelling_density_integrates_to_one(n: int, rho: float) -> None:
    total, _ = integrate.quad(
        lambda r: hotelling_density(r, rho, n), -1, 1, points=[rho], limit=200, epsabs=1e-13
    )
    assert total == pytest.approx(1.0, abs=1e-9)


@pytest.mark.parametrize("n", [4, 10, 50])
def test_hotelling_density_at_zero_is_the_beta_law(n: int) -> None:
    # Under rho = 0, r² ~ Beta(1/2, (n-2)/2), so the density of r is |r|·Beta-density(r²).
    for r in (-0.8, -0.3, 0.1, 0.6, 0.95):
        ref = abs(r) * stats.beta.pdf(r * r, 0.5, (n - 2) / 2)
        assert hotelling_density(r, 0.0, n) == pytest.approx(ref, rel=1e-10)


@pytest.mark.parametrize(("n", "rho"), [(4, 0.5), (10, 0.9), (50, -0.5)])
def test_hotelling_mean_matches_an_independent_simulation(n: int, rho: float) -> None:
    mean, _ = integrate.quad(lambda r: r * hotelling_density(r, rho, n), -1, 1, limit=200)
    rng = np.random.default_rng(20261210)
    m = 200_000
    z = rng.standard_normal((m, n, 2))
    x = z[..., 0]
    y = rho * z[..., 0] + math.sqrt(1 - rho * rho) * z[..., 1]
    xc = x - x.mean(axis=1, keepdims=True)
    yc = y - y.mean(axis=1, keepdims=True)
    r = (xc * yc).sum(1) / np.sqrt((xc * xc).sum(1) * (yc * yc).sum(1))
    se = float(r.std(ddof=1)) / math.sqrt(m)
    assert abs(float(r.mean()) - mean) <= 4 * se  # 4 s.e.: a 1 in 15,000 false alarm


def test_exact_coverage_values_at_planning_time() -> None:
    # Computed at planning time by an independent script (95 %, n = 10).
    for rho, ref in ((0.0, 0.94892), (0.5, 0.94961), (0.9, 0.95146)):
        assert exact_fisher_coverage(rho, 10, 0.95) == pytest.approx(ref, abs=1e-5)


@pytest.mark.parametrize("n", [4, 10, 50])
@pytest.mark.parametrize("confidence", [0.9, 0.95, 0.99])
def test_exact_coverage_at_zero_from_the_beta_law(n: int, confidence: float) -> None:
    # Independent closed form: at rho = 0 the interval contains 0 exactly when
    # |r| <= tanh(z / sqrt(n - 3)), and r² ~ Beta(1/2, (n - 2)/2), so the coverage is that Beta
    # CDF at tanh²(z / sqrt(n - 3)). (At n = 4, r is uniform and this is tanh(z).) This also
    # confirms the planning-time 0.94892 at n = 10.
    z = stats.norm.ppf(0.5 + confidence / 2)
    edge = math.tanh(z / math.sqrt(n - 3))
    expected = stats.beta.cdf(edge * edge, 0.5, (n - 2) / 2)
    assert exact_fisher_coverage(0.0, n, confidence) == pytest.approx(expected, abs=1e-9)


def test_exact_coverage_survives_large_n() -> None:
    c = exact_fisher_coverage(0.5, 1000, 0.95)
    assert c is not None
    assert abs(c - 0.95) < 0.002  # Fisher's z is asymptotically exact


def test_binomial_band_by_hand() -> None:
    lo, hi = binomial_band(0.95, 100)
    assert (lo, hi) == (
        stats.binom.ppf(0.0005, 100, 0.95) / 100,
        stats.binom.ppf(0.9995, 100, 0.95) / 100,
    )
    assert lo < 0.95 < hi


@pytest.mark.parametrize(("rho", "n", "seed"), [(0.0, 10, 1), (0.5, 10, 2), (0.9, 50, 3)])
def test_simulated_pearson_coverage_matches_the_exact_value(rho: float, n: int, seed: int) -> None:
    res = simulate(rho, n, 20_000, 0.95, "normal", seed)
    exact = exact_fisher_coverage(rho, n, 0.95)
    assert exact is not None
    lo, hi = binomial_band(exact, 20_000)
    assert lo <= res.pearson_hits / 20_000 <= hi


def test_spearman_mean_matches_moran() -> None:
    # Moran (1948): E[r_s] = 6/(pi (n + 1)) [asin rho + (n - 2) asin(rho / 2)] under normality.
    n, rho, reps = 50, 0.6, 20_000
    res = simulate(rho, n, reps, 0.95, "normal", 7)
    moran = 6 / (math.pi * (n + 1)) * (math.asin(rho) + (n - 2) * math.asin(rho / 2))
    assert res.spearman_mean is not None
    assert res.spearman_sd is not None
    assert abs(res.spearman_mean - moran) <= 4 * res.spearman_sd / math.sqrt(reps)


def test_heavy_tails_keep_the_correlation() -> None:
    # One shared chi-square draw per observation keeps the shape elliptical, so the correlation
    # is rho; one huge sample (n = 1,000, many replications) averages r near rho. Observed scale.
    res = simulate(0.5, 1000, 200, 0.95, "t3", 11)
    assert abs(res.pearson_mean - 0.5) <= 4 * res.pearson_sd / math.sqrt(200)
    assert res.spearman_hits is None  # no closed-form target under t3


def test_same_seed_same_answer() -> None:
    a = simulate(0.3, 1000, 1_500, 0.9, "normal", 5)
    b = simulate(0.3, 1000, 1_500, 0.9, "normal", 5)
    assert a == b


def test_model_reports_counts_bands_and_the_exact_value() -> None:
    from simforge.quant.stats.coverage_model import run
    from simforge.quant.stats.schemas import CoverageRequest

    comp = run(CoverageRequest(rho=0.5, n=10, replications=2000, seed=3))
    assert comp.exact == pytest.approx(0.94961, abs=1e-5)
    assert comp.pearson.target == 0.5
    assert comp.spearman is not None
    assert comp.spearman.target == pytest.approx(6 / math.pi * math.asin(0.25), rel=1e-15)
    assert comp.pearson.nominal_band_low < 0.95 < comp.pearson.nominal_band_high
    stat = next(c for c in comp.checks if c.id == "pearson_matches_exact")
    assert stat.passed is None  # informational, never a red failure
    heavy = run(CoverageRequest(rho=0.5, n=10, replications=200, scenario="t3", seed=3))
    assert heavy.exact is None
    assert heavy.spearman is None
