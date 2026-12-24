"""Request and response of IB module P17, a charged particle between two plates (Physics D.3)."""

from __future__ import annotations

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
        q, m = PARTICLES[self.particle]
        spin = abs(q) * E_CHARGE * abs(self.magnetic) * 1e-3 / m
        drift = abs(self.voltage) / (self.gap * 1e-2) / max(abs(self.magnetic) * 1e-3, 1e-300)
        slow = min(drift, self.speed * 1e6)
        if drift > 0 and spin * self.length * 1e-2 / slow > 2 * 3.1416 * MOST_LOOPS:
            raise ValueError(
                "in this magnetic field the particle would turn round and round more than "
                f"{MOST_LOOPS} times between the plates; use a weaker one"
            )
        return self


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
