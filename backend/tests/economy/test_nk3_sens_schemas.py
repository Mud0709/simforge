"""NK sensitivity study: request schema (roadmap 3.7, slice 2 check 1; plan D2, D4, D5, D8).

Every refusal is checked against the plan's stated bounds, never against the code's own
messages: a refused input raises ``pydantic.ValidationError`` located at, or naming, the field
to change, with the bound written in the message where the plan gives one (``names_number``).
The parameter ranges are 3.3's ``Nk3Parameters`` bounds, written here as literals.

Interface (``simforge.economy.nk3_sens.schemas``): ``SensitivityRequest`` with ``parameters``
(3.3's, the base), ``outcome`` (D2's six; default ``asymptotic_half_life``), ``preset`` (3.4's
11; default ``demand.one_off``), ``persistence`` (3.4's rules), ``horizon`` int in [2, 400]
(default 40), ``delta`` in [0.01, 0.5] (default 0.1), ``sweep_parameter`` (one of the five;
default ``kappa``), ``lower < upper`` inside that parameter's range (default 0.01, 5),
``n_points`` int in [5, 201] (default 41), ``save_experiment``; ``inflation_long_run`` needs a
permanent preset. ``parameter_bounds(name)`` returns the range. Stability is the model's
refusal (3.3's exact check), so an unstable base validates here.
"""

from __future__ import annotations

import math
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_sens.schemas import (
    PARAMETERS,
    SensitivityRequest,
    parameter_bounds,
)
from tests.economy.test_ad_as_schemas import names_number

OUTCOMES = (
    "spectral_radius",
    "asymptotic_half_life",
    "sacrifice_ratio",
    "cumulative_output",
    "cumulative_unemployment",
    "inflation_long_run",
)
RANGES = {
    "a": (0.01, 5.0),
    "kappa": (0.01, 5.0),
    "phi_pi": (0.01, 5.0),
    "phi_x": (0.0, 5.0),
    "beta": (0.5, 10.0),
}
PRESETS = tuple(
    f"{k}.{p}"
    for k in ("demand", "fiscal", "monetary", "cost_push")
    for p in ("one_off", "persistent", "permanent")
    if (k, p) != ("cost_push", "permanent")
)
TEMPORARY = [p for p in PRESETS if not p.endswith(".permanent")]
PERMANENT = [p for p in PRESETS if p.endswith(".permanent")]


def refusal(payload: dict[str, Any]) -> ValidationError:
    with pytest.raises(ValidationError) as info:
        SensitivityRequest.model_validate(payload)
    return info.value


def located(err: ValidationError, name: str) -> list[Any]:
    return [e for e in err.errors() if name in tuple(str(x) for x in e["loc"])]


def all_messages(err: ValidationError) -> str:
    return " ".join(e["msg"] for e in err.errors())


def names_field(err: ValidationError, name: str) -> bool:
    return bool(located(err, name)) or name in all_messages(err)


def test_defaults_are_the_plans() -> None:
    r = SensitivityRequest()
    assert r.parameters == Nk3Parameters()
    assert (r.outcome, r.preset, r.persistence, r.horizon) == (
        "asymptotic_half_life",
        "demand.one_off",
        None,
        40,
    )
    assert (r.delta, r.sweep_parameter, r.lower, r.upper, r.n_points) == (
        0.1,
        "kappa",
        0.01,
        5.0,
        41,
    )
    assert r.save_experiment is True


def test_the_parameter_list_and_ranges_are_3_3s() -> None:
    assert tuple(PARAMETERS) == ("a", "kappa", "phi_pi", "phi_x", "beta")
    for name, rng in RANGES.items():
        assert parameter_bounds(name) == rng, name


@pytest.mark.parametrize("outcome", OUTCOMES)
def test_every_outcome_is_accepted_with_a_fitting_preset(outcome: str) -> None:
    preset = "demand.permanent" if outcome == "inflation_long_run" else "demand.one_off"
    assert SensitivityRequest(outcome=outcome, preset=preset).outcome == outcome


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"parameters": {"eta": 0.8}}, "eta"),
        ({"outcome": "variance"}, "outcome"),
        ({"outcome": "half_life"}, "outcome"),
        ({"sweep_parameter": "sigma"}, "sweep_parameter"),
        ({"sweep_parameter": "rho"}, "sweep_parameter"),
        ({"preset": "cost_push.permanent"}, "preset"),
        ({"n_points": 41.5}, "n_points"),
        ({"n_points": "41"}, "n_points"),
        ({"horizon": 40.0}, "horizon"),
    ],
)
def test_unknown_fields_names_and_wrong_types_are_refused(
    payload: dict[str, Any], field: str
) -> None:
    assert names_field(refusal(payload), field)


@pytest.mark.parametrize("field", ["delta", "lower", "upper", "persistence"])
@pytest.mark.parametrize("value", [math.nan, math.inf, -math.inf])
def test_non_finite_values_are_refused(field: str, value: float) -> None:
    payload: dict[str, Any] = {field: value}
    if field == "persistence":
        payload["preset"] = "demand.persistent"
    assert names_field(refusal(payload), field)


@pytest.mark.parametrize(("lower", "upper"), [(1.0, 1.0), (2.0, 1.0), (5.0, 0.01)])
def test_lower_must_be_below_upper(lower: float, upper: float) -> None:
    err = refusal({"lower": lower, "upper": upper})
    assert names_field(err, "lower"), all_messages(err)
    assert names_field(err, "upper"), all_messages(err)


@pytest.mark.parametrize("name", list(RANGES))
def test_sweep_bounds_outside_the_parameters_range_are_refused(name: str) -> None:
    lo, hi = RANGES[name]
    below = refusal({"sweep_parameter": name, "lower": lo - 0.005, "upper": hi})
    assert names_field(below, "lower"), all_messages(below)
    assert names_number(all_messages(below), lo, rel=1e-12), all_messages(below)
    above = refusal({"sweep_parameter": name, "lower": lo, "upper": hi + 0.01})
    assert names_field(above, "upper"), all_messages(above)
    assert names_number(all_messages(above), hi, rel=1e-12), all_messages(above)


@pytest.mark.parametrize("name", list(RANGES))
def test_the_whole_range_of_each_parameter_is_accepted(name: str) -> None:
    lo, hi = RANGES[name]
    r = SensitivityRequest(sweep_parameter=name, lower=lo, upper=hi)
    assert (r.lower, r.upper) == (lo, hi)


@pytest.mark.parametrize(
    ("field", "value", "bound"),
    [
        ("n_points", 4, 5),
        ("n_points", 202, 201),
        ("delta", 0.009, 0.01),
        ("delta", 0.0, 0.01),
        ("delta", 0.51, 0.5),
        ("horizon", 1, 2),
        ("horizon", 401, 400),
    ],
)
def test_counts_delta_and_horizon_out_of_range_name_the_bound(
    field: str, value: float, bound: float
) -> None:
    err = refusal({field: value})
    assert names_field(err, field), all_messages(err)
    assert names_number(all_messages(err), bound, rel=1e-12), all_messages(err)


@pytest.mark.parametrize(
    ("field", "value"),
    [("n_points", 5), ("n_points", 201), ("delta", 0.01), ("delta", 0.5), ("horizon", 2)],
)
def test_values_at_their_bounds_are_accepted(field: str, value: float) -> None:
    assert getattr(SensitivityRequest.model_validate({field: value}), field) == value


@pytest.mark.parametrize("preset", [p for p in PRESETS if not p.endswith(".persistent")])
def test_persistence_with_a_non_persistent_preset_is_refused(preset: str) -> None:
    err = refusal({"preset": preset, "persistence": 0.5})
    assert names_field(err, "persistence"), all_messages(err)


@pytest.mark.parametrize(
    ("preset", "value", "cap"),
    [
        ("demand.persistent", 0.9500001, 0.95),
        ("monetary.persistent", 1.0, 0.95),
        ("cost_push.persistent", 0.9000001, 0.9),
    ],
)
def test_persistence_above_its_cap_is_refused_naming_the_cap(
    preset: str, value: float, cap: float
) -> None:
    err = refusal({"preset": preset, "persistence": value})
    assert names_number(all_messages(err), cap, rel=1e-12), all_messages(err)


def test_negative_persistence_is_refused() -> None:
    assert names_field(refusal({"preset": "demand.persistent", "persistence": -0.1}), "persistence")


@pytest.mark.parametrize("preset", TEMPORARY)
def test_inflation_long_run_needs_a_permanent_shock(preset: str) -> None:
    # D2: after a temporary shock inflation returns to target: the outcome is 0 everywhere.
    err = refusal({"outcome": "inflation_long_run", "preset": preset})
    assert "permanent" in all_messages(err), all_messages(err)


@pytest.mark.parametrize("preset", PERMANENT)
def test_inflation_long_run_with_a_permanent_shock_is_accepted(preset: str) -> None:
    assert SensitivityRequest(outcome="inflation_long_run", preset=preset).preset == preset


def test_an_unstable_base_validates_here_and_is_refused_by_the_model() -> None:
    r = SensitivityRequest(parameters=Nk3Parameters(phi_pi=2.0))  # kappa a phi_pi = 1, boundary
    assert r.parameters.phi_pi == 2.0
