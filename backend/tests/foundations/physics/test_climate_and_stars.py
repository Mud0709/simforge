"""The greenhouse effect and stars against hand-worked values, integration and measured stars."""
# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import pytest
from scipy.integrate import solve_ivp

from simforge.foundations.physics.greenhouse import model as greenhouse
from simforge.foundations.physics.greenhouse.schemas import GreenhouseInputs
from simforge.foundations.physics.stars import model as stars
from simforge.foundations.physics.stars.schemas import StarsInputs

SIGMA = 5.670374419e-8
YEAR = 365.25 * 86400


def planet(**kw: Any) -> Any:
    out = greenhouse.run(GreenhouseInputs(**kw))
    assert all(c.passed for c in out.checks), out.checks
    return out


def star(temperature: float, luminosity: float, parallax: float = 0.1) -> Any:
    out = stars.run(StarsInputs(temperature=temperature, luminosity=luminosity, parallax=parallax))
    assert all(c.passed for c in out.checks), out.checks
    return out.result


def test_earth_by_hand() -> None:
    r = planet().result
    assert (r.average_sunlight, r.sunlight_absorbed) == pytest.approx((340.25, 238.175))
    # 238.175 = σT⁴ gives 254.6 K; with 39% of the ground's infrared coming back, 288.1 K.
    assert r.without_gases == pytest.approx((238.175 / SIGMA) ** 0.25)
    assert r.surface_temperature == pytest.approx((238.175 / 0.61 / SIGMA) ** 0.25)
    assert r.surface_temperature == pytest.approx(288, abs=0.1)  # the measured average is 288 K
    assert r.warming == pytest.approx(33, abs=0.6)


def test_one_black_layer_warms_by_the_fourth_root_of_two() -> None:
    r = planet(absorbed=100, albedo=0).result
    assert r.surface_temperature / r.without_gases == pytest.approx(2**0.25)
    assert r.atmosphere_temperature == pytest.approx(r.without_gases)
    assert (r.straight_out, r.reflected) == (0, 0)


def test_no_gases_no_effect() -> None:
    r = planet(absorbed=0).result
    assert r.warming == 0
    assert (r.atmosphere_temperature, r.sent_back, r.planet_emissivity) == (None, 0, 1)


def test_the_curve_over_time_against_a_numerical_solution() -> None:
    rng = random.Random(6)
    for _ in range(25):
        kw = {
            "solar_constant": rng.uniform(100, 5000),
            "albedo": rng.uniform(0, 0.9),
            "absorbed": rng.uniform(0, 100),
            "start_temperature": rng.uniform(100, 600),
            "water_depth": 10 ** rng.uniform(0, 3),
        }
        line = next(v for v in planet(**kw).lines if v.id == "time")
        heat = 1025 * 3990 * kw["water_depth"]
        taken = kw["solar_constant"] / 4 * (1 - kw["albedo"])
        lets_out = SIGMA * (1 - kw["absorbed"] / 200)

        def rate(_: float, t: Any, a: float = taken, b: float = lets_out, c: float = heat) -> Any:
            return YEAR * (a - b * t**4) / c

        solved = solve_ivp(
            rate,
            (0, line.x[-1]),
            [kw["start_temperature"]],
            method="LSODA",
            t_eval=line.x,
            rtol=1e-10,
            atol=1e-9,
        )
        assert line.y == pytest.approx(list(solved.y[0]), rel=1e-7), kw


def test_starting_where_it_ends_changes_nothing() -> None:
    end = planet().result.surface_temperature
    line = next(v for v in planet(start_temperature=end).lines if v.id == "time")
    assert line.y == pytest.approx([end] * len(line.y), rel=1e-12)


def test_the_sun() -> None:
    r = star(5772, 1, 1)
    assert r.radius == pytest.approx(1, abs=1e-4)
    # One parsec is 206 265 astronomical units and 3.26 light years.
    assert r.distance_au == pytest.approx(206_264.8, abs=0.1)
    assert r.distance_ly == pytest.approx(3.2616, abs=1e-4)
    assert r.region == "main_sequence"
    # The usual textbook numbers: 4 million tonnes of mass and 600 million of hydrogen a second.
    assert r.mass_lost == pytest.approx(4.26, abs=0.01)
    assert r.hydrogen_fused == pytest.approx(600, rel=0.01)
    # 1361 W/m² at 1 au, thinned out by the square of 206 265.
    assert r.brightness == pytest.approx(1361 / 206_264.8**2, rel=1e-3)


@pytest.mark.parametrize(
    ("name", "temperature", "luminosity", "region", "radius"),
    [
        # Rounded values from the literature, so radii agree only to about a tenth.
        ("Sirius A", 9940, 25.4, "main_sequence", 1.71),
        ("Sirius B", 25000, 0.056, "white_dwarf", 0.0126),
        ("Proxima Centauri", 3000, 0.0016, "main_sequence", 0.154),
        ("Aldebaran", 3900, 440, "giant", 45),
        ("Betelgeuse", 3600, 1e5, "supergiant", 800),
        ("Rigel", 12100, 1.2e5, "supergiant", 79),
        ("Vega", 9600, 47, "main_sequence", 2.5),
        ("Spica", 25300, 2.05e4, "main_sequence", 7.5),
    ],
)
def test_known_stars(
    name: str, temperature: float, luminosity: float, region: str, radius: float
) -> None:
    r = star(temperature, luminosity)
    assert r.region == region, name
    assert r.radius == pytest.approx(radius, rel=0.12), name


def test_a_faint_cool_star_is_no_giant() -> None:
    # 3600 K with the Sun's light: 2.6 times its radius, far from a giant's 10 and more.
    assert star(temperature=3600, luminosity=1).region == "none"


def test_delta_cephei_pulsates() -> None:
    assert star(5900, 2000).in_strip
    assert not star(5772, 1).in_strip
    assert not star(3600, 1e5).in_strip


def test_mass_sets_the_end() -> None:
    # L = M^3.5: ten solar masses shine 3162 times as bright and last 316 times shorter.
    r = star(25000, 10**3.5)
    assert r.mass == pytest.approx(10)
    assert r.lifetime == pytest.approx(10 / 10**2.5)
    assert r.fate == "neutron star or black hole"
    assert star(5772, 1).fate == "white dwarf"
    assert star(3600, 1e5).fate is None


def test_the_radius_scales_as_the_formula_says() -> None:
    assert star(5772, 4).radius == pytest.approx(2 * star(5772, 1).radius)
    assert star(11544, 1).radius == pytest.approx(star(5772, 1).radius / 4)
    assert math.isclose(star(5772, 1, 0.05).distance, 20)
