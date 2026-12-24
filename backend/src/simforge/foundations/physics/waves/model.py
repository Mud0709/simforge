"""One run of IB module P6: a sine wave travelling away from its source."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.waves.schemas import WavesInputs, WavesResult, WavesSummary

MODEL_INFO = ModelInfo(
    id="physics.foundations.waves",
    version="1.0.0",
    name="Travelling waves (IB Foundations)",
    description="A transverse or longitudinal sine wave: wavelength, period, and how one point of "
    "the medium moves while the wave passes.",
)
UNITS = {"distance": "m", "time": "s", "displacement": "cm", "speed": "m/s", "phase": "degrees"}
ASSUMPTIONS = [
    Assumption(
        id="sine",
        statement="The source swings in simple harmonic motion, so the wave is a sine curve. It "
        "has been running long enough to fill the medium.",
    ),
    Assumption(
        id="no_losses",
        statement="The wave keeps its size. Real waves get smaller as they spread out or lose "
        "energy.",
    ),
    Assumption(
        id="one_speed",
        statement="The wave speed is set by the medium and is the same at every frequency.",
    ),
]
EQUATIONS = [
    Equation(id="speed", text="v = fλ = λ/T", meaning="One wavelength passes in one period."),
    Equation(
        id="wave",
        text="y = A sin(2π(t/T − x/λ))",
        meaning="Every point copies the source, later by the time the wave takes to arrive.",
    ),
    Equation(
        id="phase",
        text="phase difference = 360° × distance/λ",
        meaning="Whole wavelengths don't count: those points are in step again.",
    ),
    Equation(id="top", text="top speed = 2πfA", meaning="Of the medium, not of the wave."),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."
POINTS = 240


def run(r: WavesInputs) -> KitRun[WavesResult, WavesSummary]:
    start = clock()
    wavelength, period = r.wave_speed / r.frequency, 1 / r.frequency
    between = r.place / wavelength
    result = WavesResult(
        wavelength=wavelength,
        period=period,
        delay=r.place / r.wave_speed,
        waves_between=between,
        phase_difference=360 * abs(between - round(between)),
        top_speed=2 * math.pi * r.frequency * r.amplitude / 100,
    )

    def height(x: float, t: float) -> float:
        return r.amplitude * math.sin(2 * math.pi * (t / period - x / wavelength))

    far = max(3 * wavelength, 1.15 * r.place)
    places = [far * i / POINTS for i in range(POINTS + 1)]
    times = [3 * period * i / POINTS for i in range(POINTS + 1)]
    late = max(abs(height(r.place, t) - height(0.0, t - result.delay)) for t in times)
    # A quarter of a period later the whole shape must be as far on as the wave speed takes it.
    step = r.wave_speed * period / 4
    ahead = max(abs(height(x + step, period / 4) - height(x, 0.0)) for x in places)
    turns = 2 * math.pi * (4 + far / wavelength) * r.amplitude  # size of the angles, times A
    checks = [
        check(
            "copy",
            "The point copies the source, later by distance ÷ speed",
            late,
            0.0,
            turns,
            "The largest gap over three periods.",
        ),
        check(
            "moves_on",
            "In a quarter of a period the whole shape moves on by speed × time",
            ahead,
            0.0,
            turns,
            "The largest gap along the part of the wave that is drawn.",
        ),
    ]
    lines = [
        Line(id="now", label="The wave now", x=places, y=[height(x, 0.0) for x in places]),
        Line(
            id="later",
            label="A quarter of a period later",
            x=places,
            y=[height(x, period / 4) for x in places],
        ),
        Line(id="place", label="The point you watch", x=[r.place], y=[height(r.place, 0.0)]),
        Line(id="source_time", label="The source", x=times, y=[height(0.0, t) for t in times]),
        Line(
            id="place_time",
            label="The point as time passes",
            x=times,
            y=[height(r.place, t) for t in times],
        ),
    ]
    summary = WavesSummary(
        kind=r.kind,
        wavelength=wavelength,
        period=period,
        phase_difference=result.phase_difference,
        top_speed=result.top_speed,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
