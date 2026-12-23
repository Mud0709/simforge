"""Request and response of IB module E9, measuring economic activity (Econ 3.1 and 3.3)."""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Any, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

CATEGORIES = ("food", "housing", "transport", "other")


def _gdp(default: float, year: str) -> Any:
    return Field(
        default=default, ge=1e-3, le=1e6, description=f"Nominal GDP in {year}, in $ billion."
    )


def _deflator(default: float, year: str) -> Any:
    return Field(
        default=default,
        ge=1e-3,
        le=1e6,
        description=f"GDP deflator in {year}: 100 in the base year.",
    )


def _people(default: float, year: str) -> Any:
    return Field(
        default=default, ge=1e-3, le=1e5, description=f"Population in {year}, in millions."
    )


def _abroad(default: float, year: str) -> Any:
    return Field(
        default=default,
        ge=-1e6,
        le=1e6,
        description=f"Income residents earn abroad minus income sent abroad in {year}, $ billion.",
    )


def _weight(default: float, what: str) -> Any:
    return Field(
        default=default,
        ge=0.0,
        le=1e3,
        description=f"Share of household spending on {what} in year 1. Any scale.",
    )


def _rise(default: float, what: str) -> Any:
    return Field(
        default=default,
        ge=-99.0,
        le=1e4,
        description=f"How much the price of {what} rose from year 1 to year 2, in %.",
    )


class GdpInputs(KitInputs):
    nominal_gdp_1: Num = _gdp(500.0, "year 1")
    nominal_gdp_2: Num = _gdp(530.0, "year 2")
    deflator_1: Num = _deflator(100.0, "year 1")
    deflator_2: Num = _deflator(104.0, "year 2")
    population_1: Num = _people(50.0, "year 1")
    population_2: Num = _people(51.5, "year 2")
    income_abroad_1: Num = _abroad(-10.0, "year 1")
    income_abroad_2: Num = _abroad(-12.0, "year 2")
    food_weight: Num = _weight(20.0, "food")
    housing_weight: Num = _weight(35.0, "housing")
    transport_weight: Num = _weight(15.0, "transport")
    other_weight: Num = _weight(30.0, "everything else")
    food_rise: Num = _rise(8.0, "food")
    housing_rise: Num = _rise(5.0, "housing")
    transport_rise: Num = _rise(-2.0, "transport")
    other_rise: Num = _rise(3.0, "everything else")

    @property
    def weights(self) -> list[float]:
        return [self.food_weight, self.housing_weight, self.transport_weight, self.other_weight]

    @property
    def rises(self) -> list[float]:
        return [self.food_rise, self.housing_rise, self.transport_rise, self.other_rise]

    @model_validator(mode="after")
    def _there_is_something_to_measure(self) -> Self:
        if not sum(self.weights) >= 1e-3:
            raise ValueError("at least one spending share must be above 0")
        for year, gdp, abroad in (
            (1, self.nominal_gdp_1, self.income_abroad_1),
            (2, self.nominal_gdp_2, self.income_abroad_2),
        ):
            if not gdp + abroad > 1e-9 * gdp:
                raise ValueError(
                    f"year {year}: net income from abroad of {abroad:.6g} leaves no national "
                    f"income; use more than {-gdp:.6g}"
                )
        return self


class GdpRequest(GdpInputs):
    save_experiment: bool = True


class Year(StrictModel):
    nominal_gdp: float
    real_gdp: float = Field(description="Nominal GDP ÷ deflator × 100, in base-year prices.")
    real_gdp_per_person: float = Field(description="In $ per person.")
    nominal_gni: float = Field(description="GDP + net income from abroad.")
    real_gni: float
    real_gni_per_person: float = Field(description="In $ per person.")


class Growth(StrictModel):
    """Changes from year 1 to year 2, as fractions."""

    nominal_gdp: float
    deflator: float
    real_gdp: float
    population: float
    real_gdp_per_person: float
    real_gni_per_person: float


class Category(StrictModel):
    name: str
    weight: float = Field(description="Share of spending, as a fraction of the total.")
    price_index: float = Field(description="Its price in year 2, with year 1 = 100.")
    contribution: float = Field(description="Points it adds to the inflation rate, a fraction.")


class GdpResult(StrictModel):
    year_1: Year
    year_2: Year
    growth: Growth
    categories: list[Category]
    price_index: float = Field(description="Weighted price index in year 2, year 1 = 100 (HL).")
    inflation: float = Field(description="(index − 100)/100: the inflation rate.")


class GdpSummary(StrictModel):
    nominal_growth: float
    real_growth: float
    real_growth_per_person: float
    real_gdp_per_person_1: float
    real_gdp_per_person_2: float
    real_gni_per_person_2: float
    inflation: float


class GdpResponse(KitResponse):
    parameters: GdpInputs
    result: GdpResult
    summary: GdpSummary
