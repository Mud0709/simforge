"""API contract for correlation (roadmap 5.3).

Identity as 5.2: the file's SHA-256 and size, the options, the recipe's SHA-256 and length, the
chosen columns as positions in the cleaned table (never names) and the confidence level.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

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


class IntervalTrack(StrictModel):
    """The first 100 intervals one method gave, each with the yes or no that was counted."""

    method: str
    truth: float = Field(description="The value each interval should contain.")
    low: list[float]
    high: list[float]
    contains: list[bool] = Field(description="Whether each interval contains the truth.")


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
    first_intervals: list[IntervalTrack] = Field(
        description="The first 100 intervals of each method, in the order they were drawn."
    )
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


# --- OLS (roadmap 5.4) ---------------------------------------------------------------------------

MAX_PREDICTORS = 10
HcType = Literal["HC0", "HC1", "HC2", "HC3"]
HC_ORDER: tuple[HcType, ...] = ("HC0", "HC1", "HC2", "HC3")


def _default_robust() -> list[HcType]:
    return ["HC3"]


class OlsRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    response: ColumnName = Field(description="The numeric column to explain (y).")
    predictors: list[ColumnName] = Field(
        min_length=1,
        max_length=MAX_PREDICTORS,
        description="1-10 distinct numeric columns (the x's), not the response.",
    )
    intercept: bool = Field(default=True, description="Fit a constant term.")
    confidence: float = Field(
        default=0.95,
        description="Confidence level of the intervals: 0.9, 0.95 or 0.99.",
        json_schema_extra={"enum": list(CONFIDENCE_LEVELS)},
    )
    robust: list[HcType] = Field(
        default_factory=_default_robust,
        max_length=4,
        description="Heteroscedasticity-consistent standard errors to show beside the classical "
        "ones (distinct; stored in HC0-HC3 order; empty = classical only).",
    )
    time_column: ColumnName | None = Field(
        default=None,
        description="A date column putting the rows in time order, for Durbin-Watson only.",
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: hashes, options, column positions, the "
        "intercept, level and HC choice; never names or rows.",
    )

    @field_validator("confidence")
    @classmethod
    def _level(cls, value: float) -> float:
        if value not in CONFIDENCE_LEVELS:
            raise ValueError("the confidence level must be 0.9, 0.95 or 0.99")
        return value

    @field_validator("predictors")
    @classmethod
    def _distinct(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("each predictor may be chosen only once")
        return value

    @field_validator("robust")
    @classmethod
    def _robust(cls, value: list[HcType]) -> list[HcType]:
        if len(set(value)) != len(value):
            raise ValueError("each standard-error type may be chosen only once")
        return sorted(value, key=HC_ORDER.index)

    @model_validator(mode="after")
    def _response_apart(self) -> OlsRequest:
        if self.response in self.predictors:
            raise ValueError("the response cannot also be a predictor")
        return self


class OlsColumn(StrictModel):
    index: int = Field(description="Position in the cleaned table (0-based).")
    name: str


class RobustEstimate(StrictModel):
    type: HcType
    se: float | None = Field(
        description="None for HC2 and HC3 when a row has leverage 1, and for a coefficient whose "
        "robust variance is 0 to rounding (every row that decides it is fitted exactly)."
    )
    t: float | None
    p_value: float | None
    p_below: float | None = None
    interval_low: float | None
    interval_high: float | None
    label: Literal["asymptotic"] = "asymptotic"


class OlsCoefficient(StrictModel):
    name: str = Field(description="The predictor's name, or '(intercept)'.")
    estimate: float | None = Field(description="None only if unscaling overflowed.")
    se: float | None
    t: float | None = Field(description="None at a perfect fit.")
    p_value: float | None = Field(description="Two-sided, for 'coefficient = 0'.")
    p_below: float | None = None
    interval_low: float | None
    interval_high: float | None
    label: Literal["exact_if_classical_assumptions"] = "exact_if_classical_assumptions"
    robust: list[RobustEstimate]


class OlsFitSummary(StrictModel):
    n_used: int = Field(description="Complete rows (response and every predictor valid).")
    n_dropped: int
    p: int = Field(description="Coefficients, the intercept included.")
    df: int
    r2: float | None
    r2_kind: Literal["centred", "uncentred"]
    adj_r2: float | None
    f: float | None = Field(description="Only with an intercept and at least one predictor.")
    f_df1: int | None
    f_df2: int | None
    f_p: float | None
    f_p_below: float | None = None
    s: float | None = Field(description="Residual standard deviation, √(RSS/(n - p)).")
    kappa: float = Field(description="Condition number of the column-scaled design.")
    perfect: bool
    leverage_ones: int
    constant_predictor: bool


class DiagnosticTest(StrictModel):
    id: Literal["breusch_pagan", "jarque_bera"]
    name: str
    statistic: float | None
    df: int
    p_value: float | None
    p_below: float | None = None
    label: Literal["asymptotic"] = "asymptotic"
    note: str | None


class CookRow(StrictModel):
    row: int = Field(description="Row number in the source file.")
    distance: float
    leverage: float


class ResidualPlot(StrictModel):
    k: int
    cap: int
    source_rows: list[int]
    fitted: list[float]
    residuals: list[float]
    x: list[float] | None = Field(description="The single predictor's values, else None.")
    y: list[float]


class QQPlot(StrictModel):
    theoretical: list[float]
    standardised: list[float]
    left_out: int = Field(description="Rows with leverage 1 (no standardised residual).")


class DurbinWatson(StrictModel):
    statistic: float | None
    time_column: OlsColumn
    rows_left_out: int = Field(description="Complete rows without a valid date.")


class OlsResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    response: OlsColumn
    predictors: list[OlsColumn]
    intercept: bool
    confidence: float
    robust: list[HcType]
    coefficients: list[OlsCoefficient]
    fit: OlsFitSummary
    residual_plot: ResidualPlot | None = Field(description="None at a perfect fit.")
    qq: QQPlot | None
    cooks: list[CookRow]
    high_leverage: int = Field(description="Rows with leverage above 2p/n (a rule of thumb).")
    tests: list[DiagnosticTest]
    durbin_watson: DurbinWatson | None
    notes: list[str]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


class OlsCoverageRequest(StrictModel):
    n: int = Field(default=30, ge=6, le=1000, strict=True, description="Rows per sample.")
    replications: int = Field(
        default=5000, ge=100, le=20000, strict=True, description="Simulated samples."
    )
    confidence: float = Field(
        default=0.95,
        description="Confidence level of the intervals: 0.9, 0.95 or 0.99.",
        json_schema_extra={"enum": list(CONFIDENCE_LEVELS)},
    )
    scenario: Literal["equal", "unequal"] = Field(
        default="unequal",
        description="equal: errors N(0, 1), the classical interval is exact; unequal: errors "
        "N(0, x²), the spread grows with x (the equal-variance assumption broken on purpose).",
    )
    seed: int = Field(
        default=12345,
        ge=0,
        le=MAX_SEED,
        strict=True,
        description="Seed of PCG64(SeedSequence(seed)); it also draws the design.",
    )
    save_experiment: bool = False

    @field_validator("confidence")
    @classmethod
    def _level(cls, value: float) -> float:
        if value not in CONFIDENCE_LEVELS:
            raise ValueError("the confidence level must be 0.9, 0.95 or 0.99")
        return value


class OlsCoverageCount(StrictModel):
    method: Literal["classical", "HC0", "HC1", "HC2", "HC3"]
    hits: int
    coverage: float


class OlsCoverageResponse(StrictModel):
    model: ModelInfo
    n: int
    replications: int
    confidence: float
    scenario: Literal["equal", "unequal"]
    seed: int
    true_slope: float
    counts: list[OlsCoverageCount]
    first_intervals: list[IntervalTrack] = Field(
        description="The first 100 intervals of the classical and HC3 methods, in the "
        "order they were drawn."
    )
    nominal_band_low: float = Field(description="99.9 % binomial range of a perfect method.")
    nominal_band_high: float
    max_leverage: float = Field(description="The drawn design's largest leverage.")
    x_min: float
    x_max: float
    slope_mean: float
    slope_sd: float
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
