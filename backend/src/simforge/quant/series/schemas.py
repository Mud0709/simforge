"""API contract for time-series analysis (roadmap 5.5).

Identity as 5.4: the file's SHA-256 and size, the options, the recipe's SHA-256 and length, the
value and date columns as positions in the cleaned table (never names), and the other settings
as sent."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import Recipe
from simforge.quant.data.schemas import ColumnName
from simforge.quant.profiling.schemas import (
    DatasetIdentity,
    ParseOptions,
    SampleSource,
    UploadSource,
)
from simforge.quant.stats.schemas import IntervalTrack

TransformKind = Literal["none", "log", "difference", "simple_return", "log_return"]
DeterministicKind = Literal["c", "ct"]
Annualise = Literal[4, 12, 52, 252]
ReadingKind = Literal["stationary", "unit_root", "conflicting", "inconclusive"]


class SeriesRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    column: ColumnName = Field(description="The numeric column read as a series.")
    time_column: ColumnName | None = Field(
        default=None,
        description="A date column giving the time order; without it the file's order is used.",
    )
    transform: TransformKind = Field(
        default="none",
        description="none, log, difference, simple_return ((x_t - x_{t-1})/x_{t-1}) or "
        "log_return (ln(x_t/x_{t-1})); log and returns need every value > 0.",
    )
    window: int | None = Field(
        default=None,
        ge=2,
        le=1000,
        strict=True,
        description="Rolling-SD window (trailing); null = min(20, n).",
    )
    annualise: Annualise | None = Field(
        default=None,
        description="Periods per year for annualising the rolling SD of returns (multiplied "
        "by √a); only with a return transform.",
    )
    lags: int | None = Field(
        default=None,
        ge=1,
        le=200,
        strict=True,
        description="ACF and PACF lags; null = min(floor(10 log10 n), floor(n/2) - 1).",
    )
    period: int | None = Field(
        default=None,
        ge=2,
        le=1000,
        strict=True,
        description="Seasonal period for STL (e.g. 12 for monthly data with a yearly cycle); "
        "null = no decomposition.",
    )
    stl_robust: bool = Field(default=False, description="STL with robust (outlier) weights.")
    deterministic: DeterministicKind = Field(
        default="c",
        description="ADF and KPSS both with a constant (c) or a constant and a trend (ct).",
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: hashes, options, column positions and "
        "the settings; never names or values.",
    )


class SeriesSettings(StrictModel):
    """The settings as sent (nulls stay null): what a saved run stores beside the columns."""

    window: int | None
    annualise: Annualise | None
    lags: int | None
    period: int | None
    stl_robust: bool
    deterministic: DeterministicKind


class SeriesColumn(StrictModel):
    index: int = Field(description="Position in the cleaned table.")
    name: str


class SeriesPlot(StrictModel):
    """Every k-th point of the analysed series (5.2's rule, at most ``cap``), shared by all
    plotted lines; ``positions`` index the analysed series (after the transform), ``source_rows``
    are the file's data rows of the same time points. A difference or return starts at the
    second time point, so the first level is not plotted."""

    k: int
    cap: int
    positions: list[int]
    source_rows: list[int]
    dates: list[str] | None
    values: list[float] = Field(description="The column's value at each plotted time point.")
    transformed: list[float] | None = Field(description="None when the transform is none.")
    rolling_sd: list[float | None] = Field(description="None for the first w - 1 positions.")
    trend: list[float] | None
    seasonal: list[float] | None
    remainder: list[float] | None


class SeriesSummary(StrictModel):
    n_levels: int = Field(description="Values of the column in the series.")
    n: int = Field(description="Values analysed (after the transform).")
    mean: float
    sd: float
    window: int
    annualise: int | None
    lags: int
    period: int | None
    stl_robust: bool
    trend_window: int | None
    low_pass_window: int | None


class Autocorrelation(StrictModel):
    acf: list[float] = Field(description="r_1..r_K.")
    pacf: list[float | None] = Field(description="phi_11..phi_KK (None if undefined).")
    white_noise_band: float
    bartlett_band: list[float]
    bands_label: Literal["approximate"] = Field(
        default="approximate",
        description="The bands are approximate; the ACF and PACF themselves are computed to "
        "rounding.",
    )


class LjungBox(StrictModel):
    h: int
    statistic: float
    df: int
    p_value: float | None
    p_below: float | None = None
    label: Literal["asymptotic"] = "asymptotic"


class AdfOut(StrictModel):
    statistic: float | None
    p_value: float | None
    p_below: float | None = Field(
        default=None,
        description="Set (0.001) when the statistic is beyond MacKinnon's table and its "
        "approximation gives exactly 0; p_value is then null.",
    )
    p_above: float | None = Field(
        default=None,
        description="Set (0.99) when the approximation gives exactly 1 (a statistic above its "
        "table); p_value is then null.",
    )
    lags: int | None
    maxlag: int
    critical: dict[str, float]
    note: str | None
    label: Literal["asymptotic"] = "asymptotic"


class KpssOut(StrictModel):
    """p is interpolated in KPSS's table of asymptotic critical values (0.01 to 0.10)."""

    statistic: float | None
    p_value: float | None
    p_bound: Literal["below", "above"] | None = Field(
        description="below: p < 0.01; above: p > 0.10 (outside KPSS's table)."
    )
    bandwidth: int | None
    critical: dict[str, float]
    note: str | None
    label: Literal["asymptotic"] = "asymptotic"


class Stationarity(StrictModel):
    deterministic: DeterministicKind
    run: bool = Field(description="False below 50 values (the tests are badly sized there).")
    adf: AdfOut | None
    kpss: KpssOut | None
    reading: ReadingKind | None
    note: str | None


class SeriesResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    transform: TransformKind
    settings: SeriesSettings
    summary: SeriesSummary
    plot: SeriesPlot
    autocorrelation: Autocorrelation
    ljung_box: LjungBox
    stationarity: Stationarity
    decomposed: bool
    statsmodels_version: str
    pandas_version: str
    notes: list[str]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


# --- Forecasting (roadmap 5.6) -------------------------------------------------------------------

ForecastMethod = Literal["mean", "naive", "seasonal_naive", "drift", "ar"]
CoverageScenario = Literal["random_walk", "ar1"]
MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer (as 5.3's coverage)


class ForecastRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    column: ColumnName = Field(description="The numeric column forecast.")
    time_column: ColumnName | None = Field(
        default=None,
        description="A date column giving the time order; without it the file's order is used.",
    )
    log: bool = Field(
        default=False,
        strict=True,
        description="Forecast ln y and map back with exp (every value must be > 0); the point "
        "forecast is then the median.",
    )
    horizon: int | None = Field(
        default=None,
        ge=1,
        le=100,
        strict=True,
        description="Steps ahead; null = min(10, ceil(T/2) - 1). Must be below T/2.",
    )
    period: int | None = Field(
        default=None,
        ge=2,
        le=1000,
        strict=True,
        description="Seasonal period (seasonal naive and the MASE scale); at most T/2.",
    )
    methods: list[ForecastMethod] | None = Field(
        default=None,
        min_length=1,
        max_length=5,
        description="Any of mean, naive, seasonal_naive (needs a period), drift, ar; no repeats. "
        "null = every method that applies.",
    )
    ar_order: int | None = Field(
        default=None,
        ge=1,
        le=24,
        strict=True,
        description="AR order p; null = chosen by AIC from 1..min(12, floor(T/10)).",
    )
    origins: int = Field(
        default=20,
        ge=0,
        le=200,
        strict=True,
        description="Rolling-origin evaluation: the number of forecast origins (0 = none).",
    )
    initial: int | None = Field(
        default=None,
        ge=10,
        le=50000,
        strict=True,
        description="Values in the first training window; null = max(ceil(T/2), m + 1, 3P + 3).",
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: hashes, options, column positions and "
        "the settings; never names or values.",
    )

    @field_validator("methods")
    @classmethod
    def _no_repeats(cls, value: list[ForecastMethod] | None) -> list[ForecastMethod] | None:
        if value is not None and len(set(value)) != len(value):
            raise ValueError("each method may be listed once")
        return value


class ForecastSettings(StrictModel):
    """The settings as sent (nulls stay null)."""

    log: bool
    horizon: int | None
    period: int | None
    methods: list[ForecastMethod] | None
    ar_order: int | None
    origins: int
    initial: int | None


class ForecastResolved(StrictModel):
    """The settings as used."""

    t: int = Field(description="Values in the series (T).")
    horizon: int
    methods: list[ForecastMethod]
    initial: int | None = Field(description="None without an evaluation.")
    origins_used: int = Field(description="Distinct origins (repeats removed); 0 = none.")
    benchmark: Literal["naive", "seasonal_naive"]


class Interval(StrictModel):
    level: float
    lower: list[float | None] = Field(description="None where exp or a sum overflowed.")
    upper: list[float | None]


class MethodForecast(StrictModel):
    method: ForecastMethod
    point: list[float | None] = Field(
        description="Steps 1..h; the median on the original scale with log."
    )
    point_label: Literal["mean", "median"]
    intervals: list[Interval] = Field(description="80 % and 95 %.")
    sigma: float | None = Field(
        description="One-step sigma_hat, on the log scale with log; None if it overflowed."
    )
    label: Literal["approximate"] = "approximate"


class ArCoefficient(StrictModel):
    name: str = Field(description="intercept, or lag k.")
    estimate: float | None
    se: float | None = Field(description="Classical SE: conditional, asymptotic.")


class ArDetails(StrictModel):
    order: int
    chosen_by: Literal["aic", "given"]
    aics: list[float | None] | None = Field(
        description="AIC for orders 1..P on a common sample (None: not scored); None if given. "
        "Computed on the series divided by a power of two, so only the differences between "
        "orders mean anything, not the level."
    )
    n_eff: int
    coefficients: list[ArCoefficient]
    sigma: float | None
    largest_root: float | None
    stationary: bool
    ljung_box_h: int
    ljung_box_df: int | None
    ljung_box_statistic: float | None
    ljung_box_p: float | None


class MethodScore(StrictModel):
    method: ForecastMethod
    mae: float | None
    rmse: float | None
    mase: float | None
    step_mae: list[float | None]
    forecasts: int
    failed: int
    mase_dropped: int
    worse_than_benchmark: bool | None = Field(
        description="MASE above the benchmark's on the same origins; None if either MASE is "
        "missing or either method failed at any origin."
    )


class ForecastEvaluation(StrictModel):
    origins: list[int] = Field(description="Training lengths t at each origin.")
    initial: int
    scores: list[MethodScore]
    benchmark: Literal["naive", "seasonal_naive"]


class ForecastPlot(StrictModel):
    """Every k-th value of the series (5.2's rule, at most ``cap``) plus the last 2h always."""

    k: int
    cap: int
    positions: list[int]
    source_rows: list[int]
    dates: list[str] | None
    values: list[float]


class ForecastResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: ForecastSettings
    resolved: ForecastResolved
    plot: ForecastPlot
    forecasts: list[MethodForecast]
    ar: ArDetails | None
    evaluation: ForecastEvaluation | None
    notes: list[str]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


class ForecastCoverageRequest(StrictModel):
    scenario: CoverageScenario = Field(
        default="random_walk",
        description="random_walk (y_t = y_{t-1} + e_t) or ar1 (phi 0.7, 100 burn-in values); "
        "e ~ N(0, 1).",
    )
    n: int = Field(default=30, ge=20, le=1000, strict=True, description="History length.")
    horizon: int = Field(default=1, ge=1, le=20, strict=True, description="Steps ahead.")
    replications: int = Field(
        default=5000, ge=100, le=20000, strict=True, description="Simulated series."
    )
    level: float = Field(
        default=0.95,
        description="Interval level: 0.8 or 0.95.",
        json_schema_extra={"enum": [0.8, 0.95]},
    )
    seed: int = Field(
        default=12345, ge=0, le=MAX_SEED, strict=True, description="Seed of PCG64(seed)."
    )
    save_experiment: bool = False

    @field_validator("level")
    @classmethod
    def _level(cls, value: float) -> float:
        if value not in (0.8, 0.95):
            raise ValueError("the level must be 0.8 or 0.95")
        return value


class ForecastCoverageRow(StrictModel):
    row: Literal["naive_known_sigma", "naive", "drift", "ar1_known_parameters", "ar1_fitted"]
    hits: int
    coverage: float
    exact: float | None = Field(description="The exact coverage, or None where only observed.")
    band_low: float | None = Field(description="99.9 % binomial range around ``exact``.")
    band_high: float | None
    label: Literal["exact", "observed"]


class ForecastCoverageResponse(StrictModel):
    model: ModelInfo
    scenario: CoverageScenario
    n: int
    horizon: int
    replications: int
    level: float
    seed: int
    rows: list[ForecastCoverageRow]
    first_intervals: list[IntervalTrack] = Field(
        description="The first 100 intervals of each row, measured from the value that came "
        "(interval end minus actual), so the truth is 0."
    )
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
