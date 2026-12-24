"""Travelling waves and two-source interference against hand-worked values and other methods.

References: classroom numbers worked by hand, the published diffraction of a helium-neon laser's
wavelength, adding up many small sources (Huygens' principle), and searching for the bright and
dark places by root finding instead of using the hyperbola's formula.
"""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import cmath
import math
import random
from decimal import Decimal, getcontext
from typing import Any

import pytest
from pydantic import ValidationError
from scipy import optimize

from simforge.foundations.physics.interference import core
from simforge.foundations.physics.interference import model as interference
from simforge.foundations.physics.interference.schemas import InterferenceInputs
from simforge.foundations.physics.waves import model as waves
from simforge.foundations.physics.waves.schemas import WavesInputs

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def close(x: float, tolerance: float = TIGHT) -> Any:
    return pytest.approx(x, rel=tolerance, abs=0)


# --- C.2: a travelling wave ----------------------------------------------------------------


def test_a_wave_by_hand() -> None:
    # 2 Hz at 1 m/s: λ = 0.5 m, T = 0.5 s. 0.75 m is one and a half wavelengths: opposite.
    r = waves.run(WavesInputs()).result
    assert (r.wavelength, r.period, r.delay, r.waves_between) == (0.5, 0.5, 0.75, 1.5)
    assert r.phase_difference == 180
    assert r.top_speed == close(2 * math.pi * 2 * 0.05)


@pytest.mark.parametrize(
    ("place", "degrees"), [(0, 0), (0.125, 90), (0.25, 180), (0.375, 90), (0.5, 0), (2.0625, 45)]
)
def test_phase_difference_by_hand(place: float, degrees: float) -> None:
    assert waves.run(WavesInputs(place=place)).result.phase_difference == degrees


def test_the_point_moves_as_the_wave_equation_says() -> None:
    # y_tt = v² y_xx, both by central differences on the drawn graphs. Their error is h²/12 of
    # the next even derivative: (2π·3/240)²/12 = 5.1e-4 of the value in each, so 2e-3 is ample.
    r = WavesInputs(frequency=3.7, wave_speed=2.9, place=1.1)
    lines = {x.id: x for x in waves.run(r).lines}
    wave, clock = lines["now"], lines["source_time"]

    def curvature(xs: list[float], ys: list[float], i: int) -> float:
        h = xs[1] - xs[0]
        return (ys[i + 1] - 2 * ys[i] + ys[i - 1]) / h**2

    # At the source y = A sin(2πt/T), and along the wave now y = −A sin(2πx/λ).
    i = 50
    assert curvature(clock.x, clock.y, i) / clock.y[i] == close(
        r.wave_speed**2 * curvature(wave.x, wave.y, i) / wave.y[i], 2e-3
    )


def test_a_point_too_far_away_is_refused() -> None:
    WavesInputs(place=10)  # 20 wavelengths
    with pytest.raises(ValidationError, match="within 10 m"):
        WavesInputs(place=10.1)


def test_waves_random_cases() -> None:
    rng = random.Random(1)
    for _ in range(300):
        f, v = 10 ** rng.uniform(-2, 5), 10 ** rng.uniform(-2, 5)
        out = waves.run(
            WavesInputs(
                frequency=f,
                wave_speed=v,
                amplitude=10 ** rng.uniform(-2, 2),
                place=rng.uniform(0, 19.9) * v / f if v / f < 5e4 else 0,
            )
        )
        assert all(c.passed for c in out.checks), out.checks
        assert out.result.wavelength == close(v * out.result.period)
        assert 0 <= out.result.phase_difference <= 180


# --- C.3: two sources ----------------------------------------------------------------------


def light(**kw: Any) -> Any:
    return interference.run(InterferenceInputs(**kw)).result


def sound(**kw: Any) -> Any:
    return interference.run(InterferenceInputs(waves="sound", **kw)).result


def test_the_laser_experiment_by_hand() -> None:
    # 633 nm, slits 0.25 mm apart, screen at 2 m: s = 633e-9 × 2 / 0.25e-3 = 5.064 mm.
    r = light()
    assert r.spacing == close(5.064e-3)
    # 5 mm out: Δ = xd/D = 6.25e-7 m, which is 0.98736 wavelengths, up to (x/D)²/2 = 3e-6.
    assert r.path_difference == close(6.25e-7, 4e-6)
    assert r.waves_difference == close(6.25e-7 / 633e-9, 4e-6)
    assert r.meeting == "in_step"
    dark = light(screen_place=2.532)
    assert dark.meeting == "opposite"
    assert dark.intensity < 1e-9
    assert light(screen_place=1.266).intensity == close(0.5, 1e-5)
    assert light(screen_place=0).intensity == 1


def test_two_speakers_by_hand() -> None:
    # 850 Hz at 340 m/s: λ = 0.4 m. 3-4-5 triangles: speakers 6 m apart, line 4 m away, listener
    # opposite one speaker: paths 4 m and √(36 + 16) = 7.2111 m.
    r = sound(speaker_gap=6, line_distance=4, listener=3)
    assert r.wavelength == close(0.4)
    assert r.path_difference == close(math.sqrt(52) - 4)
    # With 1.5 m between them only path differences up to 1.5 m exist: 0.4, 0.8 and 1.2 m.
    assert sound().strong_places == 3
    # Speakers closer than a wavelength have no loud place but the middle; than half, no quiet one.
    assert sound(speaker_gap=0.4).strong_places == 0
    assert [f.kind for f in sound(speaker_gap=0.3).fringes] == ["weak"]
    assert sound(speaker_gap=0.15).fringes == []


def test_the_small_angle_formula_fails_for_speakers_and_not_for_light() -> None:
    first = next(f for f in light().fringes if f.kind == "strong")
    assert first.formula_place == close(first.place, 1e-5)
    third = [f for f in sound().fringes if f.kind == "strong"][2]
    assert third.formula_place == close(3 * 0.4 * 4 / 1.5)
    assert third.place > 1.5 * third.formula_place


def test_places_against_root_finding() -> None:
    rng = random.Random(2)
    seen = 0
    for _ in range(200):
        r = InterferenceInputs(
            waves="sound",
            frequency=10 ** rng.uniform(1.5, 4),
            speaker_gap=10 ** rng.uniform(-1, 1),
            line_distance=10 ** rng.uniform(-0.5, 2),
            listener=0,
        )
        s = r.setting()
        for f in interference.run(r).result.fringes:
            if f.waves_difference * s.wavelength > 0.99 * s.gap:
                continue  # nearly along the speakers' own line: the place runs off to infinity

            def miss(x: float, want: float = f.waves_difference, s: core.Setting = s) -> float:
                near, far = (
                    math.hypot(s.distance, x - s.gap / 2),
                    math.hypot(s.distance, x + s.gap / 2),
                )
                return (far - near) / s.wavelength - want

            root = optimize.brentq(miss, 0, 1e4 * s.distance, xtol=1e-13, rtol=1e-14)
            # The search subtracts paths, so it is good to about ε × path/Δ; 1e-7 leaves room.
            assert f.place == close(root, 1e-7)
            seen += 1
    assert seen > 300


def test_path_difference_against_fifty_digits() -> None:
    getcontext().prec = 50
    for kw in ({}, {"slit_gap": 0.02, "screen": 20, "screen_place": -700.0}, {"screen_place": 1}):
        s = InterferenceInputs(**kw).setting()
        d, x, g = (Decimal(v) for v in (s.distance, s.place, s.gap))
        far = (d * d + (x + g / 2) ** 2).sqrt()
        near = (d * d + (x - g / 2) ** 2).sqrt()
        assert core.path_difference(s, s.place) == close(float(far - near), 1e-15)


def test_wide_slits_against_adding_up_small_sources() -> None:
    # Huygens: 2 × 400 sources across the two slits, far away, so each adds e^(−ik·y·sin θ).
    # The midpoint rule's relative error is about (kb sin θ/400)²/24, below 1e-5 here.
    kw = {"slit_gap": 0.25, "slit_width": 0.08}
    s = InterferenceInputs(**kw).setting()
    k = 2 * math.pi / s.wavelength
    for x in (0.001, 0.0061, 0.0127, 0.0143):
        sine = x / math.hypot(x, s.distance)
        total = sum(
            cmath.exp(-1j * k * sine * (centre + s.width * ((i + 0.5) / 400 - 0.5)))
            for centre in (-s.gap / 2, s.gap / 2)
            for i in range(400)
        )
        want = abs(total / 800) ** 2
        # The model keeps the true path difference; the far-field sum differs by (d/D)² ~ 1e-8
        # and by (x/D)² in nothing, since both use sin θ.
        assert core.intensity(s, x) == pytest.approx(want, abs=2e-5)


def test_a_fringe_is_missing_where_one_slit_sends_no_light() -> None:
    # d = 3b: the third bright fringe falls on the one-slit zero, θ = λ/b.
    r = light(slit_gap=0.3, slit_width=0.1)
    strong = [f for f in r.fringes if f.kind == "strong"]
    assert strong[2].intensity < 1e-9
    # sin²(π/3)/(π/3)² = 0.684 of the middle for the first.
    assert strong[0].intensity == close(0.75 / (math.pi / 3) ** 2, 1e-4)


def test_a_path_difference_as_long_as_the_gap_is_never_reached() -> None:
    # λ = 340/2700 m, so 3.4 m is exactly 27 wavelengths: the 27th place would be infinitely far.
    assert sound(speaker_gap=3.4, frequency=2700).strong_places == 26
    assert sound(speaker_gap=3.41, frequency=2700).strong_places == 27


def test_both_sides_are_alike() -> None:
    left, right = light(screen_place=-3.7), light(screen_place=3.7)
    assert left == right


def test_what_is_refused() -> None:
    with pytest.raises(ValidationError, match="run into each other"):
        InterferenceInputs(slit_width=0.25)
    with pytest.raises(ValidationError, match="20 fringes"):
        InterferenceInputs(screen_place=150)
    with pytest.raises(ValidationError, match="too far to the side"):
        InterferenceInputs(waves="sound", listener=41)


def test_interference_random_cases() -> None:
    rng, ran = random.Random(3), 0
    for _ in range(600):
        kw = {
            "waves": rng.choice(["light", "sound"]),
            "wavelength": rng.uniform(380, 750),
            "slit_gap": 10 ** rng.uniform(-1.6, 0.6),
            "screen": 10 ** rng.uniform(-1, 1.3),
            "screen_place": rng.uniform(-100, 100),
            "slit_width": rng.choice([0, 0.02]),
            "frequency": 10 ** rng.uniform(1.4, 4.2),
            "speaker_gap": 10 ** rng.uniform(-1.3, 1.6),
            "line_distance": 10 ** rng.uniform(-1, 2.6),
            "listener": rng.uniform(-30, 30),
        }
        try:
            r = InterferenceInputs(**kw)
        except ValidationError:
            continue
        ran += 1
        out = interference.run(r)
        assert all(c.passed for c in out.checks), (r, out.checks)
        assert 0 <= out.result.intensity <= 1
        assert out.result.path_difference <= r.setting().gap
    assert ran > 200


@pytest.mark.parametrize("module", [waves, interference])
def test_every_response_explains_itself(module: Any) -> None:
    assert module.MODEL_INFO.id == f"physics.foundations.{module.__name__.split('.')[-2]}"
    assert module.ASSUMPTIONS
    assert module.EQUATIONS
    assert module.METHOD_NOTE
