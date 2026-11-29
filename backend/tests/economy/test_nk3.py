"""Three-equation New Keynesian model: reference tests for the pure engine (roadmap 3.3, slice 1).

Model (plan D1, D5, D6; deviation form, everything 0 at the steady state, r_0 = 0):
IS x_t = -a r_{t-1} + d_t, PC pi_t = pi_{t-1} + kappa x_t + s_t (expectations pi^e_t =
pi_{t-1}, an assumption), Taylor rule r_t = phi_pi pi_t + phi_x x_t + m_t (r is the real
rate), Okun u_t = -x_t / beta. Demand and fiscal shocks add to d_t, monetary to m_t,
cost-push to s_t, each from its start period. With T = 1 - kappa a phi_pi - a phi_x,
D = -a phi_x, q = 1 - kappa a phi_pi the engine computes two recurrences from exact zeros:
x_t = T x_{t-1} - D x_{t-2} + Dd_t - a Dm_{t-1} - a phi_pi s_{t-1},
pi_t = q pi_{t-1} - kappa a phi_x x_{t-1} + kappa (d_t - a m_{t-1}) + s_t.

Evidence kinds, kept separate:

* **Exact references** - the structural equations iterated in order (IS, PC, rule, Okun) in
  ``fractions.Fraction`` of the float inputs, never the reduced recurrences; the reduced
  recurrences in ``Fraction`` are checked to *equal* it (R1), and the closed forms R3-R5 are
  checked to equal it (tolerance 0).
* **High precision** - eigenvalues against ``decimal`` at 50 digits (R2), the boundedness
  R6 against the same.
* **Rounding bounds** - float paths against the exact reference within twice the plan's
  first-order bounds ("Tolerances"), each period against its own bound, with the absolute
  underflow term (gamma_k = k u / (1 - k u), Higham 2002, §3.1; mu = 2^-1074 per operation,
  §2.1). E^x, E^pi and the kernel h_j are computed here, never taken from the code.
* **Mutants** - four recurrence variants (IS on r_t; PC without pi_{t-1}; the monetary
  shock one period early; +a phi_pi s_{t-1} in the gap recurrence) that
  ``assert_matches_reference`` must reject on a four-kind case with phi_x > 0, and the
  correct independent float recurrence it must accept.

Interface the builder must implement (choices where the plan leaves a signature open):

* ``simforge.economy.nk3.simulation`` (pure; reuses ``simforge.economy.shocks`` unchanged):
  - ``Nk3Economy`` frozen dataclass, keyword fields ``a``, ``kappa``, ``phi_pi``, ``phi_x``,
    ``beta`` (Okun coefficient);
  - a shock is a pair ``(kind, ShockProfile)``, kind ``"demand" | "fiscal" | "monetary" |
    "cost_push"``, as in 3.2;
  - ``coefficients(e) -> tuple[float, float, float]``: (T, D, q);
  - ``eigenvalues(e) -> tuple[float, float]``: (lambda_big, lambda_small), lambda_big =
    (T + sgn(T) sqrt(T^2 + 4 a phi_x)) / 2 with sgn(0) = +1, lambda_small = D / lambda_big;
    both 0.0 when T = D = 0;
  - ``is_stable_exact(e) -> bool``: 0 < kappa a phi_pi < 2 (1 - a phi_x) in ``Fraction``;
  - ``gap_components(e, shocks, horizon)``, ``inflation_components(e, shocks, horizon)``:
    arrays of shape ``(len(shocks), horizon + 1)``, row i shock i's term of the gap
    recurrence (Dd_t; -a Dm_{t-1}; -a phi_pi s_{t-1}) and of the inflation recurrence
    (kappa d_t; -kappa a m_{t-1}; s_t), De as in 3.2 (e_s at the start, fl(fl(rho - 1)
    e_{t-1}) after);
  - ``simulate_gap(e, shocks, horizon)`` and ``simulate_inflation(e, shocks, horizon)``:
    x_0..x_H and pi_0..pi_H (index 0 exactly 0.0; ``[]`` the baseline, all zeros);
  - ``rate(e, shocks, gap, inflation)``: r_t = phi_pi pi_t + phi_x x_t + m_t;
    ``unemployment(e, gap)``: -x_t / beta (both over the periods of ``gap``);
  - ``steady_state(e, shocks) -> tuple[float, float]``: (pi*, r*) = ((D_p / a - M_p) /
    phi_pi, D_p / a) over permanent shocks (persistence 1), exactly 0.0 when none is;
  - ``impulse_kernel(e, horizon)``: h_0..h_H, h_0 = 1, h_1 = T, h_j = T h_{j-1} - D h_{j-2}.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from decimal import Decimal, localcontext
from fractions import Fraction
from functools import cache

import numpy as np
import pytest
from numpy.typing import NDArray

from simforge.economy.nk3 import simulation as sim
from simforge.economy.shocks import ShockProfile

U = 2.0**-53  # unit roundoff of float64
MU = 2.0**-1074  # smallest subnormal: absolute error bound of one operation under underflow
D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
KINDS = (D, F, M, C)
BETA = 2.0  # Okun coefficient default (D3); only u_t depends on it

Params = tuple[float, float, float, float]  # (a, kappa, phi_pi, phi_x)
ShockSpec = tuple[str, float, int, float]  # (kind, size, start, rho)
Shocks = tuple[ShockSpec, ...]
ExactShock = tuple[str, Fraction, int, Fraction]
EngineShocks = Sequence[tuple[str, ShockProfile]]
FloatArr = NDArray[np.float64]
Simulate = Callable[[sim.Nk3Economy, EngineShocks, int], tuple[FloatArr, FloatArr]]
Q = Fraction  # short alias inside formulas


def gamma(k: int) -> float:
    """gamma_k = k u / (1 - k u): bound on k accumulated relative roundings."""
    return k * U / (1 - k * U)


# --- The grid (plan, slice 1 check 2) -------------------------------------------------------

DEFAULT: Params = (1.0, 0.5, 0.5, 0.5)  # D3: eigenvalues ~0.843, -0.593
NEAR_ONE: Params = (0.01, 0.01, 0.01, 0.0)  # kappa a phi_pi ~1e-6: spectral radius ~1 - 1e-6
NEAR_MINUS_ONE: Params = (1.0, 1.0, 2.0 - 1e-6, 0.0)  # margin ~1e-6: q ~ -1 + 1e-6
NEAR_MINUS_ONE_X: Params = (1.0, 1.0, 1.5 - 1e-6, 0.25)  # margin ~1e-6 with phi_x > 0
ZERO_TD: Params = (1.0, 1.0, 1.0, 0.0)  # T = D = 0: both eigenvalues 0
T_ZERO_A: Params = (1.0, 1.0, 0.75, 0.25)  # T = 0, D = -1/4: lambda = +-1/2
T_ZERO_B: Params = (1.0, 1.0, 0.5, 0.5)  # T = 0, D = -1/2: lambda = +-sqrt(1/2)
# Non-dyadic cancellation: kappa a phi_pi = 0.7 fl(1/0.7) is within an ulp of 1 but not 1,
# so the exact T = q is a tiny nonzero rational and fl(1 - .) cancels (absolute delta_T).
CANCEL_Q: Params = (1.0, 0.7, 1 / 0.7, 0.0)
UNDER: Params = (1.0, 0.99, 1.0, 0.0)  # q = T = 0.01: paths subnormal after ~155 periods
BIG_A: Params = (5.0, 0.01, 0.01, 0.1)  # a, kappa, phi_pi at their bounds (R7)
SMALL_A: Params = (0.01, 5.0, 5.0, 5.0)  # a lowest; kappa, phi_pi, phi_x at the upper bound
PARAMS: list[Params] = [
    DEFAULT,
    NEAR_ONE,
    NEAR_MINUS_ONE,
    NEAR_MINUS_ONE_X,
    ZERO_TD,
    T_ZERO_A,
    T_ZERO_B,
    CANCEL_Q,
    UNDER,
    BIG_A,
    SMALL_A,
]

# All four kinds at distinct periods, all temporary (the mutant case runs it at DEFAULT).
S_MIX4: Shocks = ((D, 1.0, 2, 0.8), (F, -2.0, 4, 0.5), (M, 0.5, 6, 0.9), (C, 0.3, 8, 0.0))
S_PERM: Shocks = ((D, 3.0, 2, 1.0), (M, -1.0, 3, 1.0))  # permanent D_p = 3, M_p = -1
# Cancelling pair: the summed drive is ~1e-7 of each component, so rounding is bounded
# relative to the components, never to their sum (plan, "Tolerances", Components).
S_CANCEL: Shocks = ((D, 100.0, 2, 0.5), (D, -100.0, 2, 0.5000001))
S_COST: Shocks = ((C, 2.0, 3, 0.9),)  # the cost-push cap (D3)
S_NEAR_PERM: Shocks = ((M, 5.0, 1, 0.999999),)
SHOCK_SETS = [S_MIX4, S_PERM, S_CANCEL, S_COST, S_NEAR_PERM]

# Underflow (plan, slice 1 check 2): one-off size 5 at period 1, H = 400, each kind.
UNDERFLOW: list[tuple[Params, Shocks, int]] = [(UNDER, ((k, 5.0, 1, 0.0),), 400) for k in KINDS]
LONG = (DEFAULT, NEAR_ONE, NEAR_MINUS_ONE, NEAR_MINUS_ONE_X, T_ZERO_A, CANCEL_Q)
CASES: list[tuple[Params, Shocks, int]] = (
    [(p, s, 40) for p in PARAMS for s in SHOCK_SETS]
    + [(p, s, 400) for p in LONG for s in (S_MIX4, S_CANCEL)]
    + UNDERFLOW
)
MUTANT_CASE: tuple[Params, Shocks, int] = (DEFAULT, S_MIX4, 40)


def economy(p: Params, beta: float = BETA) -> sim.Nk3Economy:
    a, kappa, phi_pi, phi_x = p
    return sim.Nk3Economy(a=a, kappa=kappa, phi_pi=phi_pi, phi_x=phi_x, beta=beta)


def engine_shocks(shocks: Shocks) -> list[tuple[str, ShockProfile]]:
    return [
        (kind, ShockProfile(size=size, start_period=s, persistence=rho))
        for kind, size, s, rho in shocks
    ]


def exact_shocks(shocks: Shocks) -> tuple[ExactShock, ...]:
    return tuple((k, Fraction(a), s, Fraction(r)) for k, a, s, r in shocks)


def earliest_start(shocks: Shocks) -> int:
    return min(s for _, _, s, _ in shocks)


def engine(e: sim.Nk3Economy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return sim.simulate_gap(e, s, h), sim.simulate_inflation(e, s, h)


# --- Exact references (Fraction; independent of the code) ----------------------------------


def exact_params(p: Params) -> tuple[Fraction, Fraction, Fraction, Fraction]:
    a, kappa, phi_pi, phi_x = (Fraction(v) for v in p)
    return a, kappa, phi_pi, phi_x


def exact_coefficients(p: Params) -> tuple[Fraction, Fraction, Fraction]:
    """(T, D, q) of plan D6, exact."""
    a, kappa, phi_pi, phi_x = exact_params(p)
    return 1 - kappa * a * phi_pi - a * phi_x, -a * phi_x, 1 - kappa * a * phi_pi


def exact_path(shock: ExactShock, horizon: int) -> list[Fraction]:
    """e_t = A rho^(t - s) for t >= s, 0 before (0^0 = 1: a one-off shock is A at s)."""
    _, a, s, rho = shock
    return [a * rho ** (t - s) if t >= s else Fraction(0) for t in range(horizon + 1)]


def exact_drivers(
    shocks: Sequence[ExactShock], horizon: int
) -> tuple[list[Fraction], list[Fraction], list[Fraction]]:
    """d_t (demand plus fiscal), m_t, s_t: the sums of the shocks' paths."""
    d, m, s = ([Fraction(0)] * (horizon + 1) for _ in range(3))
    for shock in shocks:
        target = {D: d, F: d, M: m, C: s}[shock[0]]
        for t, v in enumerate(exact_path(shock, horizon)):
            target[t] += v
    return d, m, s


Series = tuple[tuple[Fraction, ...], ...]


@cache
def exact_solution(p: Params, shocks: Shocks, horizon: int, beta: float = BETA) -> Series:
    """(x, pi, r, u) over 0..H: the structural equations iterated in order each period.

    IS uses last period's rate, PC last period's inflation (pi^e_t = pi_{t-1}), the rule this
    period's pi_t and x_t, Okun this period's x_t. Period 0 is the steady state (all 0).
    """
    a, kappa, phi_pi, phi_x = exact_params(p)
    b = Fraction(beta)
    d, m, s = exact_drivers(exact_shocks(shocks), horizon)
    x, pi, r, u = [Q(0)], [Q(0)], [Q(0)], [Q(0)]
    for t in range(1, horizon + 1):
        x.append(-a * r[t - 1] + d[t])
        pi.append(pi[t - 1] + kappa * x[t] + s[t])
        r.append(phi_pi * pi[t] + phi_x * x[t] + m[t])
        u.append(-x[t] / b)
    return tuple(x), tuple(pi), tuple(r), tuple(u)


def _at(seq: Sequence[Fraction], i: int) -> Fraction:
    return seq[i] if i >= 0 else Fraction(0)


def exact_reduced(p: Params, shocks: Shocks, horizon: int) -> tuple[list[Fraction], ...]:
    """The plan's D6 recurrences in exact arithmetic (R1 compares them with the solve)."""
    a, kappa, phi_pi, phi_x = exact_params(p)
    t_, d_, q = exact_coefficients(p)
    d, m, s = exact_drivers(exact_shocks(shocks), horizon)
    x, pi = [Q(0)] * (horizon + 1), [Q(0)] * (horizon + 1)
    for t in range(1, horizon + 1):
        dd = d[t] - _at(d, t - 1)
        dm = _at(m, t - 1) - _at(m, t - 2)
        x[t] = t_ * x[t - 1] - d_ * _at(x, t - 2) + dd - a * dm - a * phi_pi * _at(s, t - 1)
        pi[t] = (
            q * pi[t - 1] - kappa * a * phi_x * x[t - 1] + kappa * (d[t] - a * _at(m, t - 1)) + s[t]
        )
    return x, pi


def exact_gap_components(p: Params, shocks: Shocks, horizon: int) -> list[list[Fraction]]:
    """Row i: Dd_t (demand, fiscal), -a Dm_{t-1} (monetary), -a phi_pi s_{t-1} (cost-push)."""
    a, _, phi_pi, _ = exact_params(p)
    rows = []
    for sh in exact_shocks(shocks):
        e = exact_path(sh, horizon)
        de = [e[0]] + [e[t] - e[t - 1] for t in range(1, horizon + 1)]
        if sh[0] in (D, F):
            rows.append(de)
        elif sh[0] == M:
            rows.append([-a * _at(de, t - 1) for t in range(horizon + 1)])
        else:
            rows.append([-a * phi_pi * _at(e, t - 1) for t in range(horizon + 1)])
    return rows


def exact_inflation_components(p: Params, shocks: Shocks, horizon: int) -> list[list[Fraction]]:
    """Row i: kappa d_t (demand, fiscal), -kappa a m_{t-1} (monetary), s_t (cost-push)."""
    a, kappa, _, _ = exact_params(p)
    rows = []
    for sh in exact_shocks(shocks):
        e = exact_path(sh, horizon)
        if sh[0] in (D, F):
            rows.append([kappa * v for v in e])
        elif sh[0] == M:
            rows.append([-kappa * a * _at(e, t - 1) for t in range(horizon + 1)])
        else:
            rows.append(list(e))
    return rows


@cache
def exact_kernel(p: Params, horizon: int) -> tuple[Fraction, ...]:
    """h_0..h_H of x_t = T x_{t-1} - D x_{t-2}: the response to a unit error at j = 0."""
    t_, d_, _ = exact_coefficients(p)
    h = [Q(1), t_]
    for _ in range(2, horizon + 1):
        h.append(t_ * h[-1] - d_ * h[-2])
    return tuple(h[: horizon + 1])


def exact_steady_state(p: Params, shocks: Shocks) -> tuple[Fraction, Fraction]:
    """R4: (pi*, r*) = ((D_p / a - M_p) / phi_pi, D_p / a) over permanent shocks."""
    a, _, phi_pi, _ = exact_params(p)
    dp = sum((Q(sz) for k, sz, _, r in shocks if r == 1.0 and k in (D, F)), Q(0))
    mp = sum((Q(sz) for k, sz, _, r in shocks if r == 1.0 and k == M), Q(0))
    return (dp / a - mp) / phi_pi, dp / a


def decimal_eigenvalues(p: Params) -> tuple[Decimal, Decimal]:
    """(lambda_big, lambda_small) at 50 digits from the exact T, D (R2)."""
    t_, d_, _ = exact_coefficients(p)
    with localcontext() as ctx:
        ctx.prec = 50
        t = Decimal(t_.numerator) / Decimal(t_.denominator)
        d = Decimal(d_.numerator) / Decimal(d_.denominator)
        root = (t * t - 4 * d).sqrt()
        big = (t + root) / 2 if t >= 0 else (t - root) / 2
        small = d / big if big != 0 else Decimal(0)
    return big, small


# --- Rounding bounds (plan, "Tolerances"; computed here, never taken from the code) ---------


def v_max(p: Params) -> float:
    """Largest coefficient magnitude a component or a coupling multiplies a path by (1, a,
    kappa, kappa a, a phi_pi, kappa a phi_x): bounds the amplification of an absolute
    underflow error on its way into x or pi."""
    a, kappa, phi_pi, phi_x = p
    return max(1.0, a, kappa, kappa * a, a * phi_pi, kappa * a * phi_x)


def coefficient_bounds(p: Params) -> tuple[float, float, float]:
    """(delta_T, delta_D, delta_q), absolute, from the plan's "Tolerances", Coefficients.

    delta_T = gamma_3 (1 + kappa a phi_pi + a phi_x) and delta_q = gamma_2 (1 + kappa a phi_pi)
    are absolute because T and q can cancel to ~0; delta_D = gamma_3 a phi_x (relative gamma_3
    on D). Count for q = fl(1 - fl(fl(kappa a) phi_pi)): 2 roundings in the product, 1 in the
    subtraction, so |q_hat - q| <= u + 3u kappa a phi_pi to first order, which is at most
    2 delta_q (the tests use twice every bound).
    """
    a, kappa, phi_pi, phi_x = p
    kap, ax = float(Q(kappa) * Q(a) * Q(phi_pi)), float(Q(a) * Q(phi_x))
    return gamma(3) * (1 + kap + ax), gamma(3) * ax, gamma(2) * (1 + kap)


def underflow_count(n: int) -> int:
    """c(n): absolute underflow errors (each <= mu) one recurrence step can add, per v_max.

    Up to 4 components, each a path value carrying at most n errors (rho <= 1 never amplifies)
    plus at most 3 operations (rho - 1, the product, the coefficient product), and 2 products
    of the recurrence (T x, D x or q pi, kappa a phi_x x): 4 (n + 3) + 2 = 4 n + 14. Generous:
    an add never underflows with an error.
    """
    return 4 * n + 14


K_STEP = 7  # k_x = k_pi = n + K_STEP, counted below (plan, "Tolerances", Gap bound)
# A component carries <= n + 2 roundings (n for its path from s_min, 2 for De or for the
# coefficient and its product); the step sums 6 terms (<= 4 components, the two recurrence
# products, each product 1 rounding) with at most 5 additions: n + 2 + 5 = n + 7.
# The monetary component -a * lag((rho - 1) * path) has 3 operations (rho - 1, the product,
# the times -a), one more than the others; n + 7 still holds only because the one-period lag
# leaves its path with at most n - 1 roundings. Re-count if that term changes.


@cache
def path_bounds(p: Params, shocks: Shocks, horizon: int) -> tuple[FloatArr, FloatArr]:
    """First-order E^x_t and E^pi_t of the plan (tests use twice these), 0 for t < s_min:

    E^x_t = sum_{j=0}^{t-s_min} |h_j| (l^x_{t-j} + c(n) v mu),
    l^x_t = gamma_{n+7} (|T x_{t-1}| + |D x_{t-2}| + K^x_t) + delta_T |x_{t-1}|
            + delta_D |x_{t-2}|,
    E^pi_t = sum_j |q|^j (l^pi_{t-j} + kappa a phi_x E^x_{t-1-j} + c(n) v mu),
    l^pi_t = gamma_{n+7} (|q pi_{t-1}| + kappa a phi_x |x_{t-1}| + K^pi_t)
             + delta_q |pi_{t-1}| + gamma_3 kappa a phi_x |x_{t-1}|,
    n = t - s_min, K_t the sum of the components' exact magnitudes (per shock, never of the
    summed drive), x and pi the exact reference, h_j the exact kernel (an error injected at
    step k reaches t as h_{t-k} exactly; with float coefficients the change is second
    order). Starting values are exact zeros (D6), so no starting-value term.
    """
    t_, d_, q = (abs(float(c)) for c in exact_coefficients(p))
    a, kappa, _, phi_x = p
    kax = float(Q(kappa) * Q(a) * Q(phi_x))
    d_t, d_d, d_q = coefficient_bounds(p)
    vm = v_max(p)
    x_ref, pi_ref, _, _ = exact_solution(p, shocks, horizon)
    x = [abs(float(v)) for v in x_ref]
    pi = [abs(float(v)) for v in pi_ref]
    rows_x = exact_gap_components(p, shocks, horizon)
    rows_pi = exact_inflation_components(p, shocks, horizon)
    s_min = earliest_start(shocks)
    l_x, l_pi = np.zeros(horizon + 1), np.zeros(horizon + 1)
    for t in range(s_min, horizon + 1):
        n = t - s_min
        k_x = float(sum((abs(r[t]) for r in rows_x), Fraction()))
        k_pi = float(sum((abs(r[t]) for r in rows_pi), Fraction()))
        x1, x2 = x[t - 1], (x[t - 2] if t >= 2 else 0.0)
        g = gamma(n + K_STEP)
        under = underflow_count(n) * vm * MU
        l_x[t] = g * (t_ * x1 + d_ * x2 + k_x) + d_t * x1 + d_d * x2 + under
        l_pi[t] = g * (q * pi[t - 1] + kax * x1 + k_pi) + d_q * pi[t - 1] + gamma(3) * kax * x1
        l_pi[t] += under
    h = np.array([abs(float(v)) for v in exact_kernel(p, horizon)])
    e_x = np.convolve(h, l_x)[: horizon + 1]
    drive_pi = l_pi.copy()
    drive_pi[1:] += kax * e_x[:-1]
    q_pow = q ** np.arange(horizon + 1, dtype=np.float64)  # |q|^j; 0^0 = 1
    e_pi = np.convolve(q_pow, drive_pi)[: horizon + 1]
    return e_x, e_pi


def err(got: float, ref: Fraction) -> float:
    return float(abs(Fraction(float(got)) - ref))


# --- The reference helper, the control and the mutants (plan, slice 1 check 4) ------------


def assert_matches_reference(
    simulate: Simulate, cases: Sequence[tuple[Params, Shocks, int]] = CASES
) -> None:
    """Every case: |x_hat_t - x_t| <= 2 E^x_t and |pi_hat_t - pi_t| <= 2 E^pi_t, t = 0..H,
    against the structural equations iterated in exact arithmetic."""
    failures = []
    for p, shocks, horizon in cases:
        x_hat, pi_hat = (
            np.asarray(v) for v in simulate(economy(p), engine_shocks(shocks), horizon)
        )
        assert x_hat.shape == pi_hat.shape == (horizon + 1,), (p, shocks, x_hat.shape)
        x_ref, pi_ref, _, _ = exact_solution(p, shocks, horizon)
        e_x, e_pi = path_bounds(p, shocks, horizon)
        for t in range(horizon + 1):
            ex, ep = err(x_hat[t], x_ref[t]), err(pi_hat[t], pi_ref[t])
            if not (ex <= 2 * e_x[t] and ep <= 2 * e_pi[t]):
                failures.append((p, shocks, horizon, t, ex, 2 * e_x[t], ep, 2 * e_pi[t]))
                break
    assert not failures, f"{len(failures)} case(s) outside the bound; first: {failures[0]}"


def float_paths(
    e: sim.Nk3Economy,
    shocks: EngineShocks,
    horizon: int,
    *,
    current_rate: bool = False,
    no_inertia: bool = False,
    monetary_early: bool = False,
    plus_s: bool = False,
) -> tuple[FloatArr, FloatArr]:
    """An independent float implementation of plan D6, with switches for planted bugs.

    ``current_rate``: IS on r_t (x_t = (d_t - a m_t - a phi_pi (pi_{t-1} + s_t)) / (1 + a
    phi_x + kappa a phi_pi), then PC); ``no_inertia``: PC without pi_{t-1} (pi_t = kappa x_t
    + s_t, x_t = -(kappa a phi_pi + a phi_x) x_{t-1} - a phi_pi s_{t-1} - a m_{t-1} + d_t);
    ``monetary_early``: Dm_t and m_t in place of Dm_{t-1} and m_{t-1}; ``plus_s``: +a phi_pi
    s_{t-1} in the gap recurrence.
    """
    a, kappa, phi_pi, phi_x = e.a, e.kappa, e.phi_pi, e.phi_x
    ka = kappa * a
    kap, ax, afp, kax = ka * phi_pi, a * phi_x, a * phi_pi, ka * phi_x
    t_, d_, q = (1.0 - kap) - ax, -ax, 1.0 - kap
    n1 = horizon + 1
    lag = 0 if monetary_early else 1
    gx, gp, dl, ml, sl = ([0.0] * n1 for _ in range(5))
    for kind, prof in shocks:
        start, rho, path = prof.start_period, prof.persistence, [0.0] * n1
        v = prof.size
        for t in range(start, n1):
            path[t] = v
            v *= rho
        de = [0.0] * n1
        for t in range(start, n1):
            de[t] = path[t] if t == start else (rho - 1.0) * path[t - 1]
        for t in range(n1):
            if kind in (D, F):
                gx[t] += de[t]
                gp[t] += kappa * path[t]
                dl[t] += path[t]
            elif kind == M:
                if t - lag >= 0:
                    gx[t] += -a * de[t - lag]
                    gp[t] += -ka * path[t - lag]
                ml[t] += path[t]
            else:
                gp[t] += path[t]
                sl[t] += path[t]
                if t >= 1:
                    gx[t] += (afp if plus_s else -afp) * path[t - 1]
    x, pi = [0.0] * n1, [0.0] * n1
    for t in range(1, n1):
        if current_rate:
            x[t] = (dl[t] - a * ml[t] - afp * (pi[t - 1] + sl[t])) / (1.0 + ax + kap)
            pi[t] = pi[t - 1] + kappa * x[t] + sl[t]
        elif no_inertia:
            x[t] = -(kap + ax) * x[t - 1] - afp * sl[t - 1] - a * ml[t - 1] + dl[t]
            pi[t] = kappa * x[t] + sl[t]
        else:
            x2 = x[t - 2] if t >= 2 else 0.0
            x[t] = t_ * x[t - 1] - d_ * x2 + gx[t]
            pi[t] = q * pi[t - 1] - kax * x[t - 1] + gp[t]
    return np.array(x, dtype=np.float64), np.array(pi, dtype=np.float64)


def mutant_current_rate(e: sim.Nk3Economy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return float_paths(e, s, h, current_rate=True)


def mutant_no_inertia(e: sim.Nk3Economy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return float_paths(e, s, h, no_inertia=True)


def mutant_monetary_early(e: sim.Nk3Economy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return float_paths(e, s, h, monetary_early=True)


def mutant_plus_s(e: sim.Nk3Economy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return float_paths(e, s, h, plus_s=True)


MUTANTS = [mutant_current_rate, mutant_no_inertia, mutant_monetary_early, mutant_plus_s]


def test_engine_paths_match_reference() -> None:
    assert_matches_reference(engine)


def test_correct_float_implementation_passes_helper() -> None:
    """Control: the helper accepts a correct implementation, so mutant failures are real."""
    assert_matches_reference(float_paths)


@pytest.mark.parametrize("mutant", MUTANTS)
def test_mutants_fail_the_reference(mutant: Simulate) -> None:
    # Each on the four-kind case with phi_x > 0 alone, so this case is the one that fires it.
    with pytest.raises(AssertionError, match="outside the bound"):
        assert_matches_reference(mutant, [MUTANT_CASE])


def test_the_engine_passes_the_mutant_case() -> None:
    assert_matches_reference(engine, [MUTANT_CASE])


def test_grid_covers_the_required_corners() -> None:
    p_mut, s_mut, _ = MUTANT_CASE
    assert p_mut[3] > 0
    assert {k for k, _, _, _ in s_mut} == set(KINDS)
    assert len({s for _, _, s, _ in s_mut}) == 4  # distinct periods
    radii = {p: max(abs(v) for v in decimal_eigenvalues(p)) for p in PARAMS}
    assert radii[NEAR_ONE] > Decimal("0.999998")  # spectral radius near 1
    b, sm = decimal_eigenvalues(NEAR_MINUS_ONE)
    assert min(b, sm) < Decimal("-0.999998")  # an eigenvalue near -1
    b, sm = decimal_eigenvalues(NEAR_MINUS_ONE_X)
    assert min(b, sm) < Decimal("-0.999998")
    assert exact_coefficients(ZERO_TD)[:2] == (0, 0)
    for p in (T_ZERO_A, T_ZERO_B):
        t_, d_, _ = exact_coefficients(p)
        assert t_ == 0
        assert d_ != 0
    t_c, _, q_c = exact_coefficients(CANCEL_Q)
    assert t_c == q_c != 0
    assert abs(q_c) < Fraction(1, 10**15)  # non-dyadic cancellation
    rhos = {r for _, s, _ in CASES for _, _, _, r in s}
    assert {0.0, 0.5, 0.5000001, 0.999999, 1.0} <= rhos
    assert {k for _, s, _ in CASES for k, _, _, _ in s} == set(KINDS)
    for p, shocks, h in CASES:  # every case is a legal request (D3)
        assert sim.is_stable_exact(economy(p)), p
        assert all(1 <= s < h and abs(a) <= 100 for _, a, s, _ in shocks)
        assert all(r <= 0.9 for k, _, _, r in shocks if k == C)
        a, kappa, phi_pi, phi_x = p
        assert 0.01 <= a <= 5
        assert 0.01 <= kappa <= 5
        assert 0.01 <= phi_pi <= 5
        assert 0 <= phi_x <= 5


# --- Starting values, baseline, coefficients, components ----------------------------------


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_start_is_exact_zero_and_identical_before_first_effect(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    e = economy(p)
    x_hat, pi_hat = engine(e, engine_shocks(shocks), horizon)
    s_min = earliest_start(shocks)
    assert x_hat[0] == 0.0
    assert pi_hat[0] == 0.0
    assert not np.any(x_hat[:s_min])
    assert not np.any(pi_hat[:s_min])
    bx, bp = engine(e, [], horizon)  # the baseline: identically 0
    assert bx.shape == bp.shape == (horizon + 1,)
    assert not np.any(bx)
    assert not np.any(bp)


@pytest.mark.parametrize("p", PARAMS)
def test_coefficients_within_their_absolute_bounds(p: Params) -> None:
    # Twice the plan's delta_T, delta_D, delta_q (absolute: T and q can cancel to ~0).
    t_hat, d_hat, q_hat = sim.coefficients(economy(p))
    t_, d_, q = exact_coefficients(p)
    d_t, d_d, d_q = coefficient_bounds(p)
    assert err(t_hat, t_) <= 2 * d_t
    assert err(d_hat, d_) <= 2 * d_d
    assert err(q_hat, q) <= 2 * d_q


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_components_match_exact_within_their_bounds(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # Per shock (plan, "Tolerances", Components): each entry within gamma_{n+2} of its exact
    # magnitude (n periods from s_min, 2 for De or the coefficient and its product), plus the
    # absolute underflow term v (n + 3) mu; tested at twice.
    e, es = economy(p), engine_shocks(shocks)
    s_min, vm = earliest_start(shocks), v_max(p)
    for got, want in (
        (sim.gap_components(e, es, horizon), exact_gap_components(p, shocks, horizon)),
        (sim.inflation_components(e, es, horizon), exact_inflation_components(p, shocks, horizon)),
    ):
        got = np.asarray(got)
        assert got.shape == (len(shocks), horizon + 1)
        for i, row in enumerate(want):
            for t in range(horizon + 1):
                n = max(t - s_min, 0)
                tol = 2 * (gamma(n + 2) * float(abs(row[t])) + vm * (n + 3) * MU)
                assert err(got[i, t], row[t]) <= tol, (p, shocks, i, t)
                if t < s_min:
                    assert got[i, t] == 0.0


# --- R1 reduction, R2 stability and eigenvalues -------------------------------------------


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES[: len(PARAMS) * len(SHOCK_SETS)])
def test_r1_reduced_recurrences_equal_structural_iteration(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    x_ref, pi_ref, _, _ = exact_solution(p, shocks, horizon)
    x_red, pi_red = exact_reduced(p, shocks, horizon)
    assert list(x_ref) == x_red
    assert list(pi_ref) == pi_red


def test_r1_on_the_plans_worked_case() -> None:
    # Before deciding 4: a = 1, kappa = phi_pi = phi_x = 1/2, a permanent demand shift, a
    # temporary monetary shock and a cost-push shock, 60 periods: the two are equal.
    shocks: Shocks = ((D, 1.0, 3, 1.0), (M, 2.0, 5, 0.5), (C, 1.0, 7, 0.5))
    x_ref, pi_ref, _, _ = exact_solution(DEFAULT, shocks, 60)
    assert (list(x_ref), list(pi_ref)) == exact_reduced(DEFAULT, shocks, 60)


def eigen_tol(p: Params) -> float:
    """Plan, "Tolerances", Eigenvalues: 2 gamma_10 (|T| + sqrt(T^2 + 4 a phi_x)) + 2 delta_T,
    absolute (the factor 2 is already the "twice"; delta_T absolute, so it holds when T
    cancels). The float evaluation of the bound itself is off by ~u, negligible."""
    t_, _, _ = exact_coefficients(p)
    a, _, _, phi_x = p
    root = (float(t_) ** 2 + 4 * float(Q(a) * Q(phi_x))) ** 0.5
    return 2 * gamma(10) * (abs(float(t_)) + root) + 2 * coefficient_bounds(p)[0]


@pytest.mark.parametrize("p", PARAMS)
def test_eigenvalues_match_decimal_within_tolerance(p: Params) -> None:
    # Within eigen_tol; both values must be real floats (R2: no complex pair is possible).
    lam = sim.eigenvalues(economy(p))
    assert len(lam) == 2
    assert all(isinstance(v, float) for v in lam)
    tol = eigen_tol(p)
    for got, ref in zip(lam, decimal_eigenvalues(p), strict=True):
        assert float(abs(Decimal(got) - ref)) <= tol, (p, got, ref)


@pytest.mark.parametrize("p", [T_ZERO_A, T_ZERO_B])
def test_t_zero_gives_plus_and_minus_root(p: Params) -> None:
    # sgn(0) := +1 (D7): lambda_big = +sqrt(a phi_x), lambda_small = -sqrt(a phi_x).
    big, small = sim.eigenvalues(economy(p))
    a, _, _, phi_x = p
    r = float(Decimal(float(Q(a) * Q(phi_x))).sqrt())  # a phi_x is 1/4 or 1/2, exact
    tol = eigen_tol(p)  # with T = 0: 2 gamma_10 2 r + 2 delta_T
    assert big > 0 > small
    assert abs(big - r) <= tol
    assert abs(small + r) <= tol


def test_t_and_d_zero_give_two_zero_eigenvalues() -> None:
    assert sim.eigenvalues(economy(ZERO_TD)) == (0.0, 0.0)


@pytest.mark.parametrize("p", PARAMS)
def test_grid_points_are_stable_by_decimal_and_jury(p: Params) -> None:
    # R2: det A = D <= 0, so T^2 - 4D >= 0 (real eigenvalues); Jury's conditions hold, and the
    # 50-digit eigenvalues are inside the unit circle (margins >= ~1e-6, far above 1e-40).
    t_, d_, _ = exact_coefficients(p)
    assert d_ <= 0
    assert t_ * t_ - 4 * d_ >= 0
    assert abs(d_) < 1
    assert 1 - t_ + d_ > 0
    assert 1 + t_ + d_ > 0
    assert max(abs(v) for v in decimal_eigenvalues(p)) < 1
    assert sim.is_stable_exact(economy(p)) is True


BOUNDARY = [
    (1.0, 0.5, 2.0, 0.5),  # kappa a phi_pi = 1 = 2 (1 - 1/2)
    (1.0, 1.0, 2.0, 0.0),  # kappa a phi_pi = 2 = 2 (1 - 0)
    (1.0, 1.0, 1.5, 0.25),  # 1.5 = 2 (1 - 1/4)
]


@pytest.mark.parametrize("p", BOUNDARY)
def test_stability_is_false_exactly_at_the_boundary_and_true_one_ulp_below(p: Params) -> None:
    a, kappa, phi_pi, phi_x = exact_params(p)
    assert kappa * a * phi_pi == 2 * (1 - a * phi_x)  # precondition: on the boundary
    t_, d_, _ = exact_coefficients(p)
    assert 1 + t_ + d_ == 0  # R2: an eigenvalue is exactly -1 there
    assert sim.is_stable_exact(economy(p)) is False
    inside = (p[0], p[1], float(np.nextafter(p[2], 0.0)), p[3])
    a2, k2, f2, x2 = exact_params(inside)
    assert 0 < k2 * a2 * f2 < 2 * (1 - a2 * x2)  # precondition: one ulp inside
    assert sim.is_stable_exact(economy(inside)) is True


@pytest.mark.parametrize(
    "p",
    [
        (1.0, 0.5, 2.5, 0.5),  # above the boundary
        (1.0, 0.5, 0.01, 1.0),  # a phi_x = 1: the right side is 0
        (1.0, 0.5, 0.5, 2.0),  # a phi_x > 1: the right side is negative
    ],
)
def test_stability_is_false_above_the_boundary(p: Params) -> None:
    assert sim.is_stable_exact(economy(p)) is False


def test_phi_x_zero_eigenvalues_are_zero_and_q() -> None:
    # R2: phi_x = 0 gives eigenvalues 0 and q = 1 - kappa a phi_pi (here 3/4; and -1/2).
    for p, q in (((1.0, 0.5, 0.5, 0.0), 0.75), ((2.0, 0.75, 1.0, 0.0), -0.5)):
        big, small = sim.eigenvalues(economy(p))
        tol = eigen_tol(p)
        assert abs(big - q) <= tol
        assert small == 0.0


# --- R3 closed forms (phi_x = 0), R4 steady state, R5 Cayley-Hamilton --------------------

R3_PARAMS: list[Params] = [(1.0, 0.5, 0.5, 0.0), (2.0, 0.75, 1.0, 0.0)]  # q = 3/4, -1/2


def geo(q: Fraction, rho: Fraction, n: int) -> Fraction:
    """G(n) = sum_{k=0}^{n} q^(n-k) rho^k in closed form (0^0 = 1)."""
    if n < 0:
        return Fraction(0)
    if rho == q:
        return (n + 1) * q**n
    return (q ** (n + 1) - rho ** (n + 1)) / (q - rho)


@pytest.mark.parametrize("p", R3_PARAMS)
@pytest.mark.parametrize("rho_name", ["0", "1/2", "q", "1"])
@pytest.mark.parametrize("kind", KINDS)
def test_r3_closed_forms_equal_structural_iteration(p: Params, rho_name: str, kind: str) -> None:
    # With phi_x = 0, pi is AR(1) in q driven by kappa d_t - kappa a m_{t-1} + s_t, so a
    # geometric shock A rho^n from s0 (s, or s + 1 for monetary) gives pi_{s0+n} = c A G(n),
    # and IS gives x_t = d_t - a m_{t-1} - a phi_pi pi_{t-1}. Equality, tolerance 0.
    q = exact_coefficients(p)[2]
    rho = {"0": Q(0), "1/2": Q(1, 2), "q": q, "1": Q(1)}[rho_name]
    if rho < 0 or (kind == C and rho == 1):
        pytest.skip("persistence must lie in [0, 1]; cost-push rho = 1 is refused (D3)")
    a, kappa, phi_pi, _ = exact_params(p)
    s, size, horizon = 3, 4.0, 30
    shocks: Shocks = ((kind, size, s, float(rho)),)
    assert Q(float(rho)) == rho  # precondition: rho is a float
    x_ref, pi_ref, _, _ = exact_solution(p, shocks, horizon)
    big_a = Q(size)
    s0, c = {D: (s, kappa), F: (s, kappa), M: (s + 1, -kappa * a), C: (s, Q(1))}[kind]
    e = exact_path(exact_shocks(shocks)[0], horizon)
    for t in range(horizon + 1):
        assert pi_ref[t] == c * big_a * geo(q, rho, t - s0), (t, pi_ref[t])
    for t in range(1, horizon + 1):
        drive = {D: e[t], F: e[t], M: -a * e[t - 1], C: Q(0)}[kind]
        assert x_ref[t] == drive - a * phi_pi * pi_ref[t - 1], t


@pytest.mark.parametrize("p", R3_PARAMS)
def test_r3_the_plans_stated_forms(p: Params) -> None:
    a, kappa, phi_pi, _ = exact_params(p)
    q = exact_coefficients(p)[2]
    s, big_a, h = 3, Q(4), 25
    x, pi, _, _ = exact_solution(p, ((D, 4.0, s, 1.0),), h)  # permanent demand
    for n in range(h - s + 1):
        assert x[s + n] == big_a * q**n
        assert pi[s + n] == big_a * (1 - q ** (n + 1)) / (a * phi_pi)
    x, pi, _, _ = exact_solution(p, ((D, 4.0, s, 0.0),), h)  # one-off demand
    assert x[s] == big_a
    for n in range(1, h - s + 1):
        assert x[s + n] == -a * phi_pi * kappa * big_a * q ** (n - 1)
    for n in range(h - s + 1):
        assert pi[s + n] == kappa * big_a * q**n
    x, _, _, _ = exact_solution(p, ((M, 4.0, s, 0.5),), h)  # monetary at s
    assert (x[s], x[s + 1]) == (0, -a * big_a)
    x, pi, _, _ = exact_solution(p, ((C, 4.0, s, 0.0),), h)  # cost-push one-off
    assert (pi[s], x[s + 1]) == (big_a, -a * phi_pi * big_a)


@pytest.mark.parametrize("p", PARAMS)
def test_r4_steady_state_is_a_fixed_point_and_deviations_are_homogeneous(p: Params) -> None:
    # R4: with constant drive d = D_p, m = M_p, s = 0, (x, pi, r) = (0, pi*, r*) satisfies
    # the structural equations exactly, and the deviations obey z_t = A z_{t-1} exactly,
    # A = [[-a phi_x, -a phi_pi], [-kappa a phi_x, q]] (R2), once the drive is constant.
    a, kappa, phi_pi, phi_x = exact_params(p)
    pi_s, r_s = exact_steady_state(p, S_PERM)
    dp, mp = Q(3), Q(-1)
    assert -a * r_s + dp == 0  # IS with x = 0 (the PC then holds with pi constant)
    assert r_s == phi_pi * pi_s + mp  # the rule with x = 0
    q = exact_coefficients(p)[2]
    h = 40
    x, pi, r, _ = exact_solution(p, S_PERM, h)
    for t in range(5, h + 1):  # d_t = D_p from 2, m_{t-1} = M_p from t = 4
        assert x[t] == -a * phi_x * x[t - 1] - a * phi_pi * (pi[t - 1] - pi_s)
        assert pi[t] - pi_s == -kappa * a * phi_x * x[t - 1] + q * (pi[t - 1] - pi_s)
        assert r[t] - r_s == phi_pi * (pi[t] - pi_s) + phi_x * x[t]


def test_r4_long_run_reaches_the_steady_state() -> None:
    # DEFAULT, spectral radius ~0.843: after ~395 periods the deviations are ~0.843^395 ~ 1e-29
    # times a constant of order 10 (R6 with j + 1 <= 401), so below 1e-20.
    pi_s, r_s = exact_steady_state(DEFAULT, S_PERM)
    x, pi, r, u = exact_solution(DEFAULT, S_PERM, 400)
    assert abs(x[400]) < Q(1, 10**20)
    assert abs(u[400]) < Q(1, 10**20)
    assert abs(pi[400] - pi_s) < Q(1, 10**20)
    assert abs(r[400] - r_s) < Q(1, 10**20)
    # Temporary shocks: all return to 0, at the slower of the radius and the slowest rho
    # (0.9 here): 0.9^394 ~ 1e-18 times a constant of order 10, so below 1e-15.
    x, pi, r, u = exact_solution(DEFAULT, S_MIX4, 400)
    assert all(abs(v[400]) < Q(1, 10**15) for v in (x, pi, r, u))


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("shocks", [S_PERM, S_MIX4, S_CANCEL, ((M, 5.0, 2, 1.0),)])
def test_steady_state_matches_r4(p: Params, shocks: Shocks) -> None:
    # pi* = (D_p / a - M_p) / phi_pi: <= 3 sums of the D_p terms, a division, a subtraction
    # (with the M_p sum), a division: within gamma_6 of the term magnitudes; r* = D_p / a within
    # gamma_4. Tested at twice; exactly 0.0 when no shock is permanent.
    pi_hat, r_hat = sim.steady_state(economy(p), engine_shocks(shocks))
    pi_s, r_s = exact_steady_state(p, shocks)
    a, _, phi_pi, _ = exact_params(p)
    dabs = sum((abs(Q(z)) for k, z, _, r in shocks if r == 1.0 and k in (D, F)), Q(0))
    mabs = sum((abs(Q(z)) for k, z, _, r in shocks if r == 1.0 and k == M), Q(0))
    assert err(pi_hat, pi_s) <= 2 * gamma(6) * float((dabs / a + mabs) / phi_pi)
    assert err(r_hat, r_s) <= 2 * gamma(4) * float(dabs / a)
    if not any(r == 1.0 for _, _, _, r in shocks):
        assert (pi_hat, r_hat) == (0.0, 0.0)


R5_SHOCKS: Shocks = ((D, 3.0, 2, 1.0), (M, -1.0, 3, 0.0), (C, 0.5, 4, 0.0), (F, 2.0, 5, 0.0))


@pytest.mark.parametrize("p", PARAMS)
def test_r5_cayley_hamilton_on_the_reference(p: Params) -> None:
    # One-off or permanent shocks only; the drive of the gap recurrence ends at period 6 (the
    # one-off fiscal's -A at s + 1), the inflation drive's constant part from period 6. From
    # t = 8 both x_t and pi_t - pi* obey z_t = T z_{t-1} - D z_{t-2} exactly (a test of the
    # reference, plan R5).
    t_, d_, _ = exact_coefficients(p)
    pi_s, _ = exact_steady_state(p, R5_SHOCKS)
    x, pi, _, _ = exact_solution(p, R5_SHOCKS, 40)
    for t in range(8, 41):
        assert x[t] == t_ * x[t - 1] - d_ * x[t - 2], t
        assert pi[t] - pi_s == t_ * (pi[t - 1] - pi_s) - d_ * (pi[t - 2] - pi_s), t


# --- R6 boundedness, the kernel, rate and Okun -------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_r6_kernel_bounded_by_j_plus_one_radius_to_the_j(p: Params) -> None:
    # |h_j| <= (j + 1) rho(A)^j <= j + 1, compared at 50 digits (relative slack 1e-40 for the
    # decimal radius's own rounding).
    h = exact_kernel(p, 400)
    radius = max(abs(v) for v in decimal_eigenvalues(p))
    with localcontext() as ctx:
        ctx.prec = 50
        for j, hj in enumerate(h):
            power = radius**j if j > 0 else Decimal(1)  # 0^0 = 1 (T = D = 0)
            bound = (j + 1) * power * (1 + Decimal("1e-40"))
            assert abs(Decimal(hj.numerator) / Decimal(hj.denominator)) <= bound, j
            assert abs(hj) <= j + 1


@pytest.mark.parametrize("p", PARAMS)
def test_impulse_kernel_matches_exact_within_its_bound(p: Params) -> None:
    # h_hat_j = fl(fl(T h_{j-1}) - fl(D h_{j-2})): local error l_k = gamma_2 (|T h_{k-1}| +
    # |D h_{k-2}|) + delta_T |h_{k-1}| + delta_D |h_{k-2}| + 2 mu, propagated by h_{j-k}
    # (first order, as E^x). Tested at twice.
    horizon = 400
    got = np.asarray(sim.impulse_kernel(economy(p), horizon))
    assert got.shape == (horizon + 1,)
    assert got[0] == 1.0
    h = exact_kernel(p, horizon)
    ha = np.array([abs(float(v)) for v in h])
    t_, d_, _ = (abs(float(c)) for c in exact_coefficients(p))
    d_t, d_d, _ = coefficient_bounds(p)
    loc = np.zeros(horizon + 1)
    for k in range(1, horizon + 1):
        h2 = ha[k - 2] if k >= 2 else 0.0
        loc[k] = gamma(2) * (t_ * ha[k - 1] + d_ * h2) + d_t * ha[k - 1] + d_d * h2 + 2 * MU
    bound = np.convolve(ha, loc)[: horizon + 1]
    for j in range(horizon + 1):
        assert err(got[j], h[j]) <= 2 * bound[j], (p, j)


def rate_bound(p: Params, shocks: Shocks, horizon: int) -> FloatArr:
    """E^r_t = phi_pi E^pi_t + phi_x E^x_t + gamma_{n+3} (phi_pi |pi_t| + phi_x |x_t| + K^m_t)
    + 4 v mu: the plan's E^r with the monetary path's own gamma_n (n path roundings, then 3 for
    the two products and two sums) folded into gamma_{n+3}, plus k - 1 for k monetary shocks;
    0 before s_min."""
    _, _, phi_pi, phi_x = p
    e_x, e_pi = path_bounds(p, shocks, horizon)
    x, pi, _, _ = exact_solution(p, shocks, horizon)
    rows = [exact_path(s, horizon) for s in exact_shocks(shocks) if s[0] == M]
    s_min, vm = earliest_start(shocks), v_max(p)
    out = np.zeros(horizon + 1)
    # Summing k monetary paths adds k - 1 roundings beyond the one-shock count n + 3.
    extra = max(len(rows) - 1, 0)
    for t in range(s_min, horizon + 1):
        k_m = float(sum((abs(r[t]) for r in rows), Fraction()))
        mag = phi_pi * abs(float(pi[t])) + phi_x * abs(float(x[t])) + k_m
        out[t] = (
            phi_pi * e_pi[t] + phi_x * e_x[t] + gamma(t - s_min + 3 + extra) * mag + 4 * vm * MU
        )
    return out


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_rate_and_unemployment_match_the_exact_rule_and_okun(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # r_t by the rule from the float paths: within twice E^r_t. u_t = -x_t / beta: one
    # division, |u_hat - u| <= E^x / beta + u |x| / beta + mu, at twice; beta at 0.5, 2, 10.
    e_x, _ = path_bounds(p, shocks, horizon)
    e_r = rate_bound(p, shocks, horizon)
    x_ref, _, r_ref, _ = exact_solution(p, shocks, horizon)
    for beta in (0.5, BETA, 10.0):
        e, es = economy(p, beta), engine_shocks(shocks)
        x_hat, pi_hat = engine(e, es, horizon)
        r_hat = np.asarray(sim.rate(e, es, x_hat, pi_hat))
        u_hat = np.asarray(sim.unemployment(e, x_hat))
        assert r_hat.shape == u_hat.shape == (horizon + 1,)
        _, _, _, u_ref = exact_solution(p, shocks, horizon, beta)
        for t in range(horizon + 1):
            assert err(r_hat[t], r_ref[t]) <= 2 * e_r[t], (p, shocks, t)
            tol_u = 2 * (e_x[t] / beta + U * abs(float(x_ref[t])) / beta + MU)
            assert err(u_hat[t], u_ref[t]) <= tol_u, (p, shocks, beta, t)


def test_outputs_stay_finite_at_the_extremes() -> None:
    # R6: |h_j| <= j + 1, so with |size| <= 100, 4 shocks and H = 400 every output is finite.
    shocks: Shocks = (
        (D, 100.0, 1, 1.0),
        (F, 100.0, 2, 1.0),
        (M, -100.0, 3, 1.0),
        (C, 100.0, 4, 0.9),
    )
    for p in (NEAR_MINUS_ONE, NEAR_MINUS_ONE_X, NEAR_ONE, SMALL_A):
        e, es = economy(p, 0.5), engine_shocks(shocks)
        x, pi = engine(e, es, 400)
        series = (x, pi, sim.rate(e, es, x, pi), sim.unemployment(e, x))
        assert all(np.all(np.isfinite(np.asarray(v))) for v in series), p


# --- R7 signs, R8 superposition ------------------------------------------------------------


def test_r7_demand_up_raises_x_pi_r_and_lowers_u_on_impact() -> None:
    e, es = economy(DEFAULT), engine_shocks(((D, 1.0, 5, 0.8),))
    x, pi = engine(e, es, 40)
    r, u = np.asarray(sim.rate(e, es, x, pi)), np.asarray(sim.unemployment(e, x))
    assert x[5] > 0
    assert pi[5] > 0
    assert r[5] > 0
    assert u[5] < 0


def test_r7_monetary_tightening_lowers_x_next_period_and_pi_after() -> None:
    e, es = economy(DEFAULT), engine_shocks(((M, 1.0, 5, 0.5),))
    x, pi = engine(e, es, 40)
    assert x[5] == 0.0
    assert pi[5] == 0.0  # policy acts with a one-period lag (D1)
    assert x[6] < 0
    assert pi[6] < 0


def test_r7_cost_push_raises_pi_then_lowers_x() -> None:
    e, es = economy(DEFAULT), engine_shocks(((C, 1.0, 5, 0.5),))
    x, pi = engine(e, es, 40)
    assert pi[5] > 0
    assert x[5] == 0.0
    assert x[6] < 0
    assert pi[6] > 0  # stagflation


SUPERPOSITION = [S_MIX4, S_CANCEL, S_PERM + S_COST]


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("shocks", SUPERPOSITION)
def test_r8_superposition(p: Params, shocks: Shocks) -> None:
    # Exact: the joint reference is the sum of the single-shock references (linearity).
    # Float: |joint - sum of singles| <= 2 E(joint) + sum 2 E(single) + gamma_4 sum |single|
    # (the test's own summation of at most 5 arrays).
    h = 40
    singles = [((s,), exact_solution(p, (s,), h)) for s in shocks]
    x_all, pi_all, _, _ = exact_solution(p, shocks, h)
    for t in range(h + 1):
        assert x_all[t] == sum((ref[0][t] for _, ref in singles), Q(0))
        assert pi_all[t] == sum((ref[1][t] for _, ref in singles), Q(0))
    e = economy(p)
    xj, pj = engine(e, engine_shocks(shocks), h)
    runs = [engine(e, engine_shocks(s), h) for s, _ in singles]
    ex_j, ep_j = path_bounds(p, shocks, h)
    sx, sp = sum(r[0] for r in runs), sum(r[1] for r in runs)
    tol_x = 2 * ex_j + sum(2 * path_bounds(p, s, h)[0] for s, _ in singles)
    tol_p = 2 * ep_j + sum(2 * path_bounds(p, s, h)[1] for s, _ in singles)
    tol_x = tol_x + gamma(4) * sum(np.abs(r[0]) for r in runs)
    tol_p = tol_p + gamma(4) * sum(np.abs(r[1]) for r in runs)
    assert np.all(np.abs(xj - sx) <= tol_x)
    assert np.all(np.abs(pj - sp) <= tol_p)
