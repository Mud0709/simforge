"""P24 to P28 against hand-worked cases and independent methods."""
# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import cmath
import math
import random
from decimal import Decimal, localcontext
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy import constants
from scipy.integrate import quad, solve_ivp
from scipy.optimize import brentq

from simforge.foundations.physics.induction.model import run as run_induction
from simforge.foundations.physics.induction.schemas import InductionInputs
from simforge.foundations.physics.quantum.model import run as run_quantum
from simforge.foundations.physics.quantum.schemas import QuantumInputs
from simforge.foundations.physics.relativity.model import run as run_relativity
from simforge.foundations.physics.relativity.schemas import RelativityInputs
from simforge.foundations.physics.rotation.model import FACTORS
from simforge.foundations.physics.rotation.model import run as run_rotation
from simforge.foundations.physics.rotation.schemas import RotationInputs
from simforge.foundations.physics.thermodynamics.model import run as run_thermo
from simforge.foundations.physics.thermodynamics.schemas import ThermodynamicsInputs


def rotate(**kw: Any) -> Any:
    out = run_rotation(RotationInputs(**kw))
    assert all(c.passed for c in out.checks), kw
    return out


def travel(**kw: Any) -> Any:
    out = run_relativity(RelativityInputs(**kw))
    assert all(c.passed for c in out.checks), kw
    return out


def change(**kw: Any) -> Any:
    out = run_thermo(ThermodynamicsInputs(**kw))
    assert all(c.passed for c in out.checks), kw
    return out


def induce(**kw: Any) -> Any:
    out = run_induction(InductionInputs(**kw))
    assert all(c.passed for c in out.checks), kw
    return out


def quanta(**kw: Any) -> Any:
    out = run_quantum(QuantumInputs(**kw))
    assert all(c.passed for c in out.checks), kw
    return out


# Rotation -----------------------------------------------------------------------------------


def test_moments_of_inertia_from_their_definition() -> None:
    # I = ∫ r⊥² dm for m = r = 1, sliced along the axis or by polar angle.
    ball = quad(lambda z: 0.75 * (1 - z * z) * (1 - z * z) / 2, -1, 1)[0]
    shell = quad(lambda a: math.sin(a) ** 3 / 2, 0, math.pi)[0]
    disc = quad(lambda x: 2 * x**3, 0, 1)[0]
    assert (
        pytest.approx({"solid_ball": ball, "hollow_ball": shell, "cylinder": disc, "hoop": 1})
        == FACTORS
    )


def test_a_ball_on_a_slope_by_hand() -> None:
    # a = 5/7 × 9.81 × sin 30° = 3.504 m/s²; 7 m take 2 s; 2/7 of the energy is in the rotation.
    r = rotate(angle=30, length=7.0071428571, mass=2, radius=0.1).result.slope
    assert r.acceleration == pytest.approx(3.50357, abs=1e-5)
    assert (r.time, r.speed) == pytest.approx((2, 7.00714), abs=1e-5)
    assert r.angular_speed == pytest.approx(70.0714, abs=1e-4)
    assert r.rotational / r.potential == pytest.approx(2 / 7)
    assert r.needed_friction == pytest.approx(2 / 7 * math.tan(math.radians(30)))


def test_size_and_mass_do_not_matter() -> None:
    small, large = rotate(mass=0.01, radius=0.005), rotate(mass=900, radius=30)
    assert small.result.slope.time == pytest.approx(large.result.slope.time)


def test_slope_against_a_simulated_friction_force() -> None:
    """Friction that pulls against the slipping, up to μN, without telling it whether to roll."""
    rng = random.Random(4)
    for _ in range(12):
        shape = rng.choice(list(FACTORS))
        angle, mu, length = rng.uniform(5, 60), rng.uniform(0.02, 0.8), rng.uniform(1, 20)
        out = rotate(shape=shape, angle=angle, friction=mu, length=length, radius=0.2, mass=3)
        r, beta = out.result.slope, FACTORS[shape]
        s, c = 9.81 * math.sin(math.radians(angle)), 9.81 * math.cos(math.radians(angle))

        def rate(
            _: float, y: Any, s: float = s, c: float = c, mu: float = mu, b: float = beta
        ) -> Any:
            grip = mu * c * math.tanh((y[0] - y[1]) / 1e-4)  # y: speed, and ωr
            return [s - grip, grip / b]

        got = solve_ivp(rate, (0, r.time), [0, 0], method="Radau", rtol=1e-8, atol=1e-10).y
        # The smoothed friction lets the surface creep by at most some 1e-4 m/s × artanh.
        assert got[0][-1] == pytest.approx(r.speed, abs=2e-3), out.parameters
        assert got[1][-1] == pytest.approx(r.angular_speed * 0.2, abs=2e-3)


def test_axle_by_hand() -> None:
    # I = ⅖ × 5 × 0.4² = 0.32; τ = 2 × 0.4 = 0.8; α = 2.5; after 2 s ω = 5 and L = 1.6.
    r = rotate(motion="axle").result.axle
    assert (r.torque, r.angular_acceleration, r.angular_speed) == pytest.approx((0.8, 2.5, 5))
    assert (r.turned, r.angular_momentum, r.energy) == pytest.approx((5, 1.6, 4))
    # 1 kg at 0.4 m adds 0.16: 1.6 ÷ 0.48 = 3.33 rad/s, and a third of the energy is lost.
    assert (r.angular_speed_after, r.energy_after) == pytest.approx((10 / 3, 8 / 3))
    slanted = rotate(motion="axle", force_angle=30).result.axle
    assert slanted.torque == pytest.approx(0.4)
    for along in (0, 180):
        assert rotate(motion="axle", force_angle=along).result.axle.angular_speed_after == 0


# Relativity ---------------------------------------------------------------------------------


def test_a_ship_by_hand() -> None:
    # v = 0.8c: γ = 1/0.6. 8 ly take 10 years, or 6 on board, where the way is 4.8 ly.
    r = travel().result
    assert (r.gamma, r.time_outside, r.time_inside) == pytest.approx((5 / 3, 10, 6))
    assert (r.distance_inside, r.interval) == pytest.approx((4.8, 36))
    assert (r.probe_simple, r.probe_outside) == pytest.approx((1.3, 1.3 / 1.4))
    assert math.tan(math.radians(r.line_angle)) == pytest.approx(0.8)


def test_journeys_against_a_boost_matrix() -> None:
    rng = random.Random(3)
    for _ in range(100):
        v, d, u = rng.uniform(0.01, 0.999), rng.uniform(0.1, 1000), rng.uniform(-0.99, 0.99)
        r = travel(speed=v, distance=d, probe=u).result

        def boost(w: float) -> Any:
            """(ct, x) for someone who moves at w, built from the rapidity."""
            y = math.atanh(w)
            return np.array([[math.cosh(y), -math.sinh(y)], [-math.sinh(y), math.cosh(y)]])

        arrival = boost(v) @ [d / v, d]
        assert arrival[0] == pytest.approx(r.time_inside, rel=1e-9)
        assert abs(arrival[1]) < 1e-9 * d * r.gamma
        # The far clock's zero happens earlier for the traveller; x′ = 0 then has that reading.
        flash = boost(v) @ [r.clocks_apart, d]
        assert abs(flash[0]) < 1e-9 * d * r.gamma
        moving = boost(-v) @ [1, u]
        assert moving[1] / moving[0] == pytest.approx(r.probe_outside, abs=1e-9)


def test_close_to_light_in_high_precision() -> None:
    v = 0.999999
    with localcontext() as c:
        c.prec = 40
        exact = 1 / (1 - Decimal(v) ** 2).sqrt()
        assert travel(speed=v).result.gamma == pytest.approx(float(exact), rel=1e-15)


def test_muons() -> None:
    # 10 km at 0.995c take 33.5 µs, 22 half-lives; for the muon 3.35 µs, 2.2 half-lives.
    r = travel(journey="muon", speed=0.995).result
    assert (r.time_outside, r.time_inside) == pytest.approx((33.524, 3.3482), rel=1e-4)
    mean_life = 2.19698  # µs, measured
    assert r.survive == pytest.approx(math.exp(-3.34821 / mean_life), rel=1e-4)
    assert r.survive_simple == pytest.approx(math.exp(-33.5240 / mean_life), rel=1e-3)
    assert r.probe_outside is None


# Thermodynamics -----------------------------------------------------------------------------


def test_changes_by_hand() -> None:
    # 100 kPa × 10 L = 1000 J = nRT. Doubling the volume at that pressure: W = 1000, ΔU = 1500.
    r = change().result
    assert (r.work, r.energy, r.heat, r.efficiency) == pytest.approx((1000, 1500, 2500, 0.4))
    r = change(process="isothermal").result
    assert (r.work, r.energy, r.efficiency) == pytest.approx((1000 * math.log(2), 0, 1))
    r = change(process="adiabatic", expansion=8).result
    assert r.states[1].temperature == pytest.approx(75)  # 300 ÷ 8^(2/3)
    assert (r.heat, r.work, r.entropy) == pytest.approx((0, 1125, 0))
    r = change(process="isovolumetric", end_temperature=150).result
    assert (r.heat, r.work, r.heat_out, r.efficiency) == (-750, 0, 750, None)


def test_free_expansion_only_gains_entropy() -> None:
    r = change(process="free").result
    assert (r.heat, r.work, r.energy) == (0, 0, 0)
    # Every molecule has twice as many places: Ω grows by 2^N.
    molecules = r.moles * constants.N_A
    assert r.arrangements == pytest.approx(molecules * math.log10(2))
    slow = change(process="isothermal").result
    assert r.entropy == slow.entropy


def test_paths_against_integration() -> None:
    rng = random.Random(9)
    for _ in range(30):
        kw = {
            "process": rng.choice(["isobaric", "isothermal", "adiabatic"]),
            "pressure": 10 ** rng.uniform(0, 4),
            "volume": 10 ** rng.uniform(-2, 3),
            "temperature": rng.uniform(50, 2000),
            "expansion": 10 ** rng.uniform(-1, 1),
        }
        r = change(**kw).result
        p0, v0, t0 = kw["pressure"], kw["volume"], kw["temperature"]
        power = {"isobaric": 0, "isothermal": -1, "adiabatic": -5 / 3}[kw["process"]]
        nr, end = p0 * v0 / t0, v0 * kw["expansion"]

        def pressure(v: float, p: float = p0, v0: float = v0, k: float = power) -> float:
            return p * (v / v0) ** k

        def by_heat(v: float, nr: float = nr, k: float = power) -> float:
            """dQ ÷ T ÷ dV with dQ = 3/2 nR dT + P dV."""
            p = pressure(v)
            return (1.5 * (k + 1) * p + p) / (p * v / nr)

        assert r.work == pytest.approx(quad(pressure, v0, end)[0], rel=1e-8), kw
        gained = quad(by_heat, v0, end)[0]
        assert r.entropy == pytest.approx(gained, rel=1e-8, abs=1e-9 * nr), kw


def test_carnot() -> None:
    out = change(process="carnot", temperature=600, cold=300)
    r = out.result
    assert r.efficiency == pytest.approx(0.5)
    assert (r.heat_in, r.work) == pytest.approx((1000 * math.log(2), 500 * math.log(2)))
    # The area inside the drawn loop, by the shoelace formula on straight pieces.
    line = next(v for v in out.lines if v.id == "path")
    x, y = np.array(line.x), np.array(line.y)
    area = abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2
    assert area == pytest.approx(r.work, rel=2e-3)
    assert [s.entropy for s in r.steps] == pytest.approx([r.heat_in / 600, 0, -r.heat_out / 300, 0])


@pytest.mark.parametrize(
    ("kw", "says"),
    [
        ({"process": "carnot"}, "colder than the hot one"),
        ({"process": "carnot", "temperature": 600, "expansion": 0.5}, "above 1"),
        ({"process": "carnot", "temperature": 9000, "cold": 2}, "100 times"),
        ({"process": "free", "expansion": 1}, "above 1"),
    ],
)
def test_impossible_changes(kw: dict[str, Any], says: str) -> None:
    with pytest.raises(ValidationError, match=says):
        ThermodynamicsInputs(**kw)


# Induction ----------------------------------------------------------------------------------


def test_rod_by_hand() -> None:
    # ε = 0.5 × 3 × 0.4 = 0.6 V, I = 0.3 A, F = 0.5 × 0.3 × 0.4 = 0.06 N against the motion.
    r = induce().result
    assert (r.emf, r.current, r.force) == pytest.approx((-0.6, -0.3, -0.06))
    assert r.power == pytest.approx(0.18)
    back = induce(speed=-3).result
    assert (back.emf, back.force) == pytest.approx((0.6, 0.06))
    still = induce(speed=0).result
    assert (still.emf, still.force, still.energy) == (0, 0, 0)


def test_coil_by_hand() -> None:
    # 50 × 0.5 T × 0.01 m² = 0.25 Wb, times 2π for one turn a second.
    r = induce(setup="coil").result
    assert (r.linkage, r.emf) == pytest.approx((0.25, 0.25 * 2 * math.pi))
    assert induce(setup="coil", frequency=2).result.emf == pytest.approx(2 * r.emf)
    r = induce(setup="change").result
    assert (r.emf, r.current) == pytest.approx((1.25, 0.625))  # 0.25 Wb gone in 0.2 s
    assert induce(setup="change", end_field=1).result.emf == pytest.approx(-1.25)


def test_emf_against_the_slope_of_the_flux() -> None:
    """The slope of B·A from a complex step, which has no difference that rounding could eat."""
    rng = random.Random(5)
    for _ in range(20):
        b, f, n = rng.uniform(0, 5), 10 ** rng.uniform(-2, 3), rng.randint(1, 900)
        out = induce(setup="coil", field=b, frequency=f, turns=n, area=37)
        emf = next(v for v in out.lines if v.id == "emf")
        for i in (7, 61, 200):
            step = 1e-30
            linkage = n * 37e-4 * b * cmath.cos(2 * math.pi * f * complex(emf.x[i], step))
            assert emf.y[i] == pytest.approx(-linkage.imag / step, abs=1e-11 * out.result.emf)


# Quantum ------------------------------------------------------------------------------------


def test_photoelectric_by_hand() -> None:
    # 1239.84 ÷ 400 = 3.10 eV, minus 2.3.
    r = quanta().result.photoelectric
    assert (r.photon_energy, r.max_energy) == pytest.approx((3.0996, 0.7996), abs=1e-4)
    assert r.threshold_wavelength == pytest.approx(1239.842 / 2.3, rel=1e-6)
    joules = constants.h * constants.c / 400e-9
    assert r.photons * 1e15 == pytest.approx(1e-3 / joules)
    fastest = math.sqrt(2 * (joules - 2.3 * constants.e) / constants.m_e)
    assert r.max_speed * 1e6 == pytest.approx(fastest, rel=1e-6)
    # More light, the same energy each.
    bright = quanta(power=100).result.photoelectric
    assert (bright.max_energy, bright.photons) == pytest.approx((r.max_energy, 100 * r.photons))
    red = quanta(wavelength=650, power=1000).result.photoelectric
    assert (red.emitted, red.max_energy, red.max_speed) == (False, None, None)


def test_compton_against_a_solved_collision() -> None:
    # The electron's Compton wavelength is 2.4263 pm; turned right back, twice that is added.
    assert quanta(experiment="compton").result.compton.shift == pytest.approx(2.4263, abs=1e-4)
    back = quanta(experiment="compton", scattering=180).result.compton
    assert (back.shift, back.electron_angle) == (pytest.approx(4.8526, abs=1e-4), 0)
    missed = quanta(experiment="compton", scattering=0).result.compton
    assert (missed.shift, missed.electron_angle) == (0, None)
    rest = constants.m_e * constants.c**2 / constants.e / 1e3
    rng = random.Random(2)
    for _ in range(60):
        pm, deg = 10 ** rng.uniform(-1, 3), rng.uniform(1, 179)
        r = quanta(experiment="compton", xray=pm, scattering=deg).result.compton
        e, turn = 1239.841984 / pm, math.radians(deg)

        def surplus(out: float, e: float = e, turn: float = turn) -> float:
            """Energy left over when the photon keeps ``out`` and momentum is conserved."""
            px, py = e - out * math.cos(turn), -out * math.sin(turn)
            return e + rest - out - math.sqrt(px * px + py * py + rest * rest)

        kept = brentq(surplus, 0, e, xtol=1e-12)
        assert r.energy_after == pytest.approx(kept, rel=1e-6), (pm, deg)
        angle = math.degrees(math.atan2(kept * math.sin(turn), e - kept * math.cos(turn)))
        assert r.electron_angle == pytest.approx(angle, abs=1e-4)


def test_davisson_and_germer() -> None:
    # 54 V on nickel with rows 0.215 nm apart: they measured a peak at 50°, which is 0.165 nm.
    r = quanta(experiment="electrons").result.electrons
    assert r.wavelength == pytest.approx(0.1669, abs=1e-4)
    assert r.angle == pytest.approx(50, abs=1.5)
    # A relativistic momentum changes the wavelength by 0.05% at most.
    top = quanta(experiment="electrons", voltage=1000).result.electrons
    ev, rest = 1000.0, constants.m_e * constants.c**2 / constants.e
    exact = constants.h * constants.c / constants.e / math.sqrt(ev * ev + 2 * ev * rest) * 1e9
    assert top.wavelength == pytest.approx(exact, rel=5e-4)
    assert quanta(experiment="electrons", voltage=20).result.electrons.angle is None
