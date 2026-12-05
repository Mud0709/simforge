"""Kepler's equation solver (roadmap 4.3, slice 1; plan R1, decisions O4 and O6).

Interface (fixed before the build): ``simforge.physics.orbits.kepler`` with ``TWO_PI``,
``MAX_ITER``, ``reduce_mean_anomaly(M)`` and ``solve_kepler(M, e) -> (E, iterations)``.

References, all independent of the code under test:

* R1: a 50-digit ``decimal`` **bisection** of f(E) = E - e sin E - M on [0, 2 pi], with its own
  Taylor-series sine and pi from Machin's formula. f is strictly increasing (f' = 1 - e cos E
  > 0 for e < 1), f(0) = -M <= 0 and f(2 pi) = 2 pi - M > 0, so the root is unique and the
  bisection cannot miss it. 110 halvings of 2 pi leave a bracket of 2 pi / 2^110 < 1e-32, far
  below the float tolerances below. ``Decimal(x)`` is the exact value of a float, so the
  reference solves the equation for exactly the M and e the solver receives.
* The residual f(E) of the solver's E, evaluated exactly (50 digits) on a dense grid.
* ``math.fmod`` is exact (IEEE 754), so ``reduce_mean_anomaly`` is checked against exact
  ``Fraction`` arithmetic modulo the float ``TWO_PI``.

Tolerances (eps = 2^-52, the float64 machine epsilon):

* R1: |E - E_ref| <= 4 eps 2 pi / (1 - e cos E_ref). Kepler's equation is conditioned by
  dE/dM = 1 / (1 - e cos E): the residual can only be resolved to the rounding of
  E - e sin E - M, a few eps times 2 pi, and an error r in the residual moves E by
  r / (1 - e cos E). The plan's prototype measured at most 0.67 of eps 2 pi / (1 - e cos E)
  (plan R1); the factor 4 is the plan's bound.
* Residual: |f(E)| <= 8 eps 2 pi (the KP-C4 bound). To first order f(E) = (1 - e cos E)(E -
  E_ref), so R1's bound gives |f(E)| <= 4 eps 2 pi; the factor 2 covers the second-order term
  (e/2)|sin E|(E - E_ref)^2 and the float value of E itself (half an ulp of E <= 2 pi is
  <= 2 eps).
* Iterations <= 16 (plan R1; the prototype took at most 11 on 2,001 values of M per e).
"""

# ruff: noqa: N803, N806 (E, M and E_ref are the physics notation)

from __future__ import annotations

import math
from decimal import Decimal, localcontext
from fractions import Fraction

import pytest

from simforge.physics.orbits import kepler
from simforge.physics.orbits.kepler import reduce_mean_anomaly, solve_kepler
from tests.approx import rel_approx

EPS = 2.0**-52  # float64 machine epsilon
TWO_PI_F = 2.0 * math.pi  # the float 2 pi (slightly below the true 2 pi)
PREC = 50  # digits of the decimal reference

E_VALUES = (0.0, 1e-300, 0.3, 0.5, 0.9, 0.967, 0.99)


# --- 50-digit references (stdlib decimal only) -------------------------------------------


def _atan_inv(k: int) -> Decimal:
    """arctan(1/k) by its alternating Taylor series; stop below 10^-(PREC+10)."""
    x = Decimal(1) / k
    x2 = x * x
    term = x
    total = x
    n = 1
    tiny = Decimal(10) ** -(PREC + 10)
    while True:
        term *= -x2
        n += 2
        t = term / n
        if abs(t) < tiny:  # alternating series: the error is below the first omitted term
            return total
        total += t


with localcontext() as _ctx:
    _ctx.prec = PREC + 10
    PI_D = 16 * _atan_inv(5) - 4 * _atan_inv(239)  # Machin's formula
    TWO_PI_D = 2 * PI_D


def dsin(x: Decimal) -> Decimal:
    """sin x at PREC + 10 digits: reduce to [-pi, pi], then the Taylor series.

    For |y| <= pi the terms fall below 10^-(PREC+10) after about 30 terms; the series is
    alternating with decreasing terms from there, so the truncation error is below the last
    term kept."""
    with localcontext() as ctx:
        ctx.prec = PREC + 10
        k = (x / TWO_PI_D).to_integral_value()
        y = x - k * TWO_PI_D
        y2 = y * y
        term = y
        total = y
        n = 1
        tiny = Decimal(10) ** -(PREC + 10)
        while abs(term) > tiny:
            term = -term * y2 / ((n + 1) * (n + 2))
            n += 2
            total += term
        return +total


def kepler_ref(M: float, e: float) -> Decimal:
    """E in [0, 2 pi] with E - e sin E = M, by 110 bisections at 50 digits."""
    md = Decimal(M)
    ed = Decimal(e)
    with localcontext() as ctx:
        ctx.prec = PREC
        lo = Decimal(0)
        hi = TWO_PI_D
        for _ in range(110):
            mid = (lo + hi) / 2
            if mid - ed * dsin(mid) - md > 0:
                hi = mid
            else:
                lo = mid
        return (lo + hi) / 2


def residual_exact(E: float, e: float, M: float) -> Decimal:
    """f(E) = E - e sin E - M at 50 digits, for the floats exactly as given."""
    with localcontext() as ctx:
        ctx.prec = PREC
        return Decimal(E) - Decimal(e) * dsin(Decimal(E)) - Decimal(M)


def r1_bound(E_ref: Decimal, e: float) -> float:
    return 4 * EPS * TWO_PI_F / (1.0 - e * math.cos(float(E_ref)))


def test_reference_pi_and_sine_agree_with_math() -> None:
    # The decimal pi must round to math.pi, and the series sine must agree with math.sin to
    # within a few ulps at ordinary arguments (math.sin is not correctly rounded, so 4 eps).
    assert float(PI_D) == math.pi
    for x in (0.1, 1.0, 2.5, 4.0, 6.0):
        assert abs(float(dsin(Decimal(x))) - math.sin(x)) <= 4 * EPS


# --- R1 grid ------------------------------------------------------------------------------

_TWO_PI_DOWN = math.nextafter(TWO_PI_F, 0.0)  # 2 pi - ulp, the largest M allowed
M_EDGES = (
    0.0,  # every preset starts at M = 0 (the strict-bracket mutant stalls here)
    5e-324,  # the smallest subnormal
    1e-300,
    1e-12,
    5e-13,
    1e-6,
    math.nextafter(math.pi, 0.0),
    math.pi,
    TWO_PI_F - 1e-6,
    TWO_PI_F - 1e-12,
    _TWO_PI_DOWN,
)
M_UNIFORM = tuple(TWO_PI_F * (k + 0.5) / 24 for k in range(24))
R1_GRID = M_EDGES + M_UNIFORM


@pytest.mark.parametrize("e", E_VALUES)
def test_r1_kepler_solution_matches_50_digit_bisection(e: float) -> None:
    worst = 0.0
    for M in R1_GRID:
        E, iterations = solve_kepler(M, e)
        assert isinstance(iterations, int)
        assert 1 <= iterations <= 16, (M, e, iterations)
        assert 0.0 <= E <= TWO_PI_F, (M, e, E)
        E_ref = kepler_ref(M, e)
        err = abs(float(Decimal(E) - E_ref))
        bound = r1_bound(E_ref, e)
        worst = max(worst, err / bound)
        assert err <= bound, (M, e, E, str(E_ref), err, bound)
    assert worst <= 1.0


def test_r1_m_zero_and_m_just_below_two_pi() -> None:
    # M = 0 has the root E = 0 exactly; M = 2 pi - ulp has its root just below the float
    # 2 pi (E = 2 pi_true - delta / (1 - e) to first order with delta = 2 pi_true - M, which
    # exceeds 2 pi_true - 2 pi_float, so the root stays below the float 2 pi).
    for e in E_VALUES:
        E0, it0 = solve_kepler(0.0, e)
        assert abs(E0) <= 4 * EPS * TWO_PI_F / (1.0 - e)
        assert it0 <= 16
        E1, it1 = solve_kepler(_TWO_PI_DOWN, e)
        E_ref = kepler_ref(_TWO_PI_DOWN, e)
        assert abs(float(Decimal(E1) - E_ref)) <= r1_bound(E_ref, e)
        assert E1 <= TWO_PI_F
        assert it1 <= 16


def test_r1_e_zero_returns_m() -> None:
    # With e = 0 the equation is E = M: the root is M itself (a float), so the solver's E is
    # M within R1's bound at e = 0, 4 eps 2 pi.
    for M in R1_GRID:
        E, _ = solve_kepler(M, 0.0)
        assert abs(E - M) <= 4 * EPS * TWO_PI_F


# --- dense grid: iterations and the exact residual ---------------------------------------

DENSE = tuple(TWO_PI_F * k / 2001 for k in range(2001)) + M_EDGES


@pytest.mark.parametrize("e", E_VALUES)
def test_iterations_and_exact_residual_on_a_dense_grid(e: float) -> None:
    most = 0
    for M in DENSE:
        E, iterations = solve_kepler(M, e)
        most = max(most, iterations)
        assert 0.0 <= E <= TWO_PI_F
        res = abs(float(residual_exact(E, e, M)))
        assert res <= 8 * EPS * TWO_PI_F, (M, e, E, res)
    # plan R1: <= 16 (the prototype's maximum was 11); catches the strict bracket test and
    # the bracket test placed before the stopping test (plan Acceptance 5).
    assert most <= 16


def _newton_from_m(M: float, e: float, cap: int = 64) -> int:
    """The mutant of Acceptance 5: plain Newton from E = M, no bracket. Returns iterations."""
    E = M
    for i in range(1, cap + 1):
        step = (E - e * math.sin(E) - M) / (1.0 - e * math.cos(E))
        E -= step
        if abs(step) <= 4 * EPS * max(abs(E), 1.0):
            return i
    return cap


def test_case_where_newton_from_m_fails_is_solved_within_16_iterations() -> None:
    # The case is shown to defeat the mutant first (plain Newton from M wanders for 47
    # iterations here), so the solver's bound of 16 on it is a real test of the safeguard.
    e = 0.99
    M = TWO_PI_F * 30 / 2001
    assert _newton_from_m(M, e) > 16
    E, iterations = solve_kepler(M, e)
    assert iterations <= 16
    E_ref = kepler_ref(M, e)
    assert abs(float(Decimal(E) - E_ref)) <= r1_bound(E_ref, e)


# --- constants and the reduction of M -----------------------------------------------------


def test_constants() -> None:
    assert 2.0 * math.pi == kepler.TWO_PI
    assert kepler.MAX_ITER == 64


def _exact_mod(M: float) -> Fraction:
    """M modulo the float TWO_PI, exactly, in [0, TWO_PI)."""
    two_pi = Fraction(TWO_PI_F)
    q = Fraction(M) / two_pi
    return Fraction(M) - math.floor(q) * two_pi


def _circular_distance(r: float, exact: Fraction) -> float:
    d = (Fraction(r) - exact) % Fraction(TWO_PI_F)
    return float(min(d, Fraction(TWO_PI_F) - d))


def test_reduce_is_the_identity_on_its_range() -> None:
    # Subnormal M (below 2**-1022) is flushed to 0 by design (review fix, see
    # test_orbits_review.py): an anomaly that small is 0 to every digit that matters.
    for M in R1_GRID:
        assert reduce_mean_anomaly(M) == (M if M >= 2.0**-1022 else 0.0)


@pytest.mark.parametrize("M", [TWO_PI_F, 7.0, 1000.5 * TWO_PI_F, 12345.678, 6.0e3 * TWO_PI_F + 1.0])
def test_reduce_positive_is_exact(M: float) -> None:
    # fmod of positive numbers is exact and the exact remainder is representable, so the
    # reduction must equal the exact remainder with no tolerance.
    r = reduce_mean_anomaly(M)
    assert 0.0 <= r < TWO_PI_F
    assert Fraction(r) == _exact_mod(M)


@pytest.mark.parametrize("M", [-1.0, -1000.3, -3.5 * TWO_PI_F, -TWO_PI_F, -0.0, -1e-20, -5e-324])
def test_reduce_negative_lands_in_range(M: float) -> None:
    # A negative remainder has 2 pi added: one rounding of a value below 8 (half an ulp,
    # 2 eps). For a tiny negative M the sum rounds to TWO_PI itself, outside the stated range
    # [0, 2 pi); the only in-range answers are then 0 (the same point on the circle) or the
    # float just below TWO_PI (one ulp, 4 eps, away). Hence 4 eps on the circle.
    r = reduce_mean_anomaly(M)
    assert 0.0 <= r < TWO_PI_F, (M, r)
    assert _circular_distance(r, _exact_mod(M)) <= 4 * EPS


def test_reduce_negative_full_turns_give_zero() -> None:
    assert reduce_mean_anomaly(-TWO_PI_F) == 0.0
    assert reduce_mean_anomaly(-0.0) == 0.0
    assert reduce_mean_anomaly(0.0) == 0.0


def test_reduce_of_one_turn_plus_one_radian() -> None:
    # 1 + TWO_PI rounds once (half an ulp of ~7.28, 2 eps); fmod is then exact.
    assert reduce_mean_anomaly(1.0 + TWO_PI_F) == rel_approx(1.0, 4 * EPS)
