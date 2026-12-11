"""Coverage of Sharpe-ratio intervals (roadmap 6.2, D8 and Reference 8): the draws against known
moments and a brute-force recursion, the moments against scipy, large-n coverage against a
binomial band, and the coverage endpoint.

References are closed forms, scipy and loops written here, never the module's own output.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy import stats

from simforge.quant.backtest import sharpe_coverage as cov

URL = "/api/v1/quant/backtest/walk-forward/coverage"
LOG = "/api/v1/experiments"
Z95 = float(stats.norm.ppf(0.975))
PHI = 0.3


# ------------------------------------------------------------------------ draw()


@pytest.mark.parametrize("sr0", [0.0, 0.3])
def test_iid_normal_moments(sr0: float) -> None:
    x = cov.draw("iid_normal", sr0, 200, 2000, np.random.default_rng(1))
    assert x.shape == (200, 2000)
    # N = 400,000 values: SE(mean) = 1/sqrt(N) = 0.0016, SE(SD) = 1/sqrt(2N) = 0.0011;
    # bounds of 5 SE (fixed seed, so a deterministic pass or fail).
    assert abs(x.mean() - sr0) < 5 / math.sqrt(x.size)
    assert abs(x.std() - 1.0) < 5 / math.sqrt(2 * x.size)


@pytest.mark.parametrize("sr0", [0.0, 0.3])
def test_t5_has_mean_sr0_and_sd_one(sr0: float) -> None:
    x = cov.draw("iid_t5", sr0, 200, 2000, np.random.default_rng(2))
    # Var(t5) = 5/3, so the draw is scaled by sqrt(3/5). The sample variance has
    # SE = sqrt((kurtosis - 1)/N) = sqrt(8/N) = 0.0045 (kurtosis 9), so SE(SD) = 0.0022;
    # 5 SE = 0.011. The mean: SE = 1/sqrt(N) = 0.0016, 5 SE = 0.008. (Kurtosis itself is not
    # checked: its sample value has infinite variance for 5 df.)
    assert abs(x.mean() - sr0) < 5 / math.sqrt(x.size)
    assert abs(x.std() - 1.0) < 5 * math.sqrt(8 / x.size) / 2


def test_t5_tails_are_heavier_than_normal() -> None:
    x = cov.draw("iid_t5", 0.0, 200, 2000, np.random.default_rng(2))
    g = cov.draw("iid_normal", 0.0, 200, 2000, np.random.default_rng(2))
    # P(|X| > 4) for unit-variance t5 is about 0.0058 (t5 tail at 4 sqrt(5/3) = 5.16: 0.0036);
    # for a normal 6.3e-5. Only the order of magnitude is asserted.
    assert (np.abs(x) > 4).mean() > 20 * (np.abs(g) > 4).mean()


def test_ar1_lag_one_autocorrelation_and_stationary_variance() -> None:
    rows, n = 200, 2000
    x = cov.draw("ar1", 0.0, rows, n, np.random.default_rng(3))
    # Lag-1 autocorrelation (mean zero known): sum x_t x_{t+1} / sum x_t^2. For an AR(1) the
    # estimator's SE is about sqrt((1 - phi^2)/N) = 0.0015 with N = 400,000; bound 0.01.
    num = float((x[:, :-1] * x[:, 1:]).sum())
    den = float((x * x).sum())
    assert abs(num / den - PHI) < 0.01
    # Stationary start: Var(e_t) = 1 at every t. Whole array: SE(variance) = sqrt(2/N) = 0.0022
    # (N = 400,000, normal; AR(1) correlation inflates it by about 1.9), bound 0.01 = 4.5 SE;
    # per block of 10 columns x 200 rows = 2,000 values, bound 5 SE = 5 sqrt(2/2000) = 0.16
    # (loose, but it catches a non-stationary first column, whose variance would differ).
    assert abs(x.var() - 1.0) < 0.01
    for cols in (slice(0, 10), slice(995, 1005), slice(-10, None)):
        assert abs(x[:, cols].var() - 1.0) < 5 * math.sqrt(2 / x[:, cols].size)
    # And the mean shifts by sr0 only.
    y = cov.draw("ar1", 0.4, rows, n, np.random.default_rng(3))
    assert float(np.abs(y - 0.4 - x).max()) < 1e-12  # same stream, same recursion; rounding


def test_ar1_matches_a_brute_force_loop_of_the_recursion() -> None:
    rows, n, seed = 7, 300, 11
    x = cov.draw("ar1", 0.0, rows, n, np.random.default_rng(seed))
    z = np.random.default_rng(seed).standard_normal((rows, n))  # the same stream, redrawn
    s = math.sqrt(1 - PHI * PHI)
    e = np.empty((rows, n))
    e[:, 0] = z[:, 0]
    for t in range(1, n):
        e[:, t] = PHI * e[:, t - 1] + s * z[:, t]
    # The recursion is a contraction (|phi| < 1): rounding of 300 steps stays within a few eps.
    assert float(np.abs(x - e).max()) < 1e-12
    assert np.array_equal(x[:, 0], z[:, 0])


def test_iid_draws_use_the_stated_streams() -> None:
    a = cov.draw("iid_normal", 0.2, 5, 40, np.random.default_rng(5))
    assert np.array_equal(a, 0.2 + np.random.default_rng(5).standard_normal((5, 40)))
    b = cov.draw("iid_t5", 0.2, 5, 40, np.random.default_rng(5))
    want = 0.2 + np.random.default_rng(5).standard_t(5, size=(5, 40)) * math.sqrt(3 / 5)
    assert float(np.abs(b - want).max()) < 1e-14  # sqrt(3/5) vs 1/sqrt(5/3): rounding


# -------------------------------------------------------------------- row_moments


@pytest.mark.parametrize("n", [50, 400])
def test_row_moments_match_scipy(n: int) -> None:
    rng = np.random.default_rng(4)
    x = 0.1 + rng.standard_t(6, size=(12, n)) * 1.7
    sr, skew, kurt = cov.row_moments(x)
    # Sharpe: mean / SD with ddof 1; skew and raw (Pearson) kurtosis from population (biased)
    # central moments. The same formulas in scipy; agreement to rounding, 1e-12 relative.
    assert sr == pytest.approx(x.mean(axis=1) / x.std(axis=1, ddof=1), rel=1e-12)
    assert skew == pytest.approx(stats.skew(x, axis=1, bias=True), rel=1e-10, abs=1e-12)
    assert kurt == pytest.approx(stats.kurtosis(x, axis=1, fisher=False, bias=True), rel=1e-10)


# -------------------------------------------------------- simulate(): brute-force hits


def test_lo_and_mertens_hits_equal_a_loop_over_the_same_draws() -> None:
    n, reps, seed, sr0 = 120, 60, 21, 0.1
    got = cov.simulate("iid_t5", sr0, n, reps, None, seed)
    x = cov.draw("iid_t5", sr0, reps, n, np.random.default_rng(seed))  # one chunk: n * reps < 1e6
    lo_hits = me_hits = 0
    for row in x:
        sr = row.mean() / row.std(ddof=1)
        g3 = stats.skew(row, bias=True)
        g4 = stats.kurtosis(row, fisher=False, bias=True)
        se_lo = math.sqrt((1 + sr * sr / 2) / n)
        se_me = math.sqrt((1 + sr * sr / 2 - g3 * sr + (g4 - 3) * sr * sr / 4) / n)
        lo_hits += abs(sr - sr0) <= Z95 * se_lo
        me_hits += abs(sr - sr0) <= Z95 * se_me
    assert got.hits == {"lo": lo_hits, "mertens": me_hits}
    assert got.block is None


def test_bootstrap_row_is_present_with_the_block_rule() -> None:
    got = cov.simulate("iid_normal", 0.1, 100, 40, 100, 5)
    assert set(got.hits) == {"lo", "mertens", "bootstrap"}
    assert all(0 <= v <= 40 for v in got.hits.values())
    assert got.block == 5  # smallest b with b^3 >= 100 is 5 (4^3 = 64), and 5 <= 100 // 4
    again = cov.simulate("iid_normal", 0.1, 100, 40, 100, 5)
    assert again == got  # seeded
    assert cov.simulate("iid_normal", 0.1, 100, 40, 100, 6).hits != got.hits


# ------------------------------------------------- Reference 8: large-n coverage bands

R, N = 5000, 2000


def band(replications: int) -> tuple[float, float]:
    """The 99.9 % binomial band of hits/R around 95 %, widened 0.005 each side for the finite-n
    gap (measured in review: 95.1 %, 94.75 %)."""
    lo = float(stats.binom.ppf(0.0005, replications, 0.95)) / replications
    hi = float(stats.binom.ppf(0.9995, replications, 0.95)) / replications
    return lo - 0.005, hi + 0.005


@pytest.mark.parametrize("sr0", [0.0, 0.2])
def test_lo_coverage_on_iid_normal_returns_at_n_2000_is_inside_the_band(sr0: float) -> None:
    got = cov.simulate("iid_normal", sr0, N, R, None, 20261211)
    lo, hi = band(R)
    assert lo < got.hits["lo"] / R < hi
    # Mertens is asymptotically exact for i.i.d. returns with a finite fourth moment too; with
    # estimated skew and kurtosis its finite-n gap is also small at n = 2,000: the same band.
    assert lo < got.hits["mertens"] / R < hi


def test_the_band_itself_is_about_a_percent_wide() -> None:
    lo, hi = band(R)
    # Binomial SD of the share is sqrt(.95 * .05 / 5000) = 0.0031; 99.9 % is about 3.29 SD,
    # +-0.0101, plus the 0.005 allowance on each side.
    assert lo == pytest.approx(0.95 - 0.0101 - 0.005, abs=0.001)
    assert hi == pytest.approx(0.95 + 0.0101 + 0.005, abs=0.001)


def test_lo_coverage_on_ar1_returns_is_well_below_95_percent() -> None:
    """Large n: the mean's variance is (1 + phi)/(1 - phi) = 1.857 times Lo's, so the true
    coverage tends to 2 Phi(1.96 / sqrt(1.857)) - 1 = 0.85 (SR0 = 0, where Lo's SE is 1/sqrt(n))."""
    limit = 2 * float(stats.norm.cdf(Z95 / math.sqrt((1 + PHI) / (1 - PHI)))) - 1
    assert limit == pytest.approx(0.85, abs=0.005)
    got = cov.simulate("ar1", 0.0, N, R, None, 7)
    # Binomial SE at R = 5,000 is 0.005 (5 SE = 0.025); finite-n drift of the limit is
    # O(1/n); so the observed share sits within 0.04 of the limit and far below the 0.90 floor.
    for key in ("lo", "mertens"):
        c = got.hits[key] / R
        assert c < 0.90
        assert abs(c - limit) < 0.04


def test_t5_lo_coverage_is_below_nominal_and_mertens_nearer_to_it() -> None:
    """At SR0 = 0.5 Mertens' variance has the extra term (kurtosis - 3) SR^2 / 4 = 6 x 0.0625
    = 0.375 on top of Lo's 1 + SR^2/2 = 1.125, which Lo omits: Lo's interval is too narrow
    (coverage below 95 %) and Mertens' wider one covers at least as often. Observed only."""
    got = cov.simulate("iid_t5", 0.5, N, R, None, 9)
    assert got.hits["lo"] / R < 0.95
    assert got.hits["mertens"] >= got.hits["lo"]


# ------------------------------------------------------------ the coverage endpoint


def ok(client: TestClient, **body: Any) -> dict[str, Any]:
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


def refused(client: TestClient, **body: Any) -> str:
    r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    assert client.get(LOG).json() == []
    return r.text


# (limit is 95 %?, label) per scenario and row, from the plan's Review changes (D8).
NOMINAL = {
    "iid_normal": {"lo": True, "mertens": True, "bootstrap": True},
    "iid_t5": {"lo": False, "mertens": True, "bootstrap": True},
    "ar1": {"lo": False, "mertens": False, "bootstrap": True},
}


@pytest.mark.parametrize("scenario", list(NOMINAL))
def test_rows_labels_and_bands(client: TestClient, scenario: str) -> None:
    reps = 300
    out = ok(
        client,
        scenario=scenario,
        n=100,
        replications=reps,
        bootstrap=True,
        bootstrap_reps=100,
        seed=3,
    )
    assert out["model"]["id"] == "quant.backtest.walk_forward.coverage"
    assert [r["row"] for r in out["rows"]] == ["lo", "mertens", "bootstrap"]
    assert out["bootstrap_reps"] == 100
    assert out["block"] == 5  # 5^3 = 125 >= 100 > 64
    lo = float(stats.binom.ppf(0.0005, reps, 0.95)) / reps
    hi = float(stats.binom.ppf(0.9995, reps, 0.95)) / reps
    for r in out["rows"]:
        assert 0 <= r["hits"] <= reps
        assert r["coverage"] == pytest.approx(r["hits"] / reps, rel=1e-15)
        assert r["label"] == ("approximate" if r["row"] == "bootstrap" else "asymptotic")
        assert r["limit_is_nominal"] is NOMINAL[scenario][r["row"]]
        assert r["limit_note"]
        if r["limit_is_nominal"]:
            assert r["band_low"] == pytest.approx(lo, abs=1e-12)
            assert r["band_high"] == pytest.approx(hi, abs=1e-12)
        else:
            assert r["band_low"] is None
            assert r["band_high"] is None
    ids = {c["id"]: c for c in out["checks"]}
    assert ids["counts_bounded"]["passed"] is True
    # A nominal-band check is informational (small n misses are expected), one per nominal row.
    near = {k for k in ids if k.endswith("_near_nominal")}
    assert near == {f"{k}_near_nominal" for k, v in NOMINAL[scenario].items() if v}
    assert all(ids[k]["passed"] is None and ids[k]["kind"] == "informational" for k in near)
    assert out["assumptions"]
    assert out["method_note"]


def test_without_bootstrap_there_are_two_rows_and_no_block(client: TestClient) -> None:
    out = ok(client, n=100, replications=200)
    assert [r["row"] for r in out["rows"]] == ["lo", "mertens"]
    assert out["bootstrap"] is False
    assert out["bootstrap_reps"] == 200  # as sent (the default), unused
    assert out["block"] is None


def test_the_endpoint_matches_the_pure_simulation(client: TestClient) -> None:
    out = ok(client, scenario="ar1", sharpe=0.1, n=200, replications=400, seed=77)
    got = cov.simulate("ar1", 0.1, 200, 400, None, 77)
    assert {r["row"]: r["hits"] for r in out["rows"]} == got.hits


def test_seeded_runs_reproduce_and_a_new_seed_changes_the_counts(client: TestClient) -> None:
    body: dict[str, Any] = {
        "n": 100,
        "replications": 1000,
        "bootstrap": True,
        "bootstrap_reps": 100,
    }
    a = ok(client, seed=5, **body)
    b = ok(client, seed=5, **body)
    c = ok(client, seed=6, **body)
    a.pop("metadata"), b.pop("metadata"), c.pop("metadata")
    assert a == b
    assert [r["hits"] for r in a["rows"]] != [r["hits"] for r in c["rows"]]


def test_the_largest_accepted_request_without_bootstrap_is_inside_the_cap(
    client: TestClient,
) -> None:
    # The schema maxima give replications x n = 5,000 x 2,000 = 10^7, half of the 2 x 10^7 cap:
    # that cap guards the schema and cannot be reached by a valid request.
    out = ok(client, n=2000, replications=5000)
    assert out["replications"] == 5000
    assert out["rows"][0]["hits"] <= 5000


@pytest.mark.parametrize(
    ("n", "reps", "boot"),
    [
        (501, 1000, 100),  # 1000 x 100 x 501 = 50.1 million, just over 5 x 10^7
        (2000, 5000, 100),  # 10^9
        (250, 5000, 1000),  # 1.25 x 10^9
    ],
)
def test_bootstrap_work_cap_is_a_422_that_names_the_limit(
    client: TestClient, n: int, reps: int, boot: int
) -> None:
    assert n * reps * boot > 5e7
    text = refused(client, n=n, replications=reps, bootstrap=True, bootstrap_reps=boot)
    assert "limit" in text
    assert "50,000,000" in text


def test_the_same_request_without_bootstrap_is_not_capped(client: TestClient) -> None:
    out = ok(client, n=501, replications=1000, bootstrap=False, bootstrap_reps=100)
    assert [r["row"] for r in out["rows"]] == ["lo", "mertens"]


@pytest.mark.parametrize(
    "bad",
    [
        {"scenario": "garch"},
        {"sharpe": -0.21},
        {"sharpe": 0.51},
        {"sharpe": "0.1"},
        {"n": 49},
        {"n": 2001},
        {"n": 100.0},
        {"replications": 99},
        {"replications": 5001},
        {"bootstrap_reps": 99},
        {"bootstrap_reps": 1001},
        {"seed": -1},
        {"seed": 2**53},
        {"bootstrap": "yes please"},
        {"extra": 1},
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, **bad)


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_sharpe_is_refused(client: TestClient, literal: str) -> None:
    r = client.post(
        URL, content=f'{{"sharpe": {literal}}}', headers={"Content-Type": "application/json"}
    )
    assert r.status_code == 422


def test_bounds_are_inclusive(client: TestClient) -> None:
    for sharpe in (-0.2, 0.5):
        assert ok(client, sharpe=sharpe, n=50, replications=100)["sharpe"] == sharpe


def test_stated_limits_follow_the_delta_method() -> None:
    # Independent arithmetic: n var(SR) -> 1 + SR^2/2 + (k - 3) SR^2 / 4 for i.i.d. returns
    # with kurtosis k (t5: k = 9); a normal AR(1) adds the long-run variance (1 + phi)/(1 - phi)
    # of the mean and var(s^2) = 2 (1 + phi^2)/(1 - phi^2) (sigma = 1). Coverage of Lo's
    # interval is 2 Phi(1.96 sqrt(v_Lo / v_true)) - 1.
    from simforge.quant.backtest.sharpe_coverage import limits

    def cover(v_true: float, v_lo: float) -> float:
        return 2 * stats.norm.cdf(stats.norm.ppf(0.975) * (v_lo / v_true) ** 0.5) - 1

    assert limits("iid_t5", 0.0)["lo"][:2] == (True, 0.95)  # the kurtosis term vanishes
    nominal, value, _ = limits("iid_t5", 0.5)["lo"]
    assert nominal is False
    assert value == pytest.approx(cover(1 + 6 * 0.25 / 4 + 0.125, 1.125), rel=1e-12)
    phi = 0.3
    for sr in (0.0, 0.2):
        v = (1 + phi) / (1 - phi) + sr**2 * (1 + phi**2) / (2 * (1 - phi**2))
        expected = cover(v, 1 + sr**2 / 2)
        assert limits("ar1", sr)["lo"][1] == pytest.approx(expected, rel=1e-12)
        assert limits("ar1", sr)["mertens"][1] == pytest.approx(expected, rel=1e-12)
    assert limits("ar1", 0.0)["lo"][1] == pytest.approx(0.8496, abs=1e-4)


def test_t5_lo_band_shown_at_a_true_sharpe_of_zero(client: TestClient) -> None:
    out = ok(client, scenario="iid_t5", sharpe=0.0, n=100, replications=200)
    lo = next(r for r in out["rows"] if r["row"] == "lo")
    assert lo["limit_is_nominal"] is True
    assert lo["band_low"] is not None
