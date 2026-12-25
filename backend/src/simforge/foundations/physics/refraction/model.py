"""One run of IB module P18: light meets the boundary between two materials."""

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.refraction.schemas import (
    LIGHT,
    RefractionInputs,
    RefractionResult,
    RefractionSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.refraction",
    version="1.0.0",
    name="Refraction (IB Foundations)",
    description="Light crossing a flat boundary: how much it bends, its speed and wavelength on "
    "each side, and when it is totally reflected.",
)
UNITS = {"angle": "°", "speed": "10⁸ m/s", "wavelength": "nm", "frequency": "10¹⁴ Hz"}
ASSUMPTIONS = [
    Assumption(
        id="flat", statement="The boundary is flat and smooth, and both materials are clear."
    ),
    Assumption(
        id="one_index",
        statement="Each material has the same refractive index for every colour. In real glass "
        "blue light bends a little more than red, which is how a prism makes a rainbow.",
    ),
    Assumption(
        id="unpolarised",
        statement="The share that is reflected is for ordinary, unpolarised light, by Fresnel's "
        "formulas. They are not part of the IB course.",
    ),
]
EQUATIONS = [
    Equation(
        id="snell",
        text="n₁ sin θ₁ = n₂ sin θ₂",
        meaning="Snell's law. Both angles are measured from the normal, not from the surface.",
    ),
    Equation(
        id="speed",
        text="v = c ÷ n",
        meaning="Light is slower where the index is larger. That is why it bends.",
    ),
    Equation(
        id="wavelength",
        text="v = fλ, with the same f on both sides",
        meaning="Slower light has a shorter wavelength.",
    ),
    Equation(
        id="critical",
        text="sin θc = n₂ ÷ n₁",
        meaning="Beyond this angle nothing gets through. It needs n₁ larger than n₂.",
    ),
]
METHOD_NOTE = "Exact formulas, rounded only in the last digits."
POINTS = 180


def _through(n1: float, n2: float, sine: float) -> float | None:
    """Sine of the refracted angle, or None when all the light is reflected."""
    s = n1 * sine / n2
    return s if s <= 1 else None


def _reflected(n1: float, n2: float, degrees: float) -> float:
    """Fresnel's formulas, averaged over the two directions of polarisation."""
    if n1 == n2:
        return 0.0  # no boundary for the light, up to 90°
    s1, c1 = math.sin(math.radians(degrees)), math.cos(math.radians(degrees))
    s2 = _through(n1, n2, s1)
    if s2 is None:
        return 1.0
    c2 = math.sqrt((1 - s2) * (1 + s2))
    across = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2)
    along = (n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1)
    return (across * across + along * along) / 2


def run(r: RefractionInputs) -> KitRun[RefractionResult, RefractionSummary]:
    start = clock()
    n1, n2 = r.index_1, r.index_2
    s1 = math.sin(math.radians(r.angle))
    s2 = _through(n1, n2, s1)
    # With equal indices nothing changes, whatever the last digits say.
    angle_2 = None if s2 is None else r.angle if n1 == n2 else math.degrees(math.asin(s2))
    critical = math.degrees(math.asin(n2 / n1)) if n1 > n2 else None
    share = _reflected(n1, n2, r.angle)
    result = RefractionResult(
        total_reflection=angle_2 is None,
        refracted_angle=angle_2,
        bend=None if angle_2 is None else r.angle - angle_2,
        critical_angle=critical,
        speed_1=LIGHT / n1 / 1e8,
        speed_2=LIGHT / n2 / 1e8,
        wavelength_1=r.wavelength / n1,
        wavelength_2=r.wavelength / n2,
        frequency=LIGHT / (r.wavelength * 1e-9) / 1e14,
        reflected_share=share,
    )
    checks = [
        check(
            "wave_speed",
            "Frequency times wavelength is the speed on the second side",
            result.frequency * 1e14 * result.wavelength_2 * 1e-9 / 1e8,
            result.speed_2,
            result.speed_2,
            "v = fλ with the frequency of the first side.",
        )
    ]
    if angle_2 is not None:
        # In one crest's time the crest slides equally far along the boundary on both sides.
        checks.append(
            check(
                "crests",
                "The wave crests line up along the boundary",
                s1 / result.wavelength_1,
                math.sin(math.radians(angle_2)) / result.wavelength_2,
                1 / min(result.wavelength_1, result.wavelength_2),
                "Crests per nanometre of boundary, counted on each side.",
            )
        )
    degrees = [90 * i / POINTS for i in range(POINTS + 1)]
    bent = [
        (d, math.degrees(math.asin(s)))
        for d in degrees
        if (s := _through(n1, n2, math.sin(math.radians(d)))) is not None
    ]
    if critical is not None:
        bent.append((critical, 90.0))  # the end of the curve, between two of the grid's points
    lines = [
        Line(
            id="bent",
            label="Angle of refraction",
            x=[d for d, _ in bent],
            y=[v for _, v in bent],
        ),
        Line(id="straight", label="Without bending", x=[0.0, 90.0], y=[0.0, 90.0]),
    ]
    if angle_2 is not None:
        lines.append(Line(id="here", label="This ray", x=[r.angle], y=[angle_2]))
    if critical is not None:
        lines.append(
            Line(id="critical", label="Critical angle", x=[critical, critical], y=[0.0, 90.0])
        )
    lines += [
        Line(
            id="reflected",
            label="Share reflected",
            x=degrees,
            y=[100 * _reflected(n1, n2, d) for d in degrees],
        ),
        Line(id="reflected_here", label="At this angle", x=[r.angle], y=[100 * share]),
    ]
    summary = RefractionSummary(
        total_reflection=result.total_reflection,
        refracted_angle=angle_2,
        critical_angle=critical,
        speed_2=result.speed_2,
        reflected_share=share,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
