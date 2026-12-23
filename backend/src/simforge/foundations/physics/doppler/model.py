"""One run of IB module P6: the frequency and wavelength received when something moves."""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.doppler.schemas import (
    LIGHT,
    DopplerInputs,
    DopplerResult,
    DopplerSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.doppler",
    version="1.0.0",
    name="The Doppler effect (IB Foundations)",
    description="How motion changes the frequency and wavelength received: a moving source of "
    "sound, a moving listener, and light from a moving galaxy.",
)
UNITS = {
    "frequency": "Hz",
    "wavelength": "m (sound), nm (light)",
    "speed": "m/s (sound), km/s (light)",
}
ASSUMPTIONS = [
    Assumption(
        id="in_line",
        statement="The motion is straight towards or away from the other one, at a steady speed.",
    ),
    Assumption(id="still_air", statement="The air is still, so sound has one speed everywhere."),
    Assumption(
        id="light",
        statement="Light needs no air, so only the speed of one relative to the other matters. "
        "The exact formula includes the slow-running clocks of special relativity.",
    ),
]
EQUATIONS = [
    Equation(
        id="source",
        text="f′ = f·v/(v ∓ u)",
        meaning="Moving source: − when it approaches. The waves themselves are squeezed.",
    ),
    Equation(
        id="observer",
        text="f′ = f·(v ± u)/v",
        meaning="Moving listener (HL): + when approaching. The waves keep their length but are "
        "met more often.",
    ),
    Equation(
        id="light",
        text="Δλ/λ ≈ v/c",
        meaning="Light, when v is far below c: + (red shift) when it moves away.",
    ),
    Equation(
        id="exact",
        text="λ′ = λ·√((1 + v/c)/(1 − v/c))",
        meaning="Light moving away, exactly (beyond IB). Towards: swap the signs.",
    ),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."


def factor(case: str, beta: float) -> float:
    """Received ÷ sent frequency for a speed of ``beta`` times the wave's, + when approaching."""
    if case == "source":
        return 1 / (1 - beta)
    if case == "observer":
        return 1 + beta
    return math.sqrt((1 + beta) / (1 - beta))


def _by_crests(r: DopplerInputs, beta: float) -> float:
    """Received ÷ sent frequency from the arrival times of two crests, sent one period apart.

    Lengths are in units of the wavelength at rest and times in periods, so waves move at 1."""
    far = 10.0  # where the source starts, in wavelengths from the receiver
    if r.case == "observer":  # the listener starts at ``far`` and meets each crest
        first, second = far / (1 + beta), (far + 1) / (1 + beta)
    else:
        # A moving clock runs slow: in the receiver's time the crests of light leave later.
        gap = 1.0 if r.case == "source" else 1 / math.sqrt((1 - beta) * (1 + beta))
        first, second = far, gap + (far - beta * gap)
    return 1 / (second - first)


def run(r: DopplerInputs) -> KitRun[DopplerResult, DopplerSummary]:
    start = clock()
    light = r.case == "light"
    beta = r.light_speed / LIGHT if light else r.speed / r.wave_speed
    signed = beta if r.direction == "towards" else -beta
    ratio = factor(r.case, signed)
    if light:
        sent_length = r.wavelength
        sent = LIGHT * 1e3 / (r.wavelength * 1e-9)
        received_length = sent_length / ratio
        simple = sent_length * (1 - signed)
    else:
        sent, sent_length, simple = r.frequency, r.wave_speed / r.frequency, None
        # Only a moving source changes the wave in the air itself.
        received_length = sent_length * (1 - signed) if r.case == "source" else sent_length
    result = DopplerResult(
        sent_frequency=sent,
        received_frequency=sent * ratio,
        other_way_frequency=sent * factor(r.case, -signed),
        sent_wavelength=sent_length,
        received_wavelength=received_length,
        frequency_change=ratio - 1,
        wavelength_change=received_length / sent_length - 1,
        simple_wavelength=simple,
        simple_error=None if simple is None else simple / received_length - 1,
    )
    checks = [
        check(
            "crests",
            "Two crests, timed one by one, arrive this often",
            _by_crests(r, signed),
            ratio,
            # Two arrival times about 10 periods in are subtracted, which costs a few digits.
            (12 + 12 / (1 - beta)) * ratio * max(ratio, 1.0),
            "Each crest is sent and followed until it arrives, instead of using the formula.",
        )
    ]
    if not light:
        checks.append(
            check(
                "wave_equation",
                "Received frequency × wavelength = the wave's speed past the receiver",
                result.received_frequency * received_length,
                r.wave_speed + (signed * r.wave_speed if r.case == "observer" else 0.0),
                2 * r.wave_speed * max(ratio, 1.0),
                "v = fλ, with the speed at which waves pass a moving listener.",
            )
        )
    summary = DopplerSummary(
        case=r.case,
        direction=r.direction,
        received_frequency=result.received_frequency,
        received_wavelength=received_length,
        wavelength_change=result.wavelength_change,
    )
    return KitRun(result, summary, _lines(r, result, beta), checks, clock() - start)


def _lines(r: DopplerInputs, s: DopplerResult, beta: float) -> list[Line]:
    end = min(max(1.6 * beta, 0.2), 0.9 if r.case == "light" else 0.8)
    end = max(end, min(1.1 * beta, 0.99))
    grid = [end * i / 100 for i in range(101)]
    if r.case == "light":
        speeds = [b * LIGHT for b in grid]
        lam = r.wavelength
        return [
            Line(id="away", label="Moving away", x=speeds,
                 y=[lam / factor("light", -b) for b in grid]),
            Line(id="towards", label="Moving towards you", x=speeds,
                 y=[lam / factor("light", b) for b in grid]),
            Line(id="simple", label="IB formula, moving " + (
                "away" if r.direction == "away" else "towards you"), x=speeds,
                 y=[lam * (1 + (b if r.direction == "away" else -b)) for b in grid]),
            Line(id="now", label="This run", x=[r.light_speed], y=[s.received_wavelength]),
        ]  # fmt: skip
    speeds = [b * r.wave_speed for b in grid]
    return [
        Line(id="towards", label="Moving closer", x=speeds,
             y=[r.frequency * factor(r.case, b) for b in grid]),
        Line(id="away", label="Moving apart", x=speeds,
             y=[r.frequency * factor(r.case, -b) for b in grid]),
        Line(id="sent", label="Frequency sent", x=[0.0, speeds[-1]],
             y=[r.frequency, r.frequency]),
        Line(id="now", label="This run", x=[r.speed], y=[s.received_frequency]),
        Line(id="other", label="With the motion reversed", x=[r.speed], y=[s.other_way_frequency]),
    ]  # fmt: skip
