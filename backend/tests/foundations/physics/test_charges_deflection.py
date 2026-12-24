"""Two charges, and a charge between plates, against hand-worked values and Newton's second law."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.integrate import solve_ivp

from simforge.foundations.physics.charges import model as charges
from simforge.foundations.physics.charges.schemas import ChargesInputs
from simforge.foundations.physics.deflection import model as deflection
from simforge.foundations.physics.deflection.schemas import PARTICLES, DeflectionInputs

K = 1 / (4 * math.pi * 8.8541878188e-12)  # from ε₀ (CODATA 2022), not the module's constant
TIGHT = 1e-9  # ε₀ is given to eleven figures


def two(**kw: Any) -> Any:
    return charges.run(ChargesInputs(**kw))


def fly(**kw: Any) -> Any:
    return deflection.run(DeflectionInputs(**kw))


def test_two_charges_by_hand() -> None:
    r = two().result
    # 4 nC and 1 nC, 6 cm apart.
    assert r.force == pytest.approx(K * 4e-18 / 0.0036, rel=TIGHT)
    assert not r.attract
    # √4 : √1, so 4 cm from the larger and 2 cm from the smaller.
    assert r.zero_at == pytest.approx(4, rel=1e-12)
    # The point (4, 3) is 5 cm from charge 1, in a 3-4-5 triangle, and (−2, 3) from charge 2.
    far = 4e-2**2 + 3e-2**2
    assert r.field_1 == pytest.approx((K * 4e-9 / far * 0.8, K * 4e-9 / far * 0.6), rel=TIGHT)
    near = math.sqrt(13) / 100
    assert r.field_2 == pytest.approx(
        (-K * 1e-9 * 0.02 / near**3, K * 1e-9 * 0.03 / near**3), rel=TIGHT
    )
    assert r.potential == pytest.approx(K * (4e-9 / 0.05 + 1e-9 / near), rel=TIGHT)


def test_unlike_charges() -> None:
    # The field is zero beyond the smaller charge: 4/12² = 1/6².
    assert two(charge_2=-1).result.zero_at == pytest.approx(12, rel=1e-12)
    assert two(charge_1=1, charge_2=-4).result.zero_at == pytest.approx(-6, rel=1e-12)
    dipole = two(charge_2=-4, point_x=3, point_y=0).result
    assert dipole.zero_at is None
    assert dipole.attract
    assert dipole.energy < 0
    # Halfway between equal and opposite charges both fields point the same way and V is 0.
    assert dipole.field[0] == pytest.approx(2 * K * 4e-9 / 0.0009, rel=TIGHT)
    assert dipole.potential == pytest.approx(0, abs=1e-9)


def test_far_away_two_charges_look_like_one() -> None:
    r = two(point_x=4000, point_y=3000).result
    # The next term is at most distance/radius = 6/5000 of it.
    assert r.field_strength == pytest.approx(K * 5e-9 / 50**2, rel=1.2e-3)


def test_swapping_and_flipping_the_charges() -> None:
    rng = random.Random(6)
    for _ in range(200):
        q1, q2 = (rng.choice([-1, 1]) * rng.uniform(0.01, 100) for _ in range(2))
        x, y = rng.uniform(-20, 20), rng.uniform(1, 20)
        out = two(charge_1=q1, charge_2=q2, point_x=x, point_y=y)
        assert all(c.passed for c in out.checks), (q1, q2, x, y, out.checks)
        r = out.result
        other = two(charge_1=q2, charge_2=q1, point_x=6 - x, point_y=y).result  # seen from behind
        assert other.force == pytest.approx(r.force, rel=1e-12)
        size = math.hypot(*r.field_1) + math.hypot(*r.field_2)
        assert other.field == pytest.approx((-r.field[0], r.field[1]), rel=0, abs=1e-11 * size)


def test_places_and_charges_without_a_field_are_refused() -> None:
    with pytest.raises(ValidationError, match="on top of a charge"):
        ChargesInputs(point_x=6, point_y=0.05)
    with pytest.raises(ValidationError, match=r"at least 0\.001"):
        ChargesInputs(charge_2=0)


def test_an_electron_between_plates_by_hand() -> None:
    r = fly().result
    e_over_m = 1.602176634e-19 / 9.1093837139e-31
    # 200 V over 2 cm is 10,000 V/m; 6 cm at 2e7 m/s takes 3 ns.
    assert r.field == pytest.approx(10_000, rel=1e-12)
    assert r.time == pytest.approx(3e-9, rel=1e-10)
    up = e_over_m * 1e4
    assert r.deflection == pytest.approx(100 * up * 9e-18 / 2, rel=1e-10)
    assert r.angle == pytest.approx(math.degrees(math.atan(up * 3e-9 / 2e7)), rel=1e-10)
    assert r.outcome == "through"
    assert r.straight_field == pytest.approx(0.5, rel=1e-12)  # 1e4/2e7 T
    assert r.gun_voltage == pytest.approx(4e14 / (2 * e_over_m), rel=1e-12)
    # Twice the voltage bends it twice as much, 1.58 cm, more than the 1 cm to the plate.
    assert fly(voltage=400).result.outcome == "top"
    assert fly(voltage=-400).result.outcome == "bottom"
    # A proton is pushed the other way and is 1836 times heavier.
    p = fly(particle="proton").result
    ratio = PARTICLES["proton"][1] / PARTICLES["electron"][1]
    assert p.deflection == pytest.approx(-r.deflection / ratio, rel=1e-9)


@pytest.mark.parametrize("particle", list(PARTICLES))
def test_the_selector_lets_one_speed_through(particle: str) -> None:
    # v = E/B does not depend on the particle.
    r = fly(particle=particle, magnetic=0.5).result
    assert r.outcome == "through"
    assert abs(r.deflection) < 1e-12


def test_a_magnetic_field_alone_bends_it_in_a_circle() -> None:
    r = fly(voltage=0, magnetic=20, gap=5, particle="electron")
    # r = mv/(eB) = 5.69 mm: half a circle, and out where it came in, two radii down.
    radius = 9.1093837139e-31 * 2e7 / (1.602176634e-19 * 0.02)
    assert r.result.outcome == "back"
    assert r.result.deflection == pytest.approx(-200 * radius, rel=1e-9)
    assert r.result.time == pytest.approx(math.pi * radius / 2e7, rel=1e-9)
    assert r.result.speed_out == pytest.approx(20, rel=1e-12)


def test_paths_against_newtons_second_law() -> None:
    rng = random.Random(8)
    seen: dict[str, int] = {}
    ran = 0
    while ran < 60:
        name = rng.choice(list(PARTICLES))
        kw = {
            "particle": name,
            "speed": 10 ** rng.uniform(-1, 1.47),
            "voltage": rng.uniform(-3000, 3000),
            "gap": rng.uniform(0.5, 10),
            "length": rng.uniform(0.5, 30),
            "magnetic": rng.choice([-1, 1]) * 10 ** rng.uniform(-1, 2),
        }
        try:
            r = DeflectionInputs(**kw)  # type: ignore[arg-type]
        except ValidationError:
            continue
        out = deflection.run(r).result
        units, mass = PARTICLES[name]
        charge = units * 1.602176634e-19
        # The force itself, F = q(E + v × B), with E down for a positive top plate and B into
        # the page: written with vectors in three dimensions, unlike the module.
        e = np.array([0, -r.voltage / (r.gap / 100), 0])
        b = np.array([0, 0, -r.magnetic / 1000])

        def rate(
            _: float,
            s: np.ndarray,
            e: np.ndarray = e,
            b: np.ndarray = b,
            pull: float = charge / mass,
        ) -> np.ndarray:
            return np.concatenate([s[3:], pull * (e + np.cross(s[3:], b))])

        path = solve_ivp(
            rate,
            (0, out.time),
            [0, 0, 0, r.speed * 1e6, 0, 0],
            method="DOP853",
            rtol=1e-11,
            atol=1e-13,
            dense_output=True,
        )
        x, y = path.y[0], path.y[1]
        size = r.length + r.gap
        assert 100 * x[-1] == pytest.approx(out.distance, abs=1e-6 * size), kw
        assert 100 * y[-1] == pytest.approx(out.deflection, abs=1e-6 * size), kw
        # It did not leave earlier.
        early = 100 * path.sol(np.linspace(0, 0.999 * out.time, 2000))
        assert early[0].min() > -1e-6 * size, kw
        assert early[0].max() < r.length, kw
        assert np.abs(early[1]).max() < r.gap / 2, kw
        seen[out.outcome] = seen.get(out.outcome, 0) + 1
        ran += 1
    assert set(seen) == {"through", "top", "bottom", "back"}


def test_a_field_that_balances_is_never_refused() -> None:
    # 300 V over 2 cm at 5e5 m/s: B = E/v = 30 mT, where it would circle about 100 times.
    r = fly(speed=0.5, voltage=300, magnetic=30).result
    assert r.outcome == "through"
    assert r.time == pytest.approx(0.06 / 5e5, rel=1e-9)
    assert abs(r.deflection) < 1e-9
    # Millions of circles of no size, and a field given to three figures only.
    r = fly(speed=0.01, voltage=100, gap=1, length=100, magnetic=1000).result
    assert r.time == pytest.approx(1 / 1e4, rel=1e-9)
    r = fly(speed=0.3, voltage=1000, gap=1, length=30, magnetic=333).result
    assert r.outcome == "through"
    assert abs(r.deflection) < 1e-3


def test_only_real_loops_are_refused() -> None:
    # Half a circle and out again: r = mv/(eB) = 2.3 mm.
    assert fly(voltage=0, magnetic=50).result.outcome == "back"
    assert fly(magnetic=50).result.outcome == "back"
    refused = accepted = 0
    rng = random.Random(3)
    for _ in range(3000):
        kw = {
            "speed": 10 ** rng.uniform(-2, 1.47),
            "voltage": rng.choice([-1, 1]) * 10 ** rng.uniform(1, 3.69),
            "gap": 10 ** rng.uniform(-1, 1),
            "length": 10 ** rng.uniform(0, 2),
            "magnetic": rng.choice([-1, 1]) * 10 ** rng.uniform(0, 3),
        }
        spin = 1.602176634e-19 / 9.1093837139e-31 * kw["magnetic"] / 1000
        try:
            out = fly(**kw).result
        except ValidationError as error:
            assert "round and round" in str(error)  # noqa: PT017
            refused += 1
            if refused > 15:
                continue
            # The first 100 turns by Newton's second law, in units of a turn and of E/B.
            drift = kw["voltage"] / kw["gap"] * 100 / (kw["magnetic"] / 1000)
            unit = 100 * drift / abs(spin)  # cm
            path = solve_ivp(
                lambda _, s: [s[2], s[3], s[3], 1 - s[2]],
                (0, 200 * math.pi),
                [0, 0, kw["speed"] * 1e6 / drift, 0],
                method="DOP853",
                rtol=1e-10,
                atol=1e-12,
                max_step=0.1,
            )
            x, y = path.y[0] * unit, path.y[1] * unit
            assert drift > 0, kw
            assert x.min() >= -1e-6 * unit, kw
            assert x.max() < kw["length"] * (1 + 1e-6), kw
            assert np.abs(y).max() < kw["gap"] / 2, kw
        else:
            accepted += 1
            assert out.time > 0
    assert refused > 15
    assert accepted > 1000


def test_the_whole_range_of_settings_finishes() -> None:
    rng = random.Random(1)
    refused = 0
    for _ in range(600):
        kw = {
            "particle": rng.choice(list(PARTICLES)),
            "speed": 10 ** rng.uniform(-2, 1.47),
            "voltage": rng.choice([0, 1, -1]) * 10 ** rng.uniform(-2, 3.69),
            "gap": 10 ** rng.uniform(-1, 2),
            "length": 10 ** rng.uniform(-1, 2),
            "magnetic": rng.choice([0, 1, -1]) * 10 ** rng.uniform(-4, 3),
        }
        try:
            out = fly(**kw)
        except ValidationError as error:
            assert "round and round" in str(error)  # noqa: PT017
            refused += 1
            continue
        assert all(c.passed for c in out.checks), (kw, out.checks)
        assert out.elapsed_ms < 1000
    assert refused < 60
