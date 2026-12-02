"""Request and response schemas of the NK Monte Carlo (roadmap 3.6, plan D2, D3, D6-D8).

Units: sigma in units of the shock's kind per period (a log point for demand and fiscal, a
percentage point for monetary and cost-push); persistence dimensionless. Bounds are limits on
work and memory (plan D8), not claims about realistic values.
"""

# ruff: noqa: RUF001 (Greek letters are the model's notation)

from __future__ import annotations

from typing import Self

from pydantic import Field, field_validator, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3.schemas import MAX_COST_PUSH_PERSISTENCE, Nk3Parameters, ShockKind

MAX_PERSISTENCE = 0.95
MAX_SIGMA = 10.0
# Below about 1e-160 σ² underflows and the sds collapse to 0; 1e-6 keeps every variance far from
# underflow while staying far below any economically meaningful shock.
MIN_SIGMA = 1e-6
MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer
MAX_WORK = 10**6  # horizon x paths (plan D8)


class RandomShockSpec(StrictModel):
    kind: ShockKind
    persistence: float = Field(
        ge=0.0,
        le=MAX_PERSISTENCE,
        allow_inf_nan=False,
        description="ρ: e_t = ρ e_{t-1} + σ η_t (at most 0.95; 0.9 for cost-push).",
    )
    sigma: float = Field(
        ge=MIN_SIGMA,
        le=MAX_SIGMA,
        allow_inf_nan=False,
        description=(
            "σ: standard deviation of each period's new draw, in units of the kind (10⁻⁶ to 10)."
        ),
    )

    @model_validator(mode="after")
    def _cost_push_cap(self) -> Self:
        if self.kind == "cost_push" and self.persistence > MAX_COST_PUSH_PERSISTENCE:
            raise ValueError(
                f"cost-push persistence {self.persistence!r} is above the cap "
                f"{MAX_COST_PUSH_PERSISTENCE} (3.3's cap): use at most {MAX_COST_PUSH_PERSISTENCE}"
            )
        return self


def _default_shocks() -> list[RandomShockSpec]:
    return [RandomShockSpec(kind="demand", persistence=0.8, sigma=1.0)]


class MonteCarloRequest(StrictModel):
    parameters: Nk3Parameters = Field(default_factory=Nk3Parameters)
    shocks: list[RandomShockSpec] = Field(
        default_factory=_default_shocks,
        min_length=1,
        max_length=4,
        description="1-4 random AR(1) shocks, each kind at most once.",
    )
    horizon: int = Field(default=40, ge=2, le=200, strict=True, description="Periods H.")
    n_paths: int = Field(default=2000, ge=100, le=20000, strict=True, description="Paths N.")
    seed: int = Field(
        default=12345,
        ge=0,
        le=MAX_SEED,
        strict=True,
        description="Seed of PCG64(SeedSequence(seed)); the same seed gives the same paths.",
    )
    save_experiment: bool = True

    @field_validator("shocks")
    @classmethod
    def _distinct_kinds(cls, v: list[RandomShockSpec]) -> list[RandomShockSpec]:
        kinds = [s.kind for s in v]
        if len(set(kinds)) != len(kinds):
            raise ValueError("each shock kind may appear at most once; merge them into one shock")
        return v

    @model_validator(mode="after")
    def _work(self) -> Self:
        if self.horizon * self.n_paths > MAX_WORK:
            raise ValueError(
                f"horizon × paths = {self.horizon * self.n_paths} is above {MAX_WORK}: lower "
                "the horizon or the number of paths"
            )
        return self


class FinalStats(StrictModel):
    mc_mean: float = Field(description="Monte Carlo mean at period H (math.fsum).")
    mc_sd: float = Field(description="Monte Carlo standard deviation at period H (N - 1).")
    mc_q05: float
    mc_q50: float
    mc_q95: float
    exact_sd: float = Field(description="Exact sd at period H from Σ_t (float evaluation).")
    coverage_90_count: int = Field(description="Paths inside the exact 90 % band at period H.")


class MonteCarloSummary(StrictModel):
    output_gap: FinalStats
    inflation_gap: FinalStats
    rate_gap: FinalStats
    unemployment_gap: FinalStats
    n_paths: int


class SeriesBands(StrictModel):
    mean: list[float]
    sd: list[float]
    q05: list[float]
    q25: list[float]
    q50: list[float]
    q75: list[float]
    q95: list[float]
    exact_sd: list[float]
    exact_lower_90: list[float]
    exact_upper_90: list[float]
    coverage_90: list[float | None] = Field(
        description="Pointwise share of paths inside the exact 90 % band; null where the exact "
        "sd is 0."
    )


class MonteCarloResponse(StrictModel):
    model: ModelInfo
    parameters: Nk3Parameters
    shocks: list[RandomShockSpec]
    horizon: int
    n_paths: int
    seed: int
    generator: str
    draw_order: str
    numpy_version: str
    periods: list[int]
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    series: dict[str, SeriesBands]
    sample_paths: dict[str, list[list[float]]]
    summary: MonteCarloSummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
