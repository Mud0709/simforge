"""IB module P10 model: radioactive decay as a random process (plan docs/plans/TRACK_A_P10_PLAN.md).

References, all computed here and never taken from the code under test:

* **Exact binomial laws.** Thinning proves N(t_k) ~ Binomial(N0, 2^(−k/s)) exactly (plan,
  "Proofs"). Its probabilities and quantiles are summed here in exact integer arithmetic
  (``math.comb``-style recurrences on integers, ``Fraction`` levels), never with floats.
* **Chi-square goodness of fit** of N at a grid time over 400 seeds against that exact law,
  bins with expected count ≥ 5, threshold the χ² quantile at p = 1e-6 (SciPy ``chi2``, named).
* **χ²_R quantiles** for the spread check from SciPy ``chi2`` (named), the check's definition.
* **Delta method with the full covariance** Cov(N_j, N_k) = N0·q_k(1 − q_j), j < k, for the
  standard error of the fitted decay constant.
* Closed forms: λ = ln 2/T½, p = 2^(−1/s), (1 − p)/(λΔt), N0·2^(−t/T½); a weighted least-squares
  slope solved in exact ``Fraction`` arithmetic; hand-worked interpolations.

Every statistical test uses fixed seeds, so it is deterministic; its stated false-alarm rate is
what a correct model would show over fresh seeds.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from fractions import Fraction

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.stats import chi2

from simforge.foundations.physics.decay import core, model
from simforge.foundations.physics.decay.schemas import WORK_LIMIT, DecayInputs
from tests.approx import rel_approx

EPS = 2.0**-52
LN2 = math.log(2.0)


# ---------------------------------------------------------------- exact binomial reference


def exact_ppf(n: int, q: Fraction, level: Fraction) -> int:
    """Smallest k with P(X ≤ k) ≥ level for X ~ Binomial(n, q), in exact integer arithmetic.

    With q = a/d the weights w_k = C(n, k)·a^k·(d − a)^(n−k) are integers summing to d^n, and
    w_{k+1} = w_k·(n − k)·a / ((k + 1)(d − a)) divides exactly.
    """
    if not 0 < level <= 1:
        raise ValueError(level)
    if q == 1:
        return n
    if q == 0:
        return 0
    a, d = q.numerator, q.denominator
    b = d - a
    total = d**n
    target = level.numerator * total  # compare cum·den ≥ num·total, all integers
    den = level.denominator
    w = b**n
    cum = w
    k = 0
    while cum * den < target:
        w = w * (n - k) * a // ((k + 1) * b)
        k += 1
        cum += w
    return k


def exact_central(n: int, q: Fraction, alpha: Fraction) -> tuple[int, int]:
    """The exact central 1 − alpha interval: binom.ppf(alpha/2) and binom.isf(alpha/2).

    isf(a) is the smallest k with P(X > k) ≤ a, that is P(X ≤ k) ≥ 1 − a.
    """
    return exact_ppf(n, q, alpha / 2), exact_ppf(n, q, 1 - alpha / 2)


def exact_pmf(n: int, q: Fraction) -> list[float]:
    a, d = q.numerator, q.denominator
    total = d**n
    return [
        float(Fraction(math.comb(n, k) * a**k * (d - a) ** (n - k), total)) for k in range(n + 1)
    ]


def test_exact_reference_against_hand_values() -> None:
    # Binomial(4, ½): CDF 1/16, 5/16, 11/16, 15/16, 1. The reference itself is checked by hand.
    half = Fraction(1, 2)
    assert exact_ppf(4, half, Fraction(1, 16)) == 0
    assert exact_ppf(4, half, Fraction(1, 15)) == 1
    assert exact_ppf(4, half, Fraction(11, 16)) == 2
    assert exact_ppf(4, half, Fraction(12, 16)) == 3
    assert exact_ppf(4, half, Fraction(1)) == 4
    assert sum(exact_pmf(4, half)) == pytest.approx(1.0, abs=4 * EPS)


def chi_square_stat(samples: list[int], pmf: list[float]) -> tuple[float, int]:
    """Pearson's statistic with adjacent values pooled until each bin expects ≥ 5."""
    m = len(samples)
    observed = np.bincount(np.asarray(samples), minlength=len(pmf)).astype(float)
    bins: list[tuple[float, float]] = []  # (observed, expected)
    o_acc = e_acc = 0.0
    for k, p in enumerate(pmf):
        o_acc += observed[k]
        e_acc += m * p
        if e_acc >= 5.0:
            bins.append((o_acc, e_acc))
            o_acc = e_acc = 0.0
    if e_acc > 0.0 or o_acc > 0.0:  # the right tail joins the last full bin
        o_last, e_last = bins.pop()
        bins.append((o_last + o_acc, e_last + e_acc))
    assert all(e >= 5.0 for _, e in bins)
    stat = sum((o - e) ** 2 / e for o, e in bins)
    return stat, len(bins) - 1


# ---------------------------------------------------------------- core: closed forms


@pytest.mark.parametrize("s", [1, 2, 3, 10, 50, 200])
def test_survival_per_step_is_two_to_minus_one_over_s(s: int) -> None:
    p = core.survival_per_step(s)
    # exp(−ln2/s) and 2**(−1/s) are each within a few ulps of the true value: 4ε covers both.
    assert p == rel_approx(math.exp(-LN2 / s), 4 * EPS)
    # p^s = ½: s multiplications each add ≤ ½ε relative, plus p's own error amplified by s.
    assert p**s == rel_approx(0.5, (2 * s + 4) * EPS)


@pytest.mark.parametrize("n_steps", [1, 2, 7, 60, 199, 200, 201, 333, 4000])
def test_display_indices(n_steps: int) -> None:
    idx = core.display_indices(n_steps)
    assert idx[0] == 0
    assert idx[-1] == n_steps
    assert idx == sorted(set(idx))
    assert len(idx) <= 201
    if n_steps <= 200:
        assert idx == list(range(n_steps + 1))  # every grid point is shown
    else:
        assert len(idx) == 201  # spacing n/200 > 1 so rounding never merges two points
        for i, k in enumerate(idx):
            # round() of the exact i·n/200 is within ½; 1e-9 allows linspace's last-bit error
            assert abs(Fraction(k) - Fraction(i * n_steps, 200)) <= Fraction(1, 2) + 1e-9


def test_first_crossing_by_hand() -> None:
    t = [0.0, 1.0, 2.0, 3.0]
    # between (1, 8) and (2, 4): 1 + (8 − 5)/(8 − 4) = 1.75, exact in binary
    assert core.first_crossing(t, [10, 8, 4, 2], 5.0) == 1.75
    assert core.first_crossing(t, [10, 5, 4, 2], 5.0) == 1.0  # lands on a grid point
    assert core.first_crossing(t, [10, 10, 5, 2], 5.0) == 2.0
    assert core.first_crossing(t, [4, 3, 2, 1], 5.0) == 0.0  # already at or below at t[0]
    assert core.first_crossing(t, [10, 9, 8, 6], 5.0) is None  # never reaches the level
    # 0.5 level for a single nucleus: (3, 1) → (4, 0) crosses at 3.5
    assert core.first_crossing([0.0, 1.0, 2.0, 3.0, 4.0], [1, 1, 1, 1, 0], 0.5) == 3.5


def _wls_half_life(t: list[float], y: list[float], w: list[float]) -> float:
    """ln 2/λ̂ from the weighted least-squares slope, solved exactly in Fractions."""
    tf, yf, wf = ([Fraction(v) for v in xs] for xs in (t, y, w))
    sw = sum(wf)
    tbar = sum(wi * ti for wi, ti in zip(wf, tf, strict=True)) / sw
    ybar = sum(wi * yi for wi, yi in zip(wf, yf, strict=True)) / sw
    stt = sum(wi * (ti - tbar) ** 2 for wi, ti in zip(wf, tf, strict=True))
    sty = sum(wi * (ti - tbar) * (yi - ybar) for wi, ti, yi in zip(wf, tf, yf, strict=True))
    return LN2 / -float(sty / stt)


def test_log_fit_recovers_an_exact_exponential() -> None:
    t = [float(k) for k in range(31)]
    mean = [1000.0 * 2.0 ** (-k / 7.0) for k in range(31)]
    total = [20 * m for m in mean]
    # The data are exact to ~ε, so ln is exact to ~ε and the fitted slope to ~10³ε: 1e-11.
    assert core.log_fit_half_life(t, mean, total) == rel_approx(7.0, 1e-11)


def test_log_fit_is_weighted_and_uses_only_counts_of_at_least_100() -> None:
    t = [0.0, 1.0, 2.0, 3.0, 4.0, 5.0]
    mean = [100.0, 60.0, 30.0, 17.0, 9.0, 0.0]  # not exponential, so the weights matter
    total = [1000.0, 600.0, 300.0, 100.0, 99.999, 0.0]  # the last two are excluded
    expected = _wls_half_life(t[:4], [math.log(m) for m in mean[:4]], total[:4])
    unweighted = _wls_half_life(t[:4], [math.log(m) for m in mean[:4]], [1.0] * 4)
    assert abs(expected - unweighted) > 1e-3 * expected  # the test can tell weights apart
    # Four terms of size O(1–10³): rounding in the code's float solve is ≤ ~10³ε; 1e-10 is safe.
    assert core.log_fit_half_life(t, mean, total) == rel_approx(expected, 1e-10)


def test_log_fit_returns_none_when_it_cannot_fit() -> None:
    t = [0.0, 1.0, 2.0, 3.0]
    assert core.log_fit_half_life(t, [100.0, 50.0, 25.0, 12.0], [200, 100, 99, 50]) is None
    assert core.log_fit_half_life(t, [100.0, 50.0, 0.0, 12.0], [400, 200, 100, 50]) is None


# ---------------------------------------------------------------- core: the band


@pytest.mark.parametrize("n0", [1, 2, 7, 50, 200])
def test_band_is_the_exact_pointwise_quantiles(n0: int) -> None:
    q = np.array([1.0, 2.0**-0.1, 0.5, 2.0 ** (-7 / 3), 2.0**-6, 2.0**-20])
    lo, hi = core.band(n0, q)
    assert lo.shape == q.shape
    assert hi.shape == q.shape
    for qi, l_, h_ in zip(q, lo, hi, strict=True):
        qf = Fraction(float(qi))  # the float q, exactly
        # lo is the smallest k with CDF(k) ≥ 0.025: CDF(lo − 1) < 0.025 ≤ CDF(lo); hi likewise.
        assert int(l_) == exact_ppf(n0, qf, Fraction(1, 40)), (n0, qi)
        assert int(h_) == exact_ppf(n0, qf, Fraction(39, 40)), (n0, qi)
        assert l_ == int(l_)
        assert h_ == int(h_)


# ---------------------------------------------------------------- core: simulate


def test_simulate_shape_start_and_monotone() -> None:
    n = core.simulate(500, 3, 7, 5, 42)
    assert n.dtype == np.int64
    assert n.shape == (5, 22)
    assert (n[:, 0] == 500).all()
    assert (np.diff(n, axis=1) <= 0).all()  # nuclei never come back
    assert (n >= 0).all()


def test_simulate_streams_seed_and_replay() -> None:
    a = core.simulate(1000, 4, 10, 6, 2024)
    np.testing.assert_array_equal(a, core.simulate(1000, 4, 10, 6, 2024))
    # Run 1 is spawn(R)[0], which does not depend on R.
    np.testing.assert_array_equal(a[0], core.simulate(1000, 4, 10, 1, 2024)[0])
    np.testing.assert_array_equal(a[:3], core.simulate(1000, 4, 10, 3, 2024))
    # Another seed differs: two runs of 40 Binomial draws agreeing by chance is negligible.
    assert not np.array_equal(a, core.simulate(1000, 4, 10, 6, 2025))
    # The runs within one call differ from each other (independent streams).
    assert len({tuple(row) for row in a}) == 6


def test_simulate_matches_independent_streams_construction() -> None:
    # Row r must come from SeedSequence(seed).spawn(R)[r] with PCG64: its first draw is
    # Binomial(N0, p) from that generator. Reproduce the first step independently.
    seed, runs, n0, s = 777, 4, 1000, 10
    n = core.simulate(n0, 1, s, runs, seed)
    p = 2.0 ** (-1.0 / s)
    for r, child in enumerate(np.random.SeedSequence(seed).spawn(runs)):
        gen = np.random.Generator(np.random.PCG64(child))
        assert n[r, 1] == gen.binomial(n0, p), r


LAW_SEEDS = range(10_000, 10_400)  # 400 fixed seeds: deterministic


@pytest.mark.parametrize(("s", "h"), [(1, 1), (10, 1), (50, 1), (3, 2)])
def test_law_at_a_grid_time_is_exactly_binomial(s: int, h: int) -> None:
    """N at h half-lives (N0 = 200, one run per seed) against the exact Binomial(200, 2^(−h)).

    No time-step error (plan D3): the same law for every s. Chi-square at p = 1e-6: a correct
    model fails on one seed set in a million. Its bins expect ≥ 5 each (the usual rule for the
    χ² approximation of Pearson's statistic).
    """
    n0 = 200
    samples = [int(core.simulate(n0, h, s, 1, seed)[0, h * s]) for seed in LAW_SEEDS]
    stat, df = chi_square_stat(samples, exact_pmf(n0, Fraction(1, 2**h)))
    assert df >= 5
    assert stat <= chi2.isf(1e-6, df), (stat, df)


def test_one_nucleus_survives_a_half_life_about_half_the_time() -> None:
    survived = sum(int(core.simulate(1, 1, 10, 1, seed)[0, -1]) for seed in LAW_SEEDS)
    # Binomial(400, ½) exactly; central 1 − 1e-6 interval.
    lo, hi = exact_central(400, Fraction(1, 2), Fraction(1, 10**6))
    assert lo <= survived <= hi


def test_mean_curve_totals_at_whole_half_lives() -> None:
    """Total over R = 200 runs at h = 1..6 against the exact Binomial(R·N0, 2^(−h)) interval.

    Each at level 1e-6/6 (Bonferroni over the 6 times: joint false alarm ≤ 1e-6).
    """
    n0, runs, h_max, s = 100, 200, 6, 4
    n = core.simulate(n0, h_max, s, runs, 31415)
    for h in range(1, h_max + 1):
        total = int(n[:, h * s].sum())
        lo, hi = exact_central(runs * n0, Fraction(1, 2**h), Fraction(1, 6 * 10**6))
        assert lo <= total <= hi, (h, total, lo, hi)


# ---------------------------------------------------------------- model: outputs


def _run(**kw: object) -> model.DecayComputation:
    return model.run(DecayInputs(**kw))  # type: ignore[arg-type]


def test_defaults_outputs_by_hand() -> None:
    c = _run()
    d, cv = c.decay, c.curves
    lam = LN2 / 10.0
    p = 2.0**-0.1
    # Each is one or two correctly rounded operations: 4ε.
    assert d.decay_constant == rel_approx(lam, 4 * EPS)
    assert d.dt == rel_approx(1.0, 4 * EPS)
    assert d.survival_per_step == rel_approx(p, 4 * EPS)
    # (1 − p) cancels ~4 bits (1 − p ≈ 0.067), so p's ½ulp becomes ~8ε relative: allow 32ε.
    assert d.step_activity_factor == rel_approx((1 - p) / lam, 32 * EPS)
    assert d.step_activity_factor == pytest.approx(0.966, abs=5e-4)  # plan D4's hand value
    assert d.expected_at_half_life == 500.0
    assert d.expected_final == 1000.0 / 64.0
    assert d.runs_drawn == 20
    assert len(cv.runs) == 20

    # 60 steps ≤ 200: every grid point is drawn.
    assert len(cv.t) == 61
    for k, tk in enumerate(cv.t):
        assert tk == rel_approx(float(k), 4 * EPS)  # k·Δt, one or two roundings
        # powers of a float p: k multiplications, ≤ (k + 4)ε relative (plan D2)
        assert cv.expected[k] == rel_approx(1000.0 * 2.0 ** (-k / 10), (k + 4) * EPS)
        col = [run[k] for run in cv.runs]
        assert cv.mean[k] == rel_approx(sum(col) / 20, 2 * EPS)  # R = 20: all runs are drawn
    assert all(run[0] == 1000 for run in cv.runs)

    # The band at one half-life: exact quantiles of Binomial(1000, ½) (plan: about 469 to 531).
    assert cv.band_low[10] == exact_ppf(1000, Fraction(1, 2), Fraction(1, 40))
    assert cv.band_high[10] == exact_ppf(1000, Fraction(1, 2), Fraction(39, 40))
    assert cv.band_low[0] == cv.band_high[0] == 1000

    assert d.mean_at_half_life == cv.mean[10]
    assert d.mean_final == cv.mean[-1]
    assert d.first_run_final == cv.runs[0][-1]

    # Activity of run 1 over each step: decays ÷ Δt at mid-step times; its expectation.
    assert len(cv.activity_t) == 60
    for k in range(60):
        assert cv.activity_t[k] == rel_approx(k + 0.5, 4 * EPS)
        assert cv.activity_first_run[k] == rel_approx(cv.runs[0][k] - cv.runs[0][k + 1], 4 * EPS)
        # N0·2^(−k/s)·(1 − p)/Δt: (1 − p) costs ~8ε (above), the power ≤ (k + 4)ε
        assert cv.activity_expected[k] == rel_approx(
            1000.0 * 2.0 ** (-k / 10) * (1 - p), (k + 40) * EPS
        )
    assert cv.activity_expected[0] == pytest.approx(66.97, abs=5e-3)  # plan's hand value


def test_defaults_checks_all_pass_and_total_is_in_exact_interval() -> None:
    c = _run()
    by_id = {ch.id: ch for ch in c.checks}
    assert set(by_id) == {
        "decays_add_up",
        "survivors_at_half_life",
        "survivors_at_end",
        "spread_at_half_life",
    }
    assert by_id["decays_add_up"].kind == "exact_identity"
    for cid in ("survivors_at_half_life", "survivors_at_end", "spread_at_half_life"):
        assert by_id[cid].kind == "statistical_test"
    assert all(ch.passed is True for ch in c.checks), c.checks
    lo, hi = exact_central(20_000, Fraction(1, 2), Fraction(1, 10**6))
    assert (lo, hi) == (9654, 10346)  # the plan's stated interval, recomputed exactly
    total = round(c.decay.mean_at_half_life * 20)
    assert lo <= total <= hi


def test_estimates_on_defaults() -> None:
    c = _run()
    est = {e.method: e for e in c.decay.estimates}
    assert set(est) == {"first_run", "mean", "log_fit"}
    t, run1, mean = c.curves.t, c.curves.runs[0], c.curves.mean
    # Hand interpolation of the first crossing of N0/2 = 500 (display = full grid here).
    k = next(i for i, v in enumerate(run1) if v <= 500)
    expect = t[k] - (500 - run1[k]) * (t[k] - t[k - 1]) / (run1[k - 1] - run1[k])
    assert est["first_run"].value == rel_approx(expect, 1e-12)  # a few roundings of O(10)
    k = next(i for i, v in enumerate(mean) if v <= 500)
    expect = t[k] - (500 - mean[k]) * (t[k] - t[k - 1]) / (mean[k - 1] - mean[k])
    assert est["mean"].value == rel_approx(expect, 1e-12)
    assert est["log_fit"].value is not None
    for e in est.values():
        assert e.note


@pytest.mark.parametrize(("s", "runs"), [(10, 20), (1, 1), (4, 7)])
def test_log_fit_within_six_delta_method_standard_errors(s: int, runs: int) -> None:
    """N0 = 10⁶, H = 6: every expected total ≥ R·15,625, so all grid times are fitted.

    Reference standard error: the fitted slope is Σ c_k·ln N̄_k with WLS coefficients c_k; to
    first order Cov(ln N̄_j, ln N̄_k) = (1 − q_j)/(R·N0·q_j) for t_j ≤ t_k (from
    Cov(N_j, N_k) = N0·q_k(1 − q_j)). Six standard errors: a correct model exceeds it with
    probability ~2e-9. The bias of ln N̄ (about −Var/2, at most 1/(2·15,625) at the last time)
    is second order and well inside that margin.
    """
    n0, h, t_half = 1_000_000, 6, 10.0
    c = _run(n0=n0, half_lives=h, steps_per_half_life=s, runs=runs, half_life=t_half)
    t_hat = next(e.value for e in c.decay.estimates if e.method == "log_fit")
    assert t_hat is not None
    k = np.arange(h * s + 1)
    t = k * t_half / s
    q = 2.0 ** (-k / s)
    w = runs * n0 * q
    tbar = (w * t).sum() / w.sum()
    coef = w * (t - tbar) / (w * (t - tbar) ** 2).sum()
    jj, kk = np.meshgrid(k, k, indexing="ij")
    first = np.minimum(jj, kk)
    cov = (1 - q[first]) / (runs * n0 * q[first])
    se = math.sqrt(float(coef @ cov @ coef))
    lam = LN2 / t_half
    assert abs(LN2 / t_hat - lam) <= 6 * se, (LN2 / t_hat, lam, se)


def test_first_run_estimate_is_null_when_the_run_never_halves() -> None:
    # One nucleus, one half-life: find a seed whose run 1 keeps its nucleus (chance ½ each).
    seed = next(sd for sd in range(1000) if core.simulate(1, 1, 10, 1, sd)[0, -1] == 1)
    c = _run(n0=1, half_lives=1, runs=1, seed=seed)
    est = {e.method: e for e in c.decay.estimates}
    assert est["first_run"].value is None
    assert est["first_run"].note
    # Expected totals are ≤ 1 < 100: the log fit has no point to use.
    assert est["log_fit"].value is None
    assert est["log_fit"].note


def test_h1_omits_the_end_check() -> None:
    c = _run(half_lives=1)
    assert {ch.id for ch in c.checks} == {
        "decays_add_up",
        "survivors_at_half_life",
        "spread_at_half_life",
    }
    assert all(ch.passed is not False for ch in c.checks)


@pytest.mark.parametrize(("n0", "runs"), [(1000, 9), (39, 50)])
def test_spread_check_is_informational_outside_its_approximation(n0: int, runs: int) -> None:
    # R < 10 or N0/4 < 10 (39/4 = 9.75): the χ² approximation is not trusted (plan D8).
    c = _run(n0=n0, runs=runs)
    ch = next(x for x in c.checks if x.id == "spread_at_half_life")
    assert ch.kind == "informational"
    assert ch.passed is None


def test_spread_check_runs_at_its_edge() -> None:
    c = _run(n0=40, runs=10)  # N0/4 = 10 and R = 10 exactly
    ch = next(x for x in c.checks if x.id == "spread_at_half_life")
    assert ch.kind == "statistical_test"
    assert ch.passed is not None


def test_survivor_checks_informational_when_interval_is_everything() -> None:
    # Binomial(1, ½) and Binomial(1, ¼): the central 1 − 1e-6 interval is [0, 1], the whole range.
    c = _run(n0=1, runs=1, half_lives=2)
    by_id = {ch.id: ch for ch in c.checks}
    for cid in ("survivors_at_half_life", "survivors_at_end"):
        assert by_id[cid].kind == "informational"
        assert by_id[cid].passed is None


def test_more_than_twenty_runs_draws_twenty_with_a_note() -> None:
    c = _run(runs=30)
    assert c.decay.runs_drawn == 20
    assert len(c.curves.runs) == 20
    assert any("20" in note for note in c.notes)


@pytest.mark.parametrize("t_half", [1e-6, 1e12])
def test_half_life_bounds_give_finite_outputs(t_half: float) -> None:
    c = _run(half_life=t_half)
    d, cv = c.decay, c.curves
    lam = LN2 / t_half
    assert d.decay_constant == rel_approx(lam, 4 * EPS)
    assert d.dt == rel_approx(t_half / 10, 4 * EPS)
    floats = [d.decay_constant, d.dt, d.step_activity_factor, d.mean_at_half_life]
    floats += cv.t + cv.activity_t + cv.activity_first_run + cv.activity_expected + cv.expected
    floats += [e.value for e in d.estimates if e.value is not None]
    assert all(math.isfinite(x) for x in floats)
    # The step-mean activity factor does not depend on T½.
    assert d.step_activity_factor == rel_approx((1 - 2.0**-0.1) / (LN2 / 10), 32 * EPS)
    assert cv.t[-1] == rel_approx(6 * t_half, 4 * EPS)


def test_work_limit_edge_and_fine_steps() -> None:
    # s = 200, H = 20, R = 25: exactly 100,000 draws is allowed; display capped at 201 points.
    c = _run(steps_per_half_life=200, half_lives=20, runs=25, n0=10_000)
    assert len(c.curves.t) == 201
    assert c.curves.t[0] == 0.0
    assert c.curves.t[-1] == rel_approx(200.0, 4 * EPS)
    assert all(ch.passed is not False for ch in c.checks)
    # step_activity_factor → 1 as s → ∞: (1 − 2^(−1/200))/(ln2/200) = 0.99827...
    p = 2.0 ** (-1 / 200)
    # 1 − p ≈ 0.0035 cancels ~8 bits, so p's ½ulp becomes ~150ε relative: 1e-12 is safe.
    assert c.decay.step_activity_factor == rel_approx((1 - p) * 200 / LN2, 1e-12)


def test_one_step_per_half_life_factor() -> None:
    c = _run(steps_per_half_life=1)
    assert c.decay.step_activity_factor == rel_approx(0.5 / LN2, 8 * EPS)  # 0.7213...
    assert len(c.curves.t) == 7


# ---------------------------------------------------------------- refusals


@pytest.mark.parametrize(
    ("kw", "fragment"),
    [
        ({"n0": 0}, "n0"),
        ({"n0": -5}, "n0"),
        ({"n0": 1_000_001}, "n0"),
        ({"n0": True}, "n0"),
        ({"n0": 10.0}, "n0"),
        ({"half_life": 0.0}, "half_life"),
        ({"half_life": -1.0}, "half_life"),
        ({"half_life": 9.99e-7}, "half_life"),
        ({"half_life": 1.0001e12}, "half_life"),
        ({"half_life": float("nan")}, "half_life"),
        ({"half_life": float("inf")}, "half_life"),
        ({"half_life": 5e-324}, "half_life"),
        ({"half_lives": 0}, "half_lives"),
        ({"half_lives": 21}, "half_lives"),
        ({"half_lives": True}, "half_lives"),
        ({"steps_per_half_life": 0}, "steps_per_half_life"),
        ({"steps_per_half_life": 201}, "steps_per_half_life"),
        ({"runs": 0}, "runs"),
        ({"runs": 201}, "runs"),
        ({"runs": False}, "runs"),
        ({"seed": -1}, "seed"),
        ({"seed": 2**53}, "seed"),
        ({"extra": 1}, "extra"),
    ],
)
def test_refusals(kw: dict[str, object], fragment: str) -> None:
    with pytest.raises(ValidationError) as err:
        DecayInputs(**kw)  # type: ignore[arg-type]
    assert fragment in str(err.value)


def test_work_limit_refused_with_what_to_change() -> None:
    assert WORK_LIMIT == 100_000
    DecayInputs(runs=25, half_lives=20, steps_per_half_life=200)  # exactly at the limit
    with pytest.raises(ValidationError) as err:
        DecayInputs(runs=26, half_lives=20, steps_per_half_life=200)
    msg = str(err.value)
    assert "104,000" in msg
    assert "limit" in msg


# ---------------------------------------------------------------- checks can fail


def test_survivors_check_boundaries_are_the_exact_interval() -> None:
    trials, q = 20_000, 0.5
    lo, hi = exact_central(trials, Fraction(1, 2), Fraction(1, 10**6))
    for total, ok in [(10_000, True), (lo, True), (hi, True), (lo - 1, False), (hi + 1, False)]:
        ch = model.survivors_check("survivors_at_half_life", total, trials, q)
        assert ch.id == "survivors_at_half_life"
        assert ch.kind == "statistical_test"
        assert ch.passed is ok, (total, lo, hi)
    # At the end of H = 6: Binomial(20,000, 1/64).
    lo, hi = exact_central(trials, Fraction(1, 64), Fraction(1, 10**6))
    for total, ok in [(lo, True), (hi, True), (lo - 1, False), (hi + 1, False), (0, False)]:
        ch = model.survivors_check("survivors_at_end", total, trials, 2.0**-6)
        assert ch.passed is ok, (total, lo, hi)


def test_survivors_check_informational_when_it_cannot_fail() -> None:
    # Binomial(4, ½): P(X = 0) = 1/16 > 5e-7, so the interval is [0, 4], the whole range.
    assert exact_central(4, Fraction(1, 2), Fraction(1, 10**6)) == (0, 4)
    ch = model.survivors_check("survivors_at_half_life", 2, 4, 0.5)
    assert ch.kind == "informational"
    assert ch.passed is None
    # Binomial(40, ½): P(X = 0) = 2^−40 < 5e-7, so 0 and 40 are outside: the test can fail.
    lo, hi = exact_central(40, Fraction(1, 2), Fraction(1, 10**6))
    assert lo > 0
    assert hi < 40
    assert model.survivors_check("survivors_at_half_life", 0, 40, 0.5).passed is False


def test_spread_check_detects_too_little_and_too_much_spread() -> None:
    n0, runs = 400, 20  # N0/4 = 100: sd 10 at one half-life
    lo_q, hi_q = chi2.ppf(5e-7, runs), chi2.isf(5e-7, runs)
    # Alternating 190/210: each term (±10)²/100 = 1, the statistic is R = 20, mid-distribution.
    good = np.array([190, 210] * 10, dtype=np.int64)
    assert lo_q < 20 < hi_q
    ch = model.spread_check(good, n0)
    assert ch.kind == "statistical_test"
    assert ch.passed is True
    # Every run exactly N0/2: the statistic 0 is below the lower quantile (runs too alike).
    assert model.spread_check(np.full(runs, 200, dtype=np.int64), n0).passed is False
    # Runs spread far too widely: (±40)²/100 = 16 each, statistic 320 > the upper quantile.
    wide = np.array([160, 240] * 10, dtype=np.int64)
    assert hi_q < 320
    assert model.spread_check(wide, n0).passed is False


def _good_counts() -> tuple[np.ndarray, np.ndarray]:
    n = core.simulate(100, 2, 5, 4, 99)
    return n, -np.diff(n, axis=1)


def test_bookkeeping_check_passes_and_fails() -> None:
    n, decays = _good_counts()
    ch = model.bookkeeping_check(n, decays)
    assert ch.id == "decays_add_up"
    assert ch.kind == "exact_identity"
    assert ch.passed is True
    bad = decays.copy()
    bad[2, 3] += 1  # one extra decay: the run's sum no longer equals N0 − N_end
    assert model.bookkeeping_check(n, bad).passed is False
    k = int(np.argmax(decays[1] != decays[1, 0]))  # a step whose decays differ from step 0
    assert decays[1, k] != decays[1, 0]
    swapped = decays.copy()
    swapped[1, [0, k]] = swapped[1, [k, 0]]  # the sum is unchanged but the steps are wrong
    assert model.bookkeeping_check(n, swapped).passed is False
