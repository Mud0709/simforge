"""Monte Carlo of the NK model: request schema refusals (roadmap 3.6, slice 2; plan D2, D3, D8).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input raises ``pydantic.ValidationError`` located at, or naming, the field
to change, with the bound written in the message where the plan gives one (read by
``names_number``).

Interface the builder must implement (``simforge.economy.nk3_mc.schemas``):

* ``RandomShockSpec(kind, persistence, sigma)``: kind one of demand, fiscal, monetary,
  cost_push; persistence in [0, 0.95] (cost-push [0, 0.9]); sigma in (0, 10].
* ``MonteCarloRequest``: ``parameters: Nk3Parameters`` (3.3's, unchanged), ``shocks`` (1-4,
  distinct kinds; default one demand shock rho 0.8, sigma 1), ``horizon`` int in [2, 200]
  (default 40), ``n_paths`` int in [100, 20000] (default 2000), ``seed`` a strict int in
  [0, 2^53 - 1] (default 12345), ``save_experiment`` (default True); H N <= 10^6.
Stability is the model's refusal (3.3's exact check), so unstable sets validate here.
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_mc.schemas import MonteCarloRequest, RandomShockSpec
from tests.economy.test_ad_as_schemas import names_number

KINDS = ("demand", "fiscal", "monetary", "cost_push")
MAX_SEED = 2**53 - 1  # D3, D8: JavaScript's safe-integer range


def shock(kind: str = "demand", persistence: float = 0.5, sigma: float = 1.0) -> dict[str, Any]:
    return {"kind": kind, "persistence": persistence, "sigma": sigma}


def refusal(payload: dict[str, Any]) -> ValidationError:
    with pytest.raises(ValidationError) as info:
        MonteCarloRequest.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


def all_messages(err: ValidationError) -> str:
    return " ".join(e["msg"] for e in err.errors())


def names_field(err: ValidationError, name: str) -> bool:
    return bool(located(err, name)) or name in all_messages(err)


def test_defaults() -> None:
    r = MonteCarloRequest()
    assert r.parameters == Nk3Parameters()
    assert len(r.shocks) == 1
    assert (r.shocks[0].kind, r.shocks[0].persistence, r.shocks[0].sigma) == ("demand", 0.8, 1.0)
    assert (r.horizon, r.n_paths, r.seed, r.save_experiment) == (40, 2000, 12345, True)


def test_four_distinct_kinds_and_the_bounds_are_accepted() -> None:
    r = MonteCarloRequest.model_validate(
        {
            "shocks": [
                shock("demand", 0.95, 10.0),
                shock("fiscal", 0.0, 1e-6),  # the sigma floor itself
                shock("monetary", 0.95, 0.5),
                shock("cost_push", 0.9, 10.0),
            ],
            "horizon": 200,
            "n_paths": 5000,  # 200 * 5000 = 10^6 exactly: at the cap, accepted
            "seed": MAX_SEED,
        }
    )
    assert [s.kind for s in r.shocks] == list(KINDS)
    assert r.seed == MAX_SEED
    for h, n in ((2, 100), (50, 20000), (100, 10000)):  # the minima; H N = 10^6 exactly
        assert MonteCarloRequest(horizon=h, n_paths=n).n_paths == n
    assert MonteCarloRequest(seed=0).seed == 0


@pytest.mark.parametrize(
    "payload",
    [
        {"unknown": 1},
        {"shocks": [{**shock(), "size": 1.0}]},
        {"shocks": [{**shock(), "start_period": 1}]},
        {"parameters": {"eta": 0.8}},
        {"shocks": [{"kind": "demand", "persistence": 0.5}]},  # sigma missing
    ],
)
def test_unknown_or_missing_fields_are_refused(payload: dict[str, Any]) -> None:
    refusal(payload)


@pytest.mark.parametrize("kind", ["supply", "Demand", "", "cost-push", 3, None])
def test_unknown_kind_is_refused(kind: Any) -> None:
    assert names_field(refusal({"shocks": [shock(kind)]}), "kind")


@pytest.mark.parametrize("kind", KINDS)
def test_a_duplicate_kind_is_refused_with_a_message(kind: str) -> None:
    err = refusal({"shocks": [shock(kind, 0.5, 1.0), shock(kind, 0.2, 2.0)]})
    assert names_field(err, "shocks") or kind in all_messages(err), err


@pytest.mark.parametrize(
    "shocks",
    [[], [shock(k) for k in KINDS] + [shock("demand")]],
    ids=["none", "five"],
)
def test_zero_or_more_than_four_shocks_are_refused(shocks: list[dict[str, Any]]) -> None:
    assert names_field(refusal({"shocks": shocks}), "shocks")


@pytest.mark.parametrize(
    ("sigma", "bound"),
    [
        (0.0, 1e-6),
        (-1.0, 1e-6),
        (9.99e-7, 1e-6),
        (1e-200, 1e-6),
        (10.000001, 10.0),
    ],
)
def test_sigma_outside_1e_6_to_10_is_refused_naming_the_bound(sigma: float, bound: float) -> None:
    err = refusal({"shocks": [shock(sigma=sigma)]})
    assert names_field(err, "sigma"), err
    # rel 1e-12: the bound is a literal of the plan (D2), written exactly.
    assert names_number(all_messages(err), bound, rel=1e-12), all_messages(err)


@pytest.mark.parametrize("kind", ["demand", "fiscal", "monetary"])
@pytest.mark.parametrize(("rho", "bound"), [(0.9500001, 0.95), (1.0, 0.95), (-0.1, 0.0)])
def test_persistence_outside_0_to_0_95_is_refused(kind: str, rho: float, bound: float) -> None:
    err = refusal({"shocks": [shock(kind, rho)]})
    assert names_field(err, "persistence"), err
    assert names_number(all_messages(err), bound, rel=1e-12), all_messages(err)


@pytest.mark.parametrize("rho", [0.9000001, 0.95])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(rho: float) -> None:
    err = refusal({"shocks": [shock("cost_push", rho)]})
    assert names_field(err, "persistence") or "cost" in all_messages(err), err
    assert names_number(all_messages(err), 0.9, rel=1e-12), all_messages(err)


@pytest.mark.parametrize("field", ["persistence", "sigma"])
@pytest.mark.parametrize("value", [math.nan, math.inf, -math.inf])
def test_non_finite_shock_values_are_refused(field: str, value: float) -> None:
    assert names_field(refusal({"shocks": [{**shock(), field: value}]}), field)


@pytest.mark.parametrize("seed", [-1, MAX_SEED + 1, 2**64])
def test_seed_outside_0_to_2_53_minus_1_is_refused(seed: int) -> None:
    assert names_field(refusal({"seed": seed}), "seed")


@pytest.mark.parametrize("seed", [1e5, 12345.0, True, False, "5", None, math.nan])
def test_seed_must_be_a_strict_integer(seed: Any) -> None:
    assert names_field(refusal({"seed": seed}), "seed")


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [("horizon", 1, 2), ("horizon", 201, 200), ("n_paths", 99, 100), ("n_paths", 20001, 20000)],
)
def test_horizon_and_paths_out_of_range_are_refused_naming_the_bound(
    field: str, value: int, bound: int
) -> None:
    err = refusal({field: value})
    assert names_field(err, field), err
    assert names_number(all_messages(err), bound, rel=0), all_messages(err)


@pytest.mark.parametrize("payload", [{"horizon": 40.5}, {"n_paths": "2000"}, {"horizon": True}])
def test_horizon_and_paths_must_be_integers(payload: dict[str, Any]) -> None:
    refusal(payload)


@pytest.mark.parametrize(("h", "n"), [(200, 5001), (51, 20000), (101, 10000)])
def test_horizon_times_paths_above_a_million_is_refused_naming_what_to_lower(
    h: int, n: int
) -> None:
    assert h * n > 10**6  # precondition: just above D8's cap, each factor within its own range
    msg = all_messages(refusal({"horizon": h, "n_paths": n}))
    assert "horizon" in msg or "n_paths" in msg or "paths" in msg, msg


def test_unstable_parameters_validate_here_the_model_refuses_them() -> None:
    r = MonteCarloRequest.model_validate({"parameters": {"phi_pi": 2.0}})
    assert r.parameters.phi_pi == 2.0


def test_random_shock_spec_alone_refuses_sigma_zero() -> None:
    with pytest.raises(ValidationError):
        RandomShockSpec.model_validate(shock(sigma=0.0))
    assert RandomShockSpec.model_validate(shock("cost_push", 0.9, 10.0)).sigma == 10.0
    assert RandomShockSpec.model_validate(shock(sigma=1e-6)).sigma == 1e-6
