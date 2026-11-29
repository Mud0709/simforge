"""AD-AS: request schema refusals (roadmap 3.2, slice 2; plan D3, D4).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input must raise ``pydantic.ValidationError`` whose message names the
number the user has to change (the bound, or the offending value). Numbers are read out of
the message by a regex and compared with the plan's values, so the exact wording is free.

Interface the builder must implement (``simforge.economy.ad_as.schemas``; the rest is at the
top of ``test_ad_as_checks.py``):

* ``MAX_SHOCKS = 4``, ``MAX_SHOCK_SIZE = 100.0`` (log points), ``MAX_HORIZON = 400``,
  ``MAX_COST_PUSH_PERSISTENCE = 0.9``;
* ``AdAsParameters(StrictModel)``: ``eta`` in [0.1, 5] (default 1), ``kappa`` in [0.01, 5]
  (default 0.5);
* ``AdAsShock(StrictModel)``: ``kind`` one of ``"demand"``, ``"fiscal"``, ``"monetary"``,
  ``"cost_push"``; ``profile: ShockProfile`` (shared, unchanged); ``|size| <= 100``; for
  ``cost_push`` persistence <= 0.9 (so a permanent cost-push shock is refused, D4);
* ``AdAsRequest(StrictModel)``: ``parameters``, ``shocks`` (at most 4; default one permanent
  +5 monetary shift at period 5), ``horizon`` in [1, 400], ``save_experiment: bool``; every
  shock starts in [1, H - 1].
"""

from __future__ import annotations

import math
import re
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.ad_as.schemas import AdAsParameters, AdAsRequest, AdAsShock
from simforge.economy.shocks import ShockProfile

D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
MINUS = "\N{MINUS SIGN}"
_NUMBER = re.compile("[-" + MINUS + r"]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?")


def numbers_in(message: str) -> list[float]:
    """Every decimal number written in ``message`` (a Unicode minus counts as a sign)."""
    return [float(x.replace(MINUS, "-")) for x in _NUMBER.findall(message)]


def names_number(message: str, target: float, rel: float = 1e-3) -> bool:
    """``message`` writes ``target`` to 3 significant figures or better (rel 1e-3: any
    sensible format, e.g. ``:.4g`` or ``:g``, of a hand-worked value), sign ignored."""
    return any(math.isclose(abs(x), abs(target), rel_tol=rel) for x in numbers_in(message))


def shock(kind: str = M, size: float = 5.0, start: int = 5, rho: float = 1.0) -> dict[str, Any]:
    return {"kind": kind, "profile": {"size": size, "start_period": start, "persistence": rho}}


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
        AdAsRequest.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    """The errors whose location mentions ``name``."""
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


def all_messages(err: ValidationError) -> str:
    return " ".join(e["msg"] for e in err.errors())


# --- Defaults (plan D3) ---------------------------------------------------------------------


def test_defaults_are_the_plans() -> None:
    p = AdAsParameters()
    assert (p.eta, p.kappa) == (1.0, 0.5)  # the quantity equation; phi = 2/3 (illustrative)
    r = AdAsRequest()
    (s,) = r.shocks
    assert s.kind == M
    assert (s.profile.size, s.profile.start_period, s.profile.persistence) == (5, 5, 1)
    assert r.horizon > 5  # the default shock must be inside the default horizon


# --- Non-finite values and unknown fields ---------------------------------------------------


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", ["eta", "kappa"])
def test_non_finite_parameter_is_refused_and_named(field: str, bad: float) -> None:
    err = refusal(request({field: bad}))
    assert located(err, field), err.errors()


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", ["size", "persistence"])
@pytest.mark.parametrize("kind", [D, C])
def test_non_finite_shock_value_is_refused_and_named(kind: str, field: str, bad: float) -> None:
    s = shock(kind=kind, rho=0.5)
    s["profile"][field] = bad
    err = refusal(request(shocks=[s]))
    assert located(err, field), err.errors()


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
@pytest.mark.parametrize("where", ["eta", "size"])
def test_non_finite_values_in_json_are_refused(where: str, literal: str) -> None:
    # The wire format: JSON's NaN / Infinity extensions must not slip through.
    if where == "eta":
        body = '{"parameters": {"eta": ' + literal + '}, "horizon": 40}'
    else:
        body = (
            '{"shocks": [{"kind": "demand", "profile": {"size": ' + literal + ", "
            '"start_period": 2, "persistence": 0.5}}], "horizon": 40}'
        )
    with pytest.raises(ValidationError):
        AdAsRequest.model_validate_json(body)


@pytest.mark.parametrize("where", ["request", "parameters", "shock", "profile"])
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


@pytest.mark.parametrize("kind", ["supply", "government_spending", "Monetary"])
def test_unknown_shock_kind_is_refused(kind: str) -> None:
    err = refusal(request(shocks=[shock(kind=kind)]))
    assert located(err, "kind"), err.errors()


# --- eta and kappa (plan D3) ----------------------------------------------------------------

OUTSIDE = [
    ("eta", 0.09, 0.1),
    ("eta", 0.0, 0.1),
    ("eta", -1.0, 0.1),
    ("eta", 5.01, 5.0),
    ("kappa", 0.009, 0.01),
    ("kappa", 0.0, 0.01),
    ("kappa", 5.01, 5.0),
]


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    field: str, value: float, bound: float
) -> None:
    err = refusal(request({field: value}))
    errs = located(err, field)
    assert errs, err.errors()
    # rel 1e-12: the bound is a literal of the plan, written as such (0.1, 0.01, 5).
    assert any(names_number(e["msg"], bound, rel=1e-12) for e in errs), errs


@pytest.mark.parametrize(
    "parameters",
    [
        {"eta": 0.1, "kappa": 0.01},  # eta kappa = 0.001: phi = 0.999 (slowest)
        {"eta": 5.0, "kappa": 5.0},  # eta kappa = 25: phi = 1/26 (fastest)
        {"eta": 0.1, "kappa": 5.0},
        {"eta": 5.0, "kappa": 0.01},
    ],
)
def test_parameters_at_the_bounds_are_accepted(parameters: dict[str, Any]) -> None:
    AdAsRequest.model_validate(request(parameters))


# --- Horizon (plan D3) ----------------------------------------------------------------------


@pytest.mark.parametrize(("horizon", "bound"), [(0, 1), (401, 400)])
def test_horizon_outside_its_range_is_refused_naming_the_bound(horizon: int, bound: int) -> None:
    err = refusal(request(shocks=[], horizon=horizon))
    errs = located(err, "horizon")
    assert errs, err.errors()
    assert any(names_number(e["msg"], bound, rel=0) for e in errs), errs


@pytest.mark.parametrize("horizon", [1, 400])
def test_horizon_at_its_bounds_is_accepted(horizon: int) -> None:
    AdAsRequest.model_validate(request(shocks=[], horizon=horizon))


# --- Shock size (plan D3: |size| <= 100 log points) -----------------------------------------


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("size", [100.5, -100.5, 1e4])
def test_shock_larger_than_100_is_refused_naming_the_bound(kind: str, size: float) -> None:
    rho = 0.5 if kind == C else 1.0
    err = refusal(request(shocks=[shock(kind=kind, size=size, rho=rho)]))
    assert names_number(all_messages(err), 100.0, rel=1e-12), err.errors()


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("size", [100.0, -100.0, 0.0])
def test_shock_of_size_at_most_100_is_accepted(kind: str, size: float) -> None:
    rho = 0.9 if kind == C else 1.0
    AdAsRequest.model_validate(request(shocks=[shock(kind=kind, size=size, rho=rho)]))


# --- Persistence (shared ShockProfile, and plan D4's cost-push cap) -------------------------


@pytest.mark.parametrize(("rho", "bound"), [(-0.1, 0.0), (1.01, 1.0)])
@pytest.mark.parametrize("kind", [D, F, M])
def test_persistence_outside_0_to_1_is_refused_naming_the_bound(
    kind: str, rho: float, bound: float
) -> None:
    err = refusal(request(shocks=[shock(kind=kind, rho=rho)]))
    errs = located(err, "persistence")
    assert errs, err.errors()
    assert any(names_number(e["msg"], bound, rel=0) for e in errs), errs


@pytest.mark.parametrize("rho", [0.0, 0.5, 0.999999, 1.0])
@pytest.mark.parametrize("kind", [D, F, M])
def test_any_persistence_up_to_1_is_accepted_for_demand_fiscal_monetary(
    kind: str, rho: float
) -> None:
    AdAsRequest.model_validate(request(shocks=[shock(kind=kind, rho=rho)]))


@pytest.mark.parametrize("rho", [1.0, 0.999999, 0.95, 0.9000001])
def test_cost_push_persistence_above_the_cap_is_refused_naming_the_cap(rho: float) -> None:
    # D4: cost-push rho <= 0.9 (its cumulative gap -a / (kappa (1 - rho)) explodes as rho -> 1;
    # at rho = 1 output never returns to potential). rho = 1, a permanent cost-push, included.
    err = refusal(request(shocks=[shock(kind=C, size=2.0, rho=rho)]))
    assert names_number(all_messages(err), 0.9, rel=1e-12), err.errors()


@pytest.mark.parametrize("rho", [0.0, 0.5, 0.9])
def test_cost_push_persistence_up_to_the_cap_is_accepted(rho: float) -> None:
    AdAsRequest.model_validate(request(shocks=[shock(kind=C, size=2.0, rho=rho)]))


def test_the_cap_is_checked_on_every_shock_not_only_the_first() -> None:
    err = refusal(request(shocks=[shock(kind=D, rho=1.0), shock(kind=C, start=3, rho=1.0)]))
    assert names_number(all_messages(err), 0.9, rel=1e-12), err.errors()


# --- Shocks: start, count (plan D3: start in [1, H - 1], at most 4) -------------------------


def test_shock_starting_at_period_0_is_refused_naming_the_bound() -> None:
    # Period 0 is the steady state the paths start from (x_0 = p_0 = 0), so start >= 1.
    err = refusal(request(shocks=[shock(start=0)]))
    errs = located(err, "start_period")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 1, rel=0) for e in errs), errs


@pytest.mark.parametrize("start", [40, 41, 400])
def test_shock_starting_at_or_after_the_horizon_is_refused_naming_both(start: int) -> None:
    err = refusal(request(shocks=[shock(), shock(kind=D, start=start)], horizon=40))
    msgs = all_messages(err)
    assert names_number(msgs, start, rel=0), msgs
    assert names_number(msgs, 40, rel=0), msgs


def test_shock_starting_just_before_the_horizon_is_accepted() -> None:
    AdAsRequest.model_validate(request(shocks=[shock(start=39)], horizon=40))


def test_horizon_1_admits_no_shock() -> None:
    # start in [1, H - 1] is empty at H = 1: any shock is refused, naming the horizon.
    err = refusal(request(shocks=[shock(start=1)], horizon=1))
    assert names_number(all_messages(err), 1, rel=0), err.errors()


def test_five_shocks_are_refused_naming_the_limit() -> None:
    err = refusal(request(shocks=[shock(start=k) for k in range(1, 6)]))
    errs = located(err, "shocks")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 4, rel=0) for e in errs), errs


def test_four_shocks_of_every_kind_are_accepted() -> None:
    kinds = [D, F, M, C]
    r = AdAsRequest.model_validate(
        request(shocks=[shock(kind=k, start=i + 1, rho=0.5) for i, k in enumerate(kinds)])
    )
    assert [s.kind for s in r.shocks] == kinds


def test_no_shock_is_accepted() -> None:
    assert AdAsRequest.model_validate(request(shocks=[])).shocks == []


def test_shock_wraps_the_shared_profile() -> None:
    s = AdAsShock(kind=C, profile=ShockProfile(size=-3.0, start_period=2, persistence=0.5))
    assert isinstance(s.profile, ShockProfile)
    assert (s.kind, s.profile.size) == (C, -3.0)
