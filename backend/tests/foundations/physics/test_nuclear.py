"""Energy levels, scattering and fission against hand-worked values and numerical solutions."""
# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.integrate import solve_ivp

from simforge.foundations.physics.fission import model as fission
from simforge.foundations.physics.fission.schemas import GENERATIONS, FissionInputs
from simforge.foundations.physics.gold_foil import model as foil
from simforge.foundations.physics.gold_foil.schemas import GoldFoilInputs
from simforge.foundations.physics.levels import model as levels
from simforge.foundations.physics.levels.schemas import LevelsInputs


def jump(a: int, b: int) -> Any:
    out = levels.run(LevelsInputs(start_level=a, end_level=b))
    assert all(c.passed for c in out.checks), out.checks
    return out.result


def fly(**kw: Any) -> Any:
    out = foil.run(GoldFoilInputs(**kw))
    assert all(c.passed for c in out.checks), out.checks
    return out


def chain(**kw: Any) -> Any:
    out = fission.run(FissionInputs(**kw))
    assert all(c.passed for c in out.checks), out.checks
    return out


# Energy levels ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("a", "b", "measured", "region"),
    [
        # Hydrogen lines measured in a vacuum, in nm.
        (2, 1, 121.567, "ultraviolet"),
        (3, 2, 656.47, "visible"),
        (4, 2, 486.27, "visible"),
        (5, 2, 434.17, "visible"),
        (4, 3, 1875.6, "infrared"),
    ],
)
def test_measured_lines(a: int, b: int, measured: float, region: str) -> None:
    r = jump(a, b)
    # The nucleus is taken to stay still, which makes every line 1/1836 too short.
    assert r.wavelength * (1 + 1 / 1836.15) == pytest.approx(measured, rel=3e-5)
    assert (r.kind, r.region) == ("emission", region)


def test_up_and_down_are_the_same_photon() -> None:
    up, down = jump(2, 5), jump(5, 2)
    assert (up.kind, down.kind) == ("absorption", "emission")
    assert (up.photon_energy, up.wavelength) == (down.photon_energy, down.wavelength)


def test_ground_state_of_bohr() -> None:
    r = jump(1, 2)
    assert r.start_energy == pytest.approx(-13.6057, abs=1e-4)
    assert r.start_radius == pytest.approx(52.9177, abs=1e-4)
    assert r.end_radius == pytest.approx(4 * r.start_radius)
    # c times the fine-structure constant, 1/137.036.
    assert r.start_speed == pytest.approx(299.792458 / 137.036, rel=1e-5)
    # 13.6 × 3/4 eV, and E = hf.
    assert r.photon_energy == pytest.approx(10.204, abs=1e-3)
    assert r.frequency == pytest.approx(10.2043 * 1.602177e-19 / 6.62607e-34 / 1e14, rel=1e-4)


def test_no_jump_is_refused() -> None:
    with pytest.raises(ValidationError, match="doesn't jump"):
        LevelsInputs(start_level=4, end_level=4)


# Gold foil ----------------------------------------------------------------------------------


def test_head_on_by_hand() -> None:
    # k·2e·79e/(5 MeV) = 158 × 1.44 MeV fm ÷ 5 MeV.
    r = fly(offset=0).result
    assert r.head_on == pytest.approx(158 * 1.43996 / 5, rel=1e-5)
    assert (r.angle, r.closest, r.slowest) == (180, r.head_on, 0)
    # Aiming half that distance beside the nucleus turns it by a right angle.
    assert fly(offset=r.head_on / 2).result.angle == pytest.approx(90)


def test_the_nucleus() -> None:
    r = fly().result
    assert r.nuclear_radius == pytest.approx(1.2 * 5.8186, abs=1e-3)
    assert r.density == pytest.approx(2.3, abs=0.01)
    assert r.neutrons == 118
    # Every nucleus has the same density.
    assert fly(protons=6, nucleons=12).result.density == pytest.approx(r.density)
    assert not r.touches
    assert fly(offset=0, energy=26).result.touches
    assert not fly(offset=0, energy=25).result.touches
    with pytest.raises(ValidationError, match="at least 79 nucleons"):
        GoldFoilInputs(nucleons=78)


def test_paths_against_newtons_law() -> None:
    rng = random.Random(8)
    for _ in range(30):
        kw = {
            "energy": rng.uniform(0.5, 50),
            "protons": rng.randint(1, 100),
            "nucleons": 250,
            "offset": rng.choice([0.0, 10 ** rng.uniform(-1, 2.5)]),
        }
        out = fly(**kw)
        line = next(v for v in out.lines if v.id == "path")
        # Units: fm, MeV, and time so that the speed far away is 1; then m = 2E.
        push = 2 * kw["protons"] * 1.4399645 / (2 * kw["energy"])

        def force(_: float, s: Any, k: float = push) -> list[float]:
            far = math.hypot(s[0], s[1]) ** 3
            return [s[2], s[3], k * s[0] / far, k * s[1] / far]

        b, d, r = kw["offset"], out.result.head_on, math.hypot(line.x[0], line.y[0])
        speed = math.sqrt(1 - d / r)
        # The direction there follows from angular momentum: r × v = −b (it flies to the right).
        x, y = line.x[0], line.y[0]
        along = math.sqrt(speed**2 - (b / r) ** 2)
        vx = (-along * x + b * y / r) / r
        vy = (-along * y - b * x / r) / r
        end = 2 * 7 * max(d, b)
        got = solve_ivp(force, (0, end), [x, y, vx, vy], method="DOP853", rtol=1e-11, atol=1e-11)
        size = max(d, b)
        assert got.y[0][-1] == pytest.approx(line.x[-1], abs=1e-4 * size), kw
        assert got.y[1][-1] == pytest.approx(line.y[-1], abs=1e-4 * size), kw
        # It leaves far from the nucleus at nearly the angle of Rutherford's formula.
        final = math.degrees(math.atan2(got.y[3][-1], got.y[2][-1]))
        assert final == pytest.approx(out.result.angle, abs=5), kw


# Fission ------------------------------------------------------------------------------------


def test_neutrons_by_hand() -> None:
    # 2.5 × 0.8 × 0.75 × 0.8.
    r = chain().result
    assert r.multiplication == pytest.approx(1.2)
    assert (r.behaviour, r.steady_rods) == ("grows", pytest.approx(37.5))
    assert r.after == pytest.approx(100 * 1.2**12)
    assert chain(rods=37.5).result.behaviour == "steady"
    assert chain(rods=60).result.behaviour == "dies out"
    fast = chain(moderator="none").result
    assert fast.multiplication == pytest.approx(2.5 * 0.8 * 0.75 * 0.1)
    assert fast.steady_rods is None


def test_energy_by_hand() -> None:
    # 235.0439 + 1.0087 − 140.9144 − 91.9262 − 3 × 1.0087 = 0.1860 u, times 931.494 MeV.
    r = chain().result
    assert r.mass_lost == pytest.approx(0.1860, abs=1e-4)
    assert r.energy == pytest.approx(173.3, abs=0.1)
    # 235.0439 + 1.0087 − 139.9216 − 93.9154 − 2 × 1.0087 = 0.1983 u.
    other = chain(reaction="xenon_strontium").result
    assert other.energy == pytest.approx(0.19826 * 931.494, abs=0.02)
    # 3 GW ÷ 2.776e-11 J a fission, for a day, times 235 u.
    joules = 173.28e6 * 1.602177e-19
    assert r.fuel_per_day == pytest.approx(3e9 / joules * 86400 * 235.04 * 1.66054e-27, rel=1e-4)


def test_the_average_of_many_reactions() -> None:
    lasts = np.array(
        [chain(seed=s).result.generations[GENERATIONS].fissions for s in range(400)], float
    )
    # Four standard errors of the mean of 400 runs: a right model fails once in 16 000 choices of
    # these seeds.
    assert lasts.mean() == pytest.approx(
        100 * 1.2**12, abs=4 * lasts.std(ddof=1) / math.sqrt(len(lasts))
    )


def test_edges() -> None:
    assert chain(rods=100).result.generations[1].fissions == 0
    assert chain(escaped=100).result.multiplication == 0
    assert chain(rods=0, escaped=0, captured=0, released=3).result.generations[-1].fissions == (
        100 * 3**GENERATIONS
    )
