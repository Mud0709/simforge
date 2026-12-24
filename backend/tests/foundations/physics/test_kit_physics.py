"""The kit's physics modules (P2, P4, P6-P8) against hand-worked values and independent methods.

Hand values come from the plan (docs/plans/TRACK_A_REMAINING_PLAN.md). References are other
methods: scipy's quadrature, root finder and linear solver, exact fractions, or stepping through
the physics in small steps.
"""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import itertools
import math
import random
from fractions import Fraction
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy import integrate, optimize

from simforge.foundations.physics.circuits import model as circuits
from simforge.foundations.physics.circuits.schemas import CircuitsInputs
from simforge.foundations.physics.doppler import model as doppler
from simforge.foundations.physics.doppler.schemas import DopplerInputs
from simforge.foundations.physics.energy import model as energy
from simforge.foundations.physics.energy import track
from simforge.foundations.physics.energy.schemas import EnergyInputs
from simforge.foundations.physics.gas_laws import model as gas_laws
from simforge.foundations.physics.gas_laws.schemas import GasLawsInputs
from simforge.foundations.physics.heating import model as heating
from simforge.foundations.physics.heating.schemas import HeatingInputs
from simforge.foundations.physics.slope import model as slope
from simforge.foundations.physics.slope.schemas import SlopeInputs
from simforge.foundations.physics.standing_waves import model as standing_waves
from simforge.foundations.physics.standing_waves.schemas import StandingWavesInputs

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def close(x: float, tolerance: float = TIGHT) -> Any:
    return pytest.approx(x, rel=tolerance, abs=0)


def random_runs(module: Any, inputs: Any, make: Any, seed: int, n: int = 400) -> list[Any]:
    """Runs of random settings that the model accepts; every one must pass its own checks."""
    rng, out = random.Random(seed), []
    for _ in range(n):
        try:
            r = inputs(**make(rng))
        except ValidationError:
            continue
        run = module.run(r)
        assert all(c.passed for c in run.checks), (r, run.checks)
        out.append((r, run.result))
    assert len(out) > n / 4
    return out


# --- P2: slope -----------------------------------------------------------------------------


def p2(**kw: Any) -> Any:
    return slope.run(SlopeInputs(**kw)).result


def test_block_slides_down_by_hand() -> None:
    # 5 kg at 30°: mg = 49.05, mg sin 30° = 24.525, N = 49.05·√3/2, μs·N = 16.99 < 24.525.
    r = p2()
    assert r.state == "slides_down"
    assert r.weight_down_slope == close(24.525)
    assert r.normal_force == close(49.05 * math.sqrt(3) / 2)
    assert r.acceleration == close(-9.81 * (0.5 - 0.3 * math.sqrt(3) / 2))
    assert r.slipping_angle == close(math.degrees(math.atan2(2, 5)))


def test_friction_only_matches_what_it_must() -> None:
    r = p2(slope_angle=15)
    assert (r.state, r.net_force, r.acceleration) == ("rests", 0, 0)
    assert r.friction == close(r.weight_down_slope)
    assert r.friction < r.friction_limit
    flat = p2(slope_angle=0, push=10)
    assert (flat.state, flat.friction) == ("rests", -10)


def test_a_slope_at_exactly_the_slipping_angle_holds() -> None:
    for mu in (0.1, 0.4, 1.0, 3.7):
        angle = math.degrees(math.atan(mu))
        assert p2(slope_angle=angle, static_friction=mu, dynamic_friction=mu).state == "rests"
        steeper = p2(slope_angle=angle + 1e-6, static_friction=mu, dynamic_friction=0)
        assert steeper.state == "slides_down"


def test_the_two_special_pushes_are_where_the_motion_changes() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        mu = rng.uniform(0.05, 1.5)
        return {
            "slope_angle": rng.uniform(1, 80),
            "static_friction": mu,
            "dynamic_friction": mu * rng.random(),
            "push_angle": rng.uniform(0, 80),
            "push": rng.uniform(0, 80),
        }

    states = set()
    for r, s in random_runs(slope, SlopeInputs, make, 1):
        states.add(s.state)
        for push, before, after in (
            (s.push_to_hold, "slides_down", "rests"),
            (s.push_to_move_up, "rests", "slides_up"),
        ):
            if push:
                at = [
                    slope.core.forces(r.model_copy(update={"push": push * f})).state
                    for f in (1 - 1e-6, 1 + 1e-6)
                ]
                assert at == [before, after], r
        if s.push_to_move_up is None:  # it lifts off before it starts up the slope
            lift = s.weight_into_slope / math.sin(math.radians(r.push_angle))
            assert slope.core.forces(r, lift * (1 - 1e-9)).state != "slides_up"
    assert states == {"rests", "slides_down", "slides_up"}


def test_a_push_that_lifts_can_be_what_starts_the_slide() -> None:
    # 20° holds on its own (tan 20° = 0.36 < 0.4). 20 N at 85° takes 19.92 N off N = 46.09 N, so
    # friction holds at most 10.47 N against 16.78 - 1.74 = 15.03 N.
    r = p2(slope_angle=20, push=20, push_angle=85)
    assert (r.state, r.push_to_hold) == ("slides_down", 0)
    assert r.friction_limit == pytest.approx(10.47, abs=0.005)
    assert p2(slope_angle=20).state == "rests"


def test_slope_refusals() -> None:
    with pytest.raises(ValidationError, match="never harder"):
        SlopeInputs(static_friction=0.2, dynamic_friction=0.3)
    with pytest.raises(ValidationError, match="lifts the block"):
        SlopeInputs(push=100, push_angle=60)


# --- P4: energy ----------------------------------------------------------------------------


def p4(**kw: Any) -> Any:
    return energy.run(EnergyInputs(**kw)).result


def test_without_resistance_only_the_height_matters() -> None:
    for shape in ("straight", "steep_start", "dip_and_hill"):
        t = p4(shape=shape, resistance=0, height=5, start_speed=2).track
        assert t.end_speed == close(math.sqrt(4 + 2 * 9.81 * 5), 1e-11)
        assert t.thermal == 0


def test_straight_track_by_hand() -> None:
    # 5 m down over 12 m: 13 m of track. 98.1 J at the top, 3 × 13 = 39 J lost.
    r = p4(shape="straight").track
    assert r.path_length == close(13)
    assert r.thermal == close(39)
    assert r.end_speed == close(math.sqrt(59.1), 1e-11)
    # Constant acceleration from rest: time = distance ÷ average speed.
    assert r.times[-1] == close(26 / math.sqrt(59.1), 1e-10)


def test_straight_track_stops_where_the_energy_runs_out() -> None:
    # R = 40 N against mg sin α = 19.62 × 5/13 = 7.546 N: ½·2·36 = (40 − 7.546)s.
    r = p4(shape="straight", resistance=40, start_speed=6).track
    assert r.outcome == "stops"
    assert r.path_length == close(36 / (40 - 19.62 * 5 / 13), 1e-11)
    assert not r.rolls_back


@pytest.mark.parametrize("shape", ["steep_start", "dip_and_hill"])
def test_curved_tracks_against_scipy(shape: str) -> None:
    rng = random.Random(2)
    outcomes = set()
    for _ in range(60):
        r = EnergyInputs(
            shape=shape,
            height=rng.uniform(1, 9),
            length=rng.uniform(2, 20),
            resistance=rng.uniform(0, 12),
            start_speed=rng.uniform(0.1, 5),
        )
        got = p4(**r.model_dump()).track
        outcomes.add(got.outcome)

        def path(x: float, r: EnergyInputs = r) -> float:
            out = integrate.quad(
                lambda u: math.hypot(1, track.gradient(r, u)), 0, x, epsabs=1e-12, limit=200
            )
            return float(out[0])

        def left(x: float, r: EnergyInputs = r) -> float:
            drop = r.height - track.height(r, x)
            start = r.start_speed**2 * r.mass / 2
            return start + r.mass * r.gravity * drop - r.resistance * path(x)

        if got.outcome == "reaches_end":
            assert got.path_length == close(path(r.length), 1e-9)
            assert got.kinetic == pytest.approx(left(r.length), abs=1e-8)
            assert min(left(r.length * i / 50) for i in range(51)) > 0
        else:
            x = got.end_distance
            root = optimize.brentq(left, x * (1 - 1e-3), min(x * (1 + 1e-3), 1.01 * r.length))
            assert x == close(root, 1e-8)
    assert outcomes == {"reaches_end", "stops"}


def test_gradient_is_the_slope_of_the_height() -> None:
    for shape in ("straight", "steep_start", "dip_and_hill"):
        r = EnergyInputs(shape=shape)
        for x in (0.7, 3.1, 6.6, 11.2):
            slope_there = (track.height(r, x + 1e-5) - track.height(r, x - 1e-5)) / 2e-5
            assert track.gradient(r, x) == pytest.approx(slope_there, abs=1e-8)


def test_a_ride_that_never_starts() -> None:
    # Straight track: mg sin α = 7.546 N. A resistive force just above holds it.
    assert p4(shape="straight", resistance=7.55).track.outcome == "never_starts"
    assert p4(shape="straight", resistance=7.54).track.outcome == "reaches_end"


def test_a_ball_can_roll_back_from_the_hill() -> None:
    r = p4(resistance=6).track
    assert r.outcome == "stops"
    assert r.rolls_back
    assert 0.3 < r.end_distance / 12 < 0.69  # between the dip and the top of the hill


def test_the_steepest_tracks_still_pass_their_checks() -> None:
    for shape, height in itertools.product(("straight", "steep_start", "dip_and_hill"), (1, 1000)):
        r = EnergyInputs(shape=shape, height=height, length=height / 100, resistance=0.5)
        assert all(c.passed for c in energy.run(r).checks), r
    with pytest.raises(ValidationError, match="too steep"):
        EnergyInputs(height=101, length=1)


def test_motor_by_hand() -> None:
    # 2 kg × 9.81 × 5 m = 98.1 J in 4 s from 200 J.
    m = p4(situation="motor").motor
    assert (m.useful_energy, m.input_energy) == (close(98.1), 200)
    assert m.efficiency == close(0.4905)
    assert m.useful_power == close(24.525)
    with pytest.raises(ValidationError, match=r"24\.525 W"):
        EnergyInputs(situation="motor", input_power=20)
    assert p4(situation="motor", input_power=24.525).motor.wasted_energy == pytest.approx(
        0, abs=1e-12
    )


def test_random_rides_pass_their_checks() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "shape": rng.choice(["straight", "steep_start", "dip_and_hill"]),
            "situation": rng.choice(["track", "track", "motor"]),
            "mass": 10 ** rng.uniform(-2, 3),
            "height": 10 ** rng.uniform(-1, 2),
            "length": 10 ** rng.uniform(-1, 3),
            "resistance": 10 ** rng.uniform(-3, 3),
            "start_speed": rng.choice([0, 10 ** rng.uniform(-2, 2)]),
            "input_power": 10 ** rng.uniform(0, 6),
        }

    seen = {s.track.outcome for _, s in random_runs(energy, EnergyInputs, make, 3) if s.track}
    assert seen == {"reaches_end", "stops", "never_starts"}


# --- P6: standing waves --------------------------------------------------------------------


def p6(**kw: Any) -> Any:
    return standing_waves.run(StandingWavesInputs(**kw)).result


def test_a_string_by_hand() -> None:
    # 286 m/s on 0.65 m: λ₁ = 1.3 m, f₁ = 220 Hz (the A string of a guitar is 110 Hz).
    r = p6(harmonic=2)
    assert [round(h.frequency, 9) for h in r.series] == [220, 440, 660, 880, 1100, 1320]
    assert r.wavelength == close(0.65)
    assert r.nodes == [0, close(0.325), close(0.65)]
    assert r.antinodes == [close(0.1625), close(0.4875)]


def test_pipes_by_hand() -> None:
    # 340 m/s in 0.85 m. Open: f₁ = 200 Hz. Closed at one end: 100 Hz, then 300 and 500.
    opened = p6(medium="open_pipe", length=0.85, wave_speed=340, harmonic=1)
    assert opened.frequency == close(200)
    assert opened.nodes == [close(0.425)]
    assert opened.antinodes == [0, close(0.85)]
    closed = p6(medium="closed_pipe", length=0.85, wave_speed=340, harmonic=3)
    assert [round(h.frequency, 9) for h in closed.series[:3]] == [100, 300, 500]
    assert closed.frequency == close(300)
    assert closed.nodes == [0, close(0.85 * 2 / 3)]
    assert closed.antinodes == [close(0.85 / 3), close(0.85)]
    with pytest.raises(ValidationError, match="only odd ones"):
        StandingWavesInputs(medium="closed_pipe", harmonic=2)


def test_the_drawn_wave_is_still_at_nodes_and_largest_at_antinodes() -> None:
    for medium, n in itertools.product(("string", "open_pipe", "closed_pipe"), range(1, 16)):
        if medium == "closed_pipe" and n % 2 == 0:
            continue
        out = standing_waves.run(StandingWavesInputs(medium=medium, harmonic=n))
        assert all(c.passed for c in out.checks)
        k = 2 * math.pi / out.result.wavelength
        shape = math.cos if medium == "open_pipe" else math.sin
        assert all(abs(shape(k * x)) < 1e-12 for x in out.result.nodes)
        assert all(abs(abs(shape(k * x)) - 1) < 1e-12 for x in out.result.antinodes)
        assert len(out.result.nodes) + len(out.result.antinodes) == (
            n + 1 if medium == "closed_pipe" else 2 * n + 1
        )


def test_standing_waves_random_cases() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "medium": rng.choice(["string", "open_pipe", "closed_pipe"]),
            "length": 10 ** rng.uniform(-2, 2),
            "wave_speed": 10 ** rng.uniform(0, 4),
            "harmonic": rng.randint(1, 15),
        }

    for r, s in random_runs(standing_waves, StandingWavesInputs, make, 8):
        # The wave travels one wavelength in one period, whatever the instrument.
        assert s.wavelength == close(r.wave_speed * s.period)
        assert s.frequency == close(r.harmonic * s.first_harmonic)


# --- P6: Doppler ---------------------------------------------------------------------------


def p6b(**kw: Any) -> Any:
    return doppler.run(DopplerInputs(**kw)).result


def test_sound_by_hand() -> None:
    # 500 Hz at 340 m/s, moving at 30 m/s: ×340/310 and ×340/370; a listener: ×370/340.
    r = p6b()
    assert (r.received_frequency, r.other_way_frequency) == (
        close(500 * 340 / 310),
        close(500 * 340 / 370),
    )
    assert r.received_wavelength == close(310 / 500)
    listener = p6b(case="observer")
    assert listener.received_frequency == close(500 * 370 / 340)
    assert listener.received_wavelength == close(340 / 500)
    away = p6b(direction="away")
    assert away.received_frequency == close(r.other_way_frequency)


def test_light_by_hand() -> None:
    # 0.6c apart: √(1.6/0.4) = 2, so every wavelength doubles. The simple formula says 1.6.
    c = 299_792.458
    r = p6b(case="light", direction="away", light_speed=0.6 * c, wavelength=500)
    assert r.received_wavelength == close(1000)
    assert r.simple_wavelength == close(800)
    assert r.simple_error == close(-0.2)
    slow = p6b(case="light", direction="away", light_speed=300, wavelength=500)
    assert abs(slow.simple_error) < 1e-6  # about ½(v/c)² = 5e-7


def test_doppler_random_cases_and_refusal() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "case": rng.choice(["source", "observer", "light"]),
            "direction": rng.choice(["towards", "away"]),
            "speed": rng.uniform(0, 330),
            "frequency": 10 ** rng.uniform(-2, 6),
            "light_speed": 10 ** rng.uniform(0, 5.43),
        }

    for _, s in random_runs(doppler, DopplerInputs, make, 4):
        assert (s.received_frequency >= s.sent_frequency) == (s.frequency_change >= 0)
    with pytest.raises(ValidationError, match="below that of sound"):
        DopplerInputs(speed=340)
    assert p6b(speed=0).frequency_change == 0


# --- P7: heating ---------------------------------------------------------------------------


def p7(**kw: Any) -> Any:
    return heating.run(HeatingInputs(**kw)).result


def test_water_by_hand() -> None:
    # 0.5 kg: 21 kJ to 0 °C, 167 kJ to melt, 210 kJ to 100 °C, 1130 kJ to boil, at 1 kW.
    r = p7()
    assert [s.energy for s in r.stages] == [21000, 167000, 210000, 1130000, 0]
    assert [s.starts for s in r.stages] == [0, 21, 188, 398, 1528]
    assert (r.phase, r.temperature) == ("boiling", 100)
    assert r.changed == close(202 / 1130)
    assert p7(time=10).temperature == close(-20 + 200 / 21)
    assert (p7(time=100).phase, p7(time=100).changed) == ("melting", close(79 / 167))
    assert p7(time=1628).temperature == close(200)


def test_starting_in_other_phases() -> None:
    assert [s.phase for s in p7(start_temperature=20).stages] == ["liquid", "boiling", "gas"]
    assert [s.phase for s in p7(start_temperature=120).stages] == ["gas"]
    assert p7(start_temperature=0, time=0).phase == "melting"
    assert p7(start_temperature=120, time=0).temperature == 120


def test_heating_against_small_steps() -> None:
    """March the sample forward in small portions of energy: warm it, or change its phase."""

    def make(rng: random.Random) -> dict[str, Any]:
        melt = rng.uniform(-100, 100)
        return {
            "mass": rng.uniform(0.1, 2),
            "start_temperature": rng.uniform(-200, 250),
            "power": rng.uniform(100, 3000),
            "time": rng.uniform(1, 3000),
            "melting_point": melt,
            "boiling_point": melt + rng.uniform(10, 200),
        }

    steps, seen = 20_000, set()
    # Every run passes its own checks; the first 30 are also marched through, which is slow.
    for r, s in random_runs(heating, HeatingInputs, make, 5)[:30]:
        seen.add(s.phase)
        portion = r.power * r.time / steps / r.mass
        t = r.start_temperature
        melted = 1.0 if t > r.melting_point else 0.0
        boiled = 1.0 if t > r.boiling_point else 0.0
        for _ in range(steps):
            if t >= r.melting_point and melted < 1:
                melted += portion / r.fusion_heat
            elif t >= r.boiling_point and boiled < 1:
                boiled += portion / r.vaporisation_heat
            else:
                c = r.solid_capacity if melted < 1 else r.liquid_capacity
                t += portion / (r.gas_capacity if boiled >= 1 else c)
        # Each boundary can be missed by one portion of energy, at most four in all.
        assert s.temperature == pytest.approx(t, abs=4 * portion / 1000)
        if s.phase == "boiling":
            assert s.changed == pytest.approx(boiled, abs=4 * portion / r.vaporisation_heat)
    assert len(seen) >= 4


def test_heating_refusals() -> None:
    with pytest.raises(ValidationError, match="above the melting point"):
        HeatingInputs(melting_point=50, boiling_point=40)
    with pytest.raises(ValidationError, match="far beyond"):
        HeatingInputs(mass=1e-6, power=1e12, time=1e9)


# --- P7: gas laws --------------------------------------------------------------------------


def p7b(**kw: Any) -> Any:
    return gas_laws.run(GasLawsInputs(**kw)).result


def test_each_gas_law_by_hand() -> None:
    r = p7b()  # 100 kPa and 2 litres squeezed to 1 litre at 300 K
    assert (r.after.pressure, r.after.temperature) == (200, 300)
    assert r.moles == close(200 / (8.31446261815324 * 300))
    assert r.after.particle_energy == close(1.5 * 1.380649e-23 * 300)
    warm = p7b(keep="pressure", new_volume=3)
    assert (warm.after.pressure, warm.after.temperature) == (100, 450)
    heated = p7b(keep="volume", new_temperature=450)
    assert (heated.after.pressure, heated.after.volume) == (close(150), 2)


def test_the_gas_constant_is_the_product_of_the_other_two() -> None:
    exact = Fraction("1.380649e-23") * Fraction("6.02214076e23")
    assert Fraction("8.31446261815324") == exact


def test_gas_law_random_cases() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "keep": rng.choice(["temperature", "pressure", "volume"]),
            "pressure": 10 ** rng.uniform(-2, 5),
            "volume": 10 ** rng.uniform(-2, 5),
            "temperature": 10 ** rng.uniform(0.1, 4),
            "new_volume": 10 ** rng.uniform(-2, 5),
            "new_temperature": 10 ** rng.uniform(0.1, 4),
        }

    for r, s in random_runs(gas_laws, GasLawsInputs, make, 6):
        assert getattr(s.after, r.keep) == getattr(s.before, r.keep)


# --- P8: circuits --------------------------------------------------------------------------


def p8(**kw: Any) -> Any:
    return circuits.run(CircuitsInputs(**kw)).result


def test_mixed_circuit_by_hand() -> None:
    # 6 ∥ 12 = 4 Ω; 1 + 3 + 4 = 8 Ω; 12 V / 8 Ω = 1.5 A, of which 1 A takes the 6 Ω.
    r = p8()
    assert (r.current, r.terminal_voltage) == (1.5, 10.5)
    assert [x.current for x in r.resistors] == [1.5, 1, 0.5]
    assert [x.voltage for x in r.resistors] == [4.5, 6, 6]
    assert [x.power for x in r.resistors] == [6.75, 6, 3]
    assert (r.cell_power, r.internal_power) == (18, 2.25)


def test_series_and_parallel_by_hand() -> None:
    s = p8(layout="series", internal_resistance=3)  # 12 V over 24 Ω
    assert (s.current, s.terminal_voltage) == (0.5, 10.5)
    assert [x.voltage for x in s.resistors] == [1.5, 3, 6]
    p = p8(layout="parallel", internal_resistance=0)
    assert [x.current for x in p.resistors] == [4, 2, 1]
    assert p.external_resistance == close(12 / 7)


def test_circuits_against_kirchhoffs_equations() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "layout": rng.choice(["series", "parallel", "mixed"]),
            "emf": rng.uniform(1, 50),
            "internal_resistance": rng.choice([0, rng.uniform(0.01, 20)]),
            **{f"resistance_{i}": 10 ** rng.uniform(-1, 2) for i in (1, 2, 3)},
        }

    for r, s in random_runs(circuits, CircuitsInputs, make, 7):
        r1, r2, r3, inner = r.resistance_1, r.resistance_2, r.resistance_3, r.internal_resistance
        rows = {  # unknowns I₁, I₂, I₃: loops, and the junction where there is one
            "series": [[1, -1, 0], [0, 1, -1], [inner + r1, r2, r3]],
            "parallel": [[r1, -r2, 0], [0, r2, -r3], [inner + r1, inner, inner]],
            "mixed": [[1, -1, -1], [0, r2, -r3], [inner + r1, r2, 0]],
        }[r.layout]
        want = np.linalg.solve(np.array(rows, dtype=float), np.array([0, 0, r.emf]))
        # Resistances span a factor of 1000, so solving may lose about four digits.
        assert [x.current for x in s.resistors] == [close(float(i), 1e-11) for i in want]


@pytest.mark.parametrize(
    "module", [slope, energy, standing_waves, doppler, heating, gas_laws, circuits]
)
def test_every_response_explains_itself(module: Any) -> None:
    assert module.MODEL_INFO.id == f"physics.foundations.{module.__name__.split('.')[-2]}"
    assert module.ASSUMPTIONS
    assert module.EQUATIONS
    assert module.METHOD_NOTE
