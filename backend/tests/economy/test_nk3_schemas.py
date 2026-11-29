"""Three-equation NK model: request schema refusals (roadmap 3.3, slice 2; plan D3, D5).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input must raise ``pydantic.ValidationError`` whose message names the
number the user has to change (the bound, or the offending value). Numbers are read out of
the message by a regex (``names_number`` of 3.2) and compared with the plan's values.

Interface the builder must implement (``simforge.economy.nk3.schemas``; the rest is at the
top of ``test_nk3_checks.py``):

* ``MAX_SHOCKS = 4``, ``MAX_SHOCK_SIZE = 100.0``, ``MAX_HORIZON = 400``,
  ``MAX_COST_PUSH_PERSISTENCE = 0.9``;
* ``Nk3Parameters(StrictModel)``: ``a`` in [0.01, 5] (default 1), ``kappa`` in [0.01, 5]
  (0.5), ``phi_pi`` in [0.01, 5] (0.5; 0 or below refused with a message saying "unit root"),
  ``phi_x`` in [0, 5] (0.5), ``beta`` in [0.5, 10] (2);
* ``Nk3Shock(StrictModel)``: ``kind`` one of ``"demand"``, ``"fiscal"``, ``"monetary"``,
  ``"cost_push"``; ``profile: ShockProfile`` (shared, unchanged); ``|size| <= 100``; for
  ``cost_push`` persistence <= 0.9;
* ``Nk3Request(StrictModel)``: ``parameters``, ``shocks`` (at most 4; default one demand
  shock +1, persistence 0.8, at period 5), ``horizon`` in [1, 400] (default above 5),
  ``save_experiment: bool``; every shock starts in [1, H - 1].
Stability (kappa a phi_pi < 2 (1 - a phi_x)) is the model's refusal, not the schema's
(``test_nk3_checks.py``), so unstable sets inside the box validate here.
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.nk3.schemas import Nk3Parameters, Nk3Request, Nk3Shock
from simforge.economy.shocks import ShockProfile
from tests.economy.test_ad_as_schemas import names_number

D, F, M, C = "demand", "fiscal", "monetary", "cost_push"
NAMES = ("a", "kappa", "phi_pi", "phi_x", "beta")


def shock(kind: str = D, size: float = 1.0, start: int = 5, rho: float = 0.8) -> dict[str, Any]:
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
        Nk3Request.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    """The errors whose location mentions ``name``."""
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


def all_messages(err: ValidationError) -> str:
    return " ".join(e["msg"] for e in err.errors())


# --- Defaults (plan D3) ---------------------------------------------------------------------


def test_defaults_are_the_plans() -> None:
    p = Nk3Parameters()
    # a = 1, kappa = 0.5 (round numbers), phi_pi = phi_x = 0.5 (Taylor's 1993 coefficients in
    # real-rate form), beta = 2 (the later Okun rule of thumb): all illustrative (D3).
    assert (p.a, p.kappa, p.phi_pi, p.phi_x, p.beta) == (1.0, 0.5, 0.5, 0.5, 2.0)
    r = Nk3Request()
    (s,) = r.shocks
    assert s.kind == D
    assert (s.profile.size, s.profile.start_period, s.profile.persistence) == (1.0, 5, 0.8)
    assert r.horizon > 5  # the default shock must be inside the default horizon


# --- Non-finite values and unknown fields ---------------------------------------------------


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", NAMES)
def test_non_finite_parameter_is_refused_and_named(field: str, bad: float) -> None:
    err = refusal(request({field: bad}))
    assert located(err, field), err.errors()


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", ["size", "persistence"])
@pytest.mark.parametrize("kind", [D, M, C])
def test_non_finite_shock_value_is_refused_and_named(kind: str, field: str, bad: float) -> None:
    s = shock(kind=kind, rho=0.5)
    s["profile"][field] = bad
    err = refusal(request(shocks=[s]))
    assert located(err, field), err.errors()


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
@pytest.mark.parametrize("where", ["phi_pi", "size"])
def test_non_finite_values_in_json_are_refused(where: str, literal: str) -> None:
    # The wire format: JSON's NaN / Infinity extensions must not slip through.
    if where == "phi_pi":
        body = '{"parameters": {"phi_pi": ' + literal + '}, "horizon": 40}'
    else:
        body = (
            '{"shocks": [{"kind": "demand", "profile": {"size": ' + literal + ", "
            '"start_period": 2, "persistence": 0.5}}], "horizon": 40}'
        )
    with pytest.raises(ValidationError):
        Nk3Request.model_validate_json(body)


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


@pytest.mark.parametrize("kind", ["supply", "technology", "Monetary", "cost-push"])
def test_unknown_shock_kind_is_refused(kind: str) -> None:
    err = refusal(request(shocks=[shock(kind=kind)]))
    assert located(err, "kind"), err.errors()


# --- Parameters (plan D3) -------------------------------------------------------------------

OUTSIDE = [
    ("a", 0.009, 0.01),
    ("a", 0.0, 0.01),
    ("a", -1.0, 0.01),
    ("a", 5.01, 5.0),
    ("kappa", 0.009, 0.01),
    ("kappa", 0.0, 0.01),
    ("kappa", 5.01, 5.0),
    ("phi_pi", 0.009, 0.01),
    ("phi_pi", 5.01, 5.0),
    ("phi_x", -0.01, 0.0),
    ("phi_x", 5.01, 5.0),
    ("beta", 0.49, 0.5),
    ("beta", 10.01, 10.0),
]


@pytest.mark.parametrize(("field", "value", "bound"), OUTSIDE)
def test_parameter_outside_its_range_is_refused_naming_the_bound(
    field: str, value: float, bound: float
) -> None:
    err = refusal(request({field: value}))
    errs = located(err, field)
    assert errs, err.errors()
    # rel 1e-12: the bound is a literal of the plan, written as such (0.01, 0.5, 5, 10).
    assert any(names_number(e["msg"], bound, rel=1e-12) for e in errs), errs


@pytest.mark.parametrize("value", [0.0, -0.5])
def test_phi_pi_at_or_below_zero_is_refused_as_a_unit_root(value: float) -> None:
    # D3: "phi_pi must be positive: at 0 inflation never returns to target (a unit root)".
    err = refusal(request({"phi_pi": value}))
    errs = located(err, "phi_pi")
    assert errs, err.errors()
    assert any("unit root" in e["msg"] for e in errs), errs


@pytest.mark.parametrize(
    "parameters",
    [
        {"a": 0.01, "kappa": 0.01, "phi_pi": 0.01, "phi_x": 0.0, "beta": 0.5},
        {"a": 5.0, "kappa": 5.0, "phi_pi": 5.0, "phi_x": 5.0, "beta": 10.0},  # unstable: the
        # model refuses it (D4), the schema does not
        {"a": 0.01, "kappa": 5.0, "phi_pi": 5.0, "phi_x": 5.0, "beta": 2.0},
    ],
)
def test_parameters_at_the_bounds_are_accepted(parameters: dict[str, Any]) -> None:
    Nk3Request.model_validate(request(parameters))


# --- Horizon (plan D3) ----------------------------------------------------------------------


@pytest.mark.parametrize(("horizon", "bound"), [(0, 1), (401, 400)])
def test_horizon_outside_its_range_is_refused_naming_the_bound(horizon: int, bound: int) -> None:
    err = refusal(request(shocks=[], horizon=horizon))
    errs = located(err, "horizon")
    assert errs, err.errors()
    assert any(names_number(e["msg"], bound, rel=0) for e in errs), errs


@pytest.mark.parametrize("horizon", [1, 400])
def test_horizon_at_its_bounds_is_accepted(horizon: int) -> None:
    Nk3Request.model_validate(request(shocks=[], horizon=horizon))


# --- Shock size (plan D3: |size| <= 100) ----------------------------------------------------


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("size", [100.5, -100.5, 1e4])
def test_shock_larger_than_100_is_refused_naming_the_bound(kind: str, size: float) -> None:
    err = refusal(request(shocks=[shock(kind=kind, size=size, rho=0.5)]))
    assert names_number(all_messages(err), 100.0, rel=1e-12), err.errors()


@pytest.mark.parametrize("kind", [D, F, M, C])
@pytest.mark.parametrize("size", [100.0, -100.0, 0.0])
def test_shock_of_size_at_most_100_is_accepted(kind: str, size: float) -> None:
    rho = 0.9 if kind == C else 1.0
    Nk3Request.model_validate(request(shocks=[shock(kind=kind, size=size, rho=rho)]))


# --- Persistence (shared ShockProfile, and the cost-push cap of D3) -------------------------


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
    Nk3Request.model_validate(request(shocks=[shock(kind=kind, rho=rho)]))


@pytest.mark.parametrize("rho", [1.0, 0.999999, 0.95, 0.9000001])
def test_cost_push_persistence_above_the_cap_is_refused_naming_the_cap(rho: float) -> None:
    # D3 (3.2's cap and reason): a permanent cost-push leaves x* = -s / kappa forever.
    err = refusal(request(shocks=[shock(kind=C, size=2.0, rho=rho)]))
    assert names_number(all_messages(err), 0.9, rel=1e-12), err.errors()


@pytest.mark.parametrize("rho", [0.0, 0.5, 0.9])
def test_cost_push_persistence_up_to_the_cap_is_accepted(rho: float) -> None:
    Nk3Request.model_validate(request(shocks=[shock(kind=C, size=2.0, rho=rho)]))


def test_the_cap_is_checked_on_every_shock_not_only_the_first() -> None:
    err = refusal(request(shocks=[shock(kind=D, rho=1.0), shock(kind=C, start=3, rho=1.0)]))
    assert names_number(all_messages(err), 0.9, rel=1e-12), err.errors()


# --- Shocks: start, count (plan D3: start in [1, H - 1], at most 4) -------------------------


def test_shock_starting_at_period_0_is_refused_naming_the_bound() -> None:
    # Period 0 is the steady state the paths start from (all zero, r_0 = 0), so start >= 1.
    err = refusal(request(shocks=[shock(start=0)]))
    errs = located(err, "start_period")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 1, rel=0) for e in errs), errs


@pytest.mark.parametrize("start", [40, 41, 400])
def test_shock_starting_at_or_after_the_horizon_is_refused_naming_both(start: int) -> None:
    err = refusal(request(shocks=[shock(), shock(kind=M, start=start)], horizon=40))
    msgs = all_messages(err)
    assert names_number(msgs, start, rel=0), msgs
    assert names_number(msgs, 40, rel=0), msgs


def test_shock_starting_just_before_the_horizon_is_accepted() -> None:
    Nk3Request.model_validate(request(shocks=[shock(start=39)], horizon=40))


def test_horizon_1_admits_no_shock() -> None:
    err = refusal(request(shocks=[shock(start=1)], horizon=1))
    assert names_number(all_messages(err), 1, rel=0), err.errors()


def test_five_shocks_are_refused_naming_the_limit() -> None:
    err = refusal(request(shocks=[shock(start=k) for k in range(1, 6)]))
    errs = located(err, "shocks")
    assert errs, err.errors()
    assert any(names_number(e["msg"], 4, rel=0) for e in errs), errs


def test_four_shocks_of_every_kind_are_accepted() -> None:
    kinds = [D, F, M, C]
    r = Nk3Request.model_validate(
        request(shocks=[shock(kind=k, start=i + 1, rho=0.5) for i, k in enumerate(kinds)])
    )
    assert [s.kind for s in r.shocks] == kinds


def test_no_shock_is_accepted() -> None:
    assert Nk3Request.model_validate(request(shocks=[])).shocks == []


def test_shock_wraps_the_shared_profile() -> None:
    s = Nk3Shock(kind=F, profile=ShockProfile(size=-3.0, start_period=2, persistence=0.5))
    assert isinstance(s.profile, ShockProfile)
    assert (s.kind, s.profile.size) == (F, -3.0)
