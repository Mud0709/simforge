"""AD-AS, short and long run: reference tests for the pure engine (roadmap 3.2, slice 1).

Model (plan D1, D5; gap form, log points from the baseline steady state x = p = 0):
AD x_t = d_t + eta (m_t - p_t), SRAS p_t = p^e_t + kappa x_t + s_t, expectations
p^e_t = p_{t-1} (an assumption), LRAS x = 0. Both equations hold within period t. Demand and
fiscal shocks add to d_t, monetary to m_t, cost-push to s_t, all in their start period (D4).
The engine computes two contracting recurrences with phi = 1/(1 + eta kappa):
p_t = phi (p_{t-1} + kappa d_t + kappa eta m_t + s_t),
x_t = phi (x_{t-1} + Dd_t + eta Dm_t - eta s_t), from x_0 = p_0 = 0.

Evidence kinds, kept separate:

* **Exact references** - every reference is computed in exact rational arithmetic
  (``fractions.Fraction`` of the float inputs, so only the code's rounding is measured) by a
  **per-period solve of the two structural equations together** (Cramer's rule on the 2x2
  system, never the reduced recurrences), and independently from the closed forms R1-R8 of
  the plan. Closed forms are checked to *equal* the exact solve (tolerance 0).
* **Theorems checked exactly** - neutrality (R5), the cumulative gap limits (R6), the limits
  of the impact split (R7), superposition (R8), monotone decay (R2).
* **Rounding bounds** - the float engine is compared with the exact reference within twice
  the first-order bounds of the plan's "Tolerances" section (gamma_k = k u / (1 - k u),
  Higham 2002, §3.1), each period against its own bound, with the absolute underflow term
  (mu = 2^-1074 per operation, Higham 2002, §2.1). Derived, not fitted: an excess is a finding.
* **Mutants** - four planted bugs (eta dropped from phi; expectations p^e_t = p*_t; the shock
  one period late; +eta s_t in the gap recurrence) that ``assert_matches_reference`` must
  reject, and a correct independent float implementation it must accept.

Interface the builder must implement (choices where the plan leaves a signature open):

* ``simforge.economy.ad_as.simulation`` (pure; reuses ``simforge.economy.shocks`` unchanged):
  - ``AdAsEconomy`` frozen dataclass with keyword fields ``eta`` (AD slope in real balances)
    and ``kappa`` (SRAS slope);
  - a shock is a pair ``(kind, ShockProfile)``, kind one of ``"demand"``, ``"fiscal"``,
    ``"monetary"``, ``"cost_push"``; engine functions take a sequence of pairs (slice 2's
    ``AdAsShock`` passes ``(s.kind, s.profile)``), as in 3.1's multiplier engine;
  - ``convergence_factor(e) -> float``: phi_hat = fl(1 / fl(1 + fl(eta kappa)));
  - ``half_life(e) -> float``: ln 2 / log1p(eta kappa) periods;
  - ``price_components(e, shocks, horizon) -> FloatArray`` of shape
    ``(len(shocks), horizon + 1)``: row i is shock i's term of the price recurrence,
    v_i e_i,t with v = kappa (demand, fiscal), fl(kappa eta) (monetary), 1 (cost-push);
  - ``gap_components(e, shocks, horizon) -> FloatArray`` of the same shape: row i is
    u_i,t = De_t (demand, fiscal), eta De_t (monetary), -eta e_t (cost-push), where
    De_t = e_s at the start and fl(fl(rho - 1) e_{t-1}) after it, 0 before;
  - ``simulate_price(e, shocks, horizon) -> FloatArray`` p_0..p_H and
    ``simulate_gap(e, shocks, horizon) -> FloatArray`` x_0..x_H (length horizon + 1, index 0
    exactly 0.0; ``shocks = []`` is the baseline, all zeros);
  - ``long_run_price_change(e, shocks) -> float``: the sum over permanent shocks
    (persistence 1) of Dd / eta (demand, fiscal) or Dm (monetary); exactly 0.0 when every
    shock is temporary (a permanent cost-push shock is refused by slice 2's schema, D4, and
    is not tested here);
  - ``impact(e, shock) -> tuple[float, float]``: (output gap, price change) in the shock's
    start period for that shock alone, closed form R4, the monetary price impact computed as
    fl(kappa eta) phi_hat a.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from decimal import Decimal, localcontext
from fractions import Fraction
from functools import cache

import numpy as np
import pytest
from numpy.typing import NDArray

from simforge.economy.ad_as import simulation as sim
from simforge.economy.shocks import ShockProfile

U = 2.0**-53  # unit roundoff of float64
MU = 2.0**-1074  # smallest subnormal: absolute error of one operation under gradual underflow
D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
KINDS = (D, F, M, C)

Params = tuple[float, float]  # (eta, kappa)
ShockSpec = tuple[str, float, int, float]  # (kind, size, start, rho)
Shocks = tuple[ShockSpec, ...]
ExactShock = tuple[str, Fraction, int, Fraction]
EngineShocks = Sequence[tuple[str, ShockProfile]]
FloatArr = NDArray[np.float64]
Simulate = Callable[[sim.AdAsEconomy, EngineShocks, int], tuple[FloatArr, FloatArr]]


def gamma(k: int) -> float:
    """gamma_k = k u / (1 - k u): bound on k accumulated relative roundings."""
    return k * U / (1 - k * U)


# --- The grid (plan, slice 1 check 2) -------------------------------------------------------

DEFAULT: Params = (1.0, 0.5)  # phi = 2/3, the page's default (D3)
SLOW: Params = (0.1, 0.01)  # eta kappa = 0.001: phi = 1/1.001 > 0.999, the slowest (D3)
FAST: Params = (5.0, 5.0)  # eta kappa = 25: phi = 1/26, the fastest (D3)
PARAMS: list[Params] = [
    DEFAULT,
    SLOW,
    FAST,
    (5.0, 0.01),  # R7: flat SRAS bound with the largest eta
    (0.1, 5.0),
    (2.5, 0.3),
]

S_PERM_M: Shocks = ((M, 5.0, 5, 1.0),)  # the default shock (D3)
S_PERM_D: Shocks = ((D, 3.0, 2, 1.0),)
S_FISCAL: Shocks = ((F, -4.0, 3, 0.5),)
S_COST: Shocks = ((C, 2.0, 4, 0.9),)  # the cost-push cap rho = 0.9 (D4)
S_COST_ONE: Shocks = ((C, 5.0, 1, 0.0),)
S_NEAR_PERM: Shocks = ((M, 5.0, 1, 0.999999),)
# Cancelling pair: the summed forcing is ~1e-7 of each component, so rounding must be bounded
# relative to the components, not to their sum (plan, "Tolerances", Components).
S_CANCEL: Shocks = ((D, 100.0, 2, 0.5), (D, -100.0, 2, 0.5000001))
S_MIX4: Shocks = ((M, 5.0, 1, 1.0), (C, 3.0, 4, 0.9), (D, -2.0, 2, 0.25), (F, 7.0, 6, 0.999))
S_LR: Shocks = ((D, 3.0, 2, 1.0), (F, -4.0, 3, 1.0), (M, 5.0, 5, 1.0), (C, 1.0, 2, 0.5))
SHOCK_SETS = [S_PERM_M, S_PERM_D, S_FISCAL, S_COST, S_COST_ONE, S_NEAR_PERM, S_CANCEL, S_MIX4]

# Underflow (plan, "Tolerances"): eta = kappa = 5, a one-off size-5 shock at period 1, H = 400;
# the paths go subnormal near t = 218 and reach 0, where only the absolute term bounds them.
UNDERFLOW: list[tuple[Params, Shocks, int]] = [(FAST, ((k, 5.0, 1, 0.0),), 400) for k in KINDS]
CASES: list[tuple[Params, Shocks, int]] = (
    [(p, s, 40) for p in PARAMS for s in SHOCK_SETS]
    + [(p, s, 400) for p in (DEFAULT, SLOW, FAST) for s in (S_NEAR_PERM, S_CANCEL, S_MIX4)]
    + UNDERFLOW
)


def economy(p: Params) -> sim.AdAsEconomy:
    return sim.AdAsEconomy(eta=p[0], kappa=p[1])


def engine_shocks(shocks: Shocks) -> list[tuple[str, ShockProfile]]:
    return [
        (kind, ShockProfile(size=size, start_period=s, persistence=rho))
        for kind, size, s, rho in shocks
    ]


def exact_shocks(shocks: Shocks) -> tuple[ExactShock, ...]:
    return tuple((k, Fraction(a), s, Fraction(r)) for k, a, s, r in shocks)


def earliest_start(shocks: Shocks) -> int:
    return min(s for _, _, s, _ in shocks)


def engine(e: sim.AdAsEconomy, s: EngineShocks, h: int) -> tuple[FloatArr, FloatArr]:
    return sim.simulate_gap(e, s, h), sim.simulate_price(e, s, h)


# --- Exact references (Fraction; independent of the code) ----------------------------------


def exact_phi(p: Params) -> Fraction:
    eta, kappa = (Fraction(v) for v in p)
    return 1 / (1 + eta * kappa)


def exact_path(shock: ExactShock, horizon: int) -> list[Fraction]:
    """e_t = a rho^(t - s) for t >= s, 0 before (0^0 = 1: a one-off shock is a at s)."""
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


def solve2(
    a11: Fraction, a12: Fraction, a21: Fraction, a22: Fraction, b1: Fraction, b2: Fraction
) -> tuple[Fraction, Fraction]:
    """Cramer's rule for [[a11, a12], [a21, a22]] (u, v) = (b1, b2)."""
    det = a11 * a22 - a12 * a21
    return (b1 * a22 - a12 * b2) / det, (a11 * b2 - a21 * b1) / det


def structural_solve(
    eta: Fraction,
    kappa: Fraction,
    shocks: Sequence[ExactShock],
    horizon: int,
    p0: Fraction = Fraction(0),
) -> tuple[list[Fraction], list[Fraction]]:
    """x_0..x_H, p_0..p_H: each period, AD and SRAS solved together with p^e_t = p_{t-1}.

    AD   x_t + eta p_t   = d_t + eta m_t
    SRAS -kappa x_t + p_t = p_{t-1} + s_t
    Period 0 is the start (x_0 = 0, p_0 = p0; p0 != 0 only for the R2 decay test).
    """
    d, m, s = exact_drivers(shocks, horizon)
    x, p = [Fraction(0)], [p0]
    for t in range(1, horizon + 1):
        xt, pt = solve2(Fraction(1), eta, -kappa, Fraction(1), d[t] + eta * m[t], p[-1] + s[t])
        assert xt + eta * pt == d[t] + eta * m[t]  # AD holds exactly
        assert pt == p[-1] + kappa * xt + s[t]  # SRAS holds exactly
        x.append(xt)
        p.append(pt)
    return x, p


@cache
def exact_solution(
    p: Params, shocks: Shocks, horizon: int
) -> tuple[tuple[Fraction, ...], tuple[Fraction, ...]]:
    eta, kappa = (Fraction(v) for v in p)
    x, pr = structural_solve(eta, kappa, exact_shocks(shocks), horizon)
    return tuple(x), tuple(pr)


def price_coef(kind: str, eta: Fraction, kappa: Fraction) -> Fraction:
    return {D: kappa, F: kappa, M: kappa * eta, C: Fraction(1)}[kind]


def exact_price_components(p: Params, shocks: Shocks, horizon: int) -> list[list[Fraction]]:
    """Row i: v_i e_i,t (plan, "Tolerances", Coefficients)."""
    eta, kappa = (Fraction(v) for v in p)
    return [
        [price_coef(sh[0], eta, kappa) * v for v in exact_path(sh, horizon)]
        for sh in exact_shocks(shocks)
    ]


def exact_gap_components(p: Params, shocks: Shocks, horizon: int) -> list[list[Fraction]]:
    """Row i: De_t (demand, fiscal), eta De_t (monetary), -eta e_t (cost-push), exact."""
    eta = Fraction(p[0])
    rows = []
    for sh in exact_shocks(shocks):
        e = exact_path(sh, horizon)
        de = [e[0]] + [e[t] - e[t - 1] for t in range(1, horizon + 1)]
        rows.append({D: de, F: de, M: [eta * v for v in de], C: [-eta * v for v in e]}[sh[0]])
    return rows


def v_max(p: Params) -> float:
    """Largest coefficient magnitude (1, eta, kappa, eta kappa): bounds the amplification of an
    absolute underflow error on its way into x or p (phi <= 1 and rho <= 1 never amplify)."""
    eta, kappa = p
    return max(1.0, eta, kappa, eta * kappa)


@cache
def path_bounds(p: Params, shocks: Shocks, horizon: int) -> tuple[tuple[float, ...], ...]:
    """First-order E^x_t and E^p_t of the plan's "Tolerances" (tests use twice these).

    E_t = phi^t E_0 + gamma_k sum_{j=0}^{n} phi^(j+1) K_{t-j}
          + delta_phi sum_{j=0}^{n} (j + 1) phi^j K_{t-j} + c(n) mu sum_{j=0}^{n} phi^j,
    n = t - s_min, E_0 = 0 (exact zero start, D5), delta_phi = gamma_3 phi.
    k = 3n + 7 (price: n path, 2 coefficient fl(kappa eta) and product, 3 summing 4
    components, 2 per step over n + 1 steps) and 3n + 8 (gap: n path, 2 for De, 1
    coefficient, 3 summing, 2 per step).
    Underflow: c(n) = v_max (13 + 4n) for p (per step at most 4 path products, 4 coefficient
    products, 3 sums, 1 add, 1 multiply by phi; plus each of 4 path values carrying at most
    n mu of accumulated underflow, rho <= 1) and v_max (21 + 4n) for x (adds 4 rho - 1 and
    4 eta products). Counted against the plan's D5 algorithm; generous, since an add never
    underflows with an error. sum_j phi^(j+1) K = phi S_t with S_t = K_t + phi S_{t-1};
    T_t = sum_j (j + 1) phi^j K_{t-j} = K_t + phi (T_{t-1} + S_{t-1}); Z_t = 1 + phi Z_{t-1}.
    Zero before s_min: there the engine must return exactly 0.
    """
    phi = float(exact_phi(p))
    d_phi = gamma(3) * phi
    rows_p = exact_price_components(p, shocks, horizon)
    rows_x = exact_gap_components(p, shocks, horizon)
    kp = [float(sum((abs(r[t]) for r in rows_p), Fraction())) for t in range(horizon + 1)]
    kx = [float(sum((abs(r[t]) for r in rows_x), Fraction())) for t in range(horizon + 1)]
    s_min, vm = earliest_start(shocks), v_max(p)
    out: list[tuple[float, ...]] = []
    for k, extra, c0 in ((kx, 8, 21), (kp, 7, 13)):
        e_t, s_sum, t_sum, z_sum = [], 0.0, 0.0, 0.0
        for t in range(horizon + 1):
            if t < s_min:
                e_t.append(0.0)
                continue
            n = t - s_min
            t_sum = k[t] + phi * (t_sum + s_sum)
            s_sum = k[t] + phi * s_sum
            z_sum = 1.0 + phi * z_sum
            e_t.append(
                gamma(3 * n + extra) * phi * s_sum + d_phi * t_sum + vm * (c0 + 4 * n) * MU * z_sum
            )
        out.append(tuple(e_t))
    return tuple(out)  # (E^x, E^p)


def err(got: float, ref: Fraction) -> float:
    return float(abs(Fraction(float(got)) - ref))


# --- The reference helper, the control and the mutants (plan, slice 1 check 4) ------------


def assert_matches_reference(simulate: Simulate) -> None:
    """Every case of the grid: |x_hat_t - x_t| <= 2 E^x_t and |p_hat_t - p_t| <= 2 E^p_t,
    t = 0..H, against the per-period exact structural solve."""
    failures = []
    for p, shocks, horizon in CASES:
        x_hat, p_hat = (np.asarray(a) for a in simulate(economy(p), engine_shocks(shocks), horizon))
        assert x_hat.shape == p_hat.shape == (horizon + 1,), (p, shocks, x_hat.shape)
        x_ref, p_ref = exact_solution(p, shocks, horizon)
        e_x, e_p = path_bounds(p, shocks, horizon)
        for t in range(horizon + 1):
            ex, ep = err(x_hat[t], x_ref[t]), err(p_hat[t], p_ref[t])
            if not (ex <= 2 * e_x[t] and ep <= 2 * e_p[t]):
                failures.append((p, shocks, horizon, t, ex, 2 * e_x[t], ep, 2 * e_p[t]))
                break
    assert not failures, f"{len(failures)} case(s) outside the bound; first: {failures[0]}"


def float_paths(
    e: sim.AdAsEconomy,
    shocks: EngineShocks,
    horizon: int,
    *,
    drop_eta: bool = False,
    anchored: bool = False,
    delay: int = 0,
    plus_eta_s: bool = False,
) -> tuple[FloatArr, FloatArr]:
    """An independent float implementation of plan D5, with switches for planted bugs."""
    eta, kappa = e.eta, e.kappa
    phi = 1.0 / (1.0 + (kappa if drop_eta else eta * kappa))
    k_eta = kappa * eta
    n1 = horizon + 1
    fp, fx, dl, ml, sl = ([0.0] * n1 for _ in range(5))
    for kind, prof in shocks:
        start, rho, path = prof.start_period + delay, prof.persistence, [0.0] * n1
        v = prof.size
        for t in range(start, n1):
            path[t] = v
            v *= rho
        for t in range(start, n1):
            de = path[t] if t == start else (rho - 1.0) * path[t - 1]
            if kind == C:
                fp[t] += path[t]
                fx[t] += (eta if plus_eta_s else -eta) * path[t]
                sl[t] += path[t]
            elif kind == M:
                fp[t] += k_eta * path[t]
                fx[t] += eta * de
                ml[t] += path[t]
            else:
                fp[t] += kappa * path[t]
                fx[t] += de
                dl[t] += path[t]
    x, p = [0.0], [0.0]
    for t in range(1, n1):
        if anchored:  # p^e_t = p*_t = m_t + d_t / eta: then p_t = p*_t + phi s_t
            p.append(ml[t] + dl[t] / eta + phi * sl[t])
            x.append(-eta * phi * sl[t])
        else:
            p.append(phi * (p[-1] + fp[t]))
            x.append(phi * (x[-1] + fx[t]))
    return np.array(x, dtype=np.float64), np.array(p, dtype=np.float64)


def mutant_phi_without_eta(e: sim.AdAsEconomy, s: EngineShocks, h: int) -> tuple[FloatArr, ...]:
    return float_paths(e, s, h, drop_eta=True)


def mutant_no_inertia(e: sim.AdAsEconomy, s: EngineShocks, h: int) -> tuple[FloatArr, ...]:
    return float_paths(e, s, h, anchored=True)


def mutant_shock_late(e: sim.AdAsEconomy, s: EngineShocks, h: int) -> tuple[FloatArr, ...]:
    return float_paths(e, s, h, delay=1)


def mutant_plus_eta_s(e: sim.AdAsEconomy, s: EngineShocks, h: int) -> tuple[FloatArr, ...]:
    return float_paths(e, s, h, plus_eta_s=True)


def test_engine_paths_match_reference() -> None:
    assert_matches_reference(engine)


def test_correct_float_implementation_passes_helper() -> None:
    """Control: the helper accepts a correct implementation, so mutant failures are real."""
    assert_matches_reference(float_paths)


@pytest.mark.parametrize(
    "mutant", [mutant_phi_without_eta, mutant_no_inertia, mutant_shock_late, mutant_plus_eta_s]
)
def test_mutants_fail_the_reference(mutant: Simulate) -> None:
    with pytest.raises(AssertionError, match="outside the bound"):
        assert_matches_reference(mutant)


def test_grid_covers_the_required_corners() -> None:
    phis = [exact_phi(p) for p in PARAMS]
    assert max(phis) > Fraction(999, 1000)  # phi = 0.999 (eta kappa = 0.001, D3)
    assert min(phis) == Fraction(1, 26)  # eta kappa = 25
    assert any(p[0] != 1.0 for p in PARAMS)  # the eta-dropping mutant can show
    rhos = {r for _, s, _ in CASES for _, _, _, r in s}
    assert {0.999999, 0.5, 0.5000001, 0.0, 1.0} <= rhos
    assert {k for _, s, _ in CASES for k, _, _, _ in s} == set(KINDS)
    assert all(s < h for _, shocks, h in CASES for _, _, s, _ in shocks)  # D3: start <= H - 1
    assert all(abs(a) <= 100 for _, shocks, _ in CASES for _, a, _, _ in shocks)  # D3
    assert all(r <= 0.9 for _, shocks, _ in CASES for k, _, _, r in shocks if k == C)  # D4


# --- Starting values, baseline, coefficients ----------------------------------------------


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_start_is_exact_zero_and_identical_before_first_effect(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    e = economy(p)
    x_hat, p_hat = engine(e, engine_shocks(shocks), horizon)
    s_min = earliest_start(shocks)
    assert x_hat[0] == 0.0
    assert p_hat[0] == 0.0
    assert not np.any(x_hat[:s_min])
    assert not np.any(p_hat[:s_min])
    bx, bp = engine(e, [], horizon)  # the baseline: identically 0
    assert bx.shape == bp.shape == (horizon + 1,)
    assert not np.any(bx)
    assert not np.any(bp)


@pytest.mark.parametrize("p", PARAMS)
def test_convergence_factor_within_its_rounding_bound(p: Params) -> None:
    # phi_hat = fl(1 / fl(1 + fl(eta kappa))): relative error <= gamma_3, tested at twice.
    phi = exact_phi(p)
    assert 0 < phi < 1
    assert abs(Fraction(sim.convergence_factor(economy(p))) / phi - 1) <= Fraction(2 * gamma(3))


@pytest.mark.parametrize("p", PARAMS)
def test_half_life_against_decimal_reference(p: Params) -> None:
    # Reference: ln 2 / ln(1 + eta kappa) at 50 digits (Decimal of a float is exact). The plan
    # fixes 1e-13 relative: gamma_3 for 1 + eta kappa's inputs, a few ulp of log1p, log and the
    # division, with a wide margin (R8).
    eta, kappa = p
    with localcontext() as ctx:
        ctx.prec = 50
        ref = Decimal(2).ln() / (1 + Decimal(eta) * Decimal(kappa)).ln()
        got = Decimal(sim.half_life(economy(p)))
        assert abs(got / ref - 1) <= Decimal("1e-13"), (got, ref)


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_components_match_exact_within_their_bounds(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    # Per element, n = t - s_i: price v e is gamma_{n+2} (path, fl(kappa eta), product), gap
    # u is gamma_{n+3} (path, rho - 1, product, eta); tested at twice gamma_{n+3}, plus an
    # absolute 2 (n + 4) v_max mu for underflow. Exactly 0 before the shock's start.
    e, es = economy(p), engine_shocks(shocks)
    vm = v_max(p)
    for got, ref in (
        (sim.price_components(e, es, horizon), exact_price_components(p, shocks, horizon)),
        (sim.gap_components(e, es, horizon), exact_gap_components(p, shocks, horizon)),
    ):
        got = np.asarray(got)
        assert got.shape == (len(shocks), horizon + 1)
        for i, (_, _, s, _) in enumerate(shocks):
            assert not np.any(got[i, :s]), (i, "nonzero before start")
            for t in range(s, horizon + 1):
                n = t - s
                tol = 2 * gamma(n + 3) * float(abs(ref[i][t])) + 2 * (n + 4) * vm * MU
                assert err(got[i, t], ref[i][t]) <= tol, (i, t)


# --- R1, R2: reduction and stability (exact) ----------------------------------------------


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES[: len(PARAMS) * len(SHOCK_SETS)])
def test_r1_reduced_recurrences_equal_structural_solve(
    p: Params, shocks: Shocks, horizon: int
) -> None:
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    d, m, s = exact_drivers(exact_shocks(shocks), horizon)
    x_ref, p_ref = exact_solution(p, shocks, horizon)
    x, pr = Fraction(0), Fraction(0)
    for t in range(1, horizon + 1):
        dd, dm = d[t] - d[t - 1], m[t] - m[t - 1]
        pr = phi * pr + (1 - phi) * (m[t] + d[t] / eta) + phi * s[t]  # R1, price
        x = phi * x + phi * (dd + eta * dm - eta * s[t])  # R1, gap
        assert (x, pr) == (x_ref[t], p_ref[t]), t
        # D5's form of the price recurrence, also exact: (1 - phi)/eta = kappa phi.
        assert pr == phi * (p_ref[t - 1] + kappa * d[t] + kappa * eta * m[t] + s[t])


@pytest.mark.parametrize("p", PARAMS)
def test_r2_homogeneous_part_decays_monotonically_by_phi(p: Params) -> None:
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    x, pr = structural_solve(eta, kappa, (), 60, p0=Fraction(1))
    for t in range(1, 61):
        assert pr[t] == phi**t
        assert x[t] == -eta * phi**t
        assert 0 < pr[t] < pr[t - 1]  # monotone, no oscillation (0 < phi < 1)


# --- R3, R4: closed forms equal the exact solve (pure rational arithmetic) ---------------


def geo(phi: Fraction, rho: Fraction, n: int) -> Fraction:
    """sum_{j=0}^{n} phi^j rho^(n-j)."""
    if rho == phi:
        return (n + 1) * phi**n
    return (phi ** (n + 1) - rho ** (n + 1)) / (phi - rho)


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("rho_name", ["0", "1/2", "phi", "1"])
@pytest.mark.parametrize("kind", KINDS)
def test_r3_r4_closed_forms_equal_structural_solve(p: Params, rho_name: str, kind: str) -> None:
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    rho = {"0": Fraction(0), "1/2": Fraction(1, 2), "phi": phi, "1": Fraction(1)}[rho_name]
    a, s, horizon = Fraction(7), 3, 30
    x, pr = structural_solve(eta, kappa, ((kind, a, s, rho),), horizon)
    big_d = eta * a if kind == M else a  # the horizontal AD shift (R3)
    for t in range(horizon + 1):
        n = t - s
        if n < 0:
            assert x[t] == pr[t] == 0
            continue
        if kind == C:  # cost-push: p = phi a sum phi^j rho^(n-j), x = -eta p
            p_ref = phi * a * geo(phi, rho, n)
            x_ref = -eta * p_ref
        else:
            p_ref = kappa * phi * big_d * geo(phi, rho, n)
            x_ref = a * rho**n - eta * p_ref if kind != M else eta * (a * rho**n - p_ref)
        assert (x[t], pr[t]) == (x_ref, p_ref), (t, rho_name)
        if rho == 1 and kind != C:  # permanent: p = (D / eta)(1 - phi^(n+1)), x = D phi^(n+1)
            assert pr[t] == big_d / eta * (1 - phi ** (n + 1))
            assert x[t] == big_d * phi ** (n + 1)
    # R4, the impact split (n = 0), and its signs.
    xs, ps = x[s], pr[s]
    if kind in (D, F):
        assert (xs, ps) == (phi * a, kappa * phi * a)
    elif kind == M:
        assert xs == eta * phi * a
        assert ps == (1 - phi) * a == kappa * eta * phi * a
    else:
        assert (xs, ps) == (-eta * phi * a, phi * a)  # stagflation: p up, x down
    assert ps > 0
    assert (xs > 0) == (kind != C)


def r4_exact(p: Params, kind: str, a: Fraction) -> tuple[Fraction, Fraction]:
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    if kind in (D, F):
        return phi * a, kappa * phi * a
    if kind == M:
        return eta * phi * a, kappa * eta * phi * a
    return -eta * phi * a, phi * a


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("size", [5.0, -100.0])
def test_impact_matches_r4(p: Params, kind: str, size: float) -> None:
    # D9: 2 gamma_6 relative (phi_hat's gamma_3, the coefficient's 1-2 roundings, one product).
    # At eta kappa = 0.001 the monetary price impact computed as fl(1 - phi_hat) a would be off
    # by ~u / (eta kappa) ~ 1e-13 relative and fail this bound (D6).
    shock = (kind, ShockProfile(size=size, start_period=3, persistence=0.5))
    gx, gp = sim.impact(economy(p), shock)
    rx, rp = r4_exact(p, kind, Fraction(size))
    assert abs(Fraction(gx) / rx - 1) <= Fraction(2 * gamma(6)), "gap"
    assert abs(Fraction(gp) / rp - 1) <= Fraction(2 * gamma(6)), "price"
    sign = 1 if size > 0 else -1
    assert np.sign(gp) == sign
    assert np.sign(gx) == (sign if kind != C else -sign)


# --- R5: long run and neutrality ----------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_r5_neutrality_fixed_point_exact(p: Params) -> None:
    eta, kappa = (Fraction(v) for v in p)
    dm, dd = Fraction(5), Fraction(-3)
    # A permanent Dm and Dd: p* = m + d / eta, x* = 0 satisfies AD and SRAS (p^e = p*, s = 0).
    p_star = dm + dd / eta
    assert dd + eta * (dm - p_star) == 0  # AD at x = 0
    assert p_star == p_star + kappa * 0  # SRAS at x = 0 with p_{t-1} = p*
    # Money alone: Dp* = Dm, Dx* = 0; and the exact path approaches it as phi^(n+1).
    x, pr = structural_solve(eta, kappa, ((M, dm, 1, Fraction(1)),), 40)
    phi = exact_phi(p)
    assert all(pr[t] - dm == -dm * phi**t and x[t] == eta * dm * phi**t for t in range(1, 41))


@pytest.mark.parametrize("p", PARAMS)
def test_r5_temporary_shocks_return_to_the_start(p: Params) -> None:
    # Exact: for rho < 1, |p_t| = |c| geo(phi, rho, n) <= |c| (n + 1) lambda^n, lambda the larger
    # of phi and rho, which -> 0; checked on the exact solve at H = 400.
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    for kind in KINDS:
        x, pr = structural_solve(eta, kappa, ((kind, Fraction(5), 1, Fraction(1, 2)),), 400)
        lam = max(phi, Fraction(1, 2))
        c = 5 * (phi if kind == C else kappa * phi * (eta if kind == M else 1))
        n = 399  # t = 400, s = 1
        bound_p = c * (n + 1) * lam**n
        assert abs(pr[400]) <= bound_p
        # x from AD: |x| <= eta |p| + max(1, eta) |a| rho^n (demand, fiscal, monetary, cost).
        assert abs(x[400]) <= eta * bound_p + max(1, eta) * 5 * Fraction(1, 2) ** n
        if phi <= Fraction(2, 3):  # fast enough to be back at the start within H
            assert bound_p < Fraction(1, 10**50)


def test_long_run_price_change_closed_form() -> None:
    # D9: absolute 2 gamma_4 sum |terms| (one division, up to 3 additions); 0 compared exactly.
    for p in PARAMS:
        e, eta = economy(p), Fraction(p[0])
        for temporary in (S_FISCAL, S_COST, S_COST_ONE, S_NEAR_PERM, S_CANCEL):
            assert sim.long_run_price_change(e, engine_shocks(temporary)) == 0.0
        for shocks, terms in (
            (S_PERM_M, [Fraction(5)]),
            (S_PERM_D, [Fraction(3) / eta]),
            (S_MIX4, [Fraction(5)]),
            (S_LR, [Fraction(3) / eta, Fraction(-4) / eta, Fraction(5)]),
        ):
            got = Fraction(sim.long_run_price_change(e, engine_shocks(shocks)))
            tol = 2 * gamma(4) * float(sum(abs(v) for v in terms))
            assert float(abs(got - sum(terms))) <= tol, (p, shocks)


# --- R6: cumulative output gap -------------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_r6_cumulative_gap_finite_forms_and_limits(p: Params) -> None:
    eta, kappa = (Fraction(v) for v in p)
    phi = exact_phi(p)
    a, s, big_n = Fraction(5), 1, 60
    horizon = s + big_n
    head = phi * (1 - phi ** (big_n + 1)) / (1 - phi)  # sum_{n=0}^{N} phi^(n+1)
    lim = phi / (1 - phi)
    cases = [  # (shock, finite form of sum_{n=0}^{N} x, its limit as N -> inf)
        ((M, a, s, Fraction(1)), eta * a * head, eta * a * lim, a / kappa),
        ((D, a, s, Fraction(1)), a * head, a * lim, a / (eta * kappa)),
        ((C, a, s, Fraction(0)), -eta * a * head, -eta * a * lim, -a / kappa),
    ]
    rho = Fraction(9, 10)
    tail = rho * (1 - rho ** (big_n + 1)) / (1 - rho)
    cases.append(
        (
            (C, a, s, rho),
            -eta * phi * a * (head - tail) / (phi - rho),
            -eta * phi * a * (lim - rho / (1 - rho)) / (phi - rho),
            -a / (kappa * (1 - rho)),
        )
    )
    for shock, finite, limit, closed in cases:
        x, _ = structural_solve(eta, kappa, (shock,), horizon)
        assert sum(x, Fraction(0)) == finite, shock[0]
        assert limit == closed, shock[0]  # the R6 limit, exactly
        # Float: the engine's cumulative gap within the per-period bounds plus summation
        # (gamma_H relative to sum |x| for a left-to-right float sum of H + 1 terms), at twice.
        spec: Shocks = ((shock[0], float(shock[1]), shock[2], float(shock[3])),)
        x_hat = sim.simulate_gap(economy(p), engine_shocks(spec), horizon)
        e_x = path_bounds(p, spec, horizon)[0]
        tol = sum(2 * b for b in e_x) + 2 * gamma(horizon) * float(sum(abs(v) for v in x))
        assert err(sum(float(v) for v in x_hat), finite) <= tol, shock[0]


# --- R7: the impact split at the input bounds ---------------------------------------------


def test_r7_impact_split_at_the_bounds() -> None:
    # Named "at the bounds": run at kappa = 0.01 and 5 with eta = 5, not in the limit.
    eta = 5.0
    for kappa, flat in ((0.01, True), (5.0, False)):
        p = (eta, kappa)
        for kind in (D, M):
            a = Fraction(5)
            big_d = Fraction(eta) * a if kind == M else a
            rx, rp = r4_exact(p, kind, a)
            gx, gp = sim.impact(
                economy(p), (kind, ShockProfile(size=5.0, start_period=2, persistence=1.0))
            )
            assert abs(Fraction(gx) / rx - 1) <= Fraction(2 * gamma(6))
            assert abs(Fraction(gp) / rp - 1) <= Fraction(2 * gamma(6))
            if flat:  # Keynesian: output takes almost all of the AD shift
                assert rp / big_d < Fraction(1, 100)
                assert rx / big_d > Fraction(95, 100)
            else:  # classical: prices take almost all (D / eta), output almost none
                assert rx / big_d < Fraction(4, 100)
                assert rp / (big_d / Fraction(eta)) > Fraction(96, 100)
            assert rx > 0
            assert rp > 0
    # The limits themselves, exactly, along kappa = 10^-k and 10^k (eta = 5): as kappa -> 0,
    # phi rises to 1 and p_s / D = kappa phi falls to 0; as kappa -> inf, phi falls to 0 and
    # eta kappa phi (= p_s / (D / eta)) rises to 1.
    eta_f = Fraction(5)
    lo = [Fraction(1, 10**k) for k in range(1, 8)]
    hi = [Fraction(10**k) for k in range(1, 8)]
    ph_lo = [1 / (1 + eta_f * k) for k in lo]
    ph_hi = [1 / (1 + eta_f * k) for k in hi]
    for a_, b_ in zip(range(6), range(1, 7), strict=True):
        assert ph_lo[b_] > ph_lo[a_]
        assert lo[b_] * ph_lo[b_] < lo[a_] * ph_lo[a_]
        assert ph_hi[b_] < ph_hi[a_]
        assert eta_f * hi[b_] * ph_hi[b_] > eta_f * hi[a_] * ph_hi[a_]
    assert 1 - ph_lo[-1] < Fraction(1, 10**6)
    assert lo[-1] * ph_lo[-1] < Fraction(1, 10**6)
    assert ph_hi[-1] < Fraction(1, 10**7)
    assert 1 - eta_f * hi[-1] * ph_hi[-1] < Fraction(1, 10**7)


# --- R8: superposition ---------------------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("shocks", [S_CANCEL, S_MIX4, S_LR])
def test_r8_superposition(p: Params, shocks: Shocks) -> None:
    horizon = 40
    singles = [exact_solution(p, (sh,), horizon) for sh in shocks]
    both = exact_solution(p, shocks, horizon)
    for k in (0, 1):  # x, then p: exact sums
        assert all(both[k][t] == sum(sg[k][t] for sg in singles) for t in range(horizon + 1))
    # Float: the combined run against the sum of single runs. Bound: the combined run's bound,
    # each single run's bound, and twice gamma_3 sum |single| for adding up to 4 floats.
    e = economy(p)
    got_both = engine(e, engine_shocks(shocks), horizon)
    got_singles = [engine(e, engine_shocks((sh,)), horizon) for sh in shocks]
    b_both = path_bounds(p, shocks, horizon)
    b_singles = [path_bounds(p, (sh,), horizon) for sh in shocks]
    for k in (0, 1):
        for t in range(horizon + 1):
            summed = sum(float(g[k][t]) for g in got_singles)
            tol = 2 * b_both[k][t] + sum(2 * bd[k][t] for bd in b_singles)
            tol += 2 * gamma(3) * float(sum(abs(sg[k][t]) for sg in singles))
            assert abs(float(got_both[k][t]) - summed) <= tol, (k, t)
