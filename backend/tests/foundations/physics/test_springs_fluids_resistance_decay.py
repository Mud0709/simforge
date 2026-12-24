"""Springs, fluids, resistance and decay chains against hand-worked values and other methods.

References: classroom numbers worked by hand, SciPy's differential-equation solver for the falling
ball, the trolley and the decay chain, and limits where the answer is known in advance.
"""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from decimal import Decimal, getcontext
from typing import Any

import pytest
from pydantic import ValidationError
from scipy import integrate, optimize

from simforge.foundations.physics.background import model as background
from simforge.foundations.physics.background.schemas import BackgroundInputs, Chain, Counting
from simforge.foundations.physics.fluid import model as fluid
from simforge.foundations.physics.fluid.schemas import FluidInputs, FluidResult
from simforge.foundations.physics.resistance import model as resistance
from simforge.foundations.physics.resistance.schemas import ResistanceInputs, ResistanceResult
from simforge.foundations.physics.springs import model as springs
from simforge.foundations.physics.springs.schemas import SpringsInputs, SpringsResult

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less
ODE = 1e-7  # the solver below is asked for 1e-10 a step; its steps add up to well under this


def close(x: float, tolerance: float = TIGHT) -> Any:
    return pytest.approx(x, rel=tolerance, abs=0)


def solve(slope: Any, start: list[float], end: float) -> list[float]:
    out = integrate.solve_ivp(slope, (0, end), start, method="DOP853", rtol=1e-10, atol=1e-13)
    assert out.success
    return [float(v) for v in out.y[:, -1]]


# --- A.2, A.3: springs ---------------------------------------------------------------------


def spring(**kw: Any) -> SpringsResult:
    return springs.run(SpringsInputs(**kw)).result


def test_a_hung_load_by_hand() -> None:
    # 0.5 kg x 9.81 = 4.905 N; over 50 N/m that is 9.81 cm; half of 4.905 x 0.0981 is stored.
    s = spring()
    assert s.weight == close(4.905)
    assert s.extension == close(0.0981)
    assert s.stored_energy == close(4.905 * 0.0981 / 2)
    # The other half of the energy goes into the hand that lowers it.
    assert s.lost_height_energy == close(2 * s.stored_energy)
    assert s.launch_speed is None


def test_a_launched_trolley_by_hand() -> None:
    # Half of 50 x 0.1² is 0.25 J, which is half of 0.5 x 1².
    s = spring(situation="launch")
    assert s.stored_energy == close(0.25)
    assert s.launch_speed == close(1.0)
    assert s.launch_time == close(math.pi / 20)


def test_the_launch_against_newtons_second_law() -> None:
    kw = {"spring_constant": 73.1, "mass": 0.37, "squeeze": 7.7}
    s = spring(situation="launch", **kw)
    assert s.launch_time is not None
    x, v = solve(lambda _, y: [y[1], -73.1 / 0.37 * y[0]], [-0.077, 0.0], s.launch_time)
    assert x == pytest.approx(0, abs=ODE)
    assert v == close(s.launch_speed or 0, ODE)


def test_an_unsqueezed_spring_launches_nothing() -> None:
    s = spring(situation="launch", squeeze=0)
    assert (s.stored_energy, s.launch_speed, s.launch_time) == (0, 0, None)


# --- A.2: buoyancy and viscous drag ----------------------------------------------------------


def ball(**kw: Any) -> FluidResult:
    return fluid.run(FluidInputs(**kw)).result


def test_a_steel_ball_in_glycerol_by_hand() -> None:
    # V = 4π/3 x 1e-9; v = 2 r² Δρ g/(9η) = 2e-6 x 6540 x 9.81/12.6 = 1.0184 cm/s.
    b = ball()
    volume = 4.1887902047863905e-9
    assert b.weight == close(7800 * volume * 9.81)
    assert b.buoyancy == close(1260 * volume * 9.81)
    assert b.terminal_speed == close(2e-6 * 6540 * 9.81 / 12.6)
    assert b.drag == close(b.weight - b.buoyancy)
    assert b.direction == "sinks"
    assert b.stokes_fits


def test_the_ball_against_newtons_second_law() -> None:
    r = FluidInputs(radius=0.7, ball_density=920, fluid_density=1030, viscosity=0.31)
    run = fluid.run(r)
    speed = next(ln for ln in run.lines if ln.id == "speed")
    volume = 4 / 3 * math.pi * 0.0007**3
    mass, lift = 920 * volume, 110 * volume * 9.81
    drag = 6 * math.pi * 0.31 * 0.0007
    for i in (20, 80, 200):
        (v,) = solve(lambda _, y: [(lift - drag * y[0]) / mass], [0.0], speed.x[i])
        assert v == close(speed.y[i], 1e-6)
    assert run.result.direction == "rises"


def test_equal_densities_float() -> None:
    b = ball(ball_density=1000, fluid_density=1000)
    assert (b.direction, b.terminal_speed, b.net_force) == ("floats", 0, 0)


def test_a_fast_ball_is_flagged() -> None:
    # A 1 mm steel ball in water would go 14.8 m/s by Stokes' law, with a Reynolds number of 29600.
    run = fluid.run(FluidInputs(fluid_density=1000, viscosity=1e-3))
    assert run.result.reynolds == close(2e-3 * 1000 * (2e-6 * 6800 * 9.81 / 9e-3) / 1e-3)
    assert not run.result.stokes_fits
    assert "Stokes" in run.notes[0]
    assert fluid.run(FluidInputs()).notes == []


# --- B.5: resistivity and sensors ----------------------------------------------------------------


def ohms(**kw: Any) -> ResistanceResult:
    return resistance.run(ResistanceInputs(**kw)).result


def test_a_nichrome_wire_by_hand() -> None:
    # A = π(0.2 mm)² = 1.2566e-7 m²; 1.1e-6/1.2566e-7 = 8.754 Ω; 6 V gives 0.685 A.
    w = ohms()
    assert w.area == close(math.pi * 0.04e-6)
    assert w.resistance == close(1.1e-6 / (math.pi * 0.04e-6))
    assert w.resistance == pytest.approx(8.754, abs=5e-4)
    assert w.current == pytest.approx(0.685, abs=5e-4)
    assert ohms(length=2).resistance == close(2 * w.resistance)
    assert ohms(diameter=0.8).resistance == close(w.resistance / 4)


def test_the_thermistor_at_25_degrees_shares_equally() -> None:
    t = ohms(kind="thermistor", temperature=25)
    assert t.resistance == close(1000)
    assert t.output_voltage == close(3)


def test_a_warm_thermistor_by_hand() -> None:
    # 1/323.15 − 1/298.15 = −2.5948e-4, times 3950 is −1.02495, and e to that is 0.35881.
    t = ohms(kind="thermistor", temperature=50)
    assert t.resistance == pytest.approx(358.81, abs=0.02)
    # B is defined by two measurements: ln(R₁/R₂)/(1/T₁ − 1/T₂).
    cold = ohms(kind="thermistor", temperature=0).resistance
    b = math.log(cold / t.resistance) / (1 / 273.15 - 1 / 323.15)
    assert b == close(3950)


def test_the_light_sensor_by_hand() -> None:
    # Ten times brighter: 10⁴ x 10^-0.7 = 1995 Ω, so 1000 Ω gets 6 x 1000/2995 = 2.003 V.
    s = ohms(kind="light")
    assert s.resistance == close(10**3.3)
    assert s.output_voltage == close(6000 / (1000 + 10**3.3))
    assert ohms(kind="light", brightness=10).resistance == close(1e4)


def test_the_two_readings_add_up() -> None:
    both = [ohms(kind="light", measure=m).output_voltage for m in ("sensor", "fixed")]
    assert sum(v or 0 for v in both) == close(6)


# --- E.3: background and chains ----------------------------------------------------------


def counting(**kw: Any) -> Counting:
    c = background.run(BackgroundInputs(**kw)).result.counting
    assert c is not None
    return c


def chain(**kw: Any) -> Chain:
    c = background.run(BackgroundInputs(kind="chain", **kw)).result.chain
    assert c is not None
    return c


def test_a_background_by_hand() -> None:
    # 440 a minute at first; after two half-lives 100 + 40.
    c = counting()
    assert (c.measured_start, c.measured, c.source) == (440, 140, 100)
    # 220 = 40 + 180, and 180/400 = 0.45.
    assert c.naive_half_life == close(5 * math.log2(1 / 0.45))


def test_no_background_gives_the_true_half_life() -> None:
    assert counting(background_rate=0).naive_half_life == close(5)


def test_a_count_that_never_halves() -> None:
    assert counting(source_rate=40, background_rate=40).naive_half_life is None
    assert counting(source_rate=30, background_rate=40).naive_half_life is None


def test_a_chain_by_hand() -> None:
    # λ₁ = 2λ₂: after 10 min a quarter of the parents are left, 2(½ − ¼) = half are daughters.
    c = chain()
    assert [c.parent, c.daughter, c.stable] == [close(250), close(500), close(250)]
    assert c.peak_time == close(10)
    assert c.peak == close(500)
    assert c.parent_activity == close(c.daughter_activity)


def test_the_first_nuclei_to_decay_twice() -> None:
    # 60-digit decimals: 1 − (b e^(−at) − a e^(−bt))/(b − a). In doubles, early on, nothing is left.
    getcontext().prec = 60
    ln2 = Decimal(2).ln()
    for time, first, second in (("0.001", "1e5", "9e4"), ("0.01", "7", "13"), ("3", "7", "13")):
        a, b, t = ln2 / Decimal(first), ln2 / Decimal(second), Decimal(time)
        share = 1 - (b * (-a * t).exp() - a * (-b * t).exp()) / (b - a)
        c = chain(
            nuclei=1e30, time=float(time), half_life=float(first), daughter_half_life=float(second)
        )
        # Just past the switch from the series, the subtraction leaves about nine digits.
        assert c.stable == pytest.approx(float(share) * 1e30, rel=1e-8)


def test_an_early_peak_is_on_the_drawn_line() -> None:
    run = background.run(BackgroundInputs(kind="chain", time=1e4))
    line = next(ln for ln in run.lines if ln.id == "daughter")
    assert max(line.y) == pytest.approx(500, rel=1e-3)


def test_equal_half_lives() -> None:
    # Then N₂ = N₀λt e^(−λt), which is largest at t = 1/λ: N₀/e.
    c = chain(daughter_half_life=5)
    assert c.peak_time == close(5 / math.log(2))
    assert c.peak == close(1000 / math.e)
    nearly = chain(daughter_half_life=5 * (1 + 1e-13))
    assert nearly.daughter == close(c.daughter, 1e-11)


def test_chains_against_an_equation_solver() -> None:
    rng = random.Random(20261224)
    for _ in range(40):
        one, two = (10 ** rng.uniform(-0.5, 1.5) for _ in range(2))
        t = rng.uniform(0.1, 3) * max(one, two)
        a, b = math.log(2) / one, math.log(2) / two
        c = chain(half_life=one, daughter_half_life=two, time=t, nuclei=1)
        got = solve(lambda _, y, a=a, b=b: [-a * y[0], a * y[0] - b * y[1], b * y[1]], [1, 0, 0], t)
        for mine, theirs in zip((c.parent, c.daughter, c.stable), got, strict=True):
            assert mine == pytest.approx(theirs, abs=1e-8)


def test_the_peak_against_a_search() -> None:
    for one, two in ((3.1, 8.9), (12, 0.7)):
        c = chain(half_life=one, daughter_half_life=two)

        def fewer(t: float, one: float = one, two: float = two) -> float:
            return -chain(half_life=one, daughter_half_life=two, time=t).daughter

        best = optimize.minimize_scalar(fewer, bounds=(0, 5 * (one + two)), method="bounded")
        assert c.peak == close(-best.fun, 1e-9)
        assert c.peak_time == close(best.x, 1e-3)  # a maximum is flat, so its place is less sharp


# --- all four -----------------------------------------------------------------------------------


def _random(rng: random.Random, model: Any) -> dict[str, Any]:
    kw: dict[str, Any] = {}
    for name, f in model.model_fields.items():
        if f.annotation in (float,) or "float" in str(f.annotation):
            low = next(m.ge for m in f.metadata if hasattr(m, "ge"))
            high = next(m.le for m in f.metadata if hasattr(m, "le"))
            kw[name] = (
                rng.uniform(low, high)
                if low <= 0
                else 10 ** rng.uniform(math.log10(low), math.log10(high))
            )
        else:
            kw[name] = rng.choice(f.annotation.__args__)
    return kw


@pytest.mark.parametrize(
    ("module", "inputs"),
    [
        (springs, SpringsInputs),
        (fluid, FluidInputs),
        (resistance, ResistanceInputs),
        (background, BackgroundInputs),
    ],
)
def test_every_accepted_setting_passes_its_checks(module: Any, inputs: Any) -> None:
    rng = random.Random(7)
    ran = 0
    for _ in range(400):
        kw = {
            k: float(f"{v:.6g}") if isinstance(v, float) else v
            for k, v in _random(rng, inputs).items()
        }
        try:
            r = inputs(**kw)
        except ValidationError:
            continue
        ran += 1
        out = module.run(r)
        assert all(c.passed for c in out.checks), (r, [c for c in out.checks if not c.passed])
        assert all(math.isfinite(v) for ln in out.lines for v in (*ln.x, *ln.y)), r
    assert ran > 300
    assert module.MODEL_INFO.id == f"physics.foundations.{module.__name__.split('.')[-2]}"
    assert module.ASSUMPTIONS
    assert module.EQUATIONS
