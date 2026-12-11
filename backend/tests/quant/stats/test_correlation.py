"""Correlation (roadmap 5.3): Pearson and Spearman against independent references.

References (plan ROADMAP_5_3_PLAN.md): NIST StRD Norris (a simple regression with an intercept,
so r² equals the certified R² exactly), exact ``Fraction`` arithmetic on the same doubles, hand
cases, Pearson's exact null density of r integrated numerically, the closed-form t CDF for 2
degrees of freedom, and Spearman's exact permutation null by enumeration with ``itertools``.
"""

from __future__ import annotations

import itertools
import math
import re
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest
from scipy import integrate, special

from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.stats.correlation import (
    average_ranks,
    fisher_interval,
    pearson,
    spearman,
    spearman_exact_pvalue,
    t_pvalue,
)
from simforge.quant.stats.correlation_model import CorrelationComputation, _checks, _estimate
from simforge.quant.stats.correlation_model import run as run_correlation
from simforge.quant.stats.schemas import CorrelationRequest

NIST = Path(__file__).parents[1] / "nist"
EPS = 2.0**-52


def read_regression(name: str) -> tuple[dict[str, Fraction], list[float], list[float]]:
    text = (NIST / f"{name}.dat").read_text().replace("\r", "")
    lines = text.split("\n")
    first, last = map(int, re.search(r"Data\s*\(lines\s+(\d+) to\s+(\d+)\)", text).groups())  # type: ignore[union-attr]
    r2 = next(x for x in lines if "R-Squared" in x).split()[-1]
    rows = [x.split() for x in lines[first - 1 : last] if x.strip()]
    return {"r2": Fraction(r2)}, [float(r[0]) for r in rows], [float(r[1]) for r in rows]


def exact_r2(x: list[float], y: list[float]) -> Fraction:
    fx, fy = [Fraction(v) for v in x], [Fraction(v) for v in y]
    mx, my = sum(fx, Fraction(0)) / len(fx), sum(fy, Fraction(0)) / len(fy)
    sxy = sum(((a - mx) * (b - my) for a, b in zip(fx, fy, strict=True)), Fraction(0))
    sxx = sum(((a - mx) ** 2 for a in fx), Fraction(0))
    syy = sum(((b - my) ** 2 for b in fy), Fraction(0))
    return sxy * sxy / (sxx * syy)


def lre(value: float, ref: Fraction) -> float:
    err = abs(Fraction(value) - ref) / abs(ref)
    return 16.0 if err == 0 else min(16.0, -math.log10(float(err)))


def r_of(x: list[float] | np.ndarray, y: list[float] | np.ndarray) -> float:
    core = pearson(np.asarray(x, dtype=float), np.asarray(y, dtype=float))
    assert core.value is not None
    return core.value


# --- 1. NIST and exact arithmetic --------------------------------------------------------------


@pytest.mark.parametrize("name", ["Norris", "Pontius"])
def test_r_squared_against_nist_and_exact_arithmetic(name: str) -> None:
    certified, y, x = read_regression(name)
    r = r_of(x, y)
    exact = exact_r2(x, y)
    # Norris is a straight-line fit with an intercept, so r² = R² exactly; the inputs limit how
    # close any double computation can get (C, the exact computation's LRE), so the bound is
    # min(13, C - 0.5). 1 - r² is compared too, because r² near 1 hides the digits that matter.
    if name == "Norris":
        ceiling = lre(float(exact), certified["r2"])
        assert lre(r * r, certified["r2"]) >= min(13.0, ceiling - 0.5)
        c1 = lre(float(1 - exact), 1 - certified["r2"])
        assert lre(1 - r * r, 1 - certified["r2"]) >= min(9.0, c1 - 1.0)
    # Against exact arithmetic on the same doubles: the method's own accuracy, r² to 13 digits.
    assert lre(r * r, exact) >= 13.0


def test_offset_data_keeps_its_digits() -> None:
    # Values near 1e7 that differ by 0.1 (as NIST NumAcc3): naive centring would lose them.
    base = 1e7
    x = [base + v for v in (0.1, 0.2, 0.3, 0.4, 0.6)]
    y = [base + v for v in (0.3, 0.1, 0.4, 0.5, 0.9)]
    r = r_of(x, y)
    exact = exact_r2(x, y)
    assert r > 0
    assert lre(r * r, exact) >= 13.0


def test_subnormal_and_huge_values() -> None:
    # Exact multiples of a power of two keep r exactly: 1,2,3,4 against 1,3,2,4 has r = 0.8.
    a, b = np.array([1.0, 2, 3, 4]), np.array([1.0, 3, 2, 4])
    assert r_of(a, b) == pytest.approx(0.8, abs=4 * EPS)
    assert r_of(a * 2.0**-1070, b * 2.0**-1070) == r_of(a, b)
    assert r_of(a * 2.0**1020, b * 2.0**1020) == r_of(a, b)


# --- 2. hand cases and invariances ---------------------------------------------------------------


def test_a_perfect_line_one_rounding_short_is_reported_as_perfect() -> None:
    # y = 3.1x + 0.7 is an exact line in real numbers, but each y is rounded to a double, so the
    # computed r lands within a few ε of 1 (here below it). It is indistinguishable from a
    # perfect fit, so it is reported as 1, counted as clipped, and gets no t p-value.
    x = np.array([2.74, -4.6, -9.18, -9.67, 6.27, 8.26])
    coef = pearson(x, 3.1 * x + 0.7)
    assert (coef.value, coef.clipped) == (1.0, True)
    estimate = _estimate(coef, 6, 0.95, None)
    assert estimate.p_value is None
    assert (estimate.interval_low, estimate.interval_high) == (1.0, 1.0)
    assert any("perfect fit" in note for note in estimate.notes)


def test_the_rounding_check_fails_beyond_four_eps() -> None:
    # The check's threshold is 4ε (the justified rounding allowance); 5ε must fail, 4ε pass.
    assert _checks([], 5 * EPS, 1)[0].passed is False
    assert _checks([], 4 * EPS, 1)[0].passed is True


def test_perfect_zero_and_constant() -> None:
    x = np.array([-2.0, -1, 0, 1, 2])
    # A perfect line is r = ±1 up to the rounding of two square roots and a division (≤ 4ε).
    assert abs(r_of(x, 3 * x + 2) - 1.0) <= 4 * EPS
    assert abs(r_of(x, -x) + 1.0) <= 4 * EPS
    assert r_of(x, x * x) == 0.0  # symmetric: Σ x·x² = 0 exactly
    assert pearson(x, np.full(5, 7.0)).value is None
    assert pearson(np.array([1.0, 2]), np.array([3.0, 5])).value is None  # n < 3


def test_affine_and_monotone_invariance() -> None:
    rng = np.random.default_rng(5)
    x, y = rng.normal(size=40), rng.normal(size=40)
    r = r_of(x, y)
    assert r_of(3 * x + 1, -2 * y + 5) == pytest.approx(-r, abs=8 * EPS)
    rs = spearman(x, y).value
    assert spearman(np.exp(x), y**3).value == rs  # ranks unchanged by increasing maps


def test_average_ranks_and_spearman_with_ties_by_hand() -> None:
    assert list(average_ranks(np.array([10.0, 20, 20, 30]))) == [1.0, 2.5, 2.5, 4.0]
    # x ranks 1,2.5,2.5,4; y = 1,2,3,4 ranks 1,2,3,4. Means 2.5; deviations x: -1.5,0,0,1.5,
    # y: -1.5,-0.5,0.5,1.5. Sxy = 2.25 + 2.25 = 4.5; Sxx = 4.5; Syy = 5. r_s = 4.5/√22.5.
    rs = spearman(np.array([10.0, 20, 20, 30]), np.array([1.0, 2, 3, 4])).value
    assert rs == pytest.approx(4.5 / math.sqrt(22.5), abs=4 * EPS)


def test_spearman_of_all_tied_is_none() -> None:
    assert spearman(np.ones(5), np.arange(5.0)).value is None


# --- 3. Spearman's exact permutation null --------------------------------------------------------


def enumerate_p(n: int, rs_obs: float) -> float:
    base = list(range(1, n + 1))
    hits = total = 0
    for perm in itertools.permutations(base):
        d2 = sum((a - b) ** 2 for a, b in zip(base, perm, strict=True))
        rs = 1 - Fraction(6 * d2, n * (n * n - 1))
        total += 1
        hits += abs(rs) >= abs(Fraction(rs_obs).limit_denominator(10**6))
    return hits / total


@pytest.mark.parametrize("perm", [(2, 1, 4, 3, 5), (5, 4, 3, 2, 1), (3, 1, 5, 2, 4)])
def test_spearman_exact_p_by_enumeration(perm: tuple[int, ...]) -> None:
    x = np.arange(1.0, 6.0)
    y = np.array(perm, dtype=float)
    rs = spearman(x, y).value
    assert rs is not None
    assert spearman_exact_pvalue(rs, 5) == pytest.approx(enumerate_p(5, rs), abs=1e-12)


def test_t_approximation_against_the_exact_spearman_null_at_n7() -> None:
    # Over every attainable r_s at n = 7, the t approximation is within 0.03 of the exact
    # two-sided p (the largest gap was 0.0273 at planning time); |r_s| = 1 has no t p-value.
    n = 7
    worst = 0.0
    for d2 in range(0, n * (n * n - 1) // 3 + 1, 2):
        rs = 1 - 6 * d2 / (n * (n * n - 1))
        if abs(rs) >= 1:
            continue
        p_t = t_pvalue(rs, n)
        assert p_t is not None
        worst = max(worst, abs(p_t - spearman_exact_pvalue(rs, n)))
    assert worst <= 0.03


# --- 4. Pearson's null distribution and the Fisher interval --------------------------------------


@pytest.mark.parametrize(("n", "r"), [(4, 0.3), (4, 0.9), (10, 0.5), (10, -0.2)])
def test_t_pvalue_equals_the_exact_null_density_of_r(n: int, r: float) -> None:
    # Under rho = 0 (bivariate normal), r has density (1 - r²)^((n-4)/2) / B(1/2, (n-2)/2).
    def f(t: float) -> float:
        return float((1 - t * t) ** ((n - 4) / 2) / special.beta(0.5, (n - 2) / 2))

    tail, _ = integrate.quad(f, abs(r), 1.0, epsabs=1e-14, epsrel=1e-12)
    p = t_pvalue(r, n)
    assert p is not None
    assert p == pytest.approx(2 * tail, rel=1e-9)


def test_t_pvalue_closed_form_for_two_degrees_of_freedom() -> None:
    # n = 4: t = r √(2 / (1 - r²)); two-sided p = 2(1 - F(|t|)), F(t) = 1/2 + t/(2√(2 + t²)).
    r = 0.6
    t = r * math.sqrt(2 / (1 - r * r))
    p_ref = 2 * (0.5 - t / (2 * math.sqrt(2 + t * t)))
    assert t_pvalue(r, 4) == pytest.approx(p_ref, rel=1e-12)


def test_t_pvalue_edges() -> None:
    assert t_pvalue(1.0, 10) is None
    assert t_pvalue(-1.0, 10) is None
    assert t_pvalue(0.5, 2) is None
    p = t_pvalue(1 - 1e-15, 1000)
    assert p is not None
    assert math.isfinite(p)  # finite, never NaN
    assert p >= 0.0


def test_fisher_interval_by_hand() -> None:
    # atanh 0.5 = 0.549306...; z_0.975 / √25 = 1.959964 / 5 = 0.391993; tanh of the two ends.
    lo, hi = fisher_interval(0.5, 28, 0.95)  # type: ignore[misc]
    assert lo == pytest.approx(0.156028, abs=2e-6)
    assert hi == pytest.approx(0.735818, abs=2e-6)
    assert fisher_interval(0.5, 3, 0.95) is None
    assert fisher_interval(1.0, 10, 0.95) == (1.0, 1.0)
    # Bonett-Wright's variance multiplies the half-width in z by √(1 + r²/2).
    lo2, hi2 = fisher_interval(0.5, 28, 0.95, variance_factor=1.125)  # type: ignore[misc]
    half = 1.959963984540054 * math.sqrt(1.125) / 5
    assert lo2 == pytest.approx(math.tanh(math.atanh(0.5) - half), rel=1e-12)
    assert hi2 == pytest.approx(math.tanh(math.atanh(0.5) + half), rel=1e-12)


# --- the model -----------------------------------------------------------------------------------


def _run(csv: bytes, **extra: object) -> CorrelationComputation:
    import base64

    source = {"kind": "upload", "content_base64": base64.b64encode(csv).decode()}
    return run_correlation(CorrelationRequest.model_validate({"source": source, **extra}))


def test_model_pairwise_rows_by_hand() -> None:
    # Row 3 has no y: the (x, y) pair uses rows 1, 2, 4, 5, 6; (x, z) uses all six rows.
    csv = b"x,y,z\n1,1,6\n2,3,5\n3,NA,4\n4,2,3\n5,4,2\n6,6,1\n"
    comp = _run(csv)
    xy, xz, yz = comp.pairs
    assert (xy.n, xz.n, yz.n) == (5, 6, 5)
    # x = 1,2,4,5,6 and y = 1,3,2,4,6 on the common rows: means 3.6 and 3.2;
    # Sxy = 13.4 (by hand), Sxx = 17.2, Syy = 14.8: r = 13.4 / √(17.2 x 14.8).
    assert xy.pearson.value == pytest.approx(13.4 / math.sqrt(17.2 * 14.8), abs=4 * EPS)
    assert xz.pearson.value is not None
    assert abs(xz.pearson.value + 1.0) <= 4 * EPS  # z = 7 - x
    assert xz.spearman.value == -1.0
    # Exact null at n = 6: 2 of the 720 orderings reach |r_s| = 1 (one each way).
    assert xz.spearman.p_value == pytest.approx(2 / 720, rel=1e-12)
    assert xz.spearman.p_label == "exact_permutation"  # n = 6, no ties
    assert xy.pearson.p_label == "exact_if_bivariate_normal"
    assert [c.valid_count for c in comp.columns] == [6, 5, 6]
    assert all(c.passed for c in comp.checks)


def test_model_refuses_one_numeric_column_and_empty_tables() -> None:
    with pytest.raises(DatasetError, match="two numeric"):
        _run(b"x,label\n1,a\n2,b\n")
    with pytest.raises(DatasetError, match="no rows"):
        _run(
            b"x,y\n1,2\n2,3\n",
            recipe={"steps": [{"op": "filter_range", "column": "x", "min": "10"}]},
        )


def test_model_constant_and_tiny_pairs_give_nulls_not_errors() -> None:
    comp = _run(b"x,y,c\n1,2,5\n2,1,5\n3,4,5\n")
    xy, xc, _ = comp.pairs
    assert xy.n == 3
    assert xy.pearson.value is not None
    assert xy.pearson.interval_low is None  # n = 3: no interval
    assert xc.pearson.value is None
    assert xc.spearman.value is None
