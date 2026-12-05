"""Schools of thought: request and response schemas (roadmap 3.5, slice 2; plan D1, D2, D6).

The request takes 3.4's study inputs and nothing else: ``preset``, ``persistence``, ``horizon``
and ``save_experiment``, with ``ImpulseRequest``'s defaults and rules (D1). The sets are fixed
(D2), so ``parameters`` is an unknown field. Refusals are checked against the plan's stated
bounds (3.4 D2, D6), never against the code's own messages, and every accept/refuse decision is
compared with ``ImpulseRequest``'s on the same study inputs.

Interface (given by the caller): ``simforge.economy.nk3_schools.schemas`` with
``SchoolsRequest``, ``SchoolResult`` (``id, name, assumes, policy_views, parameters,
output_gap, inflation_gap, rate_gap, unemployment_gap, summary, sacrifice_ratio_note,
checks``) and ``SchoolsResponse`` (``model, preset, persistence, shock, horizon, lags, units,
assumptions, equations, schools, framing_note, method_note, illustrative_note, metadata``).
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_irf.schemas import ImpulseRequest, ImpulseSummary
from simforge.economy.nk3_schools.schemas import SchoolResult, SchoolsRequest, SchoolsResponse
from tests.economy.test_ad_as_schemas import names_number
from tests.economy.test_nk3_irf import PRESET_IDS
from tests.economy.test_nk3_irf_schemas import all_messages, located, names_field

PERSISTENT = [p for p in PRESET_IDS if p.endswith(".persistent")]
NOT_PERSISTENT = [p for p in PRESET_IDS if not p.endswith(".persistent")]
REQUEST_FIELDS = {"preset", "persistence", "horizon", "save_experiment"}
RESULT_FIELDS = {
    "id",
    "name",
    "assumes",
    "policy_views",
    "parameters",
    "output_gap",
    "inflation_gap",
    "rate_gap",
    "unemployment_gap",
    "summary",
    "sacrifice_ratio_note",
    "checks",
}
RESPONSE_FIELDS = {
    "model",
    "preset",
    "persistence",
    "shock",
    "horizon",
    "lags",
    "units",
    "assumptions",
    "equations",
    "schools",
    "framing_note",
    "method_note",
    "illustrative_note",
    "metadata",
}


def refusal(payload: dict[str, Any]) -> ValidationError:
    with pytest.raises(ValidationError) as info:
        SchoolsRequest.model_validate(payload)
    return info.value


def accepted_by_3_4(payload: dict[str, Any]) -> bool:
    try:
        ImpulseRequest.model_validate(payload)
    except ValidationError:
        return False
    return True


# --- Fields and defaults (D1, D2) -----------------------------------------------------------


def test_the_request_has_exactly_the_study_inputs() -> None:
    assert set(SchoolsRequest.model_fields) == REQUEST_FIELDS
    assert set(ImpulseRequest.model_fields) - {"parameters"} == REQUEST_FIELDS


def test_defaults_are_3_4s() -> None:
    r, ref = SchoolsRequest(), ImpulseRequest()
    assert r.preset == ref.preset == "demand.one_off"
    assert r.persistence is ref.persistence is None
    assert r.horizon == ref.horizon == 40
    assert r.save_experiment is True


def test_the_response_schemas_have_d6s_fields() -> None:
    assert set(SchoolResult.model_fields) == RESULT_FIELDS
    assert set(SchoolsResponse.model_fields) == RESPONSE_FIELDS
    assert SchoolResult.model_fields["summary"].annotation is ImpulseSummary  # 3.4's, reused
    assert SchoolResult.model_fields["parameters"].annotation is Nk3Parameters


@pytest.mark.parametrize("field", ["parameters", "shocks", "typo_field", "sets", "school"])
def test_the_sets_are_fixed_so_parameters_and_other_fields_are_refused(field: str) -> None:
    # D2: a set is not editable; a parameters object (even 3.3's defaults) is an unknown field.
    value: Any = Nk3Parameters().model_dump() if field == "parameters" else 1
    assert located(refusal({field: value}), field)


# --- Same rules as 3.4 (D1) -----------------------------------------------------------------


STUDY_PAYLOADS: list[dict[str, Any]] = [
    *({"preset": p} for p in PRESET_IDS),
    *({"preset": p, "persistence": 0.5} for p in PRESET_IDS),
    *({"preset": p, "persistence": rho} for p in PERSISTENT for rho in (0.0, 0.9, 0.95, 0.9500001)),
    {"preset": "demand.persistent", "persistence": -0.1},
    {"preset": "cost_push.persistent", "persistence": 0.9000001},
    {"preset": "cost_push.permanent"},
    {"preset": "supply.one_off"},
    *({"horizon": h} for h in (0, 1, 2, 40, 400, 401)),
]


@pytest.mark.parametrize("payload", STUDY_PAYLOADS)
def test_accepts_and_refuses_exactly_what_3_4_does(payload: dict[str, Any]) -> None:
    try:
        SchoolsRequest.model_validate(payload)
        ours = True
    except ValidationError:
        ours = False
    assert ours is accepted_by_3_4(payload), payload


@pytest.mark.parametrize("preset", PRESET_IDS)
def test_every_library_preset_is_accepted(preset: str) -> None:
    assert SchoolsRequest.model_validate({"preset": preset}).preset == preset


@pytest.mark.parametrize(
    "preset", ["cost_push.permanent", "supply.one_off", "demand", "", "DEMAND.ONE_OFF", 3, None]
)
def test_unknown_preset_is_refused_and_named(preset: Any) -> None:
    assert located(refusal({"preset": preset}), "preset")


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
def test_non_finite_persistence_is_refused_and_named(bad: float) -> None:
    assert names_field(refusal({"preset": "demand.persistent", "persistence": bad}), "persistence")


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_persistence_in_json_is_refused(literal: str) -> None:
    body = '{"preset": "monetary.persistent", "persistence": ' + literal + "}"
    with pytest.raises(ValidationError):
        SchoolsRequest.model_validate_json(body)


@pytest.mark.parametrize("preset", NOT_PERSISTENT)
def test_persistence_with_a_non_persistent_preset_is_refused_with_a_message(preset: str) -> None:
    err = refusal({"preset": preset, "persistence": 0.5})
    assert names_field(err, "persistence"), err.errors()


@pytest.mark.parametrize("preset", [p for p in PERSISTENT if not p.startswith("cost_push")])
@pytest.mark.parametrize(("rho", "bound"), [(0.9500001, 0.95), (1.0, 0.95), (-0.1, 0.0)])
def test_persistence_outside_0_to_0_95_is_refused_naming_the_bound(
    preset: str, rho: float, bound: float
) -> None:
    err = refusal({"preset": preset, "persistence": rho})
    assert names_field(err, "persistence"), err.errors()
    # rel 1e-12: the bound is a literal of 3.4's plan (D2), written exactly.
    assert names_number(all_messages(err), bound, rel=1e-12), all_messages(err)


@pytest.mark.parametrize("rho", [0.9000001, 0.95, 1.0])
def test_cost_push_persistence_above_0_9_is_refused_naming_the_cap(rho: float) -> None:
    err = refusal({"preset": "cost_push.persistent", "persistence": rho})
    assert names_field(err, "persistence"), err.errors()
    assert names_number(all_messages(err), 0.9, rel=1e-12), all_messages(err)  # 3.3's cap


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
    got = SchoolsRequest.model_validate({"preset": preset, "persistence": rho})
    assert got.persistence == rho


@pytest.mark.parametrize(("horizon", "bound"), [(1, 2), (0, 2), (-5, 2), (401, 400)])
def test_horizon_outside_2_to_400_is_refused_naming_the_bound(horizon: int, bound: int) -> None:
    err = refusal({"horizon": horizon})
    assert located(err, "horizon"), err.errors()
    assert names_number(all_messages(err), bound, rel=0), all_messages(err)


@pytest.mark.parametrize("horizon", [2, 400])
def test_horizon_at_its_bounds_is_accepted(horizon: int) -> None:
    assert SchoolsRequest.model_validate({"horizon": horizon}).horizon == horizon


@pytest.mark.parametrize("horizon", [10.5, "forty", "40", True])
def test_non_integer_horizon_is_refused(horizon: Any) -> None:
    assert located(refusal({"horizon": horizon}), "horizon")


@pytest.mark.parametrize("persistence", ["0.5", True])
def test_non_number_persistence_is_refused(persistence: Any) -> None:
    err = refusal({"preset": "demand.persistent", "persistence": persistence})
    assert names_field(err, "persistence"), err.errors()
