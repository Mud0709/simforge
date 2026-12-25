"""Refraction against hand-worked values, Fermat's least time and Brewster's angle."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import pytest
from scipy.optimize import minimize_scalar

from simforge.foundations.physics.refraction import model
from simforge.foundations.physics.refraction.schemas import RefractionInputs


def ray(**kw: Any) -> Any:
    return model.run(RefractionInputs(**kw)).result


def test_into_glass_by_hand() -> None:
    r = ray(angle=30)
    # sin θ₂ = 0.5/1.5 = 1/3.
    assert r.refracted_angle == pytest.approx(math.degrees(math.asin(1 / 3)), rel=1e-13)
    assert (r.wavelength_1, r.wavelength_2) == (600, 400)
    assert r.speed_2 == pytest.approx(1.99861639, rel=1e-8)
    assert r.frequency == pytest.approx(4.99654097, rel=1e-8)
    assert r.critical_angle is None
    # Straight on: ((1.5 − 1)/(1.5 + 1))² = 4%.
    head_on = ray(angle=0)
    assert head_on.refracted_angle == 0
    assert head_on.reflected_share == pytest.approx(0.04, rel=1e-13)


def test_out_of_glass() -> None:
    # sin θc = 2/3.
    inside = {"index_1": 1.5, "index_2": 1.0}
    critical = ray(**inside).critical_angle
    assert critical == pytest.approx(41.8103148957786, rel=1e-12)
    assert not ray(**inside, angle=critical - 1e-6).total_reflection
    past = ray(**inside, angle=critical + 1e-6)
    assert past.total_reflection
    assert past.reflected_share == 1
    # The path is the same backwards.
    there = ray(angle=35).refracted_angle
    assert ray(**inside, angle=there).refracted_angle == pytest.approx(35, rel=1e-12)


def test_equal_indices_change_nothing() -> None:
    r = ray(index_1=1.37, index_2=1.37, angle=71)
    assert (r.refracted_angle, r.bend) == (71, 0)
    assert r.reflected_share == 0
    out = model.run(RefractionInputs(index_1=1.5, index_2=1.5))
    assert max(next(v for v in out.lines if v.id == "reflected").y) == 0


def test_light_takes_the_quickest_path() -> None:
    # Fermat's principle: of all paths between two points, light takes the one of least time.
    rng = random.Random(2)
    done = 0
    while done < 40:
        n1, n2, angle = rng.uniform(1, 3), rng.uniform(1, 3), rng.uniform(1, 85)
        out = model.run(RefractionInputs(index_1=n1, index_2=n2, angle=angle))
        assert all(c.passed for c in out.checks), out.checks
        if out.result.total_reflection:
            assert math.sin(math.radians(angle)) > n2 / n1
            continue
        if out.result.refracted_angle > 85:
            continue  # so flat that the least time is too shallow to search for
        done += 1
        # From 1 above the boundary to 1 below it, both on the calculated ray through 0.
        back = math.tan(math.radians(angle))
        on = math.tan(math.radians(out.result.refracted_angle))

        def time(x: float, n1: float = n1, n2: float = n2, a: float = back, b: float = on) -> float:
            return n1 * math.hypot(1, x + a) + n2 * math.hypot(1, b - x)

        best = minimize_scalar(time, bounds=(-back, on), method="bounded", options={"xatol": 1e-9})
        # The time is flat at its least, so a search finds the place to about √(rounding).
        assert best.x == pytest.approx(0, abs=1e-5 * (1 + back + on) ** 2)


def test_the_reflected_share_at_brewsters_angle() -> None:
    # At tan θ = n₂/n₁ light of one polarisation isn't reflected; half of the other's share is left.
    n = 1.5
    r = ray(angle=math.degrees(math.atan(n)))
    across = ((n * n - 1) / (n * n + 1)) ** 2
    assert r.reflected_share == pytest.approx(across / 2, rel=1e-12)
