"""One run of IB module P6: what two sources in step do at one place, and along a line."""

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.interference import core
from simforge.foundations.physics.interference.schemas import (
    Fringe,
    InterferenceInputs,
    InterferenceResult,
    InterferenceSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.interference",
    version="1.0.0",
    name="Two-source interference (IB Foundations)",
    description="Light through two slits or sound from two speakers: path difference, where the "
    "waves add up or cancel, and the fringe spacing.",
)
UNITS = {"lengths": "m", "phase": "degrees", "intensity": "of the middle's"}
ASSUMPTIONS = [
    Assumption(
        id="coherent",
        statement="The two sources are coherent: they have the same frequency and stay in step. "
        "Two separate lamps would show no pattern.",
    ),
    Assumption(
        id="equal",
        statement="Both waves arrive equally strong, so they can cancel completely. A real "
        "speaker further away is a little quieter.",
    ),
    Assumption(
        id="slits",
        statement="Slits of width 0 send light evenly in every direction. Wider ones fade the "
        "pattern away from the middle (HL).",
    ),
    Assumption(
        id="no_echo",
        statement="Nothing is reflected. In a room, echoes fill in the quiet places.",
    ),
]
EQUATIONS = [
    Equation(
        id="strong", text="path difference = nλ", meaning="The waves arrive in step and add up."
    ),
    Equation(
        id="weak",
        text="path difference = (n + ½)λ",
        meaning="The waves arrive opposite and cancel.",
    ),
    Equation(
        id="spacing",
        text="s = λD/d",
        meaning="Distance between bright fringes, when the screen is far away compared with d.",
    ),
    Equation(
        id="one_slit",
        text="θ = λ/b",
        meaning="HL: where one slit of width b sends no light, so fringes there are missing.",
    ),
]
METHOD_NOTE = (
    "Exact path lengths, rounded only in the last digits. The fringe spacing s = λD/d is an "
    "approximation for small angles; the table shows both."
)
POINTS = 600  # about 12 for each of the 50 fringes that can be drawn at most
CLOSE = 0.05  # of a wavelength: near enough to in step, or to opposite
LISTED = 4  # strong and weak places in the table


def strong_places(s: core.Setting) -> int:
    """How many whole n have nλ < d: a path difference of d itself is never reached."""
    ratio = s.gap / s.wavelength
    whole = round(ratio)
    # Rounding can leave an exact multiple a hair above itself.
    return max(0, whole - 1 if abs(ratio - whole) <= 1e-12 * ratio else math.floor(ratio))


def run(r: InterferenceInputs) -> KitRun[InterferenceResult, InterferenceSummary]:
    start = clock()
    s = r.setting()
    spacing = s.wavelength * s.distance / s.gap
    difference = core.path_difference(s, s.place)
    waves = difference / s.wavelength
    off = abs(waves - round(waves))  # 0 in step, 0.5 opposite

    fringes = []
    for half in range(1, 2 * LISTED + 1):
        place = core.place_of(s, half / 2)
        if place is not None:
            fringes.append(
                Fringe(
                    kind="weak" if half % 2 else "strong",
                    waves_difference=half / 2,
                    place=place,
                    formula_place=spacing * half / 2,
                    intensity=core.intensity(s, place),
                )
            )
    result = InterferenceResult(
        wavelength=s.wavelength,
        path_difference=abs(difference),
        waves_difference=abs(waves),
        phase_difference=360 * off,
        meeting="in_step" if off <= CLOSE else "opposite" if off >= 0.5 - CLOSE else "between",
        intensity=core.intensity(s, s.place),
        spacing=spacing,
        strong_places=strong_places(s),
        fringes=fringes,
    )

    near, far = core.paths(s, s.place)
    # The two waves as arrows turning with time: their sum, squared, over the middle's 2².
    angle = 2 * math.pi * waves
    arrows = ((1 + math.cos(angle)) ** 2 + math.sin(angle) ** 2) / 4
    checks = [
        check(
            "paths",
            "The path difference is the longer path minus the shorter",
            difference,
            far - near,
            near + far,
            "The formula against subtracting the two distances.",
        ),
        check(
            "arrows",
            "Adding the two waves gives the intensity",
            result.intensity,
            arrows * core.one_slit(s, s.place),
            1 + abs(angle),
            "Added as two arrows, one turned by the phase difference.",
        ),
        *(
            check(
                f"fringe_{f.waves_difference:g}",
                f"The path difference at the listed place is {f.waves_difference:g} wavelengths",
                core.path_difference(s, f.place) / s.wavelength,
                f.waves_difference,
                # Close to d itself, a tiny change in the path difference moves the place a lot.
                f.waves_difference + s.gap / s.wavelength,
                "The exact place put back into the path lengths.",
            )
            for f in fringes[:2]
        ),
    ]
    # Light is read in mm on the screen, sound in m along the line.
    unit = 1e3 if r.waves == "light" else 1.0
    side = max(min(4 * spacing, 5 * s.distance), 1.25 * abs(s.place))
    xs = [side * (2 * i / POINTS - 1) for i in range(POINTS + 1)]
    shown = [x * unit for x in xs]
    smooth, smooth_shown = xs[::5], shown[::5]  # curves without fringes need fewer points
    lines = [
        Line(id="pattern", label="Intensity", x=shown, y=[core.intensity(s, x) for x in xs]),
        Line(
            id="place",
            label="The place you chose",
            x=[s.place * unit],
            y=[result.intensity],
        ),
        Line(
            id="difference",
            label="Path difference",
            x=smooth_shown,
            y=[abs(core.path_difference(s, x)) / s.wavelength for x in smooth],
        ),
        Line(
            id="place_difference",
            label="At the place you chose",
            x=[s.place * unit],
            y=[abs(waves)],
        ),
    ]
    if s.width > 0:
        lines.append(
            Line(
                id="one_slit",
                label="Limit set by the slits' width",
                x=smooth_shown,
                y=[core.one_slit(s, x) for x in smooth],
            )
        )
    summary = InterferenceSummary(
        waves=r.waves,
        path_difference=result.path_difference,
        waves_difference=result.waves_difference,
        meeting=result.meeting,
        intensity=result.intensity,
        spacing=spacing,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
