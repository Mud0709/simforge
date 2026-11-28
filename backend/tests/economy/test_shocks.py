"""Shared Economy Lab shock paths (roadmap 3.1, slice 1; plan D4, seam 1).

Evidence kinds, kept separate:

* **Exact references** - the path size * rho^(t - s) computed in exact rational arithmetic
  (``fractions.Fraction`` of the float inputs), never from the code under test.
* **Rounding bounds** - for a general rho the path is built by repeated multiplication, so
  entry n = t - s carries at most n roundings: relative error <= gamma_n (Higham 2002, §3.1).
  Tests use twice that first-order bound (plan, "Tolerances").
* **Schema refusals** - the strict boundary of ``ShockProfile``.
"""

from __future__ import annotations

from fractions import Fraction

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.economy.shocks import ShockProfile, shock_path

U = 2.0**-53  # unit roundoff of float64


def gamma(k: int) -> float:
    """gamma_k = k u / (1 - k u), the bound on k accumulated relative roundings."""
    return k * U / (1 - k * U)


def exact_path(size: float, start: int, rho: float, horizon: int) -> list[Fraction]:
    """size * rho^(t - start) for t >= start, 0 before; periods 0..horizon, exact."""
    a, r = Fraction(size), Fraction(rho)
    return [a * r ** (t - start) if t >= start else Fraction(0) for t in range(horizon + 1)]


# --- Exact cases: rho in {0, 1/2, 1} gives float-exact paths -------------------------------


@pytest.mark.parametrize("rho", [0.0, 0.5, 1.0])
@pytest.mark.parametrize(("size", "start", "horizon"), [(10.0, 5, 40), (-3.0, 1, 1), (7.0, 1, 60)])
def test_path_equals_exact_rational_path(rho: float, size: float, start: int, horizon: int) -> None:
    # Tolerance 0: size * (1/2)^n is a power-of-two scaling of a float (exact while no
    # underflow; here n <= 60), and rho in {0, 1} multiplies exactly, so every entry is
    # representable and repeated multiplication commits no rounding at all.
    got = shock_path(ShockProfile(size=size, start_period=start, persistence=rho), horizon)
    assert isinstance(got, np.ndarray)
    assert got.dtype == np.float64
    assert got.shape == (horizon + 1,)
    ref = exact_path(size, start, rho, horizon)
    assert [Fraction(float(x)) for x in got] == ref


def test_zero_before_start_and_size_at_start() -> None:
    got = shock_path(ShockProfile(size=4.0, start_period=3, persistence=0.7), 10)
    assert list(got[:3]) == [0.0, 0.0, 0.0]
    assert got[3] == 4.0  # the impact entry is the size itself, no rounding


def test_one_off_shock_lasts_one_period() -> None:
    got = shock_path(ShockProfile(size=2.5, start_period=2, persistence=0.0), 6)
    assert list(got) == [0.0, 0.0, 2.5, 0.0, 0.0, 0.0, 0.0]


def test_permanent_shock_stays_at_size() -> None:
    got = shock_path(ShockProfile(size=-9.0, start_period=1, persistence=1.0), 400)
    assert got[0] == 0.0
    assert np.all(got[1:] == -9.0)


@pytest.mark.parametrize("rho", [0.9, 0.5000001, 0.3, 0.999])
def test_general_persistence_within_repeated_multiplication_bound(rho: float) -> None:
    # Bound: entry n = t - s is size * rho multiplied n times in floats, so its relative
    # error is at most gamma_n (one rounding per product); tested at twice gamma_n, the
    # plan's second-order margin (n u <= 400 u, negligible).
    size, start, horizon = 1234.5, 4, 400
    got = shock_path(ShockProfile(size=size, start_period=start, persistence=rho), horizon)
    ref = exact_path(size, start, rho, horizon)
    for t in range(horizon + 1):
        if t < start:
            assert got[t] == 0.0
            continue
        n = t - start
        err = abs(Fraction(float(got[t])) - ref[t])
        assert err <= Fraction(2 * gamma(n)) * abs(ref[t]), (t, float(err))


# --- Schema boundary ------------------------------------------------------------------------


def test_profile_fields_round_trip() -> None:
    p = ShockProfile(size=-5.0, start_period=1, persistence=0.25)
    assert (p.size, p.start_period, p.persistence) == (-5.0, 1, 0.25)


@pytest.mark.parametrize(
    "bad",
    [
        {"size": 1.0, "start_period": 0, "persistence": 0.5},  # period 0 is the steady state
        {"size": 1.0, "start_period": -1, "persistence": 0.5},
        {"size": 1.0, "start_period": 1, "persistence": -0.1},
        {"size": 1.0, "start_period": 1, "persistence": 1.0000001},
        {"size": float("nan"), "start_period": 1, "persistence": 0.5},
        {"size": float("inf"), "start_period": 1, "persistence": 0.5},
        {"size": 1.0, "start_period": 1, "persistence": float("nan")},
        {"size": 1.0, "start_period": 1, "persistence": 0.5, "extra": 1},
    ],
)
def test_profile_rejects_out_of_domain_inputs(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        ShockProfile(**bad)  # type: ignore[arg-type]


def test_profile_is_immutable() -> None:
    p = ShockProfile(size=1.0, start_period=1, persistence=0.5)
    with pytest.raises(ValidationError):
        p.size = 2.0  # type: ignore[misc]
