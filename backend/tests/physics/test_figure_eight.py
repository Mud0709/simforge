"""Three stars on a figure eight. References: the published starting numbers; Lagrange's exact
three-body circle; Newton's scaling law; the conservation laws; a separate RK4 written here."""

# ruff: noqa: RUF002 (maths symbols are the notation)

from __future__ import annotations

import math

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.physics.three_body import model
from simforge.physics.three_body.schemas import PRESETS, FigureEightRequest
from tests.approx import rel_approx

EQUAL = (1.0, 1.0, 1.0)


def _run(**changes: float) -> model.FigureEightComputation:
    return model.run(FigureEightRequest.model_validate({**changes, "save_experiment": False}))


def _rk4(state: np.ndarray, masses: tuple[float, float, float], t: float, n: int) -> np.ndarray:
    """Plain RK4 with the pull of every star on every other summed from vectors."""

    def f(s: np.ndarray) -> np.ndarray:
        r, v = s[:6].reshape(3, 2), s[6:]
        pull = np.zeros((3, 2))
        for i in range(3):
            for j in range(3):
                if i != j:
                    d = r[j] - r[i]
                    pull[i] += masses[j] * d / np.linalg.norm(d) ** 3
        return np.concatenate([v, pull.ravel()])

    h, s = t / n, state
    for _ in range(n):
        k1 = f(s)
        k2 = f(s + h / 2 * k1)
        k3 = f(s + h / 2 * k2)
        k4 = f(s + h * k3)
        s = s + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
    return s


def test_the_start_is_the_published_one_to_its_eight_figures() -> None:
    """Simó's numbers, as printed with Chenciner and Montgomery's proof: x1 = 0.97000436 -
    0.24308753i, velocity of the middle star -0.93240737 - 0.86473146i, T = 6.32591398."""
    published = (0.97000436, -0.24308753, -0.93240737, -0.86473146, 6.32591398)
    ours = (model.X, model.Y, model.VX, model.VY, model.PERIOD)
    assert [round(v, 8) for v in ours] == list(published)
    assert math.hypot(model.X, model.Y) == rel_approx(1.0, 1e-8)


def test_a_separate_solver_also_finds_that_it_closes() -> None:
    start = model.start_state(0.0, 1.0)
    # Halving RK4's step cuts its error about 16 times; at 2000 steps a loop it is near 1e-9.
    coarse = np.max(np.abs(_rk4(start, EQUAL, model.PERIOD, 1000) - start))
    fine = np.max(np.abs(_rk4(start, EQUAL, model.PERIOD, 2000) - start))
    assert fine < 1e-8
    assert 12 < coarse / fine < 40


def test_lagranges_exact_circle() -> None:
    """Three equal stars at the corners of an equilateral triangle circle for ever: each at
    radius 1 feels 2 cos 30° / (√3)² = 1/√3 towards the middle, so ω² = 1/√3 (Lagrange, 1772)."""
    w = 3.0**-0.25
    angles = np.array([0.0, 2 * math.pi / 3, 4 * math.pi / 3])
    r = np.column_stack([np.cos(angles), np.sin(angles)])
    v = w * np.column_stack([-np.sin(angles), np.cos(angles)])
    t = np.linspace(0.0, 2 * math.pi / w, 25)
    track = model.follow(np.concatenate([r.ravel(), v.ravel()]), EQUAL, t, model.FINE)
    assert track.ending == "completed"
    for i in range(3):
        assert np.allclose(track.states[:, 2 * i], np.cos(w * t + angles[i]), rtol=0, atol=1e-10)
        assert np.allclose(
            track.states[:, 2 * i + 1], np.sin(w * t + angles[i]), rtol=0, atol=1e-10
        )


def test_unequal_masses_against_the_separate_solver() -> None:
    masses = (1.3, 1.0, 1.0)
    start = model.start_state(0.04, 1.3)
    got = model.follow(start, masses, np.array([0.0, 2.0]), model.FINE).states[-1]
    assert np.allclose(got, _rk4(start, masses, 2.0, 4000), rtol=0, atol=1e-8)
    m = np.array(masses)
    assert np.allclose(m @ start[:6].reshape(3, 2), 0, atol=1e-15)  # the centre of mass,
    assert np.allclose(m @ start[6:].reshape(3, 2), 0, atol=1e-15)  # at rest


def test_real_time_follows_keplers_scaling() -> None:
    """One unit of time at 1 au and one solar mass is a year of 365.2568983 days (Gauss's year)
    over 2π, so T = 6.32591398/2π × 365.2568983/365.25 = 1.0068195 years, by hand."""
    one = _run(loops=1).motion
    assert one.period == rel_approx(1.0068195, 1e-7)
    assert _run(loops=1, size=4.0).motion.period == rel_approx(8 * one.period, 1e-13)
    assert _run(loops=1, star_mass=4.0).motion.period == rel_approx(one.period / 2, 1e-13)
    # Speeds grow as √(m/size), and distances as the size.
    assert _run(loops=1, size=4.0).motion.top_speed == rel_approx(one.top_speed / 2, 1e-13)
    assert _run(loops=1, size=4.0).motion.closest == rel_approx(4 * one.closest, 1e-13)


def test_the_perfect_eight_lasts_twenty_loops() -> None:
    c = _run(loops=20)
    assert c.motion.kept_the_eight
    assert c.motion.loops_on_the_eight == 20
    assert abs(c.motion.turned or 0.0) < 1e-6
    assert len(c.checks) == 6
    assert all(k.passed for k in c.checks)
    # B is where A was a third of a loop before.
    assert np.allclose(c.curves.x2[30:], c.curves.x1[:-30], rtol=0, atol=1e-8)


@pytest.mark.parametrize("name", list(PRESETS))
def test_each_preset_does_what_its_note_says(name: str) -> None:
    out = _run(**PRESETS[name]).motion
    if name in ("perfect_figure_eight", "four_times_the_size"):
        assert out.kept_the_eight
    elif name == "small_nudge":
        assert out.kept_the_eight  # turned, but still an eight
        assert abs(out.turned or 0.0) > 45
    elif name == "big_nudge":
        assert 2 < out.loops_on_the_eight < 20
        assert out.ending == "flew_apart"
    else:
        assert out.loops_on_the_eight == 0
        assert out.ending == "flew_apart"


def test_a_turned_eight_is_recognised_and_measured() -> None:
    turn = math.radians(20.0)
    c, s = math.cos(turn), math.sin(turn)
    t = np.linspace(0.0, model.PERIOD, model.SAMPLES_PER_LOOP + 1)
    states = model.follow(model.start_state(0.0, 1.0), EQUAL, t, model.FINE).states
    turned = (states.reshape(-1, 6, 2) @ np.array([[c, s], [-s, c]])).reshape(-1, 12)
    ((found, off),) = model.loop_fits(turned)
    assert math.degrees(found) == pytest.approx(20.0, abs=0.01)
    assert off < 1e-3


@pytest.mark.parametrize(
    "settings",
    [
        {"nudge": -20.0},
        {"nudge": -15.0},
        {"nudge": 20.0},
        {"mass_ratio": 1.2},
        {"mass_ratio": 0.5},
        {"nudge": 5.5},
        {"nudge": -9.0},
        {"mass_ratio": 0.77},
        {"mass_ratio": 1.35},
        {"mass_ratio": 1.3},
    ],
)
def test_wild_runs_stop_where_they_can_no_longer_be_trusted(settings: dict[str, float]) -> None:
    c = _run(**settings, loops=20)
    out = c.motion
    assert all(k.passed for k in c.checks)  # so nothing shown is past the point of trust
    assert not out.kept_the_eight
    if out.ending != "completed":
        assert out.loops_followed < 20
    n = len(c.curves.t)
    assert all(len(getattr(c.curves, f)) == n for f in ("x1", "y2", "closest", "kinetic"))
    assert out.closest <= min(c.curves.closest)
    if out.ending == "too_close":
        assert out.closest == pytest.approx(model.CLOSE)


def test_a_wrong_law_of_gravity_fails_the_checks(monkeypatch: pytest.MonkeyPatch) -> None:
    real = model.accelerations
    monkeypatch.setattr(model, "accelerations", lambda s, m: tuple(1.0001 * a for a in real(s, m)))
    failed = {k.id for k in _run(loops=2).checks if not k.passed}
    assert {"F8-ENERGY", "F8-RETURN", "F8-CHASE"} <= failed


def test_limits() -> None:
    for bad in ({"star_mass": 0.0}, {"size": math.inf}, {"nudge": 21}, {"mass_ratio": 0.4},
                {"loops": 0}, {"loops": 2.5}, {"loops": 21}):  # fmt: skip
        with pytest.raises(ValidationError):
            _run(**bad)
