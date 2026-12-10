"""API contract for time-series analysis (roadmap 5.5).

Identity as 5.4: the file's SHA-256 and size, the options, the recipe's SHA-256 and length, the
value and date columns as positions in the cleaned table (never names), and the other settings
as sent."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import Recipe
from simforge.quant.data.schemas import ColumnName
from simforge.quant.profiling.schemas import (
    DatasetIdentity,
    ParseOptions,
    SampleSource,
    UploadSource,
)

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
