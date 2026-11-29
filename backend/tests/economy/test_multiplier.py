"""Keynesian dynamic multiplier: reference tests for the pure engine (roadmap 3.1, slice 1).

Model (plan D1): Y_t = A_t + b Y_{t-1}, b = c(1 - tau) - m, w = 1 - b computed as the direct
sum (1 - c)(1 - tau) + tau + m; A_t = C + I + G_t + X - c T_{t-1}. Period 0 is the baseline
steady state Y* = A / w (D5). A spending or private-demand shock enters A_t at t; a tax change
enters as -c dT_{t-1}, one period later (D4).

Evidence kinds, kept separate:

* **Exact references** - every reference is computed in exact rational arithmetic
  (``fractions.Fraction`` of the float inputs, so only the code's rounding is measured) by
  iterating the recurrence, and independently from the closed forms R1-R7 of the plan. The
  closed forms are checked to *equal* the exact iteration (tolerance 0).
* **Rounding bounds** - the float engine is compared with the exact reference within twice
  the first-order bounds of the plan's "Tolerances" section (gamma_k = k u / (1 - k u),
  Higham 2002, §3.1). They are derived, not fitted: a measured excess is a finding.
* **Mutants** - three planted bugs (b without -m, tax unlagged, shock one period late) that
  ``assert_matches_reference`` must reject, so the reference check has teeth.

Interface the builder must implement (choices where the plan leaves a signature open):

* ``simforge.economy.shocks``: ``ShockProfile(size, start_period, persistence)`` (strict
  schema) and ``shock_path(profile, horizon) -> FloatArray`` with periods 0..horizon
  (length horizon + 1).
* ``simforge.economy.multiplier.simulation``:
  - ``MultiplierEconomy`` frozen dataclass with keyword fields ``mpc`` (c), ``tax_rate``
    (tau), ``import_propensity`` (m), ``autonomous_consumption``, ``investment``,
    ``government_spending``, ``exports``, ``lump_sum_tax`` (model units per period);
  - a shock is a pair ``(kind, ShockProfile)`` with kind one of ``"government_spending"``,
    ``"lump_sum_tax"``, ``"private_demand"``; engine functions take a sequence of pairs
    (slice 2's ``MultiplierShock`` passes ``(s.kind, s.profile)``);
  - ``spending_propensity(e) -> float`` (b), ``withdrawal_rate(e) -> float`` (w),
    ``steady_state_output(e) -> float`` (baseline Y* = A / w);
  - ``autonomous_path(e, shocks, horizon) -> FloatArray``: scenario A_0..A_H;
  - ``simulate_levels(e, shocks, horizon) -> FloatArray``: Y_0..Y_H with
    Y_0 = ``steady_state_output(e)``; ``shocks = []`` is the baseline;
  - ``simulate_deviation(e, shocks, horizon) -> FloatArray``: dY_0..dY_H by its own
    recurrence dY_t = dA_t + b dY_{t-1} from dY = 0, with dA_t summed from the shocks'
    components (never as a difference of levels);
  - ``long_run_deviation(e, shocks) -> float | None``: the sum over the *permanent* shocks
    (persistence 1) of a / w (spending, demand) or -c dT / w (tax); ``None`` when no shock
    is permanent;
  - ``rounds(e, shock, horizon) -> FloatArray``: dA b^j for j = 0..min(horizon, 30), where
    dA is the shock's impact on A (size, or -c size for a tax change).
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from fractions import Fraction
from functools import cache

import numpy as np
import pytest
from numpy.typing import NDArray

from simforge.economy.multiplier import simulation as sim
from simforge.economy.shocks import ShockProfile

U = 2.0**-53  # unit roundoff of float64
G, T, P = "government_spending", "lump_sum_tax", "private_demand"

Params = tuple[float, float, float]  # (c, tau, m)
ShockSpec = tuple[str, float, int, float]  # (kind, size, start, rho)
Shocks = tuple[ShockSpec, ...]
EngineShocks = Sequence[tuple[str, ShockProfile]]
Simulate = Callable[[sim.MultiplierEconomy, EngineShocks, int], NDArray[np.float64]]


def gamma(k: int) -> float:
    """gamma_k = k u / (1 - k u): bound on k accumulated relative roundings."""
    return k * U / (1 - k * U)


# --- The grid (plan, slice 1 check 2) -------------------------------------------------------

DEFAULT: Params = (0.8, 0.2, 0.1)
PARAMS: list[Params] = [
    DEFAULT,  # b = 0.54, the page's default
    (0.0, 0.0, 0.0),  # b = 0, w = 1
    (0.0, 0.3, 0.0),  # b = 0 with a tax rate
    (0.5, 0.0, 0.5),  # b = 0 exactly with imports: m = c(1 - tau)
    (0.95, 0.0, 0.0),  # b = 0.95, the largest multiplier (k = 20)
    (0.95, 0.6, 0.1),  # tau = 0.6, the largest tax rate
    (0.5, 0.6, 0.6 * 0.5 * (1 - 0.6)),  # m = 0.6 c (1 - tau)
    (0.9, 0.25, 0.2),
]
# Autonomous spending (model units per period): C, I, G, X, T. X < 0 and T != 0 exercise the
# signs; A = 400 - 30 - 40 c > 0 on the whole grid.
AUTO = (50.0, 150.0, 200.0, -30.0, 40.0)

S_PERM_G: Shocks = ((G, 10.0, 5, 1.0),)
S_TAX: Shocks = ((T, 7.0, 3, 0.5),)
S_ONE_OFF: Shocks = ((P, -4.0, 1, 0.0),)
# Cancelling pair: the summed dA is ~1e-7 of each component, so rounding must be bounded
# relative to the components, not to their sum (plan, "Tolerances", Components).
S_CANCEL: Shocks = ((P, 1000.0, 2, 0.5), (P, -1000.0, 2, 0.5000001))
S_MIX4: Shocks = ((G, 25.0, 1, 0.9), (T, -12.0, 4, 1.0), (P, 3.0, 10, 0.25), (G, -6.0, 2, 0.999))
SHOCK_SETS = [S_PERM_G, S_TAX, S_ONE_OFF, S_CANCEL, S_MIX4]

CASES: list[tuple[Params, Shocks, int]] = [(p, s, 40) for p in PARAMS for s in SHOCK_SETS] + [
    (p, s, 400) for p in (DEFAULT, (0.95, 0.0, 0.0)) for s in (S_CANCEL, S_MIX4)
]


def economy(p: Params) -> sim.MultiplierEconomy:
    c, tau, m = p
    cbar, ibar, gbar, xbar, tbar = AUTO
    return sim.MultiplierEconomy(
        mpc=c,
        tax_rate=tau,
        import_propensity=m,
        autonomous_consumption=cbar,
        investment=ibar,
        government_spending=gbar,
        exports=xbar,
        lump_sum_tax=tbar,
    )


def engine_shocks(shocks: Shocks) -> list[tuple[str, ShockProfile]]:
    return [
        (kind, ShockProfile(size=size, start_period=s, persistence=rho))
        for kind, size, s, rho in shocks
    ]


# --- Exact references (Fraction; independent of the code) ----------------------------------


def exact_b(p: Params) -> Fraction:
    c, tau, m = (Fraction(x) for x in p)
    return c * (1 - tau) - m


def exact_w(p: Params) -> Fraction:
    c, tau, m = (Fraction(x) for x in p)
    return (1 - c) * (1 - tau) + tau + m


def exact_base_autonomous(p: Params) -> Fraction:
    cbar, ibar, gbar, xbar, tbar = (Fraction(x) for x in AUTO)
    return cbar + ibar + gbar + xbar - Fraction(p[0]) * tbar


def abs_base_autonomous(p: Params) -> Fraction:
    """|A|_abs = C + I + G + |X| + c|T| (plan, Level bound)."""
    cbar, ibar, gbar, xbar, tbar = (Fraction(x) for x in AUTO)
    return cbar + ibar + gbar + abs(xbar) + Fraction(p[0]) * abs(tbar)


@cache
def exact_components(p: Params, shocks: Shocks, horizon: int) -> tuple[list[Fraction], ...]:
    """Each shock's exact contribution to dA_t, t = 0..horizon (tax: -c e_{t-1})."""
    c = Fraction(p[0])
    out = []
    for kind, size, s, rho in shocks:
        a, r = Fraction(size), Fraction(rho)
        e = [a * r ** (t - s) if t >= s else Fraction(0) for t in range(horizon + 1)]
        if kind == T:
            out.append([Fraction(0)] + [-c * x for x in e[:-1]])
        else:
            out.append(e)
    return tuple(out)


@cache
def exact_delta_a(p: Params, shocks: Shocks, horizon: int) -> tuple[Fraction, ...]:
    comps = exact_components(p, shocks, horizon)
    return tuple(sum((col[t] for col in comps), Fraction(0)) for t in range(horizon + 1))


def iterate(b: Fraction, forcing: Sequence[Fraction], y0: Fraction) -> list[Fraction]:
    """y_0 = y0, y_t = forcing_t + b y_{t-1}: exact iteration of the reduced recurrence."""
    y = [y0]
    for t in range(1, len(forcing)):
        y.append(forcing[t] + b * y[-1])
    return y


@cache
def exact_deviation(p: Params, shocks: Shocks, horizon: int) -> tuple[Fraction, ...]:
    da = exact_delta_a(p, shocks, horizon)
    return tuple(iterate(exact_b(p), da, da[0]))  # dY_0 = dA_0 + b * 0


@cache
def exact_levels(p: Params, shocks: Shocks, horizon: int) -> tuple[Fraction, ...]:
    a0 = exact_base_autonomous(p)
    da = exact_delta_a(p, shocks, horizon)
    return tuple(iterate(exact_b(p), [a0 + x for x in da], a0 / exact_w(p)))


# --- Rounding bounds (plan, "Tolerances"; all used at twice the first-order value) ---------
# Bounds are evaluated in floats from exact values; their own rounding (a few ulps of a
# bound) is negligible against the factor-2 margin.


def delta_b(p: Params) -> float:
    """|b_hat - b| <= gamma_3 (c(1 - tau) + m): fl(1 - tau), the product, the subtraction."""
    c, tau, m = p
    return gamma(3) * float(Fraction(c) * (1 - Fraction(tau)) + Fraction(m))


def earliest_start(shocks: Shocks) -> int:
    return min(s for _, _, s, _ in shocks)


@cache
def component_abs(p: Params, shocks: Shocks, horizon: int) -> tuple[float, ...]:
    """K_t = sum_i |component_i,t|."""
    comps = exact_components(p, shocks, horizon)
    return tuple(
        float(sum((abs(col[t]) for col in comps), Fraction(0))) for t in range(horizon + 1)
    )


@cache
def deviation_bound(p: Params, shocks: Shocks, horizon: int) -> tuple[float, ...]:
    """Twice E^D_t = gamma_{3n+7} S_t + delta_b sum_{j=1}^{n} j b^{j-1} K_{t-j}, n = t - s_min.

    3n + 7: n roundings for the repeated-multiplication path, 2 per recurrence step (product,
    sum), 1 for c dT, 3 for summing up to 4 components. S_t = K_t + b S_{t-1} and
    D_t = b D_{t-1} + S_{t-1} are the two sums written as recurrences (D starts at j = 1, so
    b = 0 never needs 0^-1). Zero before s_min: the engine must then return exactly 0.
    """
    b, db = float(exact_b(p)), delta_b(p)
    k = component_abs(p, shocks, horizon)
    s_min = earliest_start(shocks)
    out, s_sum, d_sum = [], 0.0, 0.0
    for t in range(horizon + 1):
        if t < s_min:
            out.append(0.0)
            continue
        d_sum = b * d_sum + s_sum
        s_sum = k[t] + b * s_sum
        out.append(2 * (gamma(3 * (t - s_min) + 7) * s_sum + db * d_sum))
    return tuple(out)


@cache
def level_bound(p: Params, shocks: Shocks, horizon: int) -> tuple[float, ...]:
    """Twice E^L_t = b^t E_0 + gamma_{3t+7} sum_{j<t} b^j |A|_{abs,t-j} + delta_b sum_{j<t}
    b^j |Y_{t-1-j}|, with E_0 = gamma_11 |A|_abs / w (fl(A_hat / w_hat): gamma_5 for A_hat,
    gamma_5 for w_hat, one division). |A|_abs,t includes K_t in a scenario; |Y| is exact.
    """
    b, db, w = float(exact_b(p)), delta_b(p), float(exact_w(p))
    a_abs = float(abs_base_autonomous(p))
    k = component_abs(p, shocks, horizon)
    y = exact_levels(p, shocks, horizon)
    e0 = gamma(11) * a_abs / w
    out, p_sum, q_sum = [2 * e0], 0.0, 0.0
    for t in range(1, horizon + 1):
        p_sum = (a_abs + k[t]) + b * p_sum
        q_sum = abs(float(y[t - 1])) + b * q_sum
        out.append(2 * (b**t * e0 + gamma(3 * t + 7) * p_sum + db * q_sum))
    return tuple(out)


def long_run_bound(terms: Sequence[Fraction]) -> float:
    """Twice gamma_8 relative to sum |terms| (plan D9: w_hat's gamma_5, c dT, the division,
    the sum over shocks)."""
    return 2 * gamma(8) * float(sum((abs(x) for x in terms), Fraction(0)))


# --- The reference helper and the mutants (plan, slice 1 check 4) --------------------------


def assert_matches_reference(simulate: Simulate) -> None:
    """Every case of the grid: |dY_hat_t - dY_t| <= twice E^D_t for t = 0..H."""
    failures = []
    for p, shocks, horizon in CASES:
        got = np.asarray(simulate(economy(p), engine_shocks(shocks), horizon))
        assert got.shape == (horizon + 1,), (p, shocks, horizon, got.shape)
        ref = exact_deviation(p, shocks, horizon)
        bound = deviation_bound(p, shocks, horizon)
        for t in range(horizon + 1):
            err = float(abs(Fraction(float(got[t])) - ref[t]))
            if not err <= bound[t]:
                failures.append((p, shocks, horizon, t, err, bound[t]))
                break
    assert not failures, f"{len(failures)} case(s) outside the bound; first: {failures[0]}"


def float_deviation(
    e: sim.MultiplierEconomy,
    shocks: EngineShocks,
    horizon: int,
    *,
    subtract_m: bool = True,
    tax_lag: int = 1,
    delay: int = 0,
) -> NDArray[np.float64]:
    """An independent float implementation of plan D3a, with switches for planted bugs."""
    c, tau, m = e.mpc, e.tax_rate, e.import_propensity
    b = c * (1.0 - tau) - (m if subtract_m else 0.0)
    da = [0.0] * (horizon + 1)
    for kind, prof in shocks:
        path = [0.0] * (horizon + 1)
        x = prof.size
        for t in range(prof.start_period + delay, horizon + 1):
            path[t] = x
            x *= prof.persistence
        for t in range(horizon + 1):
            if kind == T:
                if t - tax_lag >= 0:
                    da[t] += -c * path[t - tax_lag]
            else:
                da[t] += path[t]
    dy = [da[0]]
    for t in range(1, horizon + 1):
        dy.append(da[t] + b * dy[-1])
    return np.array(dy, dtype=np.float64)


def mutant_b_without_m(e: sim.MultiplierEconomy, s: EngineShocks, h: int) -> NDArray[np.float64]:
    return float_deviation(e, s, h, subtract_m=False)


def mutant_tax_unlagged(e: sim.MultiplierEconomy, s: EngineShocks, h: int) -> NDArray[np.float64]:
    return float_deviation(e, s, h, tax_lag=0)


def mutant_shock_late(e: sim.MultiplierEconomy, s: EngineShocks, h: int) -> NDArray[np.float64]:
    return float_deviation(e, s, h, delay=1)


def test_engine_deviation_matches_reference() -> None:
    assert_matches_reference(sim.simulate_deviation)


def test_correct_float_implementation_passes_helper() -> None:
    """Control: the helper accepts a correct implementation, so mutant failures are real."""
    assert_matches_reference(float_deviation)


@pytest.mark.parametrize("mutant", [mutant_b_without_m, mutant_tax_unlagged, mutant_shock_late])
def test_mutants_fail_the_reference(mutant: Simulate) -> None:
    with pytest.raises(AssertionError, match="outside the bound"):
        assert_matches_reference(mutant)


# --- The grid itself --------------------------------------------------------------------------


def test_grid_covers_the_required_corners() -> None:
    bs = [exact_b(p) for p in PARAMS]
    assert all(b >= 0 for b in bs)  # D2: b >= 0 (m <= c(1 - tau))
    assert Fraction(0) in bs
    assert Fraction(0) in {exact_b(p) for p in PARAMS if p[2] > 0}  # b = 0 through m
    assert max(bs) == Fraction(0.95)
    assert 0.6 in {p[1] for p in PARAMS}
    assert any(p[2] == 0.6 * p[0] * (1 - p[1]) and p[2] > 0 for p in PARAMS)
    assert all(exact_base_autonomous(p) > 0 for p in PARAMS)  # baseline Y* > 0
    assert S_CANCEL in SHOCK_SETS
    assert all(s < h for _, shocks, h in CASES for _, _, s, _ in shocks)  # D2: start < H


# --- R1, R2: coefficients and the steady state --------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_r2_leakages_and_domestic_propensity_sum_to_one_exactly(p: Params) -> None:
    c, tau, m = (Fraction(x) for x in p)
    mps, mpt, mpm = (1 - c) * (1 - tau), tau, m
    assert mps + mpt + mpm + exact_b(p) == 1  # exact identity in rationals
    assert exact_w(p) == mps + mpt + mpm == 1 - exact_b(p)


@pytest.mark.parametrize("p", PARAMS)
def test_coefficients_within_their_rounding_bounds(p: Params) -> None:
    e = economy(p)
    # b_hat: twice delta_b; w_hat: the direct sum of non-negative terms, relative error
    # <= gamma_5 (two subtractions from 1, one product, two additions), tested at twice.
    assert abs(Fraction(sim.spending_propensity(e)) - exact_b(p)) <= Fraction(2 * delta_b(p))
    assert abs(Fraction(sim.withdrawal_rate(e)) / exact_w(p) - 1) <= Fraction(2 * gamma(5))


@pytest.mark.parametrize("p", PARAMS)
def test_r1_steady_state_output(p: Params) -> None:
    a, b, w = exact_base_autonomous(p), exact_b(p), exact_w(p)
    y_star = a / w
    assert a + b * y_star == y_star  # R1: the fixed point, exactly
    # R1 contraction, exactly: |Y_t - Y*| = b^t |Y_0 - Y*| from an off-steady start.
    y = iterate(b, [a] * 21, 2 * y_star)
    assert all(abs(y[t] - y_star) == b**t * y_star for t in range(21))
    # Float: within twice E_0 = gamma_11 |A|_abs / w (plan, Level bound).
    got = Fraction(sim.steady_state_output(economy(p)))
    assert float(abs(got - y_star)) <= 2 * gamma(11) * float(abs_base_autonomous(p) / w)


# --- R3: closed forms equal exact iteration (pure rational arithmetic) --------------------


def r3_closed_form(a: Fraction, b: Fraction, rho: Fraction, n: int) -> Fraction:
    if rho == b:
        return a * (n + 1) * b**n
    return a * (b ** (n + 1) - rho ** (n + 1)) / (b - rho)


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("rho_name", ["0", "1/2", "b", "1"])
@pytest.mark.parametrize("kind", [G, T])
def test_r3_closed_forms_equal_exact_iteration(p: Params, rho_name: str, kind: str) -> None:
    b, c = exact_b(p), Fraction(p[0])
    rho = {"0": Fraction(0), "1/2": Fraction(1, 2), "b": b, "1": Fraction(1)}[rho_name]
    size, s, horizon = Fraction(7), 3, 30
    # A tax change of size dT acts on A as a = -c dT, starting one period later (s + 1).
    a, eff = (-c * size, s + 1) if kind == T else (size, s)
    forcing = [a * rho ** (t - eff) if t >= eff else Fraction(0) for t in range(horizon + 1)]
    dy = iterate(b, forcing, Fraction(0))
    for t in range(horizon + 1):
        ref = r3_closed_form(a, b, rho, t - eff) if t >= eff else Fraction(0)
        assert dy[t] == ref, (t, rho_name)
    n = horizon - eff
    if rho == 0:
        assert dy[horizon] == a * b**n
    if rho == 1:
        assert dy[horizon] == a * (1 - b ** (n + 1)) / exact_w(p)


# --- Levels and autonomous spending --------------------------------------------------------


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_levels_match_reference_within_level_bound(p: Params, shocks: Shocks, horizon: int) -> None:
    e = economy(p)
    for case in ((), shocks):  # baseline, then scenario
        got = sim.simulate_levels(e, engine_shocks(case), horizon)
        assert got.shape == (horizon + 1,)
        ref, bound = exact_levels(p, case, horizon), level_bound(p, case, horizon)
        errs = [float(abs(Fraction(float(got[t])) - ref[t])) for t in range(horizon + 1)]
        bad = [(t, errs[t], bound[t]) for t in range(horizon + 1) if not errs[t] <= bound[t]]
        assert not bad, bad[:3]


@pytest.mark.parametrize("p", PARAMS)
def test_levels_start_at_steady_state_and_are_identical_before_first_effect(p: Params) -> None:
    e, horizon = economy(p), 40
    base = sim.simulate_levels(e, [], horizon)
    assert base[0] == sim.steady_state_output(e)  # D5: Y_0 is the computed Y*, bit for bit
    for shocks in SHOCK_SETS:
        scen = sim.simulate_levels(e, engine_shocks(shocks), horizon)
        # Effective period: s for spending and demand, s + 1 for a tax change (plan D7, C1).
        e_min = min(s + (kind == T) for kind, _, s, _ in shocks)
        assert np.array_equal(scen[:e_min], base[:e_min]), shocks


@pytest.mark.parametrize(("p", "shocks", "horizon"), CASES)
def test_autonomous_path_matches_reference(p: Params, shocks: Shocks, horizon: int) -> None:
    # Bound: twice gamma_{n+15} |A|_abs,t, n = max(t - s_min, 0). 15 roundings at most: up to
    # 9 additions (5 baseline terms, 4 shocks), c T and up to 4 c dT products, and T + dT
    # sums if the tax is combined before the product; n more for the shock paths.
    got = sim.autonomous_path(economy(p), engine_shocks(shocks), horizon)
    assert got.shape == (horizon + 1,)
    a0, a_abs = exact_base_autonomous(p), float(abs_base_autonomous(p))
    da, k = exact_delta_a(p, shocks, horizon), component_abs(p, shocks, horizon)
    s_min = earliest_start(shocks)
    for t in range(horizon + 1):
        err = float(abs(Fraction(float(got[t])) - (a0 + da[t])))
        assert err <= 2 * gamma(max(t - s_min, 0) + 15) * (a_abs + k[t]), t


# --- R4, R5, R6: finite-horizon forms and long-run closed forms ----------------------------


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("horizon", [40, 400])
def test_r4_permanent_shocks_finite_horizon_and_long_run(p: Params, horizon: int) -> None:
    b, c, w = exact_b(p), Fraction(p[0]), exact_w(p)
    e, size, s = economy(p), 10.0, 5
    for kind in (G, P, T):
        shocks: Shocks = ((kind, size, s, 1.0),)
        got = sim.simulate_deviation(e, engine_shocks(shocks), horizon)
        if kind == T:  # a = -c dT from s + 1
            finite = -c * Fraction(size) * (1 - b ** (horizon - s)) / w
            long_run = -c * Fraction(size) / w
        else:
            finite = Fraction(size) * (1 - b ** (horizon - s + 1)) / w
            long_run = Fraction(size) / w
        # The path is compared with its finite-H form, never with a / w: the truncation
        # a b^(H-s+1) / w is not a rounding error (plan R4).
        bound = deviation_bound(p, shocks, horizon)[horizon]
        assert float(abs(Fraction(float(got[horizon])) - finite)) <= bound, kind
        lr = sim.long_run_deviation(e, engine_shocks(shocks))
        assert lr is not None
        assert float(abs(Fraction(lr) - long_run)) <= long_run_bound([long_run]), kind


@pytest.mark.parametrize("p", PARAMS)
def test_r4_cumulative_one_off_response(p: Params) -> None:
    # sum_{n=0}^{H-s} a b^n = a (1 - b^(H-s+1)) / w. Bound: the sum of the per-period
    # deviation bounds plus twice gamma_{H+1} sum |dY| for the H + 1 float additions.
    b, w = exact_b(p), exact_w(p)
    size, s, horizon = 10.0, 5, 40
    shocks: Shocks = ((G, size, s, 0.0),)
    got = sim.simulate_deviation(economy(p), engine_shocks(shocks), horizon)
    total = float(np.sum(got))
    ref = Fraction(size) * (1 - b ** (horizon - s + 1)) / w
    bound = sum(deviation_bound(p, shocks, horizon)) + 2 * gamma(horizon + 1) * float(
        sum(abs(x) for x in exact_deviation(p, shocks, horizon))
    )
    assert float(abs(Fraction(total) - ref)) <= bound


@pytest.mark.parametrize("p", PARAMS)
def test_r5_balanced_budget(p: Params) -> None:
    b, c, w = exact_b(p), Fraction(p[0]), exact_w(p)
    a, s, horizon = 10.0, 5, 40
    shocks: Shocks = ((G, a, s, 1.0), (T, a, s, 1.0))
    e = economy(p)
    got = sim.simulate_deviation(e, engine_shocks(shocks), horizon)
    bound = deviation_bound(p, shocks, horizon)
    for t in range(horizon + 1):
        n = t - s
        ref = Fraction(0)
        if n >= 0:  # R3 (rho = 1) for the spending part plus R3 for -c a from s + 1 (R7)
            ref = Fraction(a) * (1 - b ** (n + 1)) / w - c * Fraction(a) * (1 - b**n) / w
        assert float(abs(Fraction(float(got[t])) - ref)) <= bound[t], t
    long_run = (1 - c) * Fraction(a) / w
    assert long_run == Fraction(a) / w - c * Fraction(a) / w  # R5 from R4 by R7, exactly
    lr = sim.long_run_deviation(e, engine_shocks(shocks))
    assert lr is not None
    assert float(abs(Fraction(lr) - long_run)) <= long_run_bound(
        [Fraction(a) / w, c * Fraction(a) / w]
    )
    if (p[1] == 0 and p[2] == 0) or p[0] == 0:  # Haavelmo: dY* = a exactly
        assert long_run == Fraction(a)


@pytest.mark.parametrize("p", PARAMS)
def test_r6_long_run_budget(p: Params) -> None:
    c, tau, m = (Fraction(x) for x in p)
    b, w, a = exact_b(p), exact_w(p), Fraction(10)
    # Exact: d balance* = tau a / w - a, and partial self-financing tau / w < 1 whenever
    # (1 - c)(1 - tau) + m > 0.
    assert tau * (a / w) - a == a * (tau / w - 1)
    if (1 - c) * (1 - tau) + m > 0:
        assert tau / w < 1
    # Float path: d balance_t = tau dY_t - a (permanent dG = a, no tax change) against its
    # finite form tau a (1 - b^(n+1)) / w - a. Bound: twice (tau E^D_t + gamma_2 (tau |dY_t|
    # + a)) for the product and the subtraction done in the test.
    s, horizon = 5, 40
    shocks: Shocks = ((G, 10.0, s, 1.0),)
    dy = sim.simulate_deviation(economy(p), engine_shocks(shocks), horizon)
    ed, dy_ref = deviation_bound(p, shocks, horizon), exact_deviation(p, shocks, horizon)
    for t in range(s, horizon + 1):
        got = p[1] * float(dy[t]) - 10.0
        ref = tau * a * (1 - b ** (t - s + 1)) / w - a
        tol = float(tau) * ed[t] + 2 * gamma(2) * float(tau * abs(dy_ref[t]) + a)
        assert float(abs(Fraction(got) - ref)) <= tol, t


# --- R7: superposition --------------------------------------------------------------------


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize("shocks", [S_CANCEL, S_MIX4])
def test_r7_superposition(p: Params, shocks: Shocks) -> None:
    horizon = 40
    singles = [exact_deviation(p, (sh,), horizon) for sh in shocks]
    both = exact_deviation(p, shocks, horizon)
    assert all(both[t] == sum(col[t] for col in singles) for t in range(horizon + 1))  # exact
    # Float: combined run against the sum of single runs. Bound: the combined run's bound,
    # each single run's bound, and twice gamma_3 sum |single| for adding up to 4 floats.
    e = economy(p)
    got_both = sim.simulate_deviation(e, engine_shocks(shocks), horizon)
    got_singles = [sim.simulate_deviation(e, engine_shocks((sh,)), horizon) for sh in shocks]
    bounds = [deviation_bound(p, (sh,), horizon) for sh in shocks]
    for t in range(horizon + 1):
        summed = sum(float(g[t]) for g in got_singles)
        tol = deviation_bound(p, shocks, horizon)[t] + sum(bd[t] for bd in bounds)
        tol += 2 * gamma(3) * float(sum(abs(col[t]) for col in singles))
        assert abs(float(got_both[t]) - summed) <= tol, t


# --- Long run with transitory shocks, and the rounds ---------------------------------------


@pytest.mark.parametrize("p", PARAMS)
def test_long_run_deviation_counts_only_permanent_shocks(p: Params) -> None:
    e, c, w = economy(p), Fraction(p[0]), exact_w(p)
    assert sim.long_run_deviation(e, engine_shocks(S_TAX + S_ONE_OFF + S_CANCEL)) is None
    # S_MIX4: only the tax change of -12 is permanent (rho = 1): dY* = -c (-12) / w.
    lr = sim.long_run_deviation(e, engine_shocks(S_MIX4))
    ref = -c * Fraction(-12) / w
    assert lr is not None
    assert float(abs(Fraction(lr) - ref)) <= long_run_bound([ref])


@pytest.mark.parametrize("p", PARAMS)
@pytest.mark.parametrize(("kind", "horizon"), [(G, 40), (T, 40), (P, 10)])
def test_rounds_are_impact_times_powers_of_b(p: Params, kind: str, horizon: int) -> None:
    b, c, db = exact_b(p), Fraction(p[0]), delta_b(p)
    size = 10.0
    shock = (kind, ShockProfile(size=size, start_period=2, persistence=0.5))
    got = sim.rounds(economy(p), shock, horizon)
    count = min(horizon, 30) + 1
    assert got.shape == (count,)
    impact = -c * Fraction(size) if kind == T else Fraction(size)
    for j in range(count):
        ref = impact * b**j
        # Twice (gamma_{j+2} |dA| b^j + delta_b j b^(j-1) |dA|): j products by b_hat (or a
        # power), the c * size product and one spare; then b_hat's own error, to first order.
        drift = db * j * float(b ** (j - 1)) if j else 0.0  # j = 0: no factor b, no b^-1
        tol = 2 * float(abs(impact)) * (gamma(j + 2) * float(b**j) + drift)
        assert float(abs(Fraction(float(got[j])) - ref)) <= tol, j
