"""Seeded Monte Carlo of the NK model: engine, exact moments, statistics (roadmap 3.6, slice 1).

Random AR(1) shocks e_t = rho e_{t-1} + sigma eta_t (eta ~ N(0, 1) i.i.d., e_0 = 0) feed the 3.3
structural equations from the steady state; N paths from a recorded seed (plan D2-D6, D9).

Evidence kinds, kept separate:

* **Exact references** (``Fraction``, never the code): R1 Var e_t = sigma^2 (1 - rho^(2t)) /
  (1 - rho^2); R2 Var y_t = sigma^2 sum_{l<t} (g^y_l)^2 summed over the shocks, with g^y the
  unit-shock response of 3.3's structural equations iterated in ``Fraction``
  (``tests/economy/test_nk3.py``); whole paths of the structural equations in ``Fraction`` from
  the same draws; R3 symmetry simulate(-eta) = -simulate(eta) bit for bit (round-to-nearest is
  sign-symmetric), so the mean path of the distribution is exactly 0.
* **Rounding bounds** - D5's Sigma_t recursion against R2 within a bound propagated from |M|,
  |c|, |B|, |b| and |Sigma| (entrywise, Cauchy-Schwarz from the reference sds), see
  ``sd_bounds``; paths against the ``Fraction`` paths within gamma_(16t+16) times the
  same recursion run on absolute values (``path_bound``).
* **Statistical tests** (R4) at fixed seeds, small t (1-3) and sigma = 2, each at false alarm
  1e-6 (two-sided), each with the mutant it must catch shown failing at the same seed: z-test
  of the mean, chi^2 test of the variance, a lag-1 cross-path correlation, and Binomial
  coverage of the exact Gaussian 90 % band. D9's per-run checks pass at the defaults and fail
  on planted draws mutants.
* **Reproducibility** (R5): the stated generator, draw order and bit-identical paths.

Interface the builder must implement:

* ``simforge.economy.nk3_mc.simulation``: ``SERIES``; ``RandomShock(kind, persistence, sigma)``
  (frozen dataclass); ``draws(seed, n_shocks, horizon, n_paths)`` -> ``(K, H, N)`` array from
  ``Generator(PCG64(SeedSequence(seed))).standard_normal((K, H, N))``; ``simulate(e, shocks,
  eta)`` -> object with ``output_gap``, ``inflation_gap``, ``rate_gap``, ``unemployment_gap``
  arrays of shape (H, N), periods 1..H; ``exact_sd(e, shocks, horizon)`` -> ``{series: list of
  H floats}`` (periods 1..H).
* ``simforge.economy.nk3_mc.model``: ``MODEL_INFO`` (``economy.nk3.monte_carlo``, ``1.0.0``);
  ``run(MonteCarloRequest) -> MonteCarloComputation`` with ``summary`` (per series a
  ``FinalStats``: ``mc_mean, mc_sd, mc_q05, mc_q50, mc_q95, exact_sd, coverage_90_count``; and
  ``n_paths``), ``checks`` (S-C1..S-C3, kind ``statistical_test``), ``paths``, ``exact_sd``,
  ``elapsed_ms``; unstable parameters raise ``ModelDomainError`` (3.3's message).
"""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from decimal import Decimal, localcontext
from fractions import Fraction
from functools import cache
from typing import Any

import numpy as np
import pytest
from scipy import stats

from simforge.core.errors import ModelDomainError
from simforge.economy.nk3.model import to_economy
from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3.simulation import Nk3Economy
from simforge.economy.nk3_mc import model, simulation
from simforge.economy.nk3_mc.schemas import MonteCarloRequest, RandomShockSpec
from tests.approx import rel_approx
from tests.economy.test_nk3 import (
    BETA,
    DEFAULT,
    MU,
    FloatArr,
    Params,
    U,
    exact_params,
    exact_solution,
    gamma,
)
from tests.economy.test_nk3_irf import NON_DYADIC, PHI_X_ZERO

D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")
X, PI, R, UG = SERIES
H = 40  # D8 default horizon
Spec = tuple[str, float, float]  # (kind, rho, sigma)
Specs = tuple[Spec, ...]

# Two-sided false alarm 1e-6: Phi^-1(1 - 5e-7) (SciPy; cross-checked below in Decimal).
Z_1E6 = float(stats.norm.isf(5e-7))
# D5's literal Phi^-1(0.95); cross-checked below in Decimal.
Z_95 = 1.6448536269514722
Z_90 = float(stats.norm.isf(0.10))  # the "one-sided quantile" mutant of the 90 % band
_PI_60 = Decimal("3.14159265358979323846264338327950288419716939937510582097494")


def decimal_upper_quantile(p: str, start: str) -> float:
    """z with 1 - Phi(z) = p, by Newton on the erf Maclaurin series at 70 digits (independent
    of SciPy and of the code); terms stop below 1e-65, so the float result is correctly rounded
    up to the last ulp."""
    with localcontext() as ctx:
        ctx.prec = 70
        target, z = Decimal(p), Decimal(start)
        for _ in range(30):
            x = z / Decimal(2).sqrt()
            term = total = x
            n = 0
            while abs(term) > Decimal(10) ** -65:
                n += 1
                term = -term * x * x / n
                total += term / (2 * n + 1)
            tail = (1 - 2 / _PI_60.sqrt() * total) / 2
            density = (-(z * z) / 2).exp() / (2 * _PI_60).sqrt()
            z += (tail - target) / density
        return float(z)


R2_PARAMS: list[Params] = [DEFAULT, PHI_X_ZERO, NON_DYADIC]  # phi_x > 0, phi_x = 0, non-dyadic
R2_SPECS: list[Specs] = [
    ((D, 0.8, 2.0),),  # the default kind with sigma != 1
    ((F, 0.0, 1.5),),  # i.i.d. (rho = 0)
    ((M, 0.5, 0.7),),  # x has sd 0 at period 1 (D6)
    ((C, 0.9, 0.4),),  # the cost-push cap (D2)
    ((D, 0.95, 1.0),),  # the persistence cap
    ((D, 0.8, 2.0), (M, 0.5, 0.7)),  # R4: a demand-type shock paired with a monetary one
    ((M, 0.3, 1.0), (D, 0.6, 0.5), (C, 0.9, 0.25), (F, 0.95, 3.0)),  # all four kinds
]


def economy(p: Params, beta: float = BETA) -> Nk3Economy:
    a, kappa, phi_pi, phi_x = p
    return to_economy(Nk3Parameters(a=a, kappa=kappa, phi_pi=phi_pi, phi_x=phi_x, beta=beta))


def shocks_of(specs: Specs, sigma_power: float = 1.0) -> list[simulation.RandomShock]:
    """sigma_power = 0.5 plants the "sigma used as the variance" mutant (R4)."""
    return [
        simulation.RandomShock(kind=k, persistence=r, sigma=s**sigma_power) for k, r, s in specs
    ]


def as_dict(paths: Any) -> dict[str, FloatArr]:
    return {name: np.asarray(getattr(paths, name), dtype=np.float64) for name in SERIES}


# --- Exact references (Fraction; independent of the code) ----------------------------------


def ar1_var(rho: float, sigma: float, t: int) -> Fraction:
    """R1: Var e_t = sigma^2 (1 - rho^(2t)) / (1 - rho^2) from e_0 = 0 (rho < 1 here)."""
    r, s = Fraction(rho), Fraction(sigma)
    return s * s * (1 - r ** (2 * t)) / (1 - r * r)


@cache
def unit_irf(p: Params, kind: str, rho: float, horizon: int) -> tuple[tuple[Fraction, ...], ...]:
    """g^y_l for l = 0..H-1: periods 1..H of a unit persistent shock from period 1 (3.4's IRF)."""
    return tuple(s[1:] for s in exact_solution(p, ((kind, 1.0, 1, rho),), horizon))


@cache
def exact_var(p: Params, specs: Specs, horizon: int) -> dict[str, tuple[Fraction, ...]]:
    """R2: Var y_t = sum_k sigma_k^2 sum_{l=0}^{t-1} (g^{y,k}_l)^2 for t = 1..H."""
    out = {name: [Fraction(0)] * horizon for name in SERIES}
    for kind, rho, sigma in specs:
        s2 = Fraction(sigma) ** 2
        for name, g in zip(SERIES, unit_irf(p, kind, rho, horizon), strict=True):
            acc = Fraction(0)
            for t in range(horizon):
                acc += g[t] ** 2
                out[name][t] += s2 * acc
    return {name: tuple(v) for name, v in out.items()}


def reference_sd(p: Params, specs: Specs, horizon: int) -> dict[str, list[float]]:
    return {n: [math.sqrt(float(v)) for v in vs] for n, vs in exact_var(p, specs, horizon).items()}


def exact_step(
    p: Params, specs: Specs, z: Sequence[Fraction], eta: Sequence[Fraction]
) -> tuple[Fraction, tuple[Fraction, ...]]:
    """One period of D4 in Fraction: state z = (pi, r, e^1..e^K) -> (x_t, z_t)."""
    a, kappa, phi_pi, phi_x = exact_params(p)
    pi, r, *es = z
    new = [
        Fraction(rho) * e + Fraction(sigma) * h
        for (_, rho, sigma), e, h in zip(specs, es, eta, strict=True)
    ]
    by_kind = {D: Fraction(0), M: Fraction(0), C: Fraction(0)}
    for (kind, _, _), v in zip(specs, new, strict=True):
        by_kind[D if kind == F else kind] += v
    x = -a * r + by_kind[D]
    pi_new = pi + kappa * x + by_kind[C]
    r_new = phi_pi * pi_new + phi_x * x + by_kind[M]
    return x, (pi_new, r_new, *new)


def exact_maps(p: Params, specs: Specs) -> tuple[FloatArr, FloatArr, FloatArr, FloatArr]:
    """|M|, |B|, |c|, |b| (entrywise) of z_t = M z_{t-1} + B eta_t, x_t = c z_{t-1} + b eta_t,
    read off exact_step by unit inputs (D5), then made absolute and converted to float."""
    n, k = 2 + len(specs), len(specs)

    def unit(i: int, size: int) -> list[Fraction]:
        return [Fraction(int(j == i)) for j in range(size)]

    cols = [exact_step(p, specs, unit(j, n), unit(-1, k)) for j in range(n)]
    bcols = [exact_step(p, specs, unit(-1, n), unit(j, k)) for j in range(k)]

    def fabs(v: Sequence[Fraction]) -> list[float]:
        return [float(abs(w)) for w in v]

    m = np.array([fabs(z) for _, z in cols]).T
    b_mat = np.array([fabs(z) for _, z in bcols]).T
    c = np.array(fabs([x for x, _ in cols]))
    b = np.array(fabs([x for x, _ in bcols]))
    return m, b_mat, c, b


# Sigma_t rounding (plan, "Tolerances"). M, B, c, b are read off the float step by unit inputs:
# each entry is a sum of same-sign terms of at most 3 factors (e.g. r on r_{t-1}: -(phi_pi kappa
# a + phi_x a)), so relative error <= gamma_6. One entry of M Sigma M^T + B B^T sums d^2 + K <=
# 40 products of 3 factors (d = 2 + K <= 6); any summation order (fsum or naive) keeps its
# relative error per term <= gamma_(2d+4) = gamma_16. Each term thus carries <= gamma_(2*6+16)
# = gamma_28, giving E_t <= (1+g) |M| E_{t-1} |M|^T + g (|M||Sigma_{t-1}||M|^T + |B||B|^T), the
# same for Var x_t with |c|, |b| and E_{t-1} (x uses Sigma_{t-1}: the IS lag, D5). |Sigma_ij| <=
# sd_i sd_j (Cauchy-Schwarz) from the exact sds (R1, R2), so cancellation in c Sigma c^T is covered.
G_SIGMA = gamma(28)


def _sd_error(e_var: float, sd: float) -> float:
    """|sqrt(v + dv) - sqrt(v)| <= min(|dv| / sqrt(v), sqrt(|dv|))."""
    return min(e_var / sd, math.sqrt(e_var)) if sd > 0 else math.sqrt(e_var)


@cache
def sd_bounds(p: Params, specs: Specs, horizon: int, beta: float = BETA) -> dict[str, FloatArr]:
    """Absolute bounds on |exact_sd - reference sd| per period, at twice the propagated bound
    (the factor 2 covers the bound's own float evaluation and the reference sd's conversion)."""
    am, ab, ac, ax = exact_maps(p, specs)
    var = exact_var(p, specs, horizon)
    ref = reference_sd(p, specs, horizon)
    n, g = am.shape[0], G_SIGMA
    sd = np.zeros((horizon + 1, n))
    for t in range(1, horizon + 1):
        state = [var[PI][t - 1], var[R][t - 1], *(ar1_var(r, s, t) for _, r, s in specs)]
        sd[t] = [math.sqrt(float(v)) for v in state]
    e = np.zeros((n, n))
    e_var = {name: np.zeros(horizon) for name in SERIES}
    bbt = ab @ ab.T
    for t in range(1, horizon + 1):
        s_prev = np.outer(sd[t - 1], sd[t - 1])
        e_var[X][t - 1] = (1 + g) * (ac @ e @ ac) + g * (ac @ s_prev @ ac + ax @ ax)
        e = (1 + g) * (am @ e @ am.T) + g * (am @ s_prev @ am.T + bbt)
        e_var[PI][t - 1], e_var[R][t - 1] = e[0, 0], e[1, 1]
    e_var[UG] = e_var[X] / beta**2
    out: dict[str, FloatArr] = {}
    for name in SERIES:
        # sqrt and the reference's float conversion: <= 2u sd; u = x / beta adds <= 2u more.
        extra = 4 * U if name == UG else 2 * U
        out[name] = np.array(
            [
                2 * (_sd_error(ev, s) + extra * s)
                for ev, s in zip(e_var[name], ref[name], strict=True)
            ]
        )
    return out


# --- Whole paths: Fraction reference, magnitude bound, float reference and its mutants ------


def exact_paths(p: Params, specs: Specs, eta: FloatArr) -> dict[str, list[list[Fraction]]]:
    """[t][i] for every series: D4 iterated in Fraction from the given draws (period, path)."""
    k, h, n = eta.shape
    out: dict[str, list[list[Fraction]]] = {name: [[] for _ in range(h)] for name in SERIES}
    for i in range(n):
        z: tuple[Fraction, ...] = (Fraction(0),) * (2 + k)
        for t in range(h):
            x, z = exact_step(p, specs, z, [Fraction(float(eta[j, t, i])) for j in range(k)])
            for name, v in zip(SERIES, (x, z[0], z[1], -x / Fraction(BETA)), strict=True):
                out[name][t].append(v)
    return out


def magnitude_paths(p: Params, specs: Specs, eta: FloatArr, beta: float = BETA) -> dict[str, Any]:
    """D4 run on absolute values (|coefficients|, |eta|): the scale S_t of the rounding bound."""
    a, kappa, phi_pi, phi_x = (abs(v) for v in p)
    k, h, n = eta.shape
    pi, r = np.zeros(n), np.zeros(n)
    es = [np.zeros(n) for _ in range(k)]
    out = {name: np.empty((h, n)) for name in SERIES}
    for t in range(h):
        d, m, s = np.zeros(n), np.zeros(n), np.zeros(n)
        for j, (kind, rho, sigma) in enumerate(specs):
            es[j] = rho * es[j] + sigma * np.abs(eta[j, t])
            {D: d, F: d, M: m, C: s}[kind][:] += es[j]
        x = a * r + d
        pi = pi + kappa * x + s
        r = phi_pi * pi + phi_x * x + m
        for name, v in zip(SERIES, (x, pi, r, x / beta), strict=True):
            out[name][t] = v
    return out


def path_bound(p: Params, specs: Specs, eta: FloatArr) -> dict[str, FloatArr]:
    """One float evaluation of D4 is within gamma_(n_t) S_t of the exact path (a straight-line
    program of + and x: error <= gamma_depth times the program on absolute values). Depth per
    period: e (2) and up to 4 driver additions, x (2), pi (3), r (3), u (1): at most 15, so
    n_t = 16 t + 16 is a safe count; the MU term covers any underflow (none expected)."""
    mags = magnitude_paths(p, specs, eta)
    h = eta.shape[1]
    out: dict[str, FloatArr] = {}
    for name in SERIES:
        g = np.array([gamma(16 * t + 16) for t in range(1, h + 1)])[:, None]
        out[name] = g * mags[name] + 64 * h * MU
    return out


def reference_paths(
    p: Params,
    specs: Specs,
    eta: FloatArr,
    *,
    inertia: bool = True,
    sigma_power: float = 1.0,
    use_rho: bool = True,
    beta: float = BETA,
) -> dict[str, FloatArr]:
    """D4 in float written here, with switches that plant mutants: no Phillips-curve inertia,
    sigma used as the variance, the AR(1) memory dropped."""
    a, kappa, phi_pi, phi_x = p
    k, h, n = eta.shape
    pi, r = np.zeros(n), np.zeros(n)
    es = [np.zeros(n) for _ in range(k)]
    out = {name: np.empty((h, n)) for name in SERIES}
    for t in range(h):
        d, m, s = np.zeros(n), np.zeros(n), np.zeros(n)
        for j, (kind, rho, sigma) in enumerate(specs):
            es[j] = (rho if use_rho else 0.0) * es[j] + sigma**sigma_power * eta[j, t]
            {D: d, F: d, M: m, C: s}[kind][:] += es[j]
        x = -a * r + d
        pi = (pi if inertia else 0.0) + kappa * x + s
        r = phi_pi * pi + phi_x * x + m
        for name, v in zip(SERIES, (x, pi, r, -x / beta), strict=True):
            out[name][t] = v
    return out


def path_failures(
    got: dict[str, FloatArr], ref: dict[str, list[list[Fraction]]], bound: dict[str, FloatArr]
) -> list[tuple[str, int, int]]:
    fails = []
    for name in SERIES:
        for t, row in enumerate(ref[name]):
            for i, v in enumerate(row):
                if not abs(Fraction(float(got[name][t, i])) - v) <= Fraction(2 * bound[name][t, i]):
                    fails.append((name, t + 1, i))
    return fails


# --- Generic checks of the constants ------------------------------------------------------


def test_the_quantile_constants_agree_with_independent_inverses() -> None:
    # High-precision Decimal against SciPy and D5's literal: library inverses differ from the
    # correctly rounded value by a few ulp, so 4 ulp (1e-15 relative at these magnitudes).
    assert rel_approx(decimal_upper_quantile("0.05", "1.6"), 1e-15) == Z_95
    assert rel_approx(decimal_upper_quantile("5e-7", "4.9"), 1e-15) == Z_1E6
    assert rel_approx(decimal_upper_quantile("0.1", "1.3"), 1e-15) == Z_90
    # D9 uses 4.8917, Φ⁻¹(1 - 5e-7) rounded up, so S-C1's false alarm stays at most 1e-6.
    assert model.Z_MEAN >= Z_1E6
    assert model.Z_MEAN - Z_1E6 < 1e-4


# --- R5: generator, draw order, reproducibility --------------------------------------------


def test_r5_draws_are_the_stated_generator_in_the_stated_order() -> None:
    k, h, n = 3, 7, 11
    got = np.asarray(simulation.draws(2026, k, h, n))
    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(2026)))
    expected = rng.standard_normal((k, h, n))
    assert got.shape == (k, h, n)
    assert got.dtype == np.float64
    assert got.tobytes() == expected.tobytes()
    # The first K*H*N draws of the stream, read in (shock, period, path) order, row-major.
    flat = np.random.Generator(np.random.PCG64(np.random.SeedSequence(2026))).standard_normal(
        k * h * n
    )
    assert got.reshape(-1).tobytes() == flat.tobytes()


def test_r5_same_seed_is_bit_identical_and_another_seed_differs() -> None:
    specs = R2_SPECS[-1]
    e = economy(DEFAULT)
    a = as_dict(simulation.simulate(e, shocks_of(specs), simulation.draws(12345, 4, 30, 200)))
    b = as_dict(simulation.simulate(e, shocks_of(specs), simulation.draws(12345, 4, 30, 200)))
    c = as_dict(simulation.simulate(e, shocks_of(specs), simulation.draws(12346, 4, 30, 200)))
    for name in SERIES:
        assert a[name].shape == (30, 200), name
        assert a[name].tobytes() == b[name].tobytes(), name
        assert not np.array_equal(a[name], c[name]), name


def test_r5_period_one_uses_the_draws_of_its_shock_in_request_order() -> None:
    # Period 1 from the steady state: every term but sigma * eta is a product with 0, so
    # x_1 = sigma_d eta[k_d, 0] and r_1 - (phi_pi pi_1 + phi_x x_1) involve no rounding of eta
    # beyond the one product: compared bit for bit. Monetary is shock 0, demand shock 1.
    specs: Specs = ((M, 0.5, 0.5), (D, 0.8, 2.0))
    eta = simulation.draws(99, 2, 3, 50)
    out = as_dict(simulation.simulate(economy(DEFAULT), shocks_of(specs), eta))
    assert out[X][0].tobytes() == (2.0 * eta[1, 0]).tobytes()
    # pi_1 = kappa x_1 = 0.5 * 2 eta = eta exactly (dyadic); r_1 = 0.5 pi_1 + 0.5 x_1 + 0.5 eta_m.
    assert out[PI][0].tobytes() == eta[1, 0].tobytes()


@pytest.mark.parametrize("p", R2_PARAMS)
@pytest.mark.parametrize("specs", [R2_SPECS[5], R2_SPECS[6], R2_SPECS[3]])
def test_paths_match_the_structural_equations_in_fraction(p: Params, specs: Specs) -> None:
    eta = simulation.draws(7, len(specs), 12, 6)
    got = as_dict(simulation.simulate(economy(p), shocks_of(specs), eta))
    for name in SERIES:
        assert got[name].shape == (12, 6), name
    fails = path_failures(got, exact_paths(p, specs, eta), path_bound(p, specs, eta))
    assert not fails, f"{len(fails)} failure(s); first: {fails[0]}"


@pytest.mark.parametrize(
    "mutant",
    [{"inertia": False}, {"sigma_power": 0.5}, {"use_rho": False}],
    ids=["no_inertia", "sigma_as_variance", "rho_dropped"],
)
def test_the_path_reference_rejects_planted_mutants(mutant: dict[str, Any]) -> None:
    p, specs = DEFAULT, R2_SPECS[6]
    eta = simulation.draws(7, len(specs), 12, 6)
    ref, bound = exact_paths(p, specs, eta), path_bound(p, specs, eta)
    assert not path_failures(reference_paths(p, specs, eta), ref, bound)  # the control
    assert path_failures(reference_paths(p, specs, eta, **mutant), ref, bound)


# --- R3: the mean is exactly zero ----------------------------------------------------------


@pytest.mark.parametrize("specs", R2_SPECS)
def test_r3_paths_are_odd_in_the_draws_bit_for_bit(specs: Specs) -> None:
    # Round-to-nearest is symmetric under negation and D4 is linear with no constant term, so
    # simulate(-eta) = -simulate(eta) exactly; with eta symmetric, E y_t = 0 exactly (R3).
    # Compared by value: an exact zero (x_1 under a monetary or cost-push shock) is +0.0 both
    # ways, so its negation differs only in the sign bit, which carries no value.
    eta = simulation.draws(31, len(specs), 25, 64)
    e = economy(NON_DYADIC)
    plus = as_dict(simulation.simulate(e, shocks_of(specs), eta))
    minus = as_dict(simulation.simulate(e, shocks_of(specs), -eta))
    for name in SERIES:
        assert np.array_equal(-minus[name], plus[name]), name


# --- R2: exact sd against the impulse-response reference -----------------------------------


@pytest.mark.parametrize("p", R2_PARAMS)
@pytest.mark.parametrize("specs", R2_SPECS)
def test_r2_exact_sd_matches_the_impulse_response_reference(p: Params, specs: Specs) -> None:
    got = simulation.exact_sd(economy(p), shocks_of(specs), H)
    ref, bounds = reference_sd(p, specs, H), sd_bounds(p, specs, H)
    fails = []
    for name in SERIES:
        assert len(got[name]) == H, name
        for t in range(H):
            if not abs(got[name][t] - ref[name][t]) <= bounds[name][t]:
                fails.append((name, t + 1, got[name][t], ref[name][t], bounds[name][t]))
    assert not fails, f"{len(fails)} failure(s); first: {fails[0]}"


@pytest.mark.parametrize("p", R2_PARAMS)
@pytest.mark.parametrize("specs", R2_SPECS)
def test_r2_bound_is_tight_enough_to_mean_something(p: Params, specs: Specs) -> None:
    # The propagated bound uses |M|, whose spectral radius can exceed 1 (about 1.39 at the
    # defaults), so it grows with t: measured worst 5.4e-3 of the sd at t = 40 (DEFAULT, four
    # shocks), below 2e-8 up to t = 20. Asserted: <= 1e-2 everywhere (far inside the sqrt(2)
    # of sigma-as-variance and the order-1 change of an IS-lag error) and <= 1e-7 to t = 20.
    ref, bounds = reference_sd(p, specs, H), sd_bounds(p, specs, H)
    for name in SERIES:
        for t in range(H):
            cap = 1e-7 if t < 20 else 1e-2
            assert bounds[name][t] <= cap * ref[name][t] or ref[name][t] == 0.0, (name, t + 1)


@pytest.mark.parametrize("specs", [R2_SPECS[0], R2_SPECS[5]])
def test_r2_rejects_sigma_used_as_the_variance(specs: Specs) -> None:
    mutant = simulation.exact_sd(economy(DEFAULT), shocks_of(specs, sigma_power=0.5), H)
    ref, bounds = reference_sd(DEFAULT, specs, H), sd_bounds(DEFAULT, specs, H)
    assert any(abs(mutant[X][t] - ref[X][t]) > bounds[X][t] for t in range(H))


def test_r2_closed_forms_at_period_one() -> None:
    # Period 1 from Sigma_0 = 0 with dyadic sigma and DEFAULT's dyadic parameters: every
    # product is exact. Demand: x_1 = sigma eta, pi_1 = kappa x_1, u_1 = -x_1/beta. Monetary: x_1 =
    # pi_1 = 0 (sd exactly 0, D6) and r_1 = sigma eta. Cost-push: x_1 = 0, pi_1 = sigma eta.
    e = economy(DEFAULT)
    dem = simulation.exact_sd(e, shocks_of(((D, 0.8, 2.0),)), 2)
    assert (dem[X][0], dem[PI][0], dem[UG][0]) == (2.0, 1.0, 1.0)
    mon = simulation.exact_sd(e, shocks_of(((M, 0.5, 0.5),)), 2)
    assert (mon[X][0], mon[PI][0], mon[R][0], mon[UG][0]) == (0.0, 0.0, 0.5, 0.0)
    cost = simulation.exact_sd(e, shocks_of(((C, 0.9, 0.5),)), 2)
    assert (cost[X][0], cost[PI][0]) == (0.0, 0.5)


def test_demand_and_fiscal_enter_identically() -> None:
    e = economy(NON_DYADIC)
    assert simulation.exact_sd(e, shocks_of(((D, 0.7, 1.5),)), H) == simulation.exact_sd(
        e, shocks_of(((F, 0.7, 1.5),)), H
    )


# --- R1 and R4: statistical tests at fixed seeds -------------------------------------------
#
# Each test is two-sided at false alarm 1e-6 for one (series, period); at a fixed seed it is
# deterministic. N = 20000: the chi^2 bounds are then about +-5 % of the variance, the mean
# threshold 4.89 sd / 141 = 0.035 sd and the Binomial band +-1.1 % around 0.9, so every
# mutant below (a factor 2 in the variance, a mean shift of 0.2 sigma, coverage 0.8,
# correlation 1) is far outside; each is shown failing at the same seed.

N_STAT = 20000
SEED_STAT = 20261202
T_STAT = (1, 2, 3)  # small t, where rho^t and rho^(2t) differ most (R4)
SPEC_STAT: Specs = ((D, 0.8, 2.0),)  # sigma = 2, so sigma-as-variance halves the variance
CHI2_LO = float(stats.chi2.ppf(5e-7, N_STAT - 1))
CHI2_HI = float(stats.chi2.ppf(1 - 5e-7, N_STAT - 1))
BIN_LO = int(stats.binom.ppf(5e-7, N_STAT, 0.9))
BIN_HI = int(stats.binom.ppf(1 - 5e-7, N_STAT, 0.9))


def mean_ok(y: FloatArr, sd: float) -> bool:
    """z-test: the sample mean of N i.i.d. N(0, sd^2) is N(0, sd^2/N) exactly."""
    return abs(math.fsum(y.tolist()) / y.size) <= Z_1E6 * sd / math.sqrt(y.size)


def var_ok(y: FloatArr, var: float) -> bool:
    """(N-1) s^2 / var ~ chi^2_(N-1) exactly for i.i.d. Gaussian y; quantiles 5e-7, 1 - 5e-7."""
    m = math.fsum(y.tolist()) / y.size
    q = math.fsum(((y - m) ** 2).tolist()) / var
    return CHI2_LO <= q <= CHI2_HI


def cover_ok(y: FloatArr, sd: float, z: float = Z_95) -> bool:
    """Count inside +-z sd ~ Binomial(N, 0.9) for the exact sd; P(outside the ppf band) <= 1e-6."""
    count = int(np.count_nonzero(np.abs(y) <= z * sd))
    return BIN_LO <= count <= BIN_HI


def indep_ok(y: FloatArr) -> bool:
    """Lag-1 cross-path correlation sum y_i y_(i+1) / sum y_i^2 (known mean 0): under independent
    paths sqrt(N) times it is asymptotically N(0, 1) (CLT; approximate, at N = 20000 the
    false alarm is about 1e-6). The "same draws for every path" mutant gives exactly 1."""
    num = math.fsum((y[:-1] * y[1:]).tolist())
    return abs(num / math.fsum((y * y).tolist())) <= Z_1E6 / math.sqrt(y.size)


def stat_paths(
    eta_change: Callable[[FloatArr], FloatArr] = lambda a: a, sigma_power: float = 1.0
) -> dict[str, FloatArr]:
    eta = eta_change(simulation.draws(SEED_STAT, len(SPEC_STAT), max(T_STAT), N_STAT))
    return as_dict(simulation.simulate(economy(DEFAULT), shocks_of(SPEC_STAT, sigma_power), eta))


@cache
def stat_var() -> dict[str, tuple[Fraction, ...]]:
    return exact_var(DEFAULT, SPEC_STAT, max(T_STAT))


def recovered_e(out: dict[str, FloatArr], t: int) -> FloatArr:
    """Demand only, a = 1: e_t = x_t + r_(t-1) (r_0 = 0). The float sum recovers e_t within
    2u(|x_t| + |r_(t-1)|), about 1e-15 of the sd: negligible against the chi^2 band (5 %)."""
    return out[X][t - 1] + (out[R][t - 2] if t > 1 else 0.0)


def test_r1_the_drawn_shock_variance_against_chi2_and_its_mutants() -> None:
    _, rho, sigma = SPEC_STAT[0]
    out, mut = stat_paths(), stat_paths(sigma_power=0.5)
    for t in T_STAT:
        v = float(ar1_var(rho, sigma, t))
        wrong = float(Fraction(sigma) ** 2 * (1 - Fraction(rho) ** t) / (1 - Fraction(rho) ** 2))
        assert var_ok(recovered_e(out, t), v), t
        assert not var_ok(recovered_e(mut, t), v), ("sigma as the variance", t)
        assert not var_ok(recovered_e(out, t), wrong), ("rho^t for rho^(2t)", t)


@pytest.mark.parametrize("name", SERIES)
def test_r4_sample_mean_z_test_and_its_mutant(name: str) -> None:
    out = stat_paths()
    shifted = stat_paths(lambda a: a + 0.2)  # mutant: draws not centred (mean 0.2)
    for t in T_STAT:
        sd = math.sqrt(float(stat_var()[name][t - 1]))
        assert mean_ok(out[name][t - 1], sd), t
        assert not mean_ok(shifted[name][t - 1], sd), ("mean 0.2", t)


@pytest.mark.parametrize("name", SERIES)
def test_r4_sample_variance_chi2_test_and_its_mutant(name: str) -> None:
    out, mut = stat_paths(), stat_paths(sigma_power=0.5)
    for t in T_STAT:
        v = float(stat_var()[name][t - 1])
        assert var_ok(out[name][t - 1], v), t
        assert not var_ok(mut[name][t - 1], v), ("sigma as the variance", t)


@pytest.mark.parametrize("name", SERIES)
def test_r4_paths_are_independent_and_reused_draws_are_caught(name: str) -> None:
    out = stat_paths()
    reused = stat_paths(lambda a: np.repeat(a[:, :, :1], a.shape[2], axis=2))
    for t in T_STAT:
        assert indep_ok(out[name][t - 1]), t
        assert not indep_ok(reused[name][t - 1]), ("same draws on every path", t)


@pytest.mark.parametrize("name", SERIES)
def test_r4_pointwise_coverage_of_the_exact_band_and_its_mutants(name: str) -> None:
    out, mut = stat_paths(), stat_paths(sigma_power=0.5)
    for t in T_STAT:
        sd = math.sqrt(float(stat_var()[name][t - 1]))
        assert cover_ok(out[name][t - 1], sd), t
        assert not cover_ok(out[name][t - 1], sd, z=Z_90), ("Phi^-1(0.90) band", t)
        assert not cover_ok(mut[name][t - 1], sd), ("sigma as the variance", t)


# --- The model: summary, D9 checks, refusal ------------------------------------------------


def test_model_info() -> None:
    assert model.MODEL_INFO.id == "economy.nk3.monte_carlo"
    assert model.MODEL_INFO.version == "1.0.0"


def type7(sorted_y: list[float], q: Fraction) -> tuple[Fraction, float]:
    """Hyndman-Fan type 7 in Fraction, and a bound on a float evaluation: the float virtual
    index (N-1) q is within u (N-1) of exact, moving the result by <= that times the gap; the
    interpolation itself rounds <= 4u (|lo| + |hi|) (sub, mul, add, plus q's float form)."""
    n = len(sorted_y)
    h = (n - 1) * q
    lo = math.floor(h)
    hi = min(lo + 1, n - 1)
    a, b = Fraction(sorted_y[lo]), Fraction(sorted_y[hi])
    val = a + (h - lo) * (b - a)
    bound = 2 * U * (n - 1) * float(abs(b - a)) + 4 * U * (abs(sorted_y[lo]) + abs(sorted_y[hi]))
    return val, bound


def test_summary_is_the_final_period_statistics_of_the_paths() -> None:
    request = MonteCarloRequest(
        parameters=Nk3Parameters(
            **dict(zip(("a", "kappa", "phi_pi", "phi_x"), NON_DYADIC, strict=True))
        ),
        shocks=[RandomShockSpec(kind=k, persistence=r, sigma=s) for k, r, s in R2_SPECS[5]],
        horizon=12,
        n_paths=2000,
        seed=4242,
    )
    comp = model.run(request)
    assert comp.summary.n_paths == 2000
    ref_sd = reference_sd(NON_DYADIC, R2_SPECS[5], 12)
    bounds = sd_bounds(NON_DYADIC, R2_SPECS[5], 12)
    for name in SERIES:
        y = np.asarray(getattr(comp.paths, name))[-1]
        stats_ = getattr(comp.summary, name)
        n = y.size
        exact_sum = sum((Fraction(v) for v in y.tolist()), Fraction(0))
        mean = exact_sum / n
        # fsum is correctly rounded (<= u |S|), then one division (<= u): <= 2u sum|y|/N, at twice.
        assert abs(Fraction(stats_.mc_mean) - mean) <= Fraction(4 * U * float(np.abs(y).sum()) / n)
        var = sum(((Fraction(v) - mean) ** 2 for v in y.tolist()), Fraction(0)) / (n - 1)
        # fsum of positive squares of (y - mean_hat): <= ~6u (the mean's rounding enters only at
        # second order since sum(y - mean) = 0), sqrt halves it; 32u also admits a pairwise sum.
        assert stats_.mc_sd == rel_approx(math.sqrt(float(var)), 32 * U), name
        ys = sorted(y.tolist())
        for field, q in (("mc_q05", "0.05"), ("mc_q50", "0.5"), ("mc_q95", "0.95")):
            val, bound = type7(ys, Fraction(float(q)))
            assert abs(Fraction(getattr(stats_, field)) - val) <= Fraction(bound), (name, field)
        assert stats_.exact_sd == comp.exact_sd[name][-1], name
        assert abs(stats_.exact_sd - ref_sd[name][-1]) <= bounds[name][-1], name
        # D6: inside the exact band means |y| <= z sd (edges included); no path sits within
        # 1e-9 relative of an edge here (checked), so rounding of the edge cannot flip a count.
        edge = Z_95 * stats_.exact_sd
        assert not np.any(np.abs(np.abs(y) - edge) <= 1e-9 * edge), name
        assert stats_.coverage_90_count == int(np.count_nonzero(np.abs(y) <= edge)), name


def checks_by_id(comp: Any) -> dict[str, Any]:
    return {c.id: c for c in comp.checks}


def independent_verdicts(comp: Any) -> dict[str, bool]:
    """D9 recomputed from the stored summary with SciPy's quantiles and the stdlib z."""
    x, n = comp.summary.output_gap, comp.summary.n_paths
    q = (n - 1) * x.mc_sd**2 / x.exact_sd**2
    return {
        "S-C1": abs(x.mc_mean) <= Z_1E6 * x.exact_sd / math.sqrt(n),
        "S-C2": float(stats.chi2.ppf(5e-7, n - 1)) <= q <= float(stats.chi2.ppf(1 - 5e-7, n - 1)),
        "S-C3": int(stats.binom.ppf(5e-7, n, 0.9))
        <= x.coverage_90_count
        <= int(stats.binom.ppf(1 - 5e-7, n, 0.9)),
    }


def test_d9_checks_pass_on_the_defaults_and_are_labelled() -> None:
    comp = model.run(MonteCarloRequest())
    checks = checks_by_id(comp)
    assert {"S-C1", "S-C2", "S-C3"} <= set(checks)
    verdicts = independent_verdicts(comp)
    for cid in ("S-C1", "S-C2", "S-C3"):
        assert checks[cid].kind == "statistical_test", cid
        assert checks[cid].passed is True, (cid, checks[cid])
        assert verdicts[cid] is True, cid
    text = " ".join(f"{c.label} {c.note}" for c in comp.checks)
    assert "million" in text, text  # D9: "fails one of these about 3 times in a million runs"


@pytest.mark.parametrize(
    ("change", "failing"),
    [
        (lambda a: 1.5 * a, ("S-C2", "S-C3")),  # draws with sd 1.5: variance 2.25 times
        (lambda a: np.concatenate([a[:, :-1], a[:, -1:] + 1.0], axis=1), ("S-C1",)),  # mean +1 at H
    ],
    ids=["scaled_draws", "shifted_final_draw"],
)
def test_d9_checks_fail_on_planted_draws_mutants(
    monkeypatch: pytest.MonkeyPatch, change: Callable[[FloatArr], FloatArr], failing: Sequence[str]
) -> None:
    real = simulation.draws
    monkeypatch.setattr(simulation, "draws", lambda *args: change(real(*args)))
    comp = model.run(MonteCarloRequest())
    checks, verdicts = checks_by_id(comp), independent_verdicts(comp)
    for cid in failing:
        assert verdicts[cid] is False, cid  # the mutant is visible at this seed and N
        assert checks[cid].passed is False, (cid, checks[cid])


def test_unstable_parameters_are_refused_with_the_nk3_message() -> None:
    with pytest.raises(ModelDomainError) as info:
        model.run(MonteCarloRequest(parameters=Nk3Parameters(phi_pi=2.0)))
    assert str(info.value).startswith("unstable"), str(info.value)
    assert "Lower φ_π or φ_x" in str(info.value)


def test_equation_ids_are_unique() -> None:
    # The page lists equations by id (and React keys them by id): a repeated id made the
    # Monte Carlo panel render E1-E3 twice under the same key. Ids must be unique.
    ids = [e.id for e in model.EQUATIONS]
    assert len(ids) == len(set(ids)), ids
