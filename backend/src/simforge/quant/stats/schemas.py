"""API contract for correlation (roadmap 5.3).

Identity as 5.2: the file's SHA-256 and size, the options, the recipe's SHA-256 and length, the
chosen columns as positions in the cleaned table (never names) and the confidence level.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import Recipe
from simforge.quant.data.schemas import MAX_EXPLORE_COLUMNS, ColumnName
from simforge.quant.profiling.schemas import (
    DatasetIdentity,
    ParseOptions,
    SampleSource,
    UploadSource,
)

CONFIDENCE_LEVELS = (0.9, 0.95, 0.99)
PLabel = Literal["exact_if_bivariate_normal", "exact_permutation", "approximate"]


class CorrelationRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    columns: list[ColumnName] = Field(
        default_factory=list,
        max_length=MAX_EXPLORE_COLUMNS,
        description="2-8 numeric columns of the cleaned table; empty = the first 8 numeric.",
    )
    confidence: float = Field(
        default=0.95,
        description="Confidence level of the intervals: 0.9, 0.95 or 0.99.",
        json_schema_extra={"enum": list(CONFIDENCE_LEVELS)},
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored as for exploration: hashes, options, "
        "column positions and the confidence; never names or rows.",
    )

    @field_validator("confidence")
    @classmethod
    def _level(cls, value: float) -> float:
        if value not in CONFIDENCE_LEVELS:
            raise ValueError("the confidence level must be 0.9, 0.95 or 0.99")
        return value

    @field_validator("columns")
    @classmethod
    def _two_distinct(cls, value: list[str]) -> list[str]:
        if len(value) == 1:
            raise ValueError("choose at least two columns (or none for the first 8 numeric)")
        if len(set(value)) != len(value):
            raise ValueError("each column may be chosen only once")
        return value


class Estimate(StrictModel):
    value: float | None = Field(description="None with fewer than 3 rows or a constant column.")
    interval_low: float | None = Field(description="None with fewer than 4 rows.")
    interval_high: float | None
    interval_label: Literal["approximate"] = "approximate"
    p_value: float | None = Field(
        description="Two-sided, for 'no correlation'. None at |value| = 1 or when below 1e-300 "
        "(then `p_below` is 1e-300)."
    )
    p_below: float | None = None
    p_label: PLabel
    clipped: bool = Field(description="Rounding took |value| past 1 by at most 4ε; set to ±1.")
    notes: list[str]


class PairResult(StrictModel):
    a: int = Field(description="Position in `columns`.")
    b: int
    n: int = Field(description="Rows where both values are valid (pairwise complete).")
    pearson: Estimate
    spearman: Estimate


class CorrelationColumn(StrictModel):
    index: int = Field(description="Position in the cleaned table (0-based).")
    name: str
    valid_count: int


class CorrelationResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    confidence: float
    columns: list[CorrelationColumn]
    pairs: list[PairResult]
    many_tests_note: str
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer (as nk3's Monte Carlo)


class CoverageRequest(StrictModel):
    rho: float = Field(
        default=0.5,
        ge=-0.99,
        le=0.99,
        allow_inf_nan=False,
        description="True correlation rho of the simulated pairs, |rho| ≤ 0.99.",
    )
    n: int = Field(default=20, ge=4, le=1000, strict=True, description="Pairs per sample.")
    replications: int = Field(
        default=5000, ge=100, le=20000, strict=True, description="Simulated samples."
    )
    confidence: float = Field(
        default=0.95,
        description="Confidence level of the intervals: 0.9, 0.95 or 0.99.",
        json_schema_extra={"enum": list(CONFIDENCE_LEVELS)},
    )
    scenario: Literal["normal", "t3"] = Field(
        default="normal",
        description="normal: bivariate normal (the labels' assumption holds); t3: bivariate t "
        "with 3 degrees of freedom (heavy tails, the assumption broken on purpose).",
    )
    seed: int = Field(
        default=12345,
        ge=0,
        le=MAX_SEED,
        strict=True,
        description="Seed of PCG64(SeedSequence(seed)); the same seed gives the same samples.",
    )
    save_experiment: bool = False

    @field_validator("confidence")
    @classmethod
    def _level(cls, value: float) -> float:
        if value not in CONFIDENCE_LEVELS:
            raise ValueError("the confidence level must be 0.9, 0.95 or 0.99")
        return value


class CoverageCount(StrictModel):
    target: float = Field(description="The true value the interval should contain.")
    hits: int
    coverage: float = Field(description="hits / replications.")
    nominal_band_low: float = Field(
        description="Central 99.9 % range of hits / replications for a method whose coverage "
        "is exactly the nominal level."
    )
    nominal_band_high: float
    mean_estimate: float = Field(description="Mean of the simulated coefficients.")
    sd_estimate: float


class CoverageResponse(StrictModel):
    model: ModelInfo
    rho: float
    n: int
    replications: int
    confidence: float
    scenario: Literal["normal", "t3"]
    seed: int
    pearson: CoverageCount
    exact_pearson_coverage: float | None = Field(
        description="The Fisher interval's exact coverage under bivariate normality (numerical "
        "integration of Hotelling's density); None under t3."
    )
    spearman: CoverageCount | None = Field(description="None under t3 (no closed-form target).")
    perfect_spearman: int = Field(description="Samples with |r_s| = 1: their interval misses.")
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
