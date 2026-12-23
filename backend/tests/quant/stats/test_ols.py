"""OLS (roadmap 5.4): the fit and its inference against independent references.

References (plan ROADMAP_5_4_PLAN.md): NIST StRD linear regression certified values (all 11
files), exact ``Fraction`` least squares on the same doubles (the normal equations solved in
exact arithmetic, where squaring the condition number costs nothing), a simple regression worked
by hand (classical and HC0-HC3 standard errors, leverages, R², F), and stated edge cases.
"""

from __future__ import annotations

import math
import re
import warnings
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest

from simforge.quant.stats.ols import RankError, fit, t_interval, t_pvalue

NIST = Path(__file__).parents[1] / "nist"

# name: (polynomial degree or None for the file's own columns, intercept)
FILES = {
    "Norris": (1, True),
    "Pontius": (2, True),
    "NoInt1": (1, False),
    "NoInt2": (1, False),
    "Filip": (10, True),
    "Longley": (None, True),
    "Wampler1": (5, True),
    "Wampler2": (5, True),
    "Wampler3": (5, True),
    "Wampler4": (5, True),
    "Wampler5": (5, True),
}

# Regression guard, calibrated on 2026-12-10 (measured minimum LRE minus 1.0, rounded down, and
# never above C - 0.5 where C is the exact computation's LRE against the certified value): the
# independent references are the certified values and the exact computation; these floors only
# stop the accuracy from silently getting worse. (coefficients, standard errors)
# The allowance is 1.0, not 0.5, because LAPACK's QR takes CPU-dependent code paths: on one
# GitHub runner (2026-12-11) Wampler3-5's coefficients reached LRE 10.61, 8.61 and 6.61 against
# 11.2, 9.2 and 7.2 on the machine that set the floors (a spread of 0.6). Floors that stay at the
# exact-fit cap (15.5) are unchanged.
FLOORS = {
    "Norris": (13.1, 12.9),
    "Pontius": (12.5, 12.8),
    "NoInt1": (13.7, 14.2),
    "NoInt2": (14.3, 13.8),
    "Filip": (6.4, 6.6),
    "Longley": (10.2, 11.6),
    "Wampler1": (15.5, 15.5),
    "Wampler2": (12.2, 15.5),
    "Wampler3": (10.2, 12.1),
    "Wampler4": (8.2, 12.1),
    "Wampler5": (6.2, 12.1),
}
# Against exact least squares on the same doubles (the plan's table, QR + refinement, minus 1.0,
# the same cross-machine allowance).
EXACT_FLOORS = {
    "Norris": 14.7,
    "Pontius": 14.5,
    "NoInt1": 15.5,
    "NoInt2": 15.5,
    "Filip": 6.6,
    "Longley": 10.4,
    "Wampler1": 15.5,
    "Wampler2": 15.5,
    "Wampler3": 9.9,
    "Wampler4": 7.9,
    "Wampler5": 5.9,
}


def read(name: str) -> tuple[dict[str, object], np.ndarray]:
    text = (NIST / f"{name}.dat").read_text().replace("\r", "")
    lines = text.split("\n")
    first, last = map(int, re.search(r"Data\s*\(lines\s+(\d+) to\s+(\d+)\)", text).groups())  # type: ignore[union-attr]
    coef: dict[int, tuple[Fraction, Fraction]] = {}
    for line in lines[: first - 1]:
        m = re.match(r"\s*B(\d+)\s+(\S+)\s+(\S+)", line)
        if m:
            coef[int(m.group(1))] = (Fraction(m.group(2)), Fraction(m.group(3)))
    sd = next(m.group(1) for x in lines if (m := re.match(r"\s*Standard Deviation\s+(\S+)", x)))
    r2 = next(x for x in lines if "R-Squared" in x).split()[-1]
    rows = np.array([[float(v) for v in x.split()] for x in lines[first - 1 : last] if x.strip()])
    return {"coef": [coef[k] for k in sorted(coef)], "sd": Fraction(sd), "r2": Fraction(r2)}, rows


def design(name: str) -> tuple[np.ndarray, np.ndarray, bool]:
    _, rows = read(name)
    degree, intercept = FILES[name]
    y = rows[:, 0]
    x = (
        rows[:, 1:]
        if degree is None
        else np.column_stack([rows[:, 1] ** k for k in range(1, degree + 1)])
    )
    return x, y, intercept


def lre(value: float | None, ref: Fraction) -> float:
    assert value is not None
    if ref == 0:
        return 16.0 if value == 0 else -math.log10(abs(value))
    err = abs(Fraction(value) - ref) / abs(ref)
    return 16.0 if err == 0 else min(16.0, -math.log10(float(err)))


def exact_ls(x: np.ndarray, y: np.ndarray, intercept: bool) -> list[Fraction]:
    """Least squares in exact rational arithmetic: the normal equations, Gauss-Jordan."""
    rows = [[Fraction(1)] * intercept + [Fraction(float(v)) for v in r] for r in x]
    ys = [Fraction(float(v)) for v in y]
    p = len(rows[0])
    a = [[sum((r[i] * r[j] for r in rows), Fraction(0)) for j in range(p)] for i in range(p)]
    c = [sum((r[i] * v for r, v in zip(rows, ys, strict=True)), Fraction(0)) for i in range(p)]
    m = [a[i] + [c[i]] for i in range(p)]
    for i in range(p):
        pivot = next(k for k in range(i, p) if m[k][i] != 0)
        m[i], m[pivot] = m[pivot], m[i]
        for k in range(p):
            if k != i and m[k][i] != 0:
                f = m[k][i] / m[i][i]
                m[k] = [u - f * v for u, v in zip(m[k], m[i], strict=True)]
    return [m[i][p] / m[i][i] for i in range(p)]


# --- 1. NIST StRD ------------------------------------------------------------------------------


@pytest.mark.parametrize("name", list(FILES))
def test_nist_certified_values(name: str) -> None:
    cert, _ = read(name)
    x, y, intercept = design(name)
    f = fit(x, y, intercept)
    coef_floor, se_floor = FLOORS[name]
    pairs = cert["coef"]
    assert isinstance(pairs, list)
    assert min(lre(b, c[0]) for b, c in zip(f.beta, pairs, strict=True)) >= coef_floor
    assert min(lre(s, c[1]) for s, c in zip(f.se, pairs, strict=True)) >= se_floor
    sd = cert["sd"]
    assert isinstance(sd, Fraction)
    if sd == 0:  # Wampler1-2: an exact fit
        assert f.perfect
        assert f.s == 0.0
    else:
        assert lre(f.s, sd) >= min(se_floor, 12.0)
    r2 = cert["r2"]
    assert isinstance(r2, Fraction)
    assert lre(f.r2, r2) >= min(coef_floor, 12.0)
    # The normal equations hold at the solution, within the stated 10·ε·κ.
    assert f.normal_eq <= 10.0


@pytest.mark.parametrize("name", list(FILES))
def test_against_exact_least_squares(name: str) -> None:
    x, y, intercept = design(name)
    f = fit(x, y, intercept)
    exact = exact_ls(x, y, intercept)
    assert min(lre(b, e) for b, e in zip(f.beta, exact, strict=True)) >= EXACT_FLOORS[name]


# --- 2. Simple regression by hand --------------------------------------------------------------
# x = 1..5, y = 2, 4, 5, 4, 5: x̄ = 3, ȳ = 4, Sxx = 10, Sxy = 6, slope 0.6, intercept 2.2.
# Fitted 2.8, 3.4, 4.0, 4.6, 5.2; e = -0.8, 0.6, 1, -0.6, -0.2; RSS = 2.4, s² = 0.8 on 3 df.
# Leverages 1/5 + (x - 3)²/10 = 0.6, 0.3, 0.2, 0.3, 0.6. TSS = 6, R² = 0.6, F = 3.6 / 0.8 = 4.5.
X5 = np.array([1.0, 2, 3, 4, 5])
Y5 = np.array([2.0, 4, 5, 4, 5])


def test_simple_regression_by_hand() -> None:
    f = fit(X5[:, None], Y5, True)
    assert f.beta == pytest.approx([2.2, 0.6], abs=1e-15)
    assert f.s == pytest.approx(math.sqrt(0.8), rel=1e-15)
    assert f.se[1] == pytest.approx(math.sqrt(0.8 / 10), rel=1e-14)
    assert f.se[0] == pytest.approx(math.sqrt(0.8 * (1 / 5 + 9 / 10)), rel=1e-14)
    assert f.leverage == pytest.approx([0.6, 0.3, 0.2, 0.3, 0.6], abs=1e-15)
    assert f.r2 == pytest.approx(0.6, abs=1e-15)
    assert f.adj_r2 == pytest.approx(1 - 0.4 * 4 / 3, abs=1e-15)
    assert f.f == pytest.approx(4.5, rel=1e-14)
    assert f.df == 3
    # Slope HC errors: Σ(x - x̄)² ωᵢ / Sxx², ω = e², e² n/(n-p), e²/(1-h), e²/(1-h)².
    dx2 = [4, 1, 0, 1, 4]
    e2 = [0.64, 0.36, 1.0, 0.36, 0.04]
    h = [0.6, 0.3, 0.2, 0.3, 0.6]
    hc0 = sum(a * b for a, b in zip(dx2, e2, strict=True)) / 100
    hc2 = sum(a * b / (1 - c) for a, b, c in zip(dx2, e2, h, strict=True)) / 100
    hc3 = sum(a * b / (1 - c) ** 2 for a, b, c in zip(dx2, e2, h, strict=True)) / 100
    assert hc0 == pytest.approx(0.0344)  # 3.44 / 100, by hand
    assert f.hc_se["HC0"][1] == pytest.approx(math.sqrt(hc0), rel=1e-13)
    assert f.hc_se["HC1"][1] == pytest.approx(math.sqrt(hc0 * 5 / 3), rel=1e-13)
    assert f.hc_se["HC2"][1] == pytest.approx(math.sqrt(hc2), rel=1e-13)
    assert f.hc_se["HC3"][1] == pytest.approx(math.sqrt(hc3), rel=1e-13)


def test_t_pvalue_and_interval_by_hand() -> None:
    # Student's t on 2 df has the closed form P(|T| > t) = 1 - t/√(2 + t²).
    t = 1.7
    assert t_pvalue(t, 2) == pytest.approx(1 - t / math.sqrt(2 + t * t), rel=1e-13)
    assert t_pvalue(None, 3) is None
    # The 95 % quantile on 2 df solves 0.975 = 1/2 + q/(2√(2 + q²)): q² = 2·0.95²/(1 - 0.95²).
    q = math.sqrt(2 * 0.95**2 / (1 - 0.95**2))
    low, high = t_interval(1.0, 0.5, 2, 0.95)  # type: ignore[misc]
    assert (low, high) == pytest.approx((1 - q * 0.5, 1 + q * 0.5), rel=1e-12)
    assert t_interval(None, 0.5, 2, 0.95) is None


# --- 3. Leverage 1 -----------------------------------------------------------------------------


def test_leverage_one_nulls_hc2_and_hc3_only() -> None:
    # A predictor that is 1 on one row and 0 elsewhere fits that row exactly: h = 1 there.
    x = np.array([[1.0, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 1]])
    y = np.array([1.0, 3, 2, 5, 4, 9])
    f = fit(x, y, True)
    assert f.leverage_ones == 1
    assert f.leverage[-1] == pytest.approx(1.0, abs=1e-12)
    assert all(v is None for v in f.hc_se["HC2"] + f.hc_se["HC3"])
    assert all(v is not None and math.isfinite(v) for v in f.hc_se["HC0"] + f.se)
    assert float(np.sum(f.leverage)) == pytest.approx(3.0, abs=1e-12)  # leverages sum to p


# --- 7. Edge cases -----------------------------------------------------------------------------


def test_exact_line_is_a_perfect_fit() -> None:
    # y = 0.3 + 0.1x is exact in real numbers; its decimals are rounded as doubles.
    x = np.array([1.0, 2.0, 3.0])
    f = fit(x[:, None], 0.3 + 0.1 * x, True)
    assert f.perfect
    assert f.s == 0.0
    assert f.t == [None, None]
    assert f.f is None
    assert all(v is None for v in f.hc_t["HC3"])


def test_data_above_rounding_level_is_not_a_perfect_fit() -> None:
    # About 45 ulps of scatter around 1e8 is data, not rounding: R² and t must be reported.
    # Reference: R² by exact Fraction arithmetic on the same doubles.
    rng = np.random.default_rng(5)
    x = np.arange(100.0)
    y = 1e8 + rng.normal(0.0, 1e-6, 100)
    f = fit(x[:, None], y, True)
    assert not f.perfect
    assert f.t[1] is not None
    fx = [Fraction(v) for v in x]
    fy = [Fraction(v) for v in y]
    mx, my = sum(fx) / 100, sum(fy) / 100
    sxy = sum((a - mx) * (b - my) for a, b in zip(fx, fy, strict=True))
    sxx = sum((a - mx) ** 2 for a in fx)
    syy = sum((b - my) ** 2 for b in fy)
    r2 = float(sxy * sxy / (sxx * syy))
    # Only the exact real line reaches r2: a double intercept near 1e8 can be off by
    # ε·1e8/2 ≈ 1.1e-8, raising RSS by up to 100·(1.1e-8)² ≈ 1.2e-14, about 1.2e-4 of
    # TSS ≈ 100·(1e-6)². So R² may differ by about 1.2e-4 (measured 2.2e-5).
    assert f.r2 == pytest.approx(r2, abs=2e-4)


def test_constant_response() -> None:
    f = fit(X5[:, None], np.full(5, 7.0), True)
    assert f.perfect
    assert f.r2 is None
    assert f.f is None
    assert f.beta == pytest.approx([7.0, 0.0], abs=1e-14)


def test_no_intercept_is_uncentred_and_has_no_f() -> None:
    f = fit(X5[:, None], Y5, False)
    assert f.r2_kind == "uncentred"
    assert f.f is None
    assert not f.constant_predictor
    # Σxy / Σx² = (2 + 8 + 15 + 16 + 25) / 55 = 66/55 = 1.2.
    assert f.beta[0] == pytest.approx(1.2, rel=1e-15)
    rss = sum((b - 1.2 * a) ** 2 for a, b in zip(X5, Y5, strict=True))
    assert f.r2 == pytest.approx(1 - rss / float(np.sum(Y5 * Y5)), rel=1e-14)


def test_no_intercept_with_a_constant_predictor_is_noted() -> None:
    f = fit(np.column_stack([np.ones(5), X5]), Y5, False)
    assert f.constant_predictor
    assert f.beta == pytest.approx([2.2, 0.6], abs=1e-14)


def test_rank_refusals() -> None:
    # Pivoting usually leaves the intercept for last; the constant predictor must still be named.
    for c in (3.0, 0.3, 100.0, 1.0):
        with pytest.raises(RankError) as constant:
            fit(np.column_stack([X5, np.full(5, c)]), Y5, True)
        assert (constant.value.column, constant.value.constant) == (2, True)
    # A dummy for every category: no column is constant, but together they make the intercept.
    a = np.array([1.0, 0.0, 1.0, 0.0, 1.0])
    with pytest.raises(RankError) as trap:
        fit(np.column_stack([X5, a, 1.0 - a]), Y5, True)
    assert (trap.value.column, trap.value.constant) == (0, False)
    combo = np.column_stack([X5, X5**2, X5 + X5**2])
    with pytest.raises(RankError) as combination:
        fit(combo, Y5, True)
    assert not combination.value.constant
    with pytest.raises(ValueError, match="more complete rows"):
        fit(X5[:2, None], Y5[:2], True)


def test_one_degree_of_freedom() -> None:
    f = fit(X5[:3, None], np.array([1.0, 3.0, 2.0]), True)
    assert f.df == 1
    # slope Sxy/Sxx = (-1·-1 + 0 + 1·0)/2 = 0.5; intercept 2 - 0.5·2 = 1.
    assert f.beta == pytest.approx([1.0, 0.5], abs=1e-15)


@pytest.mark.parametrize("scale", [1e300, 1e-300])
def test_huge_and_tiny_scales(scale: float) -> None:
    # Scaling by powers of two inside the fit: a rescaled column gives a rescaled coefficient.
    f = fit((X5 * scale)[:, None], Y5, True)
    assert f.beta[1] == pytest.approx(0.6 / scale, rel=1e-14)
    assert f.r2 == pytest.approx(0.6, abs=1e-14)
    g = fit(X5[:, None], Y5 * 1e300, True)
    assert g.beta == pytest.approx([2.2e300, 0.6e300], rel=1e-14)
    assert g.s == pytest.approx(math.sqrt(0.8) * 1e300, rel=1e-14)
    assert all(v is not None and math.isfinite(v) for v in g.hc_se["HC3"])


# ---- robust errors of an exactly fitted group (bug hunt 2026-12-22) --------------------------
# Group A holds four equal responses, group B six different ones, coded as 0/1 dummies. By hand,
# with B's mean 26/6 = 13/3: residuals 0 in A and y - 13/3 in B, squared sum e2.
GROUP_B = [Fraction(v) for v in (1, 2, 4, 7, 3, 9)]
E2_B = sum((v - Fraction(13, 3)) ** 2 for v in GROUP_B)


def _two_groups(scale: float = 1.0) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    a = np.array([1.0] * 4 + [0.0] * 6)
    y = np.array([4.0] * 4 + [float(v) for v in GROUP_B]) * scale
    return a, 1.0 - a, y


@pytest.mark.parametrize("scale", [1.0, 0.1, 1e8, 1e-8])
def test_exactly_fitted_group_has_no_robust_error(scale: float) -> None:
    a, b, y = _two_groups(scale)
    f = fit(np.column_stack([a, b]), y, False)
    assert f.beta[0] == pytest.approx(4.0 * scale, rel=1e-14)
    # var(b_A) = sum over A of e^2 (...) = 0 exactly, so every type is undefined for A...
    # ...and for B, a mean of 6: HC0 = e2/36, HC1 = HC0 n/(n - 2), h = 1/6 in HC2 and HC3.
    hc0 = E2_B / 36
    expected = {
        "HC0": hc0,
        "HC1": hc0 * Fraction(10, 8),
        "HC2": hc0 / Fraction(5, 6),
        "HC3": hc0 / Fraction(5, 6) ** 2,
    }
    for name, variance in expected.items():
        assert f.hc_se[name][0] is None
        assert f.hc_t[name][0] is None
        assert f.hc_se[name][1] == pytest.approx(math.sqrt(variance) * scale, rel=1e-13)
    assert f.hc_rounding == set(expected)


def test_intercept_of_an_exactly_fitted_base_group() -> None:
    _, b, y = _two_groups()
    f = fit(b[:, None], y, True)  # intercept = mean of A (exact), slope = mean B - mean A
    for name in ("HC0", "HC1", "HC2", "HC3"):
        assert f.hc_se[name][0] is None
        assert f.hc_se[name][1] is not None  # A adds 0, so this is B's own error
    assert f.hc_se["HC0"][1] == pytest.approx(math.sqrt(E2_B / 36), rel=1e-13)


def test_a_small_but_real_robust_error_is_kept() -> None:
    # Group A varies by 1 part in 1e10, far above rounding (1e-16): its mean's HC0 variance is
    # sum(d^2)/16 with d = +-delta, so the SE is delta/2.
    a, b, y = _two_groups()
    delta = 2.0**-31  # 4 + delta is exact in a double
    y[:4] += np.array([delta, -delta, delta, -delta])
    f = fit(np.column_stack([a, b]), y, False)
    # The residuals carry about 4e-16 of rounding against 5e-10: 1e-6 relative.
    assert f.hc_se["HC0"][0] == pytest.approx(delta / 2.0, rel=1e-5)
    assert not f.hc_rounding


@pytest.mark.parametrize("powers", [(1,), (1, 2)])
@pytest.mark.parametrize("seed", range(8))
def test_exactly_fitted_group_beside_a_badly_scaled_trend(
    powers: tuple[int, ...], seed: int
) -> None:
    # Group B follows a trend in the year (condition number about 4e2, and 2e5 with its square),
    # which spreads rounding error into A's projection row; A's robust variance is still 0.
    a = np.array([1.0] * 4 + [0.0] * 20)
    year = np.concatenate([np.zeros(4), 2000.0 + np.arange(20)])
    noise = np.random.default_rng(seed).normal(size=20)
    y = np.concatenate([np.full(4, 4.0), 50.0 + 0.3 * np.arange(20) + noise])
    x = np.column_stack([a, 1.0 - a, *[year**k for k in powers]])
    f = fit(x, y, False)
    for name in ("HC0", "HC1", "HC2", "HC3"):
        assert f.hc_se[name][0] is None
        assert all(v is not None for v in f.hc_se[name][1:])
    # A real scatter of +-1e-9 in A is kept: HC0 variance 4d^2/16, so SE = d/2.
    y[:4] += np.array([1e-9, -1e-9, 1e-9, -1e-9])
    # The sum 4 + 1e-9 is rounded to 4e-16 (4e-7 of d); A's row keeps noise of about
    # 1e-12 beside it, 1e-3 of the SE.
    assert fit(x, y, False).hc_se["HC0"][0] == pytest.approx(5e-10, rel=1e-2)


def test_a_slope_beyond_the_range_of_a_double_is_undefined_without_a_warning() -> None:
    # y = i, x = i * 2^-1070: the exact slope 2^1070 is above the largest double (about 2^1024).
    y = np.arange(1.0, 9.0) + np.array([0.0, 0.1, 0.0, -0.1, 0.1, 0.0, -0.1, 0.0])
    x = np.array([math.ldexp(i, -1070) for i in range(1, 9)]).reshape(-1, 1)
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        out = fit(x, y, intercept=False)
    assert out.beta == [None]
