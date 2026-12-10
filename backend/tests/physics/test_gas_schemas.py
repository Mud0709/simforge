"""Gas in a box: ``GasRequest`` refusals at the boundary and the presets (roadmap 4.5; D3-D5).

Bounds are the plan's (``docs/plans/ROADMAP_4_5_PLAN.md`` D2-D4), checked on both sides with the
neighbouring float where the bound is a plain range. The cross-field refusals (total N, mass
ratio, box at least 10 diameters, packing fraction η′) are checked with a message that names
what to change (matched loosely, so the wording stays free). η′ uses the reachable-area
convention of D5, η′ = N π R² / ((L_x − 2R)(L_y − 2R)); the η′ cases below are chosen so the
full-box convention N π R² / (L_x L_y) would decide the other way, which pins the convention.
The lattice-fit refusal depends on the lattice rule, so it is tested in ``test_gas_model.py``
as a property (an accepted request always starts cleanly).
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import re
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.physics.kinetic.gas_schemas import (
    ETA_MAX,
    ETA_MIN,
    K_B,
    MAX_DISCS,
    MAX_MASS_RATIO,
    PRESET_NOTES,
    PRESETS,
    GasRequest,
)

INF = math.inf
U = 1.66053906660e-27  # kg, atomic mass constant (CODATA 2018)
M_AR = 39.948 * U  # argon (plan D3)
M_HE = 4.002602 * U  # helium
R0 = 2.0**-33  # m, ≈ 1.16e-10: dyadic, so 20 R is exact in float


def up(x: float) -> float:
    return math.nextafter(x, INF)


def down(x: float) -> float:
    return math.nextafter(x, -INF)


def side_for(n: int, radius: float, eta: float) -> float:
    """Square box side giving packing fraction η′ (reachable-area convention, plan D5)."""
    return 2.0 * radius + radius * math.sqrt(n * math.pi / eta)


def eta_reachable(n: int, radius: float, lx: float, ly: float) -> float:
    return n * math.pi * radius**2 / ((lx - 2 * radius) * (ly - 2 * radius))


def eta_full(n: int, radius: float, lx: float, ly: float) -> float:
    return n * math.pi * radius**2 / (lx * ly)


def body(**kw: Any) -> dict[str, Any]:
    # 50 argon-like discs, R ≈ 1.16e-10 m, η′ = 0.01 in a square box (L ≈ 127 R): valid
    side = side_for(50, R0, 0.01)
    base = {
        "species": [{"count": 50, "mass": M_AR}],
        "radius": R0,
        "box_width": side,
        "box_height": side,
        "temperature": 300.0,
        "start": "equal_speeds",
        "seed": 1,
        "max_events": 10_000,
        "save_experiment": False,
    }
    return {**base, **kw}


def accepted(**kw: Any) -> GasRequest:
    return GasRequest.model_validate(body(**kw))


def refused(payload: dict[str, Any], match: str | None = None) -> None:
    """Refused; with ``match``, the validator's own message (not pydantic's input echo, which
    repeats every field name) must name what to change."""
    with pytest.raises(ValidationError) as caught:
        GasRequest.model_validate(payload)
    if match is not None:
        messages = " | ".join(str(e["msg"]) for e in caught.value.errors())
        assert re.search(match, messages), messages


def test_constants_are_the_plans() -> None:
    assert K_B == 1.380649e-23  # exact by definition (SI 2019)
    assert MAX_DISCS == 200
    assert ETA_MIN == 1e-3
    assert ETA_MAX == 0.4
    assert MAX_MASS_RATIO == 100.0


def test_defaults_give_a_valid_request() -> None:
    r = GasRequest()
    n = sum(s.count for s in r.species)
    assert 2 <= n <= MAX_DISCS
    assert ETA_MIN <= eta_reachable(n, r.radius, r.box_width, r.box_height) <= ETA_MAX


def test_base_body_is_accepted() -> None:
    r = accepted()
    assert r.species[0].count == 50
    assert r.start == "equal_speeds"


# --- plain ranges -------------------------------------------------------------------------------


@pytest.mark.parametrize("count", [0, 201])
def test_species_count_outside_1_to_200_is_refused(count: int) -> None:
    other = {"count": 2, "mass": M_AR}
    refused(body(species=[{"count": count, "mass": M_AR}, other]))


@pytest.mark.parametrize("count", ["3", 3.0, True])
def test_species_count_is_a_strict_integer(count: object) -> None:
    refused(body(species=[{"count": count, "mass": M_AR}]))


@pytest.mark.parametrize("mass", [1e-27, 1e-20])
def test_mass_range_ends_are_accepted(mass: float) -> None:
    assert accepted(species=[{"count": 50, "mass": mass}]).species[0].mass == mass


@pytest.mark.parametrize("mass", [down(1e-27), up(1e-20), 0.0, -M_AR])
def test_mass_outside_range_is_refused(mass: float) -> None:
    refused(body(species=[{"count": 50, "mass": mass}]))


@pytest.mark.parametrize("radius", [1e-11, 1e-8])
def test_radius_range_ends_are_accepted(radius: float) -> None:
    side = side_for(50, radius, 0.01)  # η′ = 0.01 whatever the radius
    assert accepted(radius=radius, box_width=side, box_height=side).radius == radius


@pytest.mark.parametrize("radius", [down(1e-11), up(1e-8)])
def test_radius_outside_range_is_refused(radius: float) -> None:
    side = side_for(50, radius, 0.01)
    refused(body(radius=radius, box_width=side, box_height=side))


def wide_box(lx: float) -> dict[str, Any]:
    # 200 discs, R = 1e-9 m, the height set so η′ = 1.6e-3 (L_y ≈ 41 R): a 1e-5 m long box needs
    # N π R ≥ 1e-3 · 1e-5 m · 18 R, i.e. many large discs; 41 R even fits a 15-row square lattice
    n, radius = 200, 1e-9
    ly = 2 * radius + n * math.pi * radius**2 / (1.6e-3 * (lx - 2 * radius))
    return body(species=[{"count": n, "mass": M_AR}], radius=radius, box_width=lx, box_height=ly)


def test_box_upper_end_is_accepted_and_beyond_refused() -> None:
    GasRequest.model_validate(wide_box(1e-5))
    refused(wide_box(up(1e-5)))
    # the same with the sides swapped
    swapped = wide_box(1e-5)
    swapped["box_width"], swapped["box_height"] = swapped["box_height"], swapped["box_width"]
    GasRequest.model_validate(swapped)
    swapped["box_height"] = up(1e-5)
    refused(swapped)


def test_box_below_lower_end_is_refused() -> None:
    # 1e-10 m is below 20 R for every allowed radius (20 × 1e-11 = 2e-10), so it is always refused
    refused(body(radius=1e-11, box_width=down(1e-10), box_height=1e-8))


@pytest.mark.parametrize("temp", [1.0, 1e5])
def test_temperature_range_ends_are_accepted(temp: float) -> None:
    assert accepted(temperature=temp).temperature == temp


@pytest.mark.parametrize("temp", [down(1.0), up(1e5), 0.0, -300.0])
def test_temperature_outside_range_is_refused(temp: float) -> None:
    refused(body(temperature=temp))


@pytest.mark.parametrize("seed", [0, 2**32 - 1])
def test_seed_range_ends_are_accepted(seed: int) -> None:
    assert accepted(seed=seed).seed == seed


@pytest.mark.parametrize("seed", [-1, 2**32, 1.0, "1", True])
def test_seed_outside_range_or_not_an_integer_is_refused(seed: object) -> None:
    refused(body(seed=seed))


@pytest.mark.parametrize("events", [10_000, 500_000])
def test_max_events_range_ends_are_accepted(events: int) -> None:
    assert accepted(max_events=events).max_events == events


@pytest.mark.parametrize("events", [9_999, 500_001, 10_000.0, "10000"])
def test_max_events_outside_range_or_not_an_integer_is_refused(events: object) -> None:
    refused(body(max_events=events))


@pytest.mark.parametrize("start", ["equal_speeds", "maxwell_boltzmann"])
def test_both_starts_are_accepted(start: str) -> None:
    assert accepted(start=start).start == start


def test_unknown_start_is_refused() -> None:
    refused(body(start="lattice"))


@pytest.mark.parametrize("n_species", [0, 3])
def test_zero_or_three_species_are_refused(n_species: int) -> None:
    refused(body(species=[{"count": 20, "mass": M_AR}] * n_species))


@pytest.mark.parametrize("field", ["radius", "box_width", "box_height", "temperature", "mass"])
@pytest.mark.parametrize("value", [math.nan, INF, -INF])
def test_non_finite_values_are_refused(field: str, value: float) -> None:
    payload = (
        body(species=[{"count": 50, "mass": value}]) if field == "mass" else body(**{field: value})
    )
    refused(payload)


# --- cross-field refusals, each naming what to change --------------------------------------------


def test_total_n_above_200_is_refused_naming_the_count() -> None:
    def two(n1: int, n2: int) -> dict[str, Any]:
        side = side_for(n1 + n2, R0, 0.01)
        species = [{"count": n1, "mass": M_AR}, {"count": n2, "mass": M_HE}]
        return body(species=species, box_width=side, box_height=side)

    GasRequest.model_validate(two(100, 100))  # N = 200 exactly
    refused(two(150, 51), match=r"(?i)200|disc|count")


def test_total_n_below_2_is_refused_naming_the_count() -> None:
    side = side_for(1, R0, 0.01)
    refused(
        body(species=[{"count": 1, "mass": M_AR}], box_width=side, box_height=side),
        match=r"(?i)disc|count|two|2",
    )
    side = side_for(2, R0, 0.01)
    GasRequest.model_validate(
        body(species=[{"count": 2, "mass": M_AR}], box_width=side, box_height=side)
    )


def test_mass_ratio_above_100_is_refused_naming_the_masses() -> None:
    light = 2.0**-87  # kg ≈ 6.5e-27, dyadic: 100 × light is exact, so the ratio is exactly 100
    heavy = 100.0 * light
    assert heavy / light == MAX_MASS_RATIO
    GasRequest.model_validate(
        body(species=[{"count": 25, "mass": light}, {"count": 25, "mass": heavy}])
    )
    refused(
        body(species=[{"count": 25, "mass": light}, {"count": 25, "mass": up(heavy)}]),
        match=r"(?i)mass",
    )
    refused(
        body(species=[{"count": 25, "mass": up(heavy)}, {"count": 25, "mass": light}]),
        match=r"(?i)mass",
    )


def narrow_box(lx: float, radius: float = R0) -> dict[str, Any]:
    # 2 discs; the height set so η′ = 0.01 at this width
    ly = 2 * radius + 2 * math.pi * radius**2 / (0.01 * (lx - 2 * radius))
    return body(species=[{"count": 2, "mass": M_AR}], radius=radius, box_width=lx, box_height=ly)


def test_box_side_of_10_diameters_is_accepted_and_less_refused() -> None:
    lx = 20.0 * R0  # exact: R0 is a power of two
    GasRequest.model_validate(narrow_box(lx))
    refused(narrow_box(down(lx)), match=r"(?i)box|diameter|radius|wide|width")
    tall = narrow_box(lx)
    tall["box_width"], tall["box_height"] = tall["box_height"], tall["box_width"]
    GasRequest.model_validate(tall)
    tall["box_height"] = down(lx)
    refused(tall, match=r"(?i)box|diameter|radius|tall|height")


ETA_WORDS = r"(?i)packing|η|eta|dens|box|radius|disc|count"


def test_eta_above_04_is_refused_with_the_reachable_area_convention() -> None:
    # 49 discs, square box with η′ = 0.41: L ≈ 21.4 R (≥ 20 R), and the full-box η ≈ 0.337
    # would be accepted, so only the reachable-area convention refuses it
    n = 49
    side = side_for(n, R0, 0.41)
    assert side >= 20 * R0
    assert eta_full(n, R0, side, side) < 0.4 < eta_reachable(n, R0, side, side)
    refused(
        body(species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side), match=ETA_WORDS
    )
    side = side_for(n, R0, 0.39)
    GasRequest.model_validate(
        body(species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side)
    )


def test_eta_below_1e3_is_refused_and_the_convention_decides_near_it() -> None:
    n = 200
    # η′ = 1.002e-3 is accepted although the full-box η ≈ 0.997e-3 is below the floor
    side = side_for(n, R0, 1.002e-3)
    assert eta_full(n, R0, side, side) < 1e-3 < eta_reachable(n, R0, side, side)
    GasRequest.model_validate(
        body(species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side)
    )
    side = side_for(n, R0, 0.998e-3)
    refused(
        body(species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side), match=ETA_WORDS
    )


def test_eta_just_inside_both_ends_is_accepted() -> None:
    # 1e-9 relative inside each end: far above the few-ε rounding of η′ itself
    for n, eta in ((200, ETA_MIN * (1 + 1e-9)), (49, ETA_MAX * (1 - 1e-9))):
        side = side_for(n, R0, eta)
        GasRequest.model_validate(
            body(species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side)
        )


# --- presets ------------------------------------------------------------------------------------

IDS = {"argon_dilute", "dense_fluid", "he_ar_mixture", "same_speed"}


def test_presets_are_the_plans_and_have_notes() -> None:
    assert set(PRESETS) == IDS
    assert set(PRESET_NOTES) == IDS
    for note in PRESET_NOTES.values():
        assert isinstance(note, str)
        assert note.strip()


@pytest.mark.parametrize("pid", sorted(IDS))
def test_every_preset_is_a_valid_request(pid: str) -> None:
    GasRequest.model_validate(PRESETS[pid])


def preset_eta(pid: str) -> tuple[GasRequest, float]:
    r = GasRequest.model_validate(PRESETS[pid])
    n = sum(s.count for s in r.species)
    return r, eta_reachable(n, r.radius, r.box_width, r.box_height)


def test_argon_dilute_is_dilute_argon_in_a_large_box() -> None:
    r, eta = preset_eta("argon_dilute")
    assert 0.005 <= eta <= 0.02  # plan D3: η ≈ 0.01
    assert min(r.box_width, r.box_height) / (2 * r.radius) >= 40  # Slice 2 Acceptance 2
    assert len(r.species) == 1
    # argon 39.948 u (cited); 1e-4 relative allows the atomic mass constant's last digits
    assert abs(r.species[0].mass / M_AR - 1) <= 1e-4


def test_dense_fluid_is_near_03() -> None:
    _, eta = preset_eta("dense_fluid")
    assert 0.25 <= eta <= 0.35  # plan D3: η ≈ 0.3


def test_he_ar_mixture_has_two_species_mass_ratio_10() -> None:
    r, _ = preset_eta("he_ar_mixture")
    assert len(r.species) == 2
    masses = sorted(s.mass for s in r.species)
    # 39.948/4.0026 = 9.98: "mass ratio 10" in the plan, 1 % either way
    assert 9.9 <= masses[1] / masses[0] <= 10.1


def test_same_speed_starts_with_equal_speeds() -> None:
    r, _ = preset_eta("same_speed")
    assert r.start == "equal_speeds"
