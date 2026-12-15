"""IB module P11, part 1: propagating uncertainties (model, schema, per-run checks).

References are independent of the code: hand-worked IB-rule values, a brute-force 201 x 201 grid
over the box, closed forms (the product deviation is the IB rule plus da*db, the quotient
deviation is the IB rule times b/(b - db)), closed-form moments of independent variables
(Var of a product = (a^2 + sa^2)(b^2 + sb^2) - a^2 b^2, uniform sigma = delta/sqrt(3), normal
powers from the raw moments of a normal), and ``scipy.integrate.quad`` / ``dblquad`` for the
cases with no tidy closed form. The sample is compared with the exact moments inside bands
derived from the sampling error of a mean and of a standard deviation.
"""

# ruff: noqa: C408, N803, N806 (dict(...) keyword cases and A/B grids read like the maths)

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.integrate import dblquad, quad

from simforge.foundations.physics.uncertainty import model
from simforge.foundations.physics.uncertainty.schemas import PRESETS, UncertaintyInputs
from tests.approx import rel_approx

# Rounding of a handful of floating-point operations on O(1)-O(100) numbers: a few 1e-16
# relative; 1e-12 leaves four orders of margin without hiding a formula error.
ROUNDING = 1e-12
# Moments from the code are Gauss quadrature; the references are closed forms or adaptive
# quadrature. Subtracting nearby numbers (variance) costs up to ~1e-12 of relative accuracy
# for the cases below, so 1e-9 is a safe but still tight check (a wrong formula is off by >1e-3).
MOMENT = 1e-9


def run(**kw: Any) -> model.UncertaintyComputation:
    return model.run(UncertaintyInputs(**kw))


def res(**kw: Any) -> Any:
    return run(**kw).result


# --------------------------------------------------------------------------- the IB rule


@pytest.mark.parametrize(
    ("kw", "value", "absolute", "fractional"),
    [
        # (10 +- 0.1) + (5 +- 0.2): absolute uncertainties add, 0.3; 0.3 / 15 = 0.02
        (dict(operation="add"), 15.0, 0.3, 0.02),
        # subtract: the uncertainties still add; 0.3 / 5 = 0.06
        (dict(operation="subtract"), 5.0, 0.3, 0.06),
        # multiply: 0.1/10 + 0.2/5 = 0.05 of 50 = 2.5
        (dict(operation="multiply"), 50.0, 2.5, 0.05),
        # divide: same fractional 0.05 of 2 = 0.1
        (dict(operation="divide"), 2.0, 0.1, 0.05),
        # power n = 2, a = 1.52 +- 0.05: fractional 2 * 0.05/1.52; absolute 2 * a * da = 0.152
        (
            dict(operation="power", a=1.52, delta_a=0.05, exponent=2.0),
            2.3104,
            0.152,
            2 * 0.05 / 1.52,
        ),
        # power n = -2, a = 2 +- 0.1: value 0.25, fractional 2 * 0.05 = 0.1, absolute 0.025
        (dict(operation="power", a=2.0, delta_a=0.1, exponent=-2.0), 0.25, 0.025, 0.1),
        # power n = 0.5, a = 4 +- 0.2: value 2, fractional 0.5 * 0.05 = 0.025, absolute 0.05
        (dict(operation="power", a=4.0, delta_a=0.2, exponent=0.5), 2.0, 0.05, 0.025),
    ],
)
def test_ib_rule_by_hand(
    kw: dict[str, Any], value: float, absolute: float, fractional: float
) -> None:
    r = res(**kw)
    assert r.value == rel_approx(value, ROUNDING)
    assert r.ib_absolute == rel_approx(absolute, ROUNDING)
    assert r.ib_fractional == rel_approx(fractional, ROUNDING)


def test_ib_steps_for_the_default_product() -> None:
    r = res()
    assert r.fractional_a == rel_approx(0.01, ROUNDING)
    assert r.fractional_b == rel_approx(0.04, ROUNDING)
    assert r.ib_fractional == rel_approx(0.05, ROUNDING)
    assert r.ib_absolute == rel_approx(2.5, ROUNDING)
    # the hand-worked corners: 10.1 * 5.2 = 52.52 and 9.9 * 4.8 = 47.52
    assert r.exact_max == rel_approx(52.52, ROUNDING)
    assert r.exact_min == rel_approx(47.52, ROUNDING)
    assert r.exact_deviation == rel_approx(2.52, ROUNDING)


def test_power_has_no_b_fraction() -> None:
    r = res(operation="power", a=1.52, delta_a=0.05, exponent=2.0)
    assert r.fractional_b is None


@pytest.mark.parametrize(
    ("preset", "value", "absolute", "fractional"),
    [
        # 12 x 5 = 60; fractional 0.1/12 + 0.1/5 = 17/600; absolute = 60 * 17/600 = 1.7
        ("rectangle_area", 60.0, 1.7, 17 / 600),
        # 10.5 - 10.0 = 0.5; uncertainties add: 0.2; 40 %
        ("nearly_equal_difference", 0.5, 0.2, 0.4),
        # 1.52^2 = 2.3104; absolute 2 * 1.52 * 0.05 = 0.152
        ("period_squared", 2.3104, 0.152, 0.152 / 2.3104),
    ],
)
def test_presets_by_hand(preset: str, value: float, absolute: float, fractional: float) -> None:
    r = res(**PRESETS[preset])
    assert r.value == rel_approx(value, ROUNDING)
    assert r.ib_absolute == rel_approx(absolute, ROUNDING)
    assert r.ib_fractional == rel_approx(fractional, ROUNDING)


@pytest.mark.parametrize("preset", list(PRESETS))
def test_every_preset_runs_with_every_check_passing(preset: str) -> None:
    out = run(**PRESETS[preset])
    assert [c.id for c in out.checks] == [
        "inside_worst_case",
        "ib_rule_exact_for_sums",
        "sample_mean",
        "sample_variance",
    ]
    assert all(c.passed is not False for c in out.checks)


# --------------------------------------------------------------------------- the worst case

# (operation, a, da, b, db, n): every operation, mixed signs for sums, fractional 0.5 edges.
BOX_CASES = [
    ("add", 10.0, 0.1, 5.0, 0.2, 2.0),
    ("add", -3.0, 0.5, -7.0, 1.0, 2.0),
    ("subtract", 10.0, 0.1, 5.0, 0.2, 2.0),
    ("subtract", 10.5, 0.1, 10.0, 0.1, 2.0),
    ("multiply", 12.0, 0.1, 5.0, 0.1, 2.0),
    ("multiply", 4.0, 2.0, 6.0, 3.0, 2.0),
    ("divide", 10.0, 0.1, 5.0, 0.2, 2.0),
    ("divide", 4.0, 2.0, 6.0, 3.0, 2.0),
    ("power", 1.52, 0.05, 5.0, 0.2, 2.0),
    ("power", 2.0, 1.0, 5.0, 0.2, -2.0),
    ("power", 4.0, 2.0, 5.0, 0.2, 0.5),
    ("power", 3.0, 1.5, 5.0, 0.2, 4.0),
]


def _grid_f(op: str, A: np.ndarray, B: np.ndarray, n: float) -> np.ndarray:
    if op == "add":
        return A + B
    if op == "subtract":
        return A - B
    if op == "multiply":
        return A * B
    if op == "divide":
        return A / B
    return A**n


@pytest.mark.parametrize(("op", "a", "da", "b", "db", "n"), BOX_CASES)
def test_worst_case_equals_a_brute_force_grid_over_the_box(
    op: str, a: float, da: float, b: float, db: float, n: float
) -> None:
    r = res(operation=op, a=a, delta_a=da, b=b, delta_b=db, exponent=n)
    A, B = np.meshgrid(np.linspace(a - da, a + da, 201), np.linspace(b - db, b + db, 201))
    grid = _grid_f(op, A, B, n)
    # The grid contains the four corners exactly (linspace pins its endpoints) and f is
    # monotonic on the box, so the grid extremes are the exact extremes up to rounding.
    assert r.exact_min == rel_approx(float(grid.min()), ROUNDING)
    assert r.exact_max == rel_approx(float(grid.max()), ROUNDING)
    centre = float(_grid_f(op, np.array(a), np.array(b), n))
    assert r.exact_deviation == rel_approx(max(grid.max() - centre, centre - grid.min()), 1e-9)
    assert r.ib_gap == pytest.approx(r.exact_deviation - r.ib_absolute, rel=1e-9, abs=1e-12)


@pytest.mark.parametrize(
    ("a", "da", "b", "db"),
    [(10.0, 0.1, 5.0, 0.2), (12.0, 0.1, 5.0, 0.1), (4.0, 2.0, 6.0, 3.0), (1.0, 0.3, 100.0, 7.0)],
)
def test_product_deviation_is_the_ib_rule_plus_da_db(
    a: float, da: float, b: float, db: float
) -> None:
    r = res(operation="multiply", a=a, delta_a=da, b=b, delta_b=db)
    ib = a * b * (da / a + db / b)
    assert r.ib_absolute == rel_approx(ib, ROUNDING)
    assert r.exact_deviation == rel_approx(ib + da * db, 1e-9)
    # the low side falls short of the IB rule by the same da*db
    assert r.value - r.exact_min == rel_approx(ib - da * db, 1e-9)
    assert r.ib_gap == rel_approx(da * db, 1e-6)


@pytest.mark.parametrize(
    ("a", "da", "b", "db"),
    [(10.0, 0.1, 5.0, 0.2), (4.0, 2.0, 6.0, 3.0), (1.0, 0.3, 100.0, 7.0)],
)
def test_quotient_deviation_is_the_ib_rule_times_b_over_b_minus_db(
    a: float, da: float, b: float, db: float
) -> None:
    r = res(operation="divide", a=a, delta_a=da, b=b, delta_b=db)
    ib = (a / b) * (da / a + db / b)
    assert r.exact_deviation == rel_approx(ib * b / (b - db), 1e-9)


@pytest.mark.parametrize("op", ["add", "subtract"])
def test_for_sums_the_ib_rule_is_exact(op: str) -> None:
    r = res(operation=op, a=10.5, delta_a=0.1, b=10.0, delta_b=0.1)
    assert r.exact_deviation == rel_approx(0.2, ROUNDING)
    assert abs(r.ib_gap) <= 8 * np.finfo(float).eps * 21.0


# --------------------------------------------------------------------------- exact moments


def _sd_product(a: float, sa: float, b: float, sb: float) -> float:
    # independent X, Y: Var(XY) = E[X^2] E[Y^2] - (E[X] E[Y])^2, with E[X^2] = a^2 + sa^2
    return math.sqrt((a * a + sa * sa) * (b * b + sb * sb) - (a * b) ** 2)


def test_catalogue_example_sums() -> None:
    # (x +- 1) + (y +- 1): Var = 1 + 1 for normal errors (sigma = 1), 1/3 + 1/3 uniform
    n = res(operation="add", a=10.0, delta_a=1.0, b=20.0, delta_b=1.0, error_shape="normal")
    u = res(operation="add", a=10.0, delta_a=1.0, b=20.0, delta_b=1.0, error_shape="uniform")
    assert n.ib_absolute == rel_approx(2.0, ROUNDING)
    assert n.exact_sd == rel_approx(math.sqrt(2.0), MOMENT)
    assert n.quadrature_sd == rel_approx(math.sqrt(2.0), ROUNDING)
    assert u.exact_sd == rel_approx(math.sqrt(2.0 / 3.0), MOMENT)
    assert u.quadrature_sd == rel_approx(math.sqrt(2.0 / 3.0), ROUNDING)
    assert n.exact_mean == rel_approx(30.0, MOMENT)


@pytest.mark.parametrize("op", ["add", "subtract"])
@pytest.mark.parametrize("shape", ["uniform", "normal"])
def test_exact_moments_of_sums(op: str, shape: str) -> None:
    a, da, b, db = 10.0, 0.4, 5.0, 0.3
    r = res(operation=op, a=a, delta_a=da, b=b, delta_b=db, error_shape=shape)
    k = 1.0 / 3.0 if shape == "uniform" else 1.0  # variance of uniform(-d, d) is d^2/3
    assert r.exact_mean == rel_approx(a + b if op == "add" else a - b, MOMENT)
    assert r.exact_sd == rel_approx(math.sqrt(k * (da * da + db * db)), MOMENT)


@pytest.mark.parametrize("shape", ["uniform", "normal"])
def test_exact_moments_of_a_product(shape: str) -> None:
    a, da, b, db = 10.0, 0.1, 5.0, 0.2
    r = res(operation="multiply", a=a, delta_a=da, b=b, delta_b=db, error_shape=shape)
    k = 1.0 / math.sqrt(3.0) if shape == "uniform" else 1.0
    assert r.exact_mean == rel_approx(a * b, MOMENT)  # independent: E[XY] = E[X] E[Y]
    assert r.exact_sd == rel_approx(_sd_product(a, k * da, b, k * db), MOMENT)


def test_hand_worked_product_standard_deviation() -> None:
    r = res()
    # Var = (100 + 1/300)(25 + 1/75) - 2500 = 1.416711, sd = 1.19026 (plan, hand worked)
    assert r.exact_sd == rel_approx(1.19026, 1e-5)  # the hand value has six digits
    assert r.quadrature_sd == rel_approx(1.19024, 1e-5)
    assert r.sigma_a == rel_approx(0.1 / math.sqrt(3.0), ROUNDING)
    assert r.sigma_b == rel_approx(0.2 / math.sqrt(3.0), ROUNDING)


def test_exact_moments_of_a_quotient_uniform_closed_form() -> None:
    a, da, b, db = 10.0, 1.0, 5.0, 1.0
    r = res(operation="divide", a=a, delta_a=da, b=b, delta_b=db)
    # independent X, Y: E[1/Y] = ln((b+db)/(b-db)) / (2 db), E[1/Y^2] = 1/(b^2 - db^2),
    # E[X^2] = a^2 + da^2/3
    inv = math.log((b + db) / (b - db)) / (2 * db)
    mean = a * inv
    var = (a * a + da * da / 3) / (b * b - db * db) - mean * mean
    assert r.exact_mean == rel_approx(mean, MOMENT)
    assert r.exact_sd == rel_approx(math.sqrt(var), 1e-8)  # one more cancelling subtraction


def test_exact_moments_of_a_quotient_by_dblquad() -> None:
    a, da, b, db = 10.0, 1.0, 5.0, 1.0
    r = res(operation="divide", a=a, delta_a=da, b=b, delta_b=db)
    # scipy.integrate.dblquad over the box, density 1/(4 da db); inner variable is b
    mean = dblquad(
        lambda y, x: x / y / (4 * da * db),
        a - da,
        a + da,
        b - db,
        b + db,
        epsabs=1e-13,
        epsrel=1e-13,
    )[0]
    var = dblquad(
        lambda y, x: (x / y - mean) ** 2 / (4 * da * db),
        a - da,
        a + da,
        b - db,
        b + db,
        epsabs=1e-13,
        epsrel=1e-13,
    )[0]
    assert r.exact_mean == rel_approx(mean, 1e-8)
    assert r.exact_sd == rel_approx(math.sqrt(var), 1e-8)


@pytest.mark.parametrize("n", [2.0, 3.0, 0.5, -1.0, -2.0, -4.0])
def test_exact_moments_of_a_uniform_power_by_quad(n: float) -> None:
    a, da = 2.0, 0.5
    r = res(operation="power", a=a, delta_a=da, exponent=n)
    # scipy.integrate.quad of x^n and (x^n - mean)^2 against the uniform density 1/(2 da)
    mean = quad(lambda x: x**n / (2 * da), a - da, a + da, epsabs=1e-14, epsrel=1e-13)[0]
    var = quad(lambda x: (x**n - mean) ** 2 / (2 * da), a - da, a + da, epsabs=1e-16, epsrel=1e-13)[
        0
    ]
    assert r.exact_mean == rel_approx(mean, MOMENT)
    assert r.exact_sd == rel_approx(math.sqrt(var), MOMENT)


def test_exact_moments_of_a_normal_power() -> None:
    # X ~ N(a, s): E[X^2] = a^2 + s^2, Var(X^2) = 4 a^2 s^2 + 2 s^4;
    # E[X^3] = a^3 + 3 a s^2, E[X^6] = a^6 + 15 a^4 s^2 + 45 a^2 s^4 + 15 s^6
    a, s = 1.52, 0.05
    r2 = res(operation="power", a=a, delta_a=s, exponent=2.0, error_shape="normal")
    assert r2.exact_mean == rel_approx(a * a + s * s, MOMENT)
    assert r2.exact_sd == rel_approx(math.sqrt(4 * a * a * s * s + 2 * s**4), MOMENT)
    a, s = 3.0, 0.3
    r3 = res(operation="power", a=a, delta_a=s, exponent=3.0, error_shape="normal")
    m3 = a**3 + 3 * a * s * s
    m6 = a**6 + 15 * a**4 * s**2 + 45 * a**2 * s**4 + 15 * s**6
    assert r3.exact_mean == rel_approx(m3, MOMENT)
    assert r3.exact_sd == rel_approx(math.sqrt(m6 - m3 * m3), 1e-8)  # m6 and m3^2 cancel ~1e-3


def test_exact_moments_survive_a_catastrophic_raw_moment_case() -> None:
    # (1000 +- 0.001) + (1000 +- 0.001), uniform: Var = 2 * 1e-6 / 3 = 6.67e-7 (plan review)
    r = res(operation="add", a=1000.0, delta_a=0.001, b=1000.0, delta_b=0.001)
    assert r.exact_sd == rel_approx(
        math.sqrt(2e-6 / 3.0), 1e-6
    )  # centred integrand: ~1e-10 achievable


# --------------------------------------------------------------------------- Monte Carlo

SEEDS = [1, 12345, 2**53 - 1]
# sd of the sample mean is sd / sqrt(M); of the sample sd it is about
# sd * sqrt((kurtosis - 1) / (4 M)). Every case below has kurtosis well under 9, so
# 5 sigma bands (a correct model fails about 6e-7 per comparison) are
# |mean error| <= 5 sd / sqrt(M) and |sd error| <= 5 sd sqrt(2 / M).
MC_CASES = [
    dict(operation="add", a=10.0, delta_a=1.0, b=20.0, delta_b=1.0, error_shape="normal"),
    dict(operation="add", a=10.0, delta_a=1.0, b=20.0, delta_b=1.0, error_shape="uniform"),
    dict(operation="multiply"),
    dict(operation="multiply", a=10.0, delta_a=1.5, b=5.0, delta_b=0.8, error_shape="normal"),
    dict(operation="divide", a=10.0, delta_a=1.0, b=5.0, delta_b=1.0),
    dict(operation="power", a=1.52, delta_a=0.05, exponent=2.0),
]


@pytest.mark.parametrize("seed", SEEDS)
@pytest.mark.parametrize("kw", MC_CASES)
def test_monte_carlo_agrees_with_the_exact_moments(kw: dict[str, Any], seed: int) -> None:
    m = 100_000
    r = res(samples=m, seed=seed, **kw)
    assert abs(r.mc_mean - r.exact_mean) <= 5 * r.exact_sd / math.sqrt(m)
    assert abs(r.mc_sd - r.exact_sd) <= 5 * r.exact_sd * math.sqrt(2 / m)


def test_histogram_counts_every_sample_in_forty_bins() -> None:
    r = res(samples=20_000)
    assert len(r.histogram.counts) == 40
    assert len(r.histogram.edges) == 41
    assert sum(r.histogram.counts) == 20_000  # np.histogram includes the right-hand edge
    assert r.histogram.edges[0] == r.mc_min
    assert r.histogram.edges[-1] == r.mc_max


def test_a_million_samples_reach_the_worst_case_of_the_catalogue_example() -> None:
    r = res(samples=1_000_000)
    # f - 50 ~ 0.5 u + 2 v + 0.02 u v with u, v in [-1, 1]: more than 2.48 above the centre needs
    # the corner triangle of about 2e-4 of the box, so ~200 of 10^6 draws land there; missing
    # all of them has probability ~e^-200. The sample can never pass the true corner 2.52
    # (box check), up to rounding.
    assert r.mc_max_deviation > 2.48
    assert r.mc_max_deviation <= 2.52 + 1e-12
    assert r.mc_max_deviation == rel_approx(max(r.mc_max - 50.0, 50.0 - r.mc_min), ROUNDING)


def test_all_checks_pass_on_the_default_run_at_one_million_samples() -> None:
    out = run(samples=1_000_000)
    assert all(c.passed is not False for c in out.checks)


# --------------------------------------------------------------------------- replay


def test_same_seed_replays_exactly_and_another_seed_differs() -> None:
    a = res(seed=7)
    b = res(seed=7)
    c = res(seed=8)
    assert a.model_dump() == b.model_dump()
    assert c.mc_mean != a.mc_mean
    assert c.histogram.counts != a.histogram.counts
    # the exact quantities do not depend on the seed
    assert c.exact_sd == a.exact_sd
    assert c.exact_max == a.exact_max


def test_the_a_draws_do_not_depend_on_the_operation() -> None:
    # Plan D7: one PCG64(SeedSequence(seed)) stream, M draws of a then M draws of b, for every
    # operation. Rebuild the draws from that statement and check the sums' means.
    m, seed = 10_000, 99
    a, da, b, db = 10.0, 0.1, 5.0, 0.2
    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
    xa = rng.uniform(a - da, a + da, m)
    xb = rng.uniform(b - db, b + db, m)
    add = res(operation="add", samples=m, seed=seed)
    sub = res(operation="subtract", samples=m, seed=seed)
    # means of sums of the same draws: the arithmetic differs only by rounding
    assert add.mc_mean == rel_approx(float(xa.mean() + xb.mean()), ROUNDING)
    assert sub.mc_mean == rel_approx(float(xa.mean() - xb.mean()), ROUNDING)
    assert add.mc_mean + sub.mc_mean == rel_approx(2 * float(xa.mean()), ROUNDING)
    # power ignores b, but b is still drawn, so b's value cannot change the a-stream
    p1 = res(operation="power", a=a, delta_a=da, b=5.0, samples=m, seed=seed)
    p2 = res(operation="power", a=a, delta_a=da, b=9.0, delta_b=0.5, samples=m, seed=seed)
    assert p1.mc_mean == p2.mc_mean
    assert p1.mc_sd == p2.mc_sd
    assert p1.mc_mean == rel_approx(float(np.mean(xa**2.0)), ROUNDING)


# --------------------------------------------------------------------------- refusals

BASE: dict[str, Any] = dict(operation="multiply", a=10.0, delta_a=0.1, b=5.0, delta_b=0.2)


@pytest.mark.parametrize(
    ("kw", "fragment"),
    [
        # shape and operation
        (dict(operation="divide", error_shape="normal"), "divide"),
        (dict(operation="power", exponent=0.5, error_shape="normal"), "whole positive exponent"),
        (dict(operation="power", exponent=-1.0, error_shape="normal"), "whole positive exponent"),
        (dict(operation="power", exponent=0.0), "n = 0"),
        (dict(operation="power", exponent=5.0), "exponent"),
        (dict(operation="power", exponent=-4.5), "exponent"),
        # normal above 0.2 fractional (a side, b side, power)
        (dict(a=10.0, delta_a=2.5, error_shape="normal"), "normal"),
        (dict(b=5.0, delta_b=1.5, error_shape="normal"), "normal"),
        (dict(operation="power", a=10.0, delta_a=2.5, error_shape="normal"), "normal"),
        # a <= 0 or < 1e-12 where a > 0 is needed
        (dict(a=0.0), "needs a > 0"),
        (dict(a=-10.0), "needs a > 0"),
        (dict(a=5e-13, delta_a=1e-15), "needs a > 0"),
        (dict(b=0.0), "needs b > 0"),
        (dict(b=-5.0), "needs b > 0"),
        (dict(operation="divide", b=5e-13, delta_b=1e-15), "needs b > 0"),
        (dict(operation="power", a=-2.0, delta_a=0.1), "needs a > 0"),
        # fractional > 0.5
        (dict(a=10.0, delta_a=5.1), "over 0.5"),
        (dict(b=5.0, delta_b=2.6), "over 0.5"),
        (dict(operation="divide", b=5.0, delta_b=2.6), "over 0.5"),
        (dict(operation="power", a=1.0, delta_a=0.6), "over 0.5"),
        # fractional < 1e-6
        (dict(operation="add", a=10.0, delta_a=9e-6), "part per million"),
        (dict(operation="add", b=5.0, delta_b=4e-6), "part per million"),
        (dict(operation="add", a=1e12, delta_a=1e5), "part per million"),
        # delta <= 0, > 1e12
        (dict(delta_a=0.0), "delta_a"),
        (dict(delta_a=-0.1), "delta_a"),
        (dict(delta_b=0.0), "delta_b"),
        (dict(operation="add", delta_a=2e12), "delta_a"),
        (dict(operation="add", delta_b=1.0000001e12), "delta_b"),
        (dict(operation="add", a=2e12), "a"),
        (dict(operation="add", b=-2e12), "b"),
        # non-finite
        (dict(a=float("nan")), "a"),
        (dict(a=float("inf")), "a"),
        (dict(b=float("-inf")), "b"),
        (dict(delta_a=float("nan")), "delta_a"),
        (dict(delta_b=float("inf")), "delta_b"),
        (dict(operation="power", exponent=float("nan")), "exponent"),
        # booleans are not numbers
        (dict(samples=True), "samples"),
        (dict(seed=True), "seed"),
        # subnormals
        (dict(operation="add", a=1e-310), "too close to 0"),
        (dict(operation="add", b=-5e-324), "too close to 0"),
        # samples and seed
        (dict(samples=9_999), "samples"),
        (dict(samples=1_000_001), "samples"),
        (dict(samples=10_000.5), "samples"),
        (dict(seed=-1), "seed"),
        (dict(seed=2**53), "seed"),
        (dict(seed=1.5), "seed"),
        # unknown names and values
        (dict(operation="log"), "operation"),
        (dict(error_shape="triangular"), "error_shape"),
        (dict(colour="red"), "colour"),
    ],
)
def test_refusals(kw: dict[str, Any], fragment: str) -> None:
    with pytest.raises(ValidationError, match=fragment):
        UncertaintyInputs(**{**BASE, **kw})


@pytest.mark.parametrize("field", ["a", "b", "delta_a", "delta_b"])
def test_booleans_for_float_fields_are_refused(field: str) -> None:
    with pytest.raises(ValidationError):
        UncertaintyInputs(**{**BASE, field: True})


@pytest.mark.parametrize(
    "kw",
    [
        dict(samples=10_000, seed=0),
        dict(samples=10_000, seed=2**53 - 1),
        dict(a=10.0, delta_a=5.0, b=5.0, delta_b=2.5),  # fractional exactly 0.5, uniform
        dict(a=10.0, delta_a=2.0, b=5.0, delta_b=1.0, error_shape="normal"),  # exactly 0.2
        dict(
            operation="add", a=10.0, delta_a=1e-5, b=5.0, delta_b=1e-5
        ),  # fractional 1e-6 (b side 2e-6)
        dict(operation="power", a=1.0, delta_a=0.5, exponent=-4.0),
        dict(operation="power", a=9.0, delta_a=0.5, exponent=4.0, error_shape="normal"),
    ],
)
def test_the_boundary_values_are_accepted(kw: dict[str, Any]) -> None:
    out = run(**{**BASE, **kw})
    assert all(c.passed is not False for c in out.checks)


# --------------------------------------------------------------------------- limits


def _numbers(obj: Any) -> list[float]:
    if isinstance(obj, dict):
        return [x for v in obj.values() for x in _numbers(v)]
    if isinstance(obj, list):
        return [x for v in obj for x in _numbers(v)]
    if isinstance(obj, bool) or obj is None or isinstance(obj, str):
        return []
    return [float(obj)]


LIMIT_CASES = [
    dict(operation="add", a=1e12, delta_a=1e6, b=1e12, delta_b=1e6),
    dict(operation="add", a=-1e12, delta_a=1e12, b=-1e12, delta_b=1e12),
    dict(operation="subtract", a=1e12, delta_a=1e6, b=-1e12, delta_b=1e12),
    dict(operation="add", a=1000.0, delta_a=0.001, b=1000.0, delta_b=0.001),
    dict(operation="subtract", a=1000.0, delta_a=0.001, b=1000.0, delta_b=0.001),
    dict(operation="multiply", a=1e12, delta_a=1e6, b=1e12, delta_b=1e6),
    dict(operation="multiply", a=1e12, delta_a=5e11, b=1e12, delta_b=5e11),
    dict(operation="multiply", a=1e-12, delta_a=5e-13, b=1e-12, delta_b=5e-13),
    dict(operation="divide", a=1e-12, delta_a=5e-13, b=1e-12, delta_b=5e-13),
    dict(operation="divide", a=1e12, delta_a=5e11, b=1e-12, delta_b=5e-13),
    dict(operation="power", a=1e-12, delta_a=5e-13, exponent=-4.0),
    dict(operation="power", a=1e12, delta_a=5e11, exponent=4.0),
    dict(operation="power", a=1e12, delta_a=1e6, exponent=3.0, error_shape="normal"),
    dict(operation="add", a=0.0, delta_a=1e-30, b=0.0, delta_b=1e-30),
]


@pytest.mark.parametrize("kw", LIMIT_CASES)
def test_extreme_allowed_corners_run_finite_with_every_check_passing(kw: dict[str, Any]) -> None:
    out = run(**kw)
    assert all(c.passed is not False for c in out.checks), [
        (c.id, c.value, c.threshold) for c in out.checks
    ]
    numbers = _numbers(out.result.model_dump()) + [
        float(c.value) for c in out.checks if c.value is not None
    ]
    assert all(math.isfinite(x) for x in numbers)


# --------------------------------------------------------------------------- checks can fail


def test_the_box_check_fails_when_a_sample_leaves_the_range() -> None:
    values = np.array([1.0, 2.0, 3.0, 3.5])
    ok = model.box_check("uniform", values, 1.0, 3.5, 10.0)
    assert ok.passed is True
    bad = model.box_check("uniform", values, 1.0, 3.0, 10.0)  # 3.5 is 0.5 above the range
    assert bad.passed is False
    assert bad.value == rel_approx(0.5, ROUNDING)
    below = model.box_check("uniform", values, 1.5, 3.5, 10.0)
    assert below.passed is False
    # one unit in the last place of a scale-10 number is inside the 8-ulp allowance
    eps = float(np.finfo(float).eps)
    edge = model.box_check("uniform", np.array([3.5 + 2 * eps * 10]), 1.0, 3.5, 10.0)
    assert edge.passed is True
    assert (
        model.box_check("uniform", np.array([3.5 + 100 * eps * 10]), 1.0, 3.5, 10.0).passed is False
    )


def test_the_box_check_is_informational_for_normal_errors() -> None:
    values = np.array([0.0, 1.0, 2.0, 5.0])
    c = model.box_check("normal", values, 1.0, 3.0, 10.0)
    assert c.passed is None
    assert c.value == rel_approx(0.5, ROUNDING)  # 2 of 4 values lie outside [1, 3]


def test_the_rule_check_fails_for_a_sum_when_the_rule_and_the_worst_case_differ() -> None:
    assert model.rule_check("add", 0.3, 0.3, 15.0).passed is True
    assert model.rule_check("subtract", 0.3, 0.5, 15.0).passed is False
    assert model.rule_check("add", 0.5, 0.3, 15.0).passed is False


def test_the_rule_check_only_reports_the_gap_for_products() -> None:
    c = model.rule_check("multiply", 2.5, 2.52, 100.0)
    assert c.passed is None
    assert c.value == rel_approx(0.02, 1e-9)  # 2.52 - 2.5, cancelling one digit


def test_the_z_check_has_a_limit_of_five() -> None:
    assert model.z_check("sample_mean", "m", 4.99, "mean").passed is True
    assert model.z_check("sample_mean", "m", -5.0, "mean").passed is True
    assert model.z_check("sample_mean", "m", 5.01, "mean").passed is False
    assert model.z_check("sample_variance", "v", -6.0, "variance").passed is False
    assert model.z_check("sample_variance", "v", -6.0, "variance").kind == "statistical_test"


# --- Regression from the whole-step review (2026-12-15) ------------------------------------


@pytest.mark.parametrize("n", [1e-14, 1e-300])
def test_a_vanishing_power_is_refused(n: float) -> None:
    # 10^n with |n|·Δa/a below 1e-6 barely changes: every sample rounds to one value, the
    # variance is 0 and the z-tests divided by it (a 500 before this limit).
    with pytest.raises(ValidationError, match="part per million"):
        UncertaintyInputs(operation="power", a=10.0, delta_a=1.0, exponent=n)
