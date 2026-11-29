"""Impulse-response study: request schema refusals (roadmap 3.4, slice 2; plan D2, D6).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input raises ``pydantic.ValidationError`` located at, or naming, the field
to change, with the bound written in the message (read by ``names_number``).

Interface the builder must implement (``simforge.economy.nk3_irf.schemas``):

* ``ImpulseRequest(StrictModel)`` with
  - ``parameters: Nk3Parameters`` (3.3's schema, reused unchanged; default ``Nk3Parameters()``);
  - ``preset``: one of the 11 library ids (a ``Literal``/enum; default ``"demand.one_off"``);
  - ``persistence: float | None = None``: used only by ``*.persistent`` presets (``None`` means
    the default 0.5); in [0, 0.95], for ``cost_push.persistent`` in [0, 0.9]; a non-``None``
    value with any other preset is refused with a message containing "persistence";
  - ``horizon: int`` in [2, 400] (default 40), ``save_experiment: bool = True``.
* ``ImpulseResponse`` (fields fixed in ``tests/api/test_nk3_irf_api.py``).
Stability is the model's refusal (3.3's exact check), not the schema's, so unstable sets
inside the box validate here.
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_irf import library
from simforge.economy.nk3_irf.schemas import ImpulseRequest
from tests.economy.test_ad_as_schemas import names_number
from tests.economy.test_nk3_irf import PRESET_IDS

NAMES = ("a", "kappa", "phi_pi", "phi_x", "beta")
PERSISTENT = [p for p in PRESET_IDS if p.endswith(".persistent")]
NOT_PERSISTENT = [p for p in PRESET_IDS if not p.endswith(".persistent")]


def refusal(payload: dict[str, Any]) -> ValidationError:
    with pytest.raises(ValidationError) as info:
        ImpulseRequest.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


def all_messages(err: ValidationError) -> str:
    return " ".join(e["msg"] for e in err.errors())


def names_field(err: ValidationError, name: str) -> bool:
    """The refusal is located at ``name`` or its message says ``name``."""
    return bool(located(err, name)) or name in all_messages(err)


def test_defaults() -> None:
    r = ImpulseRequest()
    assert r.parameters == Nk3Parameters()  # 3.3 D3's defaults, reused
    assert r.preset == "demand.one_off"
    assert r.persistence is None
    assert r.horizon == 40  # D6
    assert r.save_experiment is True


@pytest.mark.parametrize("preset", PRESET_IDS)
def test_every_library_preset_is_accepted(preset: str) -> None:
    assert ImpulseRequest.model_validate({"preset": preset}).preset == preset


def test_the_schema_and_the_library_list_the_same_ids() -> None:
    assert {p.id for p in library.presets()} == set(PRESET_IDS)


@pytest.mark.parametrize(
    "preset", ["cost_push.permanent", "supply.one_off", "demand", "", "DEMAND.ONE_OFF", 3]
)
def test_unknown_preset_is_refused_and_named(preset: Any) -> None:
    assert located(refusal({"preset": preset}), "preset")


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
@pytest.mark.parametrize("field", NAMES)
def test_non_finite_parameter_is_refused_and_named(field: str, bad: float) -> None:
    assert located(refusal({"parameters": {field: bad}}), field)


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
def test_non_finite_persistence_is_refused_and_named(bad: float) -> None:
    assert names_field(refusal({"preset": "demand.persistent", "persistence": bad}), "persistence")


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
@pytest.mark.parametrize("where", ["phi_pi", "persistence"])
def test_non_finite_values_in_json_are_refused(where: str, literal: str) -> None:
    if where == "phi_pi":
        body = '{"parameters": {"phi_pi": ' + literal + "}}"
    else:
        body = '{"preset": "monetary.persistent", "persistence": ' + literal + "}"
    with pytest.raises(ValidationError):
        ImpulseRequest.model_validate_json(body)


@pytest.mark.parametrize("where", ["request", "parameters"])
def test_unknown_field_is_refused_and_named(where: str) -> None:
    payload: dict[str, Any] = {"typo_field": 1} if where == "request" else {}
    if where == "parameters":
        payload["parameters"] = {"typo_field": 1}
    assert located(refusal(payload), "typo_field")


def test_the_nk3_shock_list_is_not_an_input() -> None:
    # D1: the study runs exactly one unit preset shock; a shock list is an unknown field.
    assert refusal({"shocks": []})


@pytest.mark.parametrize("preset", NOT_PERSISTENT)
def test_persistence_with_a_non_persistent_preset_is_refused_with_a_message(preset: str) -> None:
    err = refusal({"preset": preset, "persistence": 0.5})
    assert "persistence" in all_messages(err) or located(err, "persistence"), err.errors()


@pytest.mark.parametrize("preset", NOT_PERSISTENT)
def test_no_persistence_with_a_non_persistent_preset_is_accepted(preset: str) -> None:
    assert (
        ImpulseRequest.model_validate({"preset": preset, "persistence": None}).persistence is None
    )


@pytest.mark.parametrize("preset", [p for p in PERSISTENT if not p.startswith("cost_push")])
@pytest.mark.parametrize(("rho", "bound"), [(0.9500001, 0.95), (1.0, 0.95), (-0.1, 0.0)])
def test_persistence_outside_0_to_0_95_is_refused_naming_the_bound(
    preset: str, rho: float, bound: float
) -> None:
    err = refusal({"preset": preset, "persistence": rho})
    assert names_field(err, "persistence"), err.errors()
    # rel 1e-12: the bound is a literal of the plan (D2), written exactly.
    assert names_number(all_messages(err), bound, rel=1e-12), all_messages(err)


@pytest.mark.parametrize("rho", [0.9000001, 0.95, 1.0])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(rho: float) -> None:
    err = refusal({"preset": "cost_push.persistent", "persistence": rho})
    assert names_field(err, "persistence"), err.errors()
    assert names_number(all_messages(err), 0.9, rel=1e-12), all_messages(err)


@pytest.mark.parametrize(
    ("preset", "rho"),
    [
        ("demand.persistent", 0.0),
        ("demand.persistent", 0.95),
        ("fiscal.persistent", 0.5),
        ("monetary.persistent", 0.95),
        ("cost_push.persistent", 0.0),
        ("cost_push.persistent", 0.9),
    ],
)
def test_persistence_at_the_bounds_is_accepted(preset: str, rho: float) -> None:
    assert ImpulseRequest.model_validate({"preset": preset, "persistence": rho}).persistence == rho


@pytest.mark.parametrize(("horizon", "bound"), [(1, 2), (0, 2), (-5, 2), (401, 400)])
def test_horizon_outside_2_to_400_is_refused_naming_the_bound(horizon: int, bound: int) -> None:
    err = refusal({"horizon": horizon})
    assert located(err, "horizon"), err.errors()
    assert names_number(all_messages(err), bound, rel=0), all_messages(err)


@pytest.mark.parametrize("horizon", [2, 400])
def test_horizon_at_its_bounds_is_accepted(horizon: int) -> None:
    assert ImpulseRequest.model_validate({"horizon": horizon}).horizon == horizon


@pytest.mark.parametrize("horizon", [10.5, "forty"])
def test_non_integer_horizon_is_refused(horizon: Any) -> None:
    assert located(refusal({"horizon": horizon}), "horizon")


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [("a", 0.009, 0.01), ("kappa", 5.01, 5.0), ("phi_x", -0.1, 0.0), ("beta", 10.01, 10.0)],
)
def test_nk3_parameter_bounds_are_reused(field: str, value: float, bound: float) -> None:
    err = refusal({"parameters": {field: value}})
    assert located(err, field)
    assert names_number(all_messages(err), bound, rel=1e-12)


def test_unstable_parameters_validate_here_the_model_refuses_them() -> None:
    # kappa a phi_pi = 1 = 2 (1 - a phi_x) at phi_pi = 2: the boundary (3.3 D4).
    assert ImpulseRequest.model_validate({"parameters": {"phi_pi": 2.0}}).parameters.phi_pi == 2.0
