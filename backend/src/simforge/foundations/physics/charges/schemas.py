"""Request and response of IB module P16, the electric field of two charges (Physics D.2)."""

from __future__ import annotations

import math
from typing import Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

NEAREST = 0.02  # of the distance between the charges: closer, a charge no longer looks like a point


class ChargesInputs(KitInputs):
    charge_1: Num = Field(default=4.0, ge=-1000, le=1000, description="Charge 1, in nC.")
    charge_2: Num = Field(default=1.0, ge=-1000, le=1000, description="Charge 2, in nC.")
    distance: Num = Field(
        default=6.0, ge=0.1, le=1000, description="Distance between the charges, in cm."
    )
    point_x: Num = Field(
        default=4.0,
        ge=-5000,
        le=5000,
        description="Your point: how far from charge 1 towards charge 2, in cm.",
    )
    point_y: Num = Field(
        default=3.0,
        ge=-5000,
        le=5000,
        description="Your point: how far above the line through the charges, in cm.",
    )

    @model_validator(mode="after")
    def _has_a_field(self) -> Self:
        if min(abs(self.charge_1), abs(self.charge_2)) < 1e-3:
            raise ValueError("both charges must be at least 0.001 nC, positive or negative")
        near = min(
            math.hypot(self.point_x, self.point_y),
            math.hypot(self.point_x - self.distance, self.point_y),
        )
        if near < NEAREST * self.distance:
            raise ValueError(
                "your point is on top of a charge, where the field of a point charge has no value; "
                "move it further away"
            )
        return self


class ChargesRequest(ChargesInputs):
    save_experiment: bool = True


class ChargesResult(StrictModel):
    force: float = Field(description="Size of the force on each charge, in N.")
    attract: bool
    energy: float = Field(description="Electric potential energy of the pair, in J (HL).")
    field_1: tuple[float, float] = Field(
        description="Field of charge 1 at your point, right and up, in N/C."
    )
    field_2: tuple[float, float] = Field(description="Field of charge 2 there.")
    field: tuple[float, float] = Field(description="The two added as vectors.")
    field_strength: float = Field(description="Its size, in N/C.")
    potential: float = Field(description="Electric potential at your point, in V (HL).")
    zero_at: float | None = Field(
        description="Where the field is zero, from charge 1 towards charge 2, in cm. None for "
        "equal and opposite charges."
    )


class ChargesSummary(StrictModel):
    force: float
    attract: bool
    field_strength: float
    potential: float
    zero_at: float | None


class ChargesResponse(KitResponse):
    parameters: ChargesInputs
    result: ChargesResult
    summary: ChargesSummary
