"""Request and response of IB module P19, the greenhouse effect (Physics B.2)."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

STEFAN_BOLTZMANN = 5.670374419e-8  # W m⁻² K⁻⁴, exact in the SI to the digits given


class GreenhouseInputs(KitInputs):
    solar_constant: Num = Field(
        default=1361.0,
        ge=100,
        le=10000,
        description="Sunlight on 1 m² that faces the Sun, above the atmosphere, in W/m².",
    )
    albedo: Num = Field(
        default=0.3, ge=0, le=0.95, description="Share of the sunlight that is scattered back."
    )
    absorbed: Num = Field(
        default=78.0,
        ge=0,
        le=100,
        description="Share of the ground's infrared that greenhouse gases absorb, in %. It is "
        "also the emissivity of the atmosphere.",
    )
    start_temperature: Num = Field(
        default=255.0, ge=100, le=600, description="Temperature of the ground at the start, in K."
    )
    water_depth: Num = Field(
        default=50.0,
        ge=1,
        le=1000,
        description="Depth of the water that has to warm up, in m. It sets how long it takes.",
    )


class GreenhouseRequest(GreenhouseInputs):
    save_experiment: bool = True


class GreenhouseResult(StrictModel):
    average_sunlight: float = Field(description="S ÷ 4: spread over the whole globe, in W/m².")
    reflected: float = Field(description="In W/m².")
    sunlight_absorbed: float = Field(description="In W/m².")
    surface_temperature: float = Field(description="Of the ground once nothing changes, in K.")
    without_gases: float = Field(description="The same without greenhouse gases, in K.")
    warming: float = Field(description="Between the two, in K.")
    atmosphere_temperature: float | None = Field(
        description="In K; null when the atmosphere absorbs and emits nothing."
    )
    ground_emits: float = Field(description="σT⁴ of the ground, in W/m².")
    straight_out: float = Field(description="Of that, straight through to space, in W/m².")
    gases_absorb: float = Field(description="Of that, taken in by the atmosphere, in W/m².")
    sent_back: float = Field(description="From the atmosphere back to the ground, in W/m².")
    albedo_of_all: float = Field(description="Scattered power ÷ incident power, again.")
    planet_emissivity: float = Field(
        description="Power sent to space ÷ what a black body as warm as the ground would send."
    )
    settling_time: float = Field(description="Until 90% of the change is done, in years.")


class GreenhouseSummary(StrictModel):
    surface_temperature: float
    without_gases: float
    warming: float


class GreenhouseResponse(KitResponse):
    parameters: GreenhouseInputs
    result: GreenhouseResult
    summary: GreenhouseSummary
