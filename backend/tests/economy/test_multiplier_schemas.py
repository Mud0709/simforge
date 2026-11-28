"""Keynesian dynamic multiplier: request schema refusals (roadmap 3.1, slice 2; plan D2, D4).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input must raise ``pydantic.ValidationError`` whose message names the
number the user has to change (the bound, or the offending value). Numbers are read out of
the message by a regex and compared with hand-worked values, so the exact wording is free.

The interface assumed here is described at the top of ``test_multiplier_checks.py``.
"""

from __future__ import annotations

import math
import re
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.multiplier.schemas import (
    MultiplierParameters,
    MultiplierRequest,
    MultiplierShock,
)
from simforge.economy.shocks import ShockProfile

G, T, P = "government_spending", "lump_sum_tax", "private_demand"
PARAM_FIELDS = (
    "mpc",
    "tax_rate",
    "import_propensity",
    "autonomous_consumption",
    "investment",
    "government_spending",
    "exports",
    "lump_sum_tax",
)
MINUS = "\N{MINUS SIGN}"
_NUMBER = re.compile("[-" + MINUS + r"]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?")


def numbers_in(message: str) -> list[float]:
    """Every decimal number written in ``message`` (a Unicode minus counts as a sign)."""
    return [float(x.replace(MINUS, "-")) for x in _NUMBER.findall(message)]


def names_number(message: str, target: float, rel: float = 1e-3) -> bool:
    """``message`` writes ``target`` to 3 significant figures or better (rel 1e-3: any
    sensible format, e.g. ``:.4g`` or ``:g``, of a hand-worked value), sign ignored."""
    return any(math.isclose(abs(x), abs(target), rel_tol=rel) for x in numbers_in(message))


def shock(kind: str = G, size: float = 10.0, start: int = 5, rho: float = 1.0) -> dict[str, Any]:
    return {
        "kind": kind,
        "profile": {"size": size, "start_period": start, "persistence": rho},
    }


def request(
    parameters: dict[str, Any] | None = None,
    shocks: list[dict[str, Any]] | None = None,
    horizon: int = 40,
) -> dict[str, Any]:
    return {
        "parameters": parameters or {},
        "shocks": [shock()] if shocks is None else shocks,
        "horizon": horizon,
    }


def refusal(payload: dict[str, Any]) -> ValidationError:
    with pytest.raises(ValidationError) as info:
        MultiplierRequest.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    """The errors whose location mentions ``name``."""
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


# --- Defaults (plan D10) --------------------------------------------------------------------


def test_defaults_are_the_pages_illustrative_economy() -> None:
    p = MultiplierParameters()
    assert (p.mpc, p.tax_rate, p.import_propensity) == (0.8, 0.2, 0.1)
    assert (p.autonomous_consumption, p.investment, p.government_spending) == (50, 150, 200)
    assert (p.exports, p.lump_sum_tax) == (0, 0)
    r = MultiplierRequest()
    assert len(r.shocks) == 1
    (s,) = r.shocks
    assert s.kind == G
    assert (s.profile.size, s.profile.start_period, s.profile.persistence) == (10, 5, 1)
    assert r.horizon > 5  # the default shock must be inside the default horizon


# --- Non-finite values and unknown fields ---------------------------------------------------


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", PARAM_FIELDS)
def test_non_finite_parameter_is_refused_and_named(field: str, bad: float) -> None:
    err = refusal(request({field: bad}))
    assert located(err, field), err.errors()


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", ["size", "persistence"])
def test_non_finite_shock_value_is_refused_and_named(field: str, bad: float) -> None:
    s = shock()
    s["profile"][field] = bad
    err = refusal(request(shocks=[s]))
    assert located(err, field), err.errors()


def test_non_finite_values_in_json_are_refused() -> None:
    # The wire format: JSON's NaN / Infinity extensions must not slip through.
    for literal in ("NaN", "Infinity", "-Infinity"):
        body = '{"parameters": {"mpc": ' + literal + '}, "horizon": 40}'
        with pytest.raises(ValidationError):
            MultiplierRequest.model_validate_json(body)


@pytest.mark.parametrize(
    "where",
    ["request", "parameters", "shock", "profile"],
)
def test_unknown_field_is_refused_and_named(where: str) -> None:
    payload = request()
    if where == "request":
        payload["typo_field"] = 1
    elif where == "parameters":
        payload["parameters"] = {"typo_field": 1}
    elif where == "shock":
        payload["shocks"][0]["typo_field"] = 1
    else:
        payload["shocks"][0]["profile"]["typo_field"] = 1
    err = refusal(payload)
    assert located(err, "typo_field"), err.errors()


def test_unknown_shock_kind_is_refused() -> None:
    err = refusal(request(shocks=[shock(kind="monetary_policy")]))
    assert located(err, "kind"), err.errors()


# --- Bounds (plan D2, D4) -------------------------------------------------------------------

OUTSIDE = [
    ("mpc", -0.01, 0.0),
    ("mpc", 0.96, 0.95),
    ("tax_rate", -0.01, 0.0),
    ("tax_rate", 0.61, 0.6),
    ("import_propensity", -0.01, 0.0),
    ("import_propensity", 0.61, 0.6),
    ("autonomous_consumption", -1.0, 0.0),
    ("autonomous_consumption", 10001.0, 1e4),
    ("investment", -1.0, 0.0),
    ("investment", 10001.0, 1e4),
    ("government_spending", -1.0, 0.0),
    ("government_spending", 10001.0, 1e4),
    ("exports", -10001.0, -1e4),
    ("exports", 10001.0, 1e4),
    ("lump_sum_tax", -10001.0, -1e4),
    ("lump_sum_tax", 10001.0, 1e4),
]


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    field: str, value: float, bound: float
) -> None:
    err = refusal(request({field: value}))
    errs = located(err, field)
    assert errs, err.errors()
    # rel 1e-12: the bound is a literal of the plan, written exactly (0.95, 10000, -10000).
    assert any(names_number(e["msg"], bound, rel=1e-12) for e in errs), errs


@pytest.mark.parametrize(
    "parameters",
    [
        {"mpc": 0.95},  # c at its upper bound (k = 20 at tau = m = 0)
        {"mpc": 0.0, "import_propensity": 0.0},  # c = 0 needs m = 0 (b >= 0)
        {"tax_rate": 0.6},
        {"mpc": 0.95, "tax_rate": 0.0, "import_propensity": 0.6},
        {"autonomous_consumption": 1e4, "exports": -1e4},  # A = 350 > 0
        {"autonomous_consumption": 1e4, "lump_sum_tax": 1e4},  # A = 1e4 + 350 - 8000 > 0
        {"lump_sum_tax": -1e4},  # a net transfer
        {"investment": 0.0, "government_spending": 1e4},
    ],
)
def test_values_at_the_bounds_are_accepted(parameters: dict[str, Any]) -> None:
    MultiplierRequest.model_validate(request(parameters))


@pytest.mark.parametrize(("horizon", "bound"), [(0, 1), (401, 400)])
def test_horizon_outside_its_range_is_refused_naming_the_bound(horizon: int, bound: int) -> None:
    err = refusal(request(shocks=[], horizon=horizon))
    errs = located(err, "horizon")
    assert errs, err.errors()
    assert any(names_number(e["msg"], bound, rel=0) for e in errs), errs


def test_horizon_400_is_accepted() -> None:
    MultiplierRequest.model_validate(request(horizon=400))


@pytest.mark.parametrize("size", [10001.0, -10001.0])
def test_shock_larger_than_1e4_is_refused_naming_the_bound(size: float) -> None:
    err = refusal(request(shocks=[shock(size=size)]))
    assert any(names_number(e["msg"], 1e4, rel=1e-12) for e in err.errors()), err.errors()


@pytest.mark.parametrize("size", [1e4, -1e4])
def test_shock_of_size_1e4_is_accepted(size: float) -> None:
    MultiplierRequest.model_validate(request(shocks=[shock(size=size)]))


# --- b >= 0 (D2: induced imports come out of induced spending) ------------------------------


def test_negative_spending_propensity_is_refused_naming_both_numbers() -> None:
    # c = 0.5, tau = 0.2: c(1 - tau) = 0.4 < m = 0.45, so b = -0.05 < 0.
    err = refusal(request({"mpc": 0.5, "tax_rate": 0.2, "import_propensity": 0.45}))
    msgs = " ".join(e["msg"] for e in err.errors())
    assert names_number(msgs, 0.45), msgs
    assert names_number(msgs, 0.4), msgs


def test_spending_propensity_exactly_zero_is_accepted() -> None:
    # m = c(1 - tau) computed in floats: b = 0 exactly, the boundary of b >= 0.
    c, tau = 0.5, 0.6
    MultiplierRequest.model_validate(
        request({"mpc": c, "tax_rate": tau, "import_propensity": c * (1.0 - tau)})
    )
    MultiplierRequest.model_validate(
        request({"mpc": 0.5, "tax_rate": 0.0, "import_propensity": 0.5})
    )


# --- Baseline Y* > 0 ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("parameters", "a", "y_star"),
    [
        # A = 50 + 150 + 200 - 500 = -100, w = 0.46 (defaults): Y* = -217.39...
        ({"exports": -500.0}, -100.0, -100.0 / 0.46),
        # A = 400 - 0.8 * 1e4 = -7600: Y* = -16521.7...
        ({"lump_sum_tax": 1e4}, -7600.0, -7600.0 / 0.46),
    ],
)
def test_non_positive_baseline_output_is_refused_naming_the_number(
    parameters: dict[str, Any], a: float, y_star: float
) -> None:
    err = refusal(request(parameters))
    msgs = " ".join(e["msg"] for e in err.errors())
    assert names_number(msgs, y_star) or names_number(msgs, a), msgs


def test_baseline_output_exactly_zero_is_refused() -> None:
    # A = 50 + 150 + 200 - 400 - 0.8 * 0 = 0 exactly in floats, so Y* = 0: not > 0.
    err = refusal(request({"exports": -400.0}))
    assert err.errors()


# --- Shocks: start, count -------------------------------------------------------------------


def test_shock_starting_at_period_0_is_refused_naming_the_bound() -> None:
    # Period 0 is the pre-shock steady state (D4), so start >= 1.
    err = refusal(request(shocks=[shock(start=0)]))
    errs = located(err, "start_period")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 1, rel=0) for e in errs), errs


@pytest.mark.parametrize("start", [40, 41])
def test_shock_starting_at_or_after_the_horizon_is_refused_naming_both(start: int) -> None:
    err = refusal(request(shocks=[shock(), shock(kind=T, start=start)], horizon=40))
    msgs = " ".join(e["msg"] for e in err.errors())
    assert names_number(msgs, start, rel=0), msgs
    assert names_number(msgs, 40, rel=0), msgs


def test_shock_starting_just_before_the_horizon_is_accepted() -> None:
    MultiplierRequest.model_validate(request(shocks=[shock(start=39)], horizon=40))


def test_five_shocks_are_refused_naming_the_limit() -> None:
    err = refusal(request(shocks=[shock(start=k) for k in range(1, 6)]))
    errs = located(err, "shocks")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 4, rel=0) for e in errs), errs


def test_four_shocks_are_accepted() -> None:
    kinds = [G, T, P, G]
    r = MultiplierRequest.model_validate(
        request(shocks=[shock(kind=k, start=i + 1) for i, k in enumerate(kinds)])
    )
    assert [s.kind for s in r.shocks] == kinds


def test_shock_wraps_the_shared_profile() -> None:
    s = MultiplierShock(kind=T, profile=ShockProfile(size=-3.0, start_period=2, persistence=0.5))
    assert isinstance(s.profile, ShockProfile)
    assert (s.kind, s.profile.size) == (T, -3.0)
