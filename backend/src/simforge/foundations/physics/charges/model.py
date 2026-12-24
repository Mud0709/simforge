"""One run of IB module P16: the force between two charges, and their field and potential."""

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.charges.schemas import (
    ChargesInputs,
    ChargesResult,
    ChargesSummary,
)

COULOMB = 8.9875517862e9  # N m²/C², from the 2022 CODATA value of ε₀

MODEL_INFO = ModelInfo(
    id="physics.foundations.charges",
    version="1.0.0",
    name="Electric field of two charges (IB Foundations)",
    description="Two point charges: the force between them, their field and potential at any "
    "point, and the place where the field is zero.",
)
UNITS = {"charge": "nC", "distance": "cm", "force": "N", "field": "N/C", "potential": "V"}
ASSUMPTIONS = [
    Assumption(
        id="points",
        statement="The charges are points that stay where they are. Real charged balls that are "
        "close together shift each other's charge about.",
    ),
    Assumption(
        id="vacuum", statement="Nothing is between them. In water the force is 80 times smaller."
    ),
    Assumption(
        id="alone", statement="No other charges are near. The potential is 0 infinitely far away."
    ),
]
EQUATIONS = [
    Equation(
        id="coulomb",
        text="F = kq₁q₂ ÷ r²",
        meaning="Coulomb's law: twice as far, a quarter of the force.",
    ),
    Equation(
        id="field",
        text="E = F ÷ q = kQ ÷ r²",
        meaning="The force on each coulomb of a small positive charge. Fields add as vectors.",
    ),
    Equation(
        id="potential",
        text="V = kQ ÷ r",
        meaning="HL: the work for each coulomb brought from far away. Potentials add as numbers.",
    ),
]
METHOD_NOTE = "Exact for point charges, rounded only in the last digits."
SIDE = 160  # points on each stretch of the line through the charges


def run(r: ChargesInputs) -> KitRun[ChargesResult, ChargesSummary]:
    start = clock()
    q1, q2, d = r.charge_1 * 1e-9, r.charge_2 * 1e-9, r.distance / 100
    x, y = r.point_x / 100, r.point_y / 100

    def field_of(q: float, dx: float, dy: float) -> tuple[float, float]:
        away = math.hypot(dx, dy)
        size = COULOMB * q / (away * away)
        return size * dx / away, size * dy / away

    def potential(at_x: float, at_y: float) -> float:
        return COULOMB * (q1 / math.hypot(at_x, at_y) + q2 / math.hypot(at_x - d, at_y))

    def along(at: float) -> float:
        """The field on the line through the charges; positive to the right."""
        return field_of(q1, at, 0.0)[0] + field_of(q2, at - d, 0.0)[0]

    one, two = field_of(q1, x, y), field_of(q2, x - d, y)
    both = (one[0] + two[0], one[1] + two[1])
    # The fields are equally strong where r₁/r₂ = √|q₁/q₂|: between equal signs, outside otherwise.
    a, b = math.sqrt(abs(q1)), math.sqrt(abs(q2))
    same = (q1 > 0) == (q2 > 0)
    if same:
        zero: float | None = d * a / (a + b)
    else:
        zero = None if a == b else d * a / (a - b)
    result = ChargesResult(
        force=abs(COULOMB * q1 * q2 / (d * d)),
        attract=not same,
        energy=COULOMB * q1 * q2 / d,
        field_1=one,
        field_2=two,
        field=both,
        field_strength=math.hypot(*both),
        potential=potential(x, y),
        zero_at=None if zero is None else 100 * zero,
    )

    near = min(math.hypot(x, y), math.hypot(x - d, y))
    h = 1e-4 * near
    slope = (
        -(potential(x + h, y) - potential(x - h, y)) / (2 * h),
        -(potential(x, y + h) - potential(x, y - h)) / (2 * h),
    )
    size = math.hypot(*one) + math.hypot(*two)
    checks = [
        check(
            "force_from_field",
            "The field of charge 1 at charge 2, times charge 2, gives the force",
            abs(field_of(q1, d, 0.0)[0] * q2),
            result.force,
            result.force,
            "F = qE.",
        ),
        check(
            "slope",
            "The field at your point is how steeply the potential falls there",
            math.hypot(slope[0] - both[0], slope[1] - both[1]),
            0.0,
            size,
            "The potential a tiny step to each side of your point.",
            # The next term of the difference is about (h/r)² = 1e-8 of the field.
            allowance=1e-6,
            kind="numerical_diagnostic",
        ),
    ]
    if zero is not None:
        checks.append(
            check(
                "cancels",
                "Where the field is zero, the two fields are equally strong and opposite",
                along(zero),
                0.0,
                abs(COULOMB * q1 / (zero * zero)),
                "The two fields added.",
                # Near a much stronger charge the place itself is only known to its last digits.
                allowance=1e-9,
            )
        )

    lines = []
    reach = 1.5 * d
    if zero is not None and -10 * d <= zero <= 11 * d:
        reach = max(reach, 1.3 * -zero, 1.3 * (zero - d))
    gap = 0.03 * d
    stretches = (("left", -reach, -gap), ("between", gap, d - gap), ("right", d + gap, d + reach))
    for name, low, high in stretches:
        spots = [low + (high - low) * i / SIDE for i in range(SIDE + 1)]
        shown = [100 * s for s in spots]
        lines += [
            Line(id=f"field_{name}", label="Field", x=shown, y=[along(s) for s in spots]),
            Line(
                id=f"potential_{name}",
                label="Potential",
                x=shown,
                y=[potential(s, 0.0) for s in spots],
            ),
        ]
    if zero is not None and -reach <= zero <= d + reach:
        lines.append(Line(id="zero", label="Field is zero", x=[100 * zero], y=[0.0]))
    summary = ChargesSummary(
        force=result.force,
        attract=result.attract,
        field_strength=result.field_strength,
        potential=result.potential,
        zero_at=result.zero_at,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
