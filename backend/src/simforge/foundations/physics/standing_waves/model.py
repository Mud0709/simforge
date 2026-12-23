"""One run of IB module P6: the harmonics that fit a string or a pipe."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.standing_waves.schemas import (
    Harmonic,
    StandingWavesInputs,
    StandingWavesResult,
    StandingWavesSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.standing_waves",
    version="1.0.0",
    name="Standing waves (IB Foundations)",
    description="The harmonics of a string, an open pipe and a pipe closed at one end: "
    "frequencies, wavelengths, nodes and antinodes.",
)
UNITS = {"length": "m", "frequency": "Hz", "speed": "m/s", "displacement": "of the largest"}
ASSUMPTIONS = [
    Assumption(
        id="ideal_ends",
        statement="A fixed or closed end can't move at all, and an open end is free. A real open "
        "pipe acts as if it were slightly longer.",
    ),
    Assumption(
        id="no_losses",
        statement="The two waves keep their size. Real strings and pipes lose energy, so the "
        "sound dies away unless it is kept going.",
    ),
    Assumption(
        id="one_harmonic",
        statement="Only one harmonic is drawn. A real instrument plays several at once, which "
        "gives it its sound.",
    ),
]
EQUATIONS = [
    Equation(id="wave", text="v = fλ", meaning="True of every wave."),
    Equation(
        id="both",
        text="λ = 2L/n, n = 1, 2, 3, …",
        meaning="String, or a pipe open at both ends: a whole number of half waves fits.",
    ),
    Equation(
        id="closed",
        text="λ = 4L/n, n = 1, 3, 5, …",
        meaning="Pipe closed at one end: an odd number of quarter waves fits.",
    ),
    Equation(
        id="sum",
        text="2 sin(kx) cos(ωt) = sin(kx − ωt) + sin(kx + ωt)",
        meaning="A standing wave is two equal waves travelling in opposite directions.",
    ),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."
POINTS = 200


def run(r: StandingWavesInputs) -> KitRun[StandingWavesResult, StandingWavesSummary]:
    start = clock()
    n, length = r.harmonic, r.length
    closed = r.medium == "closed_pipe"
    quarters = n if closed else 2 * n  # quarter wavelengths along the length

    def series(m: int) -> Harmonic:
        wavelength = (4 if closed else 2) * length / m
        return Harmonic(harmonic=m, wavelength=wavelength, frequency=r.wave_speed / wavelength)

    drawn = series(n)
    # Quarter-wave marks: a fixed or closed end is a node, an open end an antinode.
    marks = [length * i / quarters for i in range(quarters + 1)]
    first_is_node = r.medium != "open_pipe"
    nodes, antinodes = marks[0::2], marks[1::2]
    if not first_is_node:
        nodes, antinodes = antinodes, nodes
    result = StandingWavesResult(
        wavelength=drawn.wavelength,
        frequency=drawn.frequency,
        period=1 / drawn.frequency,
        first_harmonic=series(1).frequency,
        nodes=nodes,
        antinodes=antinodes,
        series=[series(m) for m in range(1, 12 if closed else 7, 2 if closed else 1)],
    )

    k, omega = 2 * math.pi / drawn.wavelength, 2 * math.pi * drawn.frequency
    # An open left end moves most, a fixed one not at all: the wave is shifted by a quarter.
    phase = 0.0 if first_is_node else math.pi / 2

    def shape(x: float) -> float:
        return math.sin(k * x + phase)

    grid = [length * i / POINTS for i in range(POINTS + 1)]
    worst = 0.0
    for x in grid[::4]:
        for part in range(8):
            wt = omega * result.period * part / 7
            pair = math.sin(k * x + phase - wt) + math.sin(k * x + phase + wt)
            worst = max(worst, abs(2 * shape(x) * math.cos(wt) - pair))
    free = math.cos(k * length + phase) if r.medium != "string" else math.sin(k * length)
    checks = [
        check(
            "two_waves",
            "Two waves travelling in opposite directions add up to it",
            worst,
            0.0,
            4 * (k * length + 2 * math.pi),
            "The largest gap over 51 places and 8 moments of one period.",
        ),
        check(
            "right_end",
            "The far end behaves as it must: still if fixed, level if open",
            free,
            0.0,
            k * length + 1,
            "The wave's height at a fixed end, or its slope at an open one. Only the listed "
            "wavelengths pass.",
        ),
    ]
    up = [shape(x) for x in grid]
    lines = [
        Line(id="upper", label="As far as it swings", x=grid, y=up),
        Line(id="lower", label="Half a period later", x=grid, y=[-y for y in up]),
        Line(id="nodes", label="Nodes: no movement", x=nodes, y=[0.0 for _ in nodes]),
        Line(
            id="antinodes",
            label="Antinodes: most movement",
            x=antinodes,
            y=[math.copysign(1.0, shape(x)) for x in antinodes],
        ),
    ]
    summary = StandingWavesSummary(
        medium=r.medium,
        harmonic=n,
        frequency=result.frequency,
        wavelength=result.wavelength,
        first_harmonic=result.first_harmonic,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
