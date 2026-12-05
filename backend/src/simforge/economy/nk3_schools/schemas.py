"""Request and response schemas of the schools-of-thought study (roadmap 3.5, plan D6)."""

# ruff: noqa: RUF001 (Greek letters are the model's notation)

from __future__ import annotations

from typing import Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3.schemas import Nk3Parameters, Nk3Shock
from simforge.economy.nk3_irf.schemas import ImpulseSummary, PresetId, check_persistence


class SchoolsRequest(StrictModel):
    """3.4's request without parameters: the three fixed sets supply them (plan D1, D2)."""

    preset: PresetId = Field(
        default="demand.one_off",
        description="A library preset '<kind>.<profile>' (11 ids; no permanent cost-push).",
    )
    persistence: float | None = Field(
        default=None,
        ge=0.0,
        allow_inf_nan=False,
        strict=True,
        description="ρ of a persistent preset (default 0.5; at most 0.9 for cost-push). Leave "
        "empty for one-off and permanent presets.",
    )
    horizon: int = Field(
        default=40, ge=2, le=400, strict=True, description="Periods H; lags 0..H-1."
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _persistence_fits_the_preset(self) -> Self:
        check_persistence(self.preset, self.persistence)
        return self


class SchoolResult(StrictModel):
    id: str
    name: str
    assumes: list[str]
    policy_views: str
    parameters: Nk3Parameters
    output_gap: list[float]
    inflation_gap: list[float]
    rate_gap: list[float]
    unemployment_gap: list[float]
    summary: ImpulseSummary
    sacrifice_ratio_note: str
    checks: list[ValidationCheck]


class SchoolsResponse(StrictModel):
    model: ModelInfo
    preset: PresetId
    persistence: float | None
    shock: Nk3Shock
    horizon: int
    lags: list[int]
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    schools: list[SchoolResult]
    framing_note: str
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
