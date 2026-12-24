"""Request and response of IB module P17, a charged particle between two plates (Physics D.3)."""

from __future__ import annotations

import math
from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

E_CHARGE = 1.602176634e-19  # C, exact by definition
#: Charge in units of e, and mass in kg (CODATA 2022).
PARTICLES = {
    "electron": (-1, 9.1093837139e-31),
    "proton": (1, 1.67262192595e-27),
    "alpha": (2, 6.6446573450e-27),
}
MOST_LOOPS = 100
SMALLEST_LOOP = 1e-3  # of the distance between the plates


class DeflectionInputs(KitInputs):
    particle: Literal["electron", "proton", "alpha"] = Field(
        default="electron", description="An electron, a proton, or an alpha particle (He nucleus)."
    )
    speed: Num = Field(
        default=20.0, ge=0.01, le=30, description="Speed as it enters, in millions of m/s."
    )
    voltage: Num = Field(
        default=200.0,
        ge=-5000,
        le=5000,
        description="Voltage of the top plate against the bottom one, in V.",
    )
    gap: Num = Field(default=2.0, ge=0.1, le=100, description="Distance between the plates, in cm.")
    length: Num = Field(default=6.0, ge=0.1, le=100, description="Length of the plates, in cm.")
    magnetic: Num = Field(
        default=0.0,
        ge=-1000,
        le=1000,
        description="Magnetic field between the plates, in mT. Positive points into the page.",
    )

    @model_validator(mode="after")
    def _few_loops(self) -> Self:
        units, mass = PARTICLES[self.particle]
        spin = units * E_CHARGE * self.magnetic * 1e-3 / mass
        gap = self.gap * 1e-2
        turns, width = loops(
            speed=self.speed * 1e6,
            drift=self.voltage / gap / (self.magnetic * 1e-3) if self.magnetic else math.inf,
            spin=spin,
            gap=gap,
            length=self.length * 1e-2,
        )
        # Loops too small to see, as where the two forces balance, are a straight line.
        if turns > MOST_LOOPS and width > SMALLEST_LOOP * gap:
            raise ValueError(
                "in this magnetic field the particle would turn round and round more than "
                f"{MOST_LOOPS} times between the plates; use a weaker one"
            )
        return self


def loops(
    speed: float, drift: float, spin: float, gap: float, length: float
) -> tuple[float, float]:
    """How many turns it makes on its way to the far end, and how wide they are in m.

    In crossed fields it circles (``spin``, rad/s) round a point that moves along the plates at
    ``drift`` = E/B. It makes no full turn if it hits a plate or comes back out on its first one.
    """
    if not spin or drift <= 0:
        return 0.0, 0.0  # no turning, or carried back to the entrance within one turn
    width = 2 * abs((speed - drift) / spin)
    if width >= gap / 2:
        return 0.0, width
    # Along the plates it is at (θ + k sin θ) drift/spin after turning by θ.
    k = (speed - drift) / drift
    if k > 1:
        furthest_back = 2 * math.pi - math.acos(-1 / k)
        if furthest_back + k * math.sin(furthest_back) <= 0:
            return 0.0, width
    return length * abs(spin) / (2 * math.pi * drift), width


class DeflectionRequest(DeflectionInputs):
    save_experiment: bool = True


class DeflectionResult(StrictModel):
    field: float = Field(description="Size of the electric field, V/d, in V/m.")
    electric_force: float = Field(description="On the particle, up is positive, in N.")
    magnetic_force: float = Field(description="As it enters, up is positive, in N.")
    acceleration: float = Field(description="As it enters, up is positive, in m/s².")
    outcome: Literal["through", "top", "bottom", "back"] = Field(
        description="It leaves at the far end, hits a plate, or comes back out where it entered."
    )
    time: float = Field(description="Time between the plates, in s.")
    deflection: float = Field(description="How far up it has moved by then, in cm.")
    distance: float = Field(description="How far along the plates it got, in cm.")
    angle: float | None = Field(description="Angle above its first direction as it leaves, in °.")
    speed_out: float = Field(description="Speed at the end, in millions of m/s.")
    straight_field: float = Field(
        description="Magnetic field that would keep it going straight, E/v, in mT."
    )
    gun_voltage: float = Field(
        description="Voltage that gives this particle its first speed from rest, in V."
    )


class DeflectionSummary(StrictModel):
    outcome: str
    deflection: float
    time: float
    speed_out: float
    straight_field: float


class DeflectionResponse(KitResponse):
    parameters: DeflectionInputs
    result: DeflectionResult
    summary: DeflectionSummary
