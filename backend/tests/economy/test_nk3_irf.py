"""Shock library and impulse responses of the NK model: the pure study (roadmap 3.4, slice 1).

The study runs ``economy.nk3``'s engine (``simforge.economy.nk3.simulation``, unchanged) with one
unit shock (size +1, start s = 1, from the steady state, plan D3) and reports the responses at
lags j = t - s = 0..H-1, with per-variable peak, half-life within the horizon, cumulative
response, and the sacrifice ratio (plan D4).

Evidence kinds, kept separate:

* **Exact references** - I1: the structural equations iterated in ``Fraction`` (the helpers of
  ``tests/economy/test_nk3.py``, never the code); I3: the persistent IRF equals the one-off
  IRF convolved with rho^j (tolerance 0); I4: the telescoped Phillips curve over every window
  (tolerance 0), hence SR = 1/kappa exactly where no cost-push term is active after the peak
  (D5); I5: u_j = -x_j / beta; I6: the R4 steady states in closed form; I7: homogeneity and
  superposition (tolerance 0 in ``Fraction``).
* **High precision** - I2: x_j and pi_j = c1 lambda1^j + c2 lambda2^j after the drive ends,
  with lambda from ``decimal`` at 50 digits and c fitted from the first two exact post-drive
  values; the lambda = 0 repeated root (T = D = 0) gives exact zeros after two lags.
* **Rounding bounds** - float IRFs against the exact reference within 3.3's per-period bounds
  at twice (E^x, E^pi, E^r of ``test_nk3.py``; E^u_t = E^x_t / beta + u |x_t| / beta + mu).
  Metric bounds are the plan's ("Tolerances"); integer lags (peak, half-life, the SR periods
  p and q) are compared exactly only where the asserted margin to a tie or to the 1/2
  threshold exceeds the bounds.
* **Hand-made sequences and mutants** - each metric on small sequences with expected values
  written by hand (ties, never crossing, zero peak, a permanent level), and planted bugs that
  those sequences must reject (plan, slice 1 check 4).

Interface the builder must implement (choices where the plan leaves a signature open):

* ``simforge.economy.nk3_irf.library`` (pure):
  - ``presets() -> Sequence[Preset]``: exactly 11, ``cost_push.permanent`` absent (3.3 D3);
    a ``Preset`` has attributes ``id`` (``"<kind>.<profile>"``), ``kind`` (``"demand" |
    "fiscal" | "monetary" | "cost_push"``), ``profile`` (``"one_off" | "persistent" |
    "permanent"``), ``name`` and ``description`` (non-empty strings, the one-line "what this
    represents");
  - ``unit_shock(preset: str, persistence: float | None = None) -> tuple[str, ShockProfile]``:
    the engine shock ``(kind, ShockProfile(size=1.0, start_period=1, persistence=rho))``,
    rho = 0 (one-off), ``persistence`` or 0.5 when ``None`` (persistent), 1 (permanent).
    ``ValueError`` (``ModelDomainError`` is one) for an unknown preset, for a persistence sent
    with a non-persistent preset, or for one outside [0, 0.95] ([0, 0.9] for cost-push).
* ``simforge.economy.nk3_irf.study`` (pure):
  - ``impulse_responses(e: Nk3Economy, preset: str, persistence: float | None, horizon: int)``
    returns an object with attributes ``output_gap``, ``inflation_gap``, ``rate_gap``,
    ``unemployment_gap`` (float arrays of length ``horizon``, index = lag j, i.e. periods
    1..H of the nk3 run with ``unit_shock``), ``steady_state_inflation_gap`` and
    ``steady_state_rate_gap`` (the R4 values pi*, r*; exactly 0.0 for a temporary shock);
  - ``peak(y, y_inf=0.0)`` -> attributes ``lag`` (j*, earliest on ties of |y_j - y_inf|) and
    ``value`` (the signed y_{j*});
  - ``half_life(y, y_inf=0.0)`` -> attributes ``lags`` (j - j*, or ``None``) and ``reason``
    (a non-empty string exactly when ``lags`` is ``None``: horizon ended first, or zero peak);
  - ``cumulative(y) -> float``: sum_{j=0}^{H-1} y_j;
  - ``sacrifice_ratio(x, pi, x_bound, pi_bound)`` -> attributes ``value`` (``float | None``),
    ``peak_lag`` (p), ``trough_lag`` (q, ``None`` when no trough), ``reason`` (non-empty string
    exactly when ``value`` is ``None``). ``x_bound`` and ``pi_bound`` are per-lag absolute
    error bounds of x and pi (callers pass rigorous ones; these tests pass 2E). SR is defined
    only when q exists and |N| and D each exceed twice their bounds (N's bound at least
    sum_{(p,q]} x_bound_j, D's at least pi_bound_p + pi_bound_q);
  - ``asymptotic_half_life(e: Nk3Economy, preset: str, persistence: float | None = None)
    -> float | None``: ln 2 / (-ln r), r = max(rho(A), rho_shock), ``None`` when r = 0. For a
    permanent preset these tests take r = rho(A): the deviation from the new steady state
    decays at rho(A) (rho_shock = 1 would give ln 2 / 0; flagged to the caller).
  Arguments ``y``, ``x``, ``pi`` and the bounds are 1-D float arrays.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from decimal import Decimal, localcontext
from fractions import Fraction
from types import SimpleNamespace
from typing import Any, NamedTuple

import numpy as np
import pytest

from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3_irf import library, study
from simforge.economy.shocks import ShockProfile
from tests.economy.test_nk3 import (
    BETA,
    DEFAULT,
    MU,
    T_ZERO_A,
    T_ZERO_B,
    ZERO_TD,
    FloatArr,
    Params,
    Shocks,
    U,
    decimal_eigenvalues,
    economy,
    eigen_tol,
    err,
    exact_coefficients,
    exact_params,
    exact_solution,
    gamma,
    path_bounds,
    rate_bound,
)

H = 40  # D6 default horizon
D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
KINDS = (D, F, M, C)
PROFILES = ("one_off", "persistent", "permanent")
PRESET_IDS = tuple(f"{k}.{p}" for k in KINDS for p in PROFILES if (k, p) != (C, "permanent"))
SERIES = ("output_gap", "inflation_gap", "rate_gap", "unemployment_gap")
DEFAULT_RHO = 0.5  # D2: persistent presets' default

PHI_X_ZERO: Params = (1.0, 0.5, 0.5, 0.0)  # eigenvalues q = 3/4 and 0 (R2)
# kappa a phi_pi = 1.5, phi_x = 0: q = -1/2, an alternating mode; plan slice 1 check 2's point
# where SR is defined for permanent demand and fiscal.
ALT_Q: Params = (2.0, 0.75, 1.0, 0.0)
NON_DYADIC: Params = (0.8, 0.3, 1.2, 0.25)  # kappa = 0.3 is not a binary fraction
# The plan's grid (slice 1 check 1): defaults (alternating, phi_x > 0), phi_x = 0, T = 0 (the
# sgn(0) points of 3.3), q < 0 alternating, and the lambda = 0 repeated root (T = D = 0).
IRF_PARAMS: list[Params] = [DEFAULT, PHI_X_ZERO, T_ZERO_A, T_ZERO_B, ALT_Q, NON_DYADIC, ZERO_TD]
DISTINCT_ROOTS = [p for p in IRF_PARAMS if p != ZERO_TD]
USER_RHO = [("demand.persistent", 0.95), ("fiscal.persistent", 0.7), ("monetary.persistent", 0.25)]
USER_RHO += [("cost_push.persistent", 0.9)]  # the cost-push cap (3.3 D3)


def kind_of(preset: str) -> str:
    return preset.split(".")[0]


def rho_of(preset: str, persistence: float | None) -> float:
    """The plan's D2 profile -> rho, written here (never read from the code)."""
    profile = preset.split(".")[1]
    if profile == "one_off":
        return 0.0
    if profile == "permanent":
        return 1.0
    return DEFAULT_RHO if persistence is None else persistence


def unit_spec(preset: str, persistence: float | None = None, size: float = 1.0) -> Shocks:
    """The study's single shock in 3.3's test notation (kind, size, start, rho), start s = 1."""
    return ((kind_of(preset), size, 1, rho_of(preset, persistence)),)


Exact = dict[str, list[Fraction]]


def exact_irf(
    p: Params, preset: str, persistence: float | None = None, horizon: int = H, beta: float = BETA
) -> Exact:
    """I1: periods 1..H of the structural solution in Fraction, i.e. lags 0..H-1."""
    series = exact_solution(p, unit_spec(preset, persistence), horizon, beta)
    return {name: list(s[1:]) for name, s in zip(SERIES, series, strict=True)}


def irf_bounds(
    p: Params, preset: str, persistence: float | None = None, horizon: int = H, beta: float = BETA
) -> dict[str, FloatArr]:
    """Per-lag absolute bounds at twice 3.3's first-order ones (plan, "Tolerances")."""
    shocks = unit_spec(preset, persistence)
    e_x, e_pi = path_bounds(p, shocks, horizon)
    e_r = rate_bound(p, shocks, horizon)
    x_abs = np.array([abs(float(v)) for v in exact_solution(p, shocks, horizon)[0]])
    e_u = e_x / beta + U * x_abs / beta + MU  # E^u: E^x / beta plus one division's rounding
    return {
        "output_gap": 2 * e_x[1:],
        "inflation_gap": 2 * e_pi[1:],
        "rate_gap": 2 * e_r[1:],
        "unemployment_gap": 2 * e_u[1:],
    }


def exact_steady(p: Params, preset: str) -> tuple[Fraction, Fraction]:
    """I6 (3.3 R4): permanent demand/fiscal pi* = 1/(a phi_pi), r* = 1/a; permanent monetary
    pi* = -1/phi_pi, r* = 0; every temporary shock 0, 0."""
    a, _, phi_pi, _ = exact_params(p)
    if not preset.endswith(".permanent"):
        return Fraction(0), Fraction(0)
    if kind_of(preset) == M:
        return -1 / phi_pi, Fraction(0)
    return 1 / (a * phi_pi), 1 / a


def steady_tols(p: Params, preset: str) -> tuple[float, float]:
    """3.3's steady-state bounds at twice: pi* within 2 gamma_6 (|D_p|/a + |M_p|)/phi_pi, r*
    within 2 gamma_4 |D_p|/a (at most 6 and 4 roundings of the closed form)."""
    a, _, phi_pi, _ = p
    if not preset.endswith(".permanent"):
        return 0.0, 0.0
    dabs, mabs = (0.0, 1.0) if kind_of(preset) == M else (1.0, 0.0)
    return 2 * gamma(6) * (dabs / a + mabs) / phi_pi, 2 * gamma(4) * dabs / a


def irf(p: Params, preset: str, persistence: float | None = None, beta: float = BETA) -> Any:
    return study.impulse_responses(economy(p, beta), preset, persistence, H)


def arr(v: Any) -> FloatArr:
    return np.asarray(v, dtype=np.float64)


# --- Library and unit shocks (plan D2, D3; slice 1 check 5) ----------------------------------


def test_the_library_has_exactly_the_11_presets_and_no_permanent_cost_push() -> None:
    presets = list(library.presets())
    ids = [pr.id for pr in presets]
    assert len(ids) == 11
    assert len(set(ids)) == 11
    assert set(ids) == set(PRESET_IDS)
    assert "cost_push.permanent" not in ids
    for pr in presets:
        assert pr.id == f"{pr.kind}.{pr.profile}"
        assert pr.kind in KINDS
        assert pr.profile in PROFILES
        assert isinstance(pr.name, str)
        assert pr.name.strip()
        assert isinstance(pr.description, str)
        assert pr.description.strip()


@pytest.mark.parametrize("preset", PRESET_IDS)
def test_unit_shock_is_size_one_at_period_one_with_the_profiles_rho(preset: str) -> None:
    kind, profile = library.unit_shock(preset)
    assert kind == kind_of(preset)
    assert isinstance(profile, ShockProfile)
    assert (profile.size, profile.start_period) == (1.0, 1)
    assert profile.persistence == rho_of(preset, None)  # 0, 0.5 or 1, exact literals


@pytest.mark.parametrize(("preset", "rho"), [*USER_RHO, ("demand.persistent", 0.0)])
def test_unit_shock_uses_the_user_persistence_for_persistent_presets(
    preset: str, rho: float
) -> None:
    _, profile = library.unit_shock(preset, rho)
    assert profile.persistence == rho


@pytest.mark.parametrize(
    ("preset", "persistence"),
    [
        ("cost_push.permanent", None),  # absent from the library (3.3 D3)
        ("supply.one_off", None),
        ("demand", None),
        ("demand.one_off", 0.5),  # persistence with a non-persistent preset (D6)
        ("monetary.permanent", 0.5),
        ("demand.persistent", 0.9500001),  # above the 0.95 cap (D2)
        ("demand.persistent", -0.1),
        ("cost_push.persistent", 0.9000001),  # above the cost-push cap 0.9
    ],
)
def test_unit_shock_refuses_what_the_plan_refuses(preset: str, persistence: float | None) -> None:
    with pytest.raises(ValueError):  # noqa: PT011 (ModelDomainError is a ValueError)
        library.unit_shock(preset, persistence)


# --- I1: the IRF is the nk3 path of the unit shock, against the structural reference --------

Irf = Callable[[sim.Nk3Economy, str, float | None, int], Any]
IrfCase = tuple[Params, str, float | None, float]  # (params, preset, persistence, beta)

I1_CASES: list[IrfCase] = (
    [(p, pr, None, BETA) for p in IRF_PARAMS for pr in PRESET_IDS]
    + [(DEFAULT, pr, rho, BETA) for pr, rho in USER_RHO]
    + [
        (DEFAULT, pr, None, beta)
        for pr in ("demand.one_off", "cost_push.one_off")
        for beta in (0.5, 3.0)
    ]
)


def irf_failures(fn: Irf, cases: Sequence[IrfCase]) -> list[tuple[Any, ...]]:
    """Every case and series: |y_hat_j - y_j| <= bound_j for j = 0..H-1 (bounds at twice)."""
    failures: list[tuple[Any, ...]] = []
    for p, preset, persistence, beta in cases:
        out = fn(economy(p, beta), preset, persistence, H)
        ref = exact_irf(p, preset, persistence, H, beta)
        bounds = irf_bounds(p, preset, persistence, H, beta)
        for name in SERIES:
            got = arr(getattr(out, name))
            if got.shape != (H,):
                failures.append((p, preset, name, "shape", got.shape))
                continue
            for j in range(H):
                if not err(got[j], ref[name][j]) <= bounds[name][j]:
                    failures.append((p, preset, persistence, beta, name, j))
                    break
    return failures


def test_i1_irfs_match_the_structural_reference_within_twice_the_bounds() -> None:
    failures = irf_failures(study.impulse_responses, I1_CASES)
    assert not failures, f"{len(failures)} failure(s); first: {failures[0]}"


def test_i1_closed_forms_on_impact() -> None:
    # R3 at lag 0 (period s = 1, from the steady state): one-off demand x_0 = 1, pi_0 = kappa;
    # monetary acts with a one-period lag (x_0 = pi_0 = 0); cost-push pi_0 = 1, x_0 = 0. Every
    # operation at period 1 multiplies zeros or adds 1, so the floats are exact.
    for p in IRF_PARAMS:
        out = irf(p, "demand.one_off")
        assert arr(out.output_gap)[0] == 1.0
        assert arr(out.inflation_gap)[0] == p[1]  # kappa * 1, exact
        out = irf(p, "monetary.one_off")
        assert (arr(out.output_gap)[0], arr(out.inflation_gap)[0]) == (0.0, 0.0)
        out = irf(p, "cost_push.one_off")
        assert (arr(out.output_gap)[0], arr(out.inflation_gap)[0]) == (0.0, 1.0)


def test_the_irf_is_lags_1_to_h_of_the_nk3_engine_bit_for_bit() -> None:
    # D1: the study reuses economy.nk3's engine unchanged, so on the same economy and the same
    # unit shock its x and pi are the engine's periods 1..H exactly (deterministic code).
    for p in (DEFAULT, NON_DYADIC):
        e = economy(p)
        for preset in PRESET_IDS:
            shocks = [
                (
                    kind_of(preset),
                    ShockProfile(size=1.0, start_period=1, persistence=rho_of(preset, None)),
                )
            ]
            out = study.impulse_responses(e, preset, None, H)
            x, pi = sim.simulate_gap(e, shocks, H), sim.simulate_inflation(e, shocks, H)
            assert np.array_equal(arr(out.output_gap), x[1:]), (p, preset)
            assert np.array_equal(arr(out.inflation_gap), pi[1:]), (p, preset)


# --- Mutants of the assembly (plan, slice 1 check 4: Okun with the wrong sign) --------------


def okun_wrong_sign(e: sim.Nk3Economy, preset: str, persistence: float | None, h: int) -> Any:
    out = study.impulse_responses(e, preset, persistence, h)
    x = arr(out.output_gap)
    return SimpleNamespace(
        output_gap=x,
        inflation_gap=out.inflation_gap,
        rate_gap=out.rate_gap,
        unemployment_gap=x / e.beta,  # +x / beta: Okun's sign flipped
    )


def periods_zero_to_h_minus_one(
    e: sim.Nk3Economy, preset: str, persistence: float | None, h: int
) -> Any:
    """A timing bug: lags read from periods 0..H-1 (lag 0 would be the pre-shock zero)."""
    kind, profile = library.unit_shock(preset, persistence)
    x = sim.simulate_gap(e, [(kind, profile)], h)
    pi = sim.simulate_inflation(e, [(kind, profile)], h)
    r = sim.rate(e, [(kind, profile)], x, pi)
    return SimpleNamespace(
        output_gap=x[:-1], inflation_gap=pi[:-1], rate_gap=r[:-1], unemployment_gap=-x[:-1] / e.beta
    )


MUTANT_CASES: list[IrfCase] = [(DEFAULT, "demand.one_off", None, BETA)]


@pytest.mark.parametrize("mutant", [okun_wrong_sign, periods_zero_to_h_minus_one])
def test_assembly_mutants_fail_the_reference(mutant: Irf) -> None:
    assert irf_failures(mutant, MUTANT_CASES)


def test_the_study_passes_the_mutant_case() -> None:
    assert irf_failures(study.impulse_responses, MUTANT_CASES) == []


# --- I2: eigen-decomposition in decimal; the lambda = 0 repeated root ----------------------


def dec(v: Fraction) -> Decimal:
    return Decimal(v.numerator) / Decimal(v.denominator)


def dpow(lam: Decimal, n: int) -> Decimal:
    return Decimal(1) if n == 0 else lam**n  # 0^0 = 1 (Decimal refuses 0 ** 0)


def post_drive_lag(preset: str) -> int:
    """After the drive ends the state obeys z_j = A z_{j-1} (plan I2): one-off demand, fiscal
    and cost-push act at period 1 only (from lag 0); monetary enters x and pi through m_{t-1},
    at period 2 (from lag 1)."""
    return 1 if kind_of(preset) == M else 0


ONE_OFF = [f"{k}.one_off" for k in KINDS]


@pytest.mark.parametrize("p", DISTINCT_ROOTS)
@pytest.mark.parametrize("preset", ONE_OFF)
def test_i2_one_off_irfs_are_two_geometric_modes_after_the_drive(p: Params, preset: str) -> None:
    # Distinct real roots (R2: det A <= 0, and here T^2 - 4D > 0): y_j = c1 l1^n + c2 l2^n,
    # n = j - j0, c from y_{j0}, y_{j0+1}. Reference vs decimal: 50 digits, at most ~2H
    # multiplications and one division by l2 - l1 (|l2 - l1| >= 1/2 on this grid), so the
    # decimal error is below 1e-46 |terms|; 1e-40 |terms| leaves margin. Float vs decimal: the
    # path bound at twice plus that.
    big, small = decimal_eigenvalues(p)
    j0 = post_drive_lag(preset)
    ref = exact_irf(p, preset)
    out = irf(p, preset)
    bounds = irf_bounds(p, preset)
    with localcontext() as ctx:
        ctx.prec = 50
        assert abs(small - big) >= Decimal("0.5")  # precondition: distinct roots
        for name in ("output_gap", "inflation_gap"):
            y0, y1 = dec(ref[name][j0]), dec(ref[name][j0 + 1])
            c2 = (y1 - big * y0) / (small - big)
            c1 = y0 - c2
            got = arr(getattr(out, name))
            for j in range(j0, H):
                n = j - j0
                t1, t2 = c1 * dpow(big, n), c2 * dpow(small, n)
                tol_dec = Decimal("1e-40") * (abs(t1) + abs(t2))
                assert abs(t1 + t2 - dec(ref[name][j])) <= tol_dec, (name, j)
                tol = Decimal(float(bounds[name][j])) + tol_dec
                assert abs(Decimal(float(got[j])) - (t1 + t2)) <= tol, (name, j)


@pytest.mark.parametrize("preset", ONE_OFF)
def test_i2_repeated_root_lambda_zero_gives_zero_after_two_lags(preset: str) -> None:
    # T = 0, phi_x = 0, kappa a phi_pi = 1 (a = kappa = phi_pi = 1): A is nilpotent (A^2 = 0),
    # so every series is exactly 0 from lag j0 + 2. In floats every input is 0 or 1 and every
    # intermediate a small integer, so the study's values are exact zeros too.
    t_, d_, _ = exact_coefficients(ZERO_TD)
    assert (t_, d_) == (0, 0)  # precondition: the repeated root lambda = 0
    j0 = post_drive_lag(preset)
    ref = exact_irf(ZERO_TD, preset)
    out = irf(ZERO_TD, preset)
    for name in SERIES:
        assert any(v != 0 for v in ref[name][: j0 + 2]), name  # the response is not trivial
        assert all(v == 0 for v in ref[name][j0 + 2 :]), name
        assert np.all(arr(getattr(out, name))[j0 + 2 :] == 0.0), name


# --- I3: AR(1) shocks are the one-off IRF convolved with rho^j ------------------------------

I3_RHOS = (0.5, 0.7, 0.9)  # 0.7 is not a binary fraction; 0.9 is the cost-push cap


@pytest.mark.parametrize("p", IRF_PARAMS)
@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("rho", I3_RHOS)
def test_i3_persistent_irf_is_the_one_off_irf_convolved_with_rho(
    p: Params, kind: str, rho: float
) -> None:
    # X(z) = A G(z) / (1 - rho z^-1): y^rho_j = sum_{k<=j} rho^(j-k) y^one_k, exact (Fraction,
    # tolerance 0; linearity and time invariance from the steady state). The study's
    # persistent IRF is then within the I1 bound of the convolution.
    preset = f"{kind}.persistent"
    one = exact_irf(p, f"{kind}.one_off")
    pers = exact_irf(p, preset, rho)
    r = Fraction(rho)
    out = irf(p, preset, rho)
    bounds = irf_bounds(p, preset, rho)
    for name in SERIES:
        conv = [
            sum((r ** (j - k) * one[name][k] for k in range(j + 1)), Fraction(0)) for j in range(H)
        ]
        assert pers[name] == conv, name
        got = arr(getattr(out, name))
        assert all(err(got[j], conv[j]) <= bounds[name][j] for j in range(H)), name


# --- I5: Okun ------------------------------------------------------------------------------


@pytest.mark.parametrize("p", IRF_PARAMS)
@pytest.mark.parametrize("preset", PRESET_IDS)
def test_i5_unemployment_is_minus_x_over_beta_and_peaks_with_x(p: Params, preset: str) -> None:
    # Exact: u_j = -x_j / beta. With beta = 2 the float division is exact, so u_hat = -x_hat/2
    # bit for bit and the peaks of u and x fall on the same lag (ties included). Cumulative:
    # sum u_hat = -sum x_hat / beta within gamma_H on each sum (any order) plus u per term.
    ref = exact_irf(p, preset)
    assert all(u == -x / 2 for u, x in zip(ref["unemployment_gap"], ref["output_gap"], strict=True))
    out = irf(p, preset)
    x, u = arr(out.output_gap), arr(out.unemployment_gap)
    assert np.array_equal(u, -x / 2.0)
    assert study.peak(u).lag == study.peak(x).lag
    sx = float(np.sum(np.abs(x)))
    tol = 2 * ((U + 2 * gamma(H)) * sx / BETA + U * abs(float(np.sum(x))) / BETA)
    assert abs(study.cumulative(u) + study.cumulative(x) / BETA) <= tol


def test_i5_okun_with_a_non_dyadic_beta_keeps_the_peak_lag_where_there_is_margin() -> None:
    # beta = 3: u_hat_j = fl(-x_hat_j / 3) is monotone in |x_hat_j|, so the lags agree whenever
    # the largest |x_hat| exceeds every other by more than two roundings (asserted).
    for preset in PRESET_IDS:
        out = irf(DEFAULT, preset, beta=3.0)
        x = np.abs(arr(out.output_gap))
        j = int(np.argmax(x))
        others = np.delete(x, j)
        assert x[j] - others.max() > 4 * U * x[j], preset  # margin (a finding if it fails)
        assert study.peak(arr(out.unemployment_gap)).lag == study.peak(arr(out.output_gap)).lag


# --- I6: steady states ----------------------------------------------------------------------


@pytest.mark.parametrize("p", IRF_PARAMS)
@pytest.mark.parametrize("preset", PRESET_IDS)
def test_i6_steady_states_match_r4(p: Params, preset: str) -> None:
    out = irf(p, preset)
    pi_s, r_s = exact_steady(p, preset)
    tol_pi, tol_r = steady_tols(p, preset)
    assert err(out.steady_state_inflation_gap, pi_s) <= tol_pi, preset
    assert err(out.steady_state_rate_gap, r_s) <= tol_r, preset
    if not preset.endswith(".permanent"):
        assert (out.steady_state_inflation_gap, out.steady_state_rate_gap) == (0.0, 0.0)


# --- I7: homogeneity and superposition ------------------------------------------------------


@pytest.mark.parametrize("p", IRF_PARAMS)
@pytest.mark.parametrize("preset", PRESET_IDS)
@pytest.mark.parametrize("size", [-2.5, 3.0, 100.0])
def test_i7_a_size_a_shock_is_a_times_the_unit_irf(p: Params, preset: str, size: float) -> None:
    # Exact: the size-A reference is A times the unit one (Fraction, tolerance 0). Float: the
    # nk3 engine's size-A run vs A * the study's IRF, within 2E(size A) + |A| 2E(unit) + u |A y|
    # (the test's own product).
    big = unit_spec(preset, size=size)
    x_a, pi_a, _, _ = exact_solution(p, big, H)
    ref = exact_irf(p, preset)
    a = Fraction(size)
    assert list(x_a[1:]) == [a * v for v in ref["output_gap"]]
    assert list(pi_a[1:]) == [a * v for v in ref["inflation_gap"]]
    e = economy(p)
    kind, _, _, rho = big[0]
    shocks = [(kind, ShockProfile(size=size, start_period=1, persistence=rho))]
    xs, ps = sim.simulate_gap(e, shocks, H)[1:], sim.simulate_inflation(e, shocks, H)[1:]
    out = study.impulse_responses(e, preset, None, H)
    ex_a, ep_a = (2 * b[1:] for b in path_bounds(p, big, H))
    unit = irf_bounds(p, preset)
    for got, unit_irf, own, ub in (
        (xs, arr(out.output_gap), ex_a, unit["output_gap"]),
        (ps, arr(out.inflation_gap), ep_a, unit["inflation_gap"]),
    ):
        tol = own + abs(size) * ub + U * np.abs(size * unit_irf)
        assert np.all(np.abs(got - size * unit_irf) <= tol)


SUPERPOSE = [
    ("demand.one_off", "monetary.persistent"),
    ("fiscal.permanent", "cost_push.one_off"),
    ("monetary.permanent", "cost_push.persistent"),
]


@pytest.mark.parametrize("p", IRF_PARAMS)
@pytest.mark.parametrize("pair", SUPERPOSE)
def test_i7_superposition_across_presets(p: Params, pair: tuple[str, str]) -> None:
    # Exact: the joint reference equals the sum of the unit IRFs. Float: the engine's joint run
    # vs the sum of the study's IRFs within 2E(joint) + 2E(a) + 2E(b) + u (|a| + |b|) (one
    # addition by the test).
    joint = unit_spec(pair[0]) + unit_spec(pair[1])
    xj, pj, _, _ = exact_solution(p, joint, H)
    ra, rb = exact_irf(p, pair[0]), exact_irf(p, pair[1])
    assert list(xj[1:]) == [u + v for u, v in zip(ra["output_gap"], rb["output_gap"], strict=True)]
    assert list(pj[1:]) == [
        u + v for u, v in zip(ra["inflation_gap"], rb["inflation_gap"], strict=True)
    ]
    e = economy(p)
    shocks = [(k, ShockProfile(size=s, start_period=t, persistence=r)) for k, s, t, r in joint]
    xs, ps = sim.simulate_gap(e, shocks, H)[1:], sim.simulate_inflation(e, shocks, H)[1:]
    oa, ob = irf(p, pair[0]), irf(p, pair[1])
    ex_j, ep_j = (2 * b[1:] for b in path_bounds(p, joint, H))
    ba, bb = irf_bounds(p, pair[0]), irf_bounds(p, pair[1])
    for got, name, own in ((xs, "output_gap", ex_j), (ps, "inflation_gap", ep_j)):
        ya, yb = arr(getattr(oa, name)), arr(getattr(ob, name))
        tol = own + ba[name] + bb[name] + U * (np.abs(ya) + np.abs(yb))
        assert np.all(np.abs(got - (ya + yb)) <= tol), name


# --- Reference metric definitions (plan D4), written here, with switches for planted bugs ---


class RefPeak(NamedTuple):
    lag: int
    value: Any


class RefHalfLife(NamedTuple):
    lags: int | None
    reason: str | None


class RefSr(NamedTuple):
    value: Any
    peak_lag: int | None
    trough_lag: int | None
    reason: str | None


def ref_peak(y: Sequence[Any], y_inf: Any = 0, *, shift: int = 0) -> RefPeak:
    """j* = the earliest lag of the largest |y_j - y_inf|; ``shift`` plants an off-by-one."""
    dev = [abs(v - y_inf) for v in y]
    j = dev.index(max(dev))
    j = min(j + shift, len(y) - 1)
    return RefPeak(j, y[j])


def ref_half_life(y: Sequence[Any], y_inf: Any = 0, *, stays_below: bool = True) -> RefHalfLife:
    """The first j >= j* from which |y_k - y_inf| <= |y_{j*} - y_inf| / 2 for every k <= H-1,
    reported as j - j*; ``stays_below=False`` plants "the first j below" (ignores later k)."""
    j_star = ref_peak(y, y_inf).lag
    big = abs(y[j_star] - y_inf)
    if big == 0:
        return RefHalfLife(None, "zero peak deviation")
    below = [abs(v - y_inf) <= big / 2 for v in y]
    for j in range(j_star, len(y)):
        if all(below[j:]) if stays_below else below[j]:
            return RefHalfLife(j - j_star, None)
    return RefHalfLife(None, "the horizon ends first")


def ref_sacrifice(
    x: Sequence[Any], pi: Sequence[Any], *, start_at_p: bool = False, end_at_horizon: bool = False
) -> RefSr:
    """p = earliest highest pi, q > p earliest lowest pi after p, SR = -sum_{(p,q]} x /
    (pi_p - pi_q) (exact inputs: defined when q exists and N, D are nonzero). Switches plant a
    window starting at p and a window ending at H-1 instead of q."""
    n = len(pi)
    p = max(range(n), key=lambda j: (pi[j], -j))
    if p == n - 1:
        return RefSr(None, p, None, "no trough after the peak")
    q = min(range(p + 1, n), key=lambda j: (pi[j], j))
    den = pi[p] - pi[q]
    lo, hi = (p if start_at_p else p + 1), (n - 1 if end_at_horizon else q)
    num = -sum(x[lo : hi + 1])
    if den == 0 or num == 0:
        return RefSr(None, p, q, "no disinflation")
    return RefSr(num / den, p, q, None)


# --- Hand-made sequences, expected values written by hand (slice 1 check 3) -----------------

PEAK_CASES: list[tuple[list[float], float, int, float]] = [
    ([1.0, -3.0, 3.0, 2.0], 0.0, 1, -3.0),  # tie |-3| = |3|: the earliest lag wins
    ([0.0, 0.0, 0.0], 0.0, 0, 0.0),  # zero peak: lag 0
    ([-1.0, -5.0, 2.0, 1.0], 0.0, 1, -5.0),  # a negative peak, reported signed
    ([0.0, 1.5, 2.5, 2.0, 2.0], 2.0, 0, 0.0),  # permanent level 2: |0 - 2| is the largest
    ([0.5, 1.0, 2.0], 0.0, 2, 2.0),  # peak on the last lag
    ([0.0, 2.0, 1.0, 0.0], 0.0, 1, 2.0),
]

HALF_LIFE_CASES: list[tuple[list[float], float, int | None]] = [
    ([4.0, 1.0, 3.0, 1.0, 0.5], 0.0, 3),  # dips below 2 at lag 1 but 3 > 2 at lag 2
    ([0.0, 1.0, 4.0, 3.0, 1.0, 0.0], 0.0, 2),  # peak at lag 2, stays below 2 from lag 4
    ([2.0, 1.0, 1.0], 0.0, 1),  # exactly half counts (<=)
    ([1.0, 0.9, 0.8, 0.7], 0.0, None),  # never crosses: the horizon ends first
    ([0.0, 0.0, 0.0], 0.0, None),  # zero peak
    ([0.0, 1.0, 1.5, 1.75, 1.875], 2.0, 1),  # permanent level 2: deviations -2, -1, ...
    ([4.0, -3.0, 1.0, 0.0], 0.0, 2),  # |-3| > 2 at lag 1
    ([5.0, 1.0, 1.0, 3.0], 0.0, None),  # rises above 2.5 again on the last lag
]

Vec = list[float]
# (x, pi, expected SR or None, p, q); exact inputs, zero bounds.
SR_EXACT_CASES: list[tuple[Vec, Vec, float | None, int | None, int | None]] = [
    # p = 1 (pi 3), q = 3 (pi -1): N = -(-2 - 4) = 6, D = 4, SR = 1.5 (start-at-p: 7/4;
    # end-at-H: 14/4).
    ([10.0, -1.0, -2.0, -4.0, -8.0], [0.0, 3.0, 1.0, -1.0, 0.5], 1.5, 1, 3),
    # ties: p = 0 (earliest of 2, 2), q = 2 (earliest of 0, 0): N = 2, D = 2, SR = 1
    # (start-at-p 5/2, end-at-H 4/2, latest p 1/2, latest q 3/2).
    ([-3.0, -1.0, -1.0, -1.0, -1.0], [2.0, 2.0, 0.0, 0.0, 1.0], 1.0, 0, 2),
    ([-1.0, -1.0, -1.0, -1.0], [0.0, 1.0, 2.0, 3.0], None, None, None),  # peak at H-1: no trough
    ([-1.0, -1.0, -1.0], [1.0, 1.0, 1.0], None, None, None),  # flat pi: D = 0
]
# With bounds: (x, pi, x_bound, pi_bound, expected SR or None). Margins >= 10x either side.
JITTER = 1.0 - 2.0**-53  # the float just below 1
SR_BOUND_CASES: list[tuple[Vec, Vec, Vec, Vec, float | None]] = [
    # a float plateau: D = 2^-53 ~ 1.1e-16 is far below 2 (1e-15 + 1e-15)
    ([-1.0] * 4, [0.5, 1.0, JITTER, 1.0], [1e-15] * 4, [1e-15] * 4, None),
    # N = -1e-20 is far below 2e-15
    ([0.0, 0.0, 1e-20], [0.0, 2.0, 1.0], [1e-15] * 3, [1e-15] * 3, None),
    # the first exact case with tiny bounds: unchanged
    ([10.0, -1.0, -2.0, -4.0, -8.0], [0.0, 3.0, 1.0, -1.0, 0.5], [1e-15] * 5, [1e-15] * 5, 1.5),
]


def peak_failures(fn: Callable[..., Any]) -> list[Any]:
    out = []
    for y, y_inf, lag, value in PEAK_CASES:
        got = fn(arr(y), y_inf)
        if (got.lag, got.value) != (lag, value):
            out.append((y, y_inf, got))
    return out


def half_life_failures(fn: Callable[..., Any]) -> list[Any]:
    out = []
    for y, y_inf, lags in HALF_LIFE_CASES:
        got = fn(arr(y), y_inf)
        ok = got.lags == lags and (got.reason is None) == (lags is not None)
        if lags is None:
            ok = ok and isinstance(got.reason, str) and bool(got.reason.strip())
        if not ok:
            out.append((y, y_inf, got))
    return out


def sr_failures(fn: Callable[..., Any], *, with_bounds: bool = True) -> list[Any]:
    out = []
    for x, pi, value, p, q in SR_EXACT_CASES:
        zeros = [0.0] * len(x)
        got = fn(arr(x), arr(pi), arr(zeros), arr(zeros))
        ok = got.value == value
        if value is None:
            ok = ok and isinstance(got.reason, str) and bool(got.reason.strip())
        else:
            ok = ok and (got.peak_lag, got.trough_lag) == (p, q) and got.reason is None
        if not ok:
            out.append((x, pi, got))
    for x, pi, xb, pb, value in SR_BOUND_CASES if with_bounds else []:
        got = fn(arr(x), arr(pi), arr(xb), arr(pb))
        if got.value != value or (value is None and not got.reason):
            out.append((x, pi, xb, pb, got))
    return out


def test_hand_made_sequences_check_the_written_reference() -> None:
    # Control: the test's own definitions agree with the hand-written values.
    assert peak_failures(ref_peak) == []
    assert half_life_failures(ref_half_life) == []
    assert (
        sr_failures(lambda x, pi, _xb, _pb: ref_sacrifice(list(x), list(pi)), with_bounds=False)
        == []
    )


def test_peak_on_hand_made_sequences() -> None:
    assert peak_failures(study.peak) == []


def test_half_life_on_hand_made_sequences() -> None:
    assert half_life_failures(study.half_life) == []


def test_cumulative_on_hand_made_sequences() -> None:
    # Binary fractions: every partial sum is exact, so the expected sums are exact.
    assert study.cumulative(arr([1.0, -0.5, 0.25])) == 0.75
    assert study.cumulative(arr([0.0, 0.0])) == 0.0
    assert study.cumulative(arr([2.0, 2.0, 2.0, 2.0])) == 8.0  # a permanent level: no y_inf


def test_sacrifice_ratio_on_hand_made_sequences() -> None:
    assert sr_failures(study.sacrifice_ratio) == []


@pytest.mark.parametrize(
    ("checker", "mutant"),
    [
        (peak_failures, lambda y, y_inf: ref_peak(list(y), y_inf, shift=1)),
        (half_life_failures, lambda y, y_inf: ref_half_life(list(y), y_inf, stays_below=False)),
        (sr_failures, lambda x, pi, _xb, _pb: ref_sacrifice(list(x), list(pi), start_at_p=True)),
        (
            sr_failures,
            lambda x, pi, _xb, _pb: ref_sacrifice(list(x), list(pi), end_at_horizon=True),
        ),
    ],
    ids=["peak_off_by_one", "half_life_first_below", "sr_from_p", "sr_to_horizon"],
)
def test_metric_mutants_fail_the_hand_made_sequences(
    checker: Callable[..., list[Any]], mutant: Callable[..., Any]
) -> None:
    assert checker(mutant)


def test_sr_window_to_the_horizon_is_caught_on_monetary_one_off() -> None:
    # I4 holds for any window end, but the mutant pairs N up to H-1 with D = pi_p - pi_q; at
    # the defaults pi_{H-1} != pi_q for monetary.one_off, so its SR differs from 1/kappa.
    ref = exact_irf(DEFAULT, "monetary.one_off")
    x, pi = ref["output_gap"], ref["inflation_gap"]
    kappa = Fraction(DEFAULT[1])
    assert ref_sacrifice(x, pi).value == 1 / kappa
    assert ref_sacrifice(x, pi, end_at_horizon=True).value != 1 / kappa


# --- Metrics on the IRFs: exact lags where the margin allows (plan, "Tolerances") -----------


@dataclass(frozen=True)
class RefMetrics:
    steady_state: Fraction
    steady_tol: float
    peak_lag: int
    peak_value: Fraction
    peak_value_tol: float
    peak_margin: float  # > 0: the float peak lag must equal peak_lag
    half_life: int | None
    half_life_margin: float  # > 0: the float half-life must equal half_life
    cumulative: Fraction
    cumulative_tol: float


def series_metrics(
    y: Sequence[Fraction], bound: FloatArr, y_inf: Fraction, inf_tol: float
) -> RefMetrics:
    """Reference metrics of one exact series and the margins of its lag decisions.

    The float deviation |fl(y_hat_j - y_inf_hat)| is within e_j = bound_j + inf_tol +
    2u |y_j - y_inf| of the exact one. Peak margin: min over k != j* of (|dev_j*| - |dev_k|) -
    (e_j* + e_k). Half-life margin: min over the comparisons that decide it (k >= j_h - 1 and
    k >= j*, with j_h = H when null) of | |dev_k| - |dev_j*|/2 | - (e_k + e_j*/2).
    """
    n = len(y)
    dev = [abs(v - y_inf) for v in y]
    e = [float(bound[j]) + inf_tol + 2 * U * float(dev[j]) for j in range(n)]
    pk = ref_peak(y, y_inf)
    js = pk.lag
    peak_margin = min(
        (float(dev[js] - dev[k]) - (e[js] + e[k]) for k in range(n) if k != js), default=math.inf
    )
    hl = ref_half_life(y, y_inf)
    half = dev[js] / 2
    j_h = n if hl.lags is None else js + hl.lags
    decisive = range(max(js, j_h - 1), n)
    half_margin = (
        min(abs(float(dev[k] - half)) - (e[k] + e[js] / 2) for k in decisive)
        if dev[js] != 0
        else -math.inf
    )
    abs_sum = sum(abs(float(v)) for v in y)
    return RefMetrics(
        steady_state=y_inf,
        steady_tol=inf_tol,
        peak_lag=js,
        peak_value=y[js],
        peak_value_tol=float(bound[js]),
        peak_margin=peak_margin,
        half_life=hl.lags,
        half_life_margin=half_margin,
        cumulative=sum(y, Fraction(0)),
        cumulative_tol=float(np.sum(bound)) + gamma(n) * abs_sum,  # plan: sum E + gamma_H sum|y|
    )


def reference_metrics(
    p: Params, preset: str, persistence: float | None = None, horizon: int = H, beta: float = BETA
) -> dict[str, RefMetrics]:
    ref = exact_irf(p, preset, persistence, horizon, beta)
    bounds = irf_bounds(p, preset, persistence, horizon, beta)
    pi_s, r_s = exact_steady(p, preset)
    tol_pi, tol_r = steady_tols(p, preset)
    infs = {
        "output_gap": (Fraction(0), 0.0),
        "inflation_gap": (pi_s, tol_pi),
        "rate_gap": (r_s, tol_r),
        "unemployment_gap": (Fraction(0), 0.0),
    }
    return {name: series_metrics(ref[name], bounds[name], *infs[name]) for name in SERIES}


METRIC_PARAMS = [DEFAULT, PHI_X_ZERO]


@pytest.mark.parametrize("p", METRIC_PARAMS)
@pytest.mark.parametrize("preset", PRESET_IDS)
def test_peak_half_life_and_cumulative_of_the_irfs(p: Params, preset: str) -> None:
    out = irf(p, preset)
    infs = {
        "output_gap": 0.0,
        "inflation_gap": out.steady_state_inflation_gap,
        "rate_gap": out.steady_state_rate_gap,
        "unemployment_gap": 0.0,
    }
    for name, m in reference_metrics(p, preset).items():
        y = arr(getattr(out, name))
        # Margins are asserted: a case without margin is a finding, never a reason to loosen.
        assert m.peak_margin > 0, (preset, name, "peak lag has no margin", m.peak_margin)
        assert m.half_life_margin > 0, (preset, name, "half-life has no margin")
        pk = study.peak(y, infs[name])
        assert pk.lag == m.peak_lag, (preset, name)
        assert err(pk.value, m.peak_value) <= m.peak_value_tol, (preset, name)
        assert study.half_life(y, infs[name]).lags == m.half_life, (preset, name)
        assert err(study.cumulative(y), m.cumulative) <= m.cumulative_tol, (preset, name)


# --- I4 and D5: the sacrifice ratio --------------------------------------------------------


def cost_push_path(
    preset: str, persistence: float | None = None, horizon: int = H
) -> list[Fraction]:
    """s_j at lags 0..H-1: rho^j for a cost-push preset (shock at period 1), else 0."""
    if kind_of(preset) != C:
        return [Fraction(0)] * horizon
    r = Fraction(rho_of(preset, persistence))
    return [r**j for j in range(horizon)]


SR_PRESETS_DEFINED_AT_DEFAULTS = [
    pr for pr in PRESET_IDS if pr not in (f"{D}.permanent", f"{F}.permanent")
]
PROVED = [pr for pr in SR_PRESETS_DEFINED_AT_DEFAULTS if pr != f"{C}.persistent"]


@pytest.mark.parametrize("p", [DEFAULT, ALT_Q, NON_DYADIC])
@pytest.mark.parametrize("preset", PRESET_IDS)
def test_i4_telescoped_phillips_curve_on_every_window(p: Params, preset: str) -> None:
    # pi_k - pi_i = kappa sum_{(i,k]} x + sum_{(i,k]} s for every 0 <= i < k <= H-1 (exact).
    kappa = Fraction(p[1])
    ref = exact_irf(p, preset)
    x, pi, s = ref["output_gap"], ref["inflation_gap"], cost_push_path(preset)
    cx, cs = [Fraction(0)], [Fraction(0)]
    for j in range(H):
        cx.append(cx[-1] + x[j])
        cs.append(cs[-1] + s[j])
    for i in range(H):
        for k in range(i + 1, H):
            assert pi[k] - pi[i] == kappa * (cx[k + 1] - cx[i + 1]) + (cs[k + 1] - cs[i + 1])


def test_d5_where_sr_is_defined_at_the_defaults_and_equals_one_over_kappa() -> None:
    # D5: SR = 1/kappa exactly for every demand, fiscal and monetary preset and one-off
    # cost-push wherever defined; persistent cost-push adds sum_{(p,q]} s. Permanent demand
    # and fiscal: pi rises monotonically (asserted), so no trough and SR is null.
    kappa = Fraction(DEFAULT[1])
    for preset in PRESET_IDS:
        ref = exact_irf(DEFAULT, preset)
        x, pi = ref["output_gap"], ref["inflation_gap"]
        sr = ref_sacrifice(x, pi)
        if preset in PROVED:
            assert sr.value == 1 / kappa, preset
        elif preset == f"{C}.persistent":
            assert sr.peak_lag is not None
            assert sr.trough_lag is not None
            p_, q_ = sr.peak_lag, sr.trough_lag
            s = cost_push_path(preset)
            assert sr.value == (1 + sum(s[p_ + 1 : q_ + 1]) / (pi[p_] - pi[q_])) / kappa
            assert sr.value != 1 / kappa
        else:
            assert all(pi[j + 1] > pi[j] for j in range(H - 1)), preset  # monotone rise
            assert sr.value is None, preset


def sr_reference(
    p: Params, preset: str, persistence: float | None = None, horizon: int = H
) -> tuple[RefSr, float, float, float]:
    """(exact SR, value tolerance, p margin, q margin) from the exact IRF and 2E bounds.

    Tolerance (plan, "Tolerances", SR): first-order quotient bound |dN|/|D| + |N| |dD| / D^2
    with dN = sum_{(p,q]} 2E^x_j + gamma_{q-p} sum |x_j| and dD = 2E^pi_p + 2E^pi_q + u |D|,
    doubled for second order (dD < D/10 asserted), plus 2u |SR| for the division. Margins:
    p beats every other lag by more than both bounds; q likewise among the lags after p.
    """
    ref = exact_irf(p, preset, persistence, horizon)
    b = irf_bounds(p, preset, persistence, horizon)
    x, pi = ref["output_gap"], ref["inflation_gap"]
    sr = ref_sacrifice(x, pi)
    if sr.value is None or sr.peak_lag is None or sr.trough_lag is None:
        return sr, math.inf, -math.inf, -math.inf
    p_, q_ = sr.peak_lag, sr.trough_lag
    eb, pb = b["output_gap"], b["inflation_gap"]
    num = -sum(x[p_ + 1 : q_ + 1], Fraction(0))
    den = pi[p_] - pi[q_]
    d_n = float(np.sum(eb[p_ + 1 : q_ + 1])) + gamma(q_ - p_) * sum(
        abs(float(v)) for v in x[p_ + 1 : q_ + 1]
    )
    d_d = float(pb[p_] + pb[q_]) + U * abs(float(den))
    assert d_d < float(den) / 10  # first order is valid
    tol = 2 * (d_n / abs(float(den)) + abs(float(num)) * d_d / float(den) ** 2)
    tol += 2 * U * abs(float(sr.value))
    p_margin = min(float(pi[p_] - pi[k]) - float(pb[p_] + pb[k]) for k in range(horizon) if k != p_)
    q_margin = min(
        (float(pi[k] - pi[q_]) - float(pb[q_] + pb[k]) for k in range(p_ + 1, horizon) if k != q_),
        default=math.inf,
    )
    return sr, tol, p_margin, q_margin


def study_sr(p: Params, preset: str, persistence: float | None = None, horizon: int = H) -> Any:
    out = study.impulse_responses(economy(p), preset, persistence, horizon)
    b = irf_bounds(p, preset, persistence, horizon)
    return study.sacrifice_ratio(
        arr(out.output_gap), arr(out.inflation_gap), b["output_gap"], b["inflation_gap"]
    )


SR_FLOAT_CASES = (
    [(DEFAULT, pr) for pr in SR_PRESETS_DEFINED_AT_DEFAULTS]
    + [(ALT_Q, f"{D}.permanent"), (ALT_Q, f"{F}.permanent")]
    + [(NON_DYADIC, f"{M}.one_off"), (NON_DYADIC, f"{D}.one_off")]
)


@pytest.mark.parametrize(("p", "preset"), SR_FLOAT_CASES)
def test_d5_float_sr_matches_the_exact_value_and_its_periods(p: Params, preset: str) -> None:
    sr, tol, p_margin, q_margin = sr_reference(p, preset)
    assert sr.value is not None
    if preset in PROVED or preset.endswith(".permanent"):
        assert sr.value == 1 / Fraction(p[1]), preset  # D5, exact
    assert p_margin > 0, (preset, "p has no margin")  # a finding if it fails
    assert q_margin > 0, (preset, "q has no margin")
    got = study_sr(p, preset)
    assert (got.peak_lag, got.trough_lag) == (sr.peak_lag, sr.trough_lag), preset
    assert got.value is not None
    assert got.reason is None
    assert err(got.value, sr.value) <= tol, preset


@pytest.mark.parametrize("preset", [f"{D}.permanent", f"{F}.permanent"])
@pytest.mark.parametrize("horizon", [H, 400])
def test_d5_sr_is_null_with_a_reason_for_permanent_demand_and_fiscal_at_the_defaults(
    preset: str, horizon: int
) -> None:
    # Exact pi rises at every lag, so pi_p - pi_q < 0 for any p < q; the float D is then at
    # most 2E^pi_p + 2E^pi_q, below twice its bound, even on H = 400's float plateau (where the
    # float pi can jitter and a float "trough" may appear): null, never a noise SR.
    pi = exact_irf(DEFAULT, preset, None, horizon)["inflation_gap"]
    assert all(pi[j + 1] > pi[j] for j in range(horizon - 1))
    got = study_sr(DEFAULT, preset, None, horizon)
    assert got.value is None
    assert isinstance(got.reason, str)
    assert got.reason.strip()


# --- Asymptotic half-life (plan D4) --------------------------------------------------------


def decimal_half_life(r: Decimal) -> Decimal:
    with localcontext() as ctx:
        ctx.prec = 50
        return Decimal(2).ln() / -r.ln()


def asymptotic_tol(value: float, r: float, r_tol: float) -> float:
    """|d/dr (ln 2 / -ln r)| = ln 2 / (r ln^2 r) times r's absolute error, plus 2 gamma_4
    relative for ln 2, the log (libm, within 1 ulp), the negation and the division."""
    return math.log(2) / (r * math.log(r) ** 2) * r_tol + 2 * gamma(4) * abs(value)


@pytest.mark.parametrize(
    ("p", "preset", "persistence"),
    [
        (DEFAULT, "demand.one_off", None),  # r = rho(A) ~ 0.843
        (DEFAULT, "monetary.persistent", 0.5),  # 0.5 < rho(A): r = rho(A)
        (DEFAULT, "cost_push.persistent", 0.9),  # 0.9 > rho(A): r = 0.9 exactly
        (PHI_X_ZERO, "fiscal.one_off", None),  # r = q = 3/4
        (ZERO_TD, "demand.persistent", 0.5),  # rho(A) = 0: r = 0.5, ln 2 / ln 2 = 1
    ],
)
def test_asymptotic_half_life_is_ln2_over_minus_ln_r(
    p: Params, preset: str, persistence: float | None
) -> None:
    radius = max(abs(v) for v in decimal_eigenvalues(p))
    rho = Decimal(rho_of(preset, persistence))
    r = max(radius, rho)
    ref = float(decimal_half_life(r))
    r_tol = 0.0 if r == rho else eigen_tol(p)  # rho is an exact input; else 3.3's bound
    got = study.asymptotic_half_life(economy(p), preset, persistence)
    assert got is not None
    assert abs(got - ref) <= asymptotic_tol(ref, float(r), r_tol)


def test_asymptotic_half_life_is_null_when_r_is_zero() -> None:
    # T = D = 0 (both eigenvalues 0) and a one-off shock (rho_shock = 0): r = 0.
    for preset in ONE_OFF:
        assert study.asymptotic_half_life(economy(ZERO_TD), preset, None) is None


@pytest.mark.parametrize("preset", [f"{D}.permanent", f"{M}.permanent"])
def test_asymptotic_half_life_of_a_permanent_shock_uses_the_spectral_radius(preset: str) -> None:
    # The deviation from the new steady state obeys z_j = A z_{j-1} once the drive is constant
    # (3.3 R4), so it decays at rho(A); the shock's own rho = 1 leaves no deviation of its own.
    # (Plan reading flagged to the caller: the literal max(rho(A), 1) = 1 gives ln 2 / 0.)
    r = max(abs(v) for v in decimal_eigenvalues(DEFAULT))
    ref = float(decimal_half_life(r))
    got = study.asymptotic_half_life(economy(DEFAULT), preset, None)
    assert got is not None
    assert abs(got - ref) <= asymptotic_tol(ref, float(r), eigen_tol(DEFAULT))


def test_asymptotic_half_life_is_null_when_r_rounds_to_one_at_the_boundary() -> None:
    # One ulp inside the stability boundary kappa a phi_pi < 2 (1 - a phi_x) at a = 1,
    # kappa = 0.5, phi_x = 0.5 (so phi_pi < 2): exactly stable, but the float spectral radius
    # rounds to 1, and ln 2 / (-ln r) cannot be stated (study.py's r >= 1 branch).
    e = sim.Nk3Economy(a=1.0, kappa=0.5, phi_pi=math.nextafter(2.0, 0.0), phi_x=0.5, beta=2.0)
    assert sim.is_stable_exact(e)
    assert max(abs(v) for v in sim.eigenvalues(e)) >= 1.0  # precondition: rounds to 1
    assert study.asymptotic_half_life(e, "demand.one_off") is None
