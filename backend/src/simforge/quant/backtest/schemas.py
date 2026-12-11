"""Request and response schemas of the backtest models (roadmap Phase 6)."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import Recipe
from simforge.quant.data.schemas import ColumnName
from simforge.quant.profiling.schemas import (
    DatasetIdentity,
    ParseOptions,
    SampleSource,
    UploadSource,
)
from simforge.quant.series.schemas import SeriesColumn

MAX_WINDOW = 1000


class BuyAndHoldSpec(StrictModel):
    kind: Literal["buy_and_hold"]


class MaCrossoverSpec(StrictModel):
    kind: Literal["ma_crossover"]
    fast: int = Field(ge=2, le=MAX_WINDOW - 1, strict=True, description="Fast window (values).")
    slow: int = Field(ge=3, le=MAX_WINDOW, strict=True, description="Slow window, above fast.")

    @model_validator(mode="after")
    def _fast_below_slow(self) -> MaCrossoverSpec:
        if self.fast >= self.slow:
            raise ValueError("the fast window must be shorter than the slow window")
        return self


class MomentumSpec(StrictModel):
    kind: Literal["momentum"]
    lookback: int = Field(
        ge=1, le=MAX_WINDOW, strict=True, description="Compare today's price with L periods ago."
    )


class MeanReversionSpec(StrictModel):
    kind: Literal["mean_reversion"]
    window: int = Field(ge=5, le=MAX_WINDOW, strict=True, description="z-score window (values).")
    entry: float = Field(
        ge=0.25,
        le=5.0,
        strict=True,
        allow_inf_nan=False,
        description="Enter when |z| reaches this.",
    )


StrategySpec = Annotated[
    BuyAndHoldSpec | MaCrossoverSpec | MomentumSpec | MeanReversionSpec,
    Field(discriminator="kind"),
]
Direction = Literal["long_only", "long_short"]
BreakEvenStatus = Literal["value", "no_trades", "loses_before_costs", "above_range", "ruined"]


class BacktestRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    column: ColumnName = Field(description="The price column (every value must be above 0).")
    time_column: ColumnName | None = Field(
        default=None,
        description="A date column giving the time order; without it the file's order is used "
        "and periods_per_year must be given.",
    )
    strategy: StrategySpec
    direction: Direction = Field(
        default="long_only",
        description="long_only turns a short signal into no position; buy-and-hold ignores it.",
    )
    cost_bps: float = Field(
        default=10.0,
        ge=0.0,
        le=500.0,
        strict=True,
        allow_inf_nan=False,
        description="Cost per unit traded, in basis points of equity (commission plus half the "
        "bid-ask spread). A switch from long to short trades 2 units.",
    )
    periods_per_year: int | None = Field(
        default=None,
        ge=1,
        le=100_000,
        strict=True,
        description="For annualising; null = suggested from the median date spacing.",
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: hashes, options, column positions and "
        "the settings; never names or values.",
    )


class BacktestSettings(StrictModel):
    """The settings as sent (nulls stay null)."""

    strategy: StrategySpec
    direction: Direction
    cost_bps: float
    periods_per_year: int | None


class SpanEnd(StrictModel):
    period: int = Field(description="Position in the series (0 = the first price).")
    source_row: int
    date: str | None


class BacktestResolved(StrictModel):
    n: int = Field(description="Prices in the series.")
    first_signal: int = Field(description="f: the first position where the signal is defined.")
    periods: int = Field(description="m = n - f - 2: periods evaluated.")
    periods_per_year: int
    periods_per_year_source: Literal["given", "dates"]
    start: SpanEnd = Field(description="The close where equity is 1 (period f + 1).")
    end: SpanEnd = Field(description="The last close evaluated.")


class BacktestMetrics(StrictModel):
    periods: int
    total_return: float
    annual_return: float | None = Field(description="Geometric; None if it overflows.")
    volatility: float = Field(description="SD of period returns (n - 1) times sqrt(q).")
    sharpe: float | None = Field(
        description="mean / SD times sqrt(q), risk-free rate 0; None when every return is equal."
    )
    max_drawdown: float = Field(description="Largest fall from a running peak, as a fraction.")
    turnover: float = Field(description="Units traded per year.")
    exposure: float = Field(description="Share of periods with a position.")
    hit_rate: float | None = Field(description="Share of held periods with a positive return.")
    trades: int = Field(description="Closes where the position changed.")
    break_even_bps: float | None = Field(
        description="The cost at which the mean net return is exactly 0 (and so the Sharpe)."
    )
    break_even_status: BreakEvenStatus
    label: Literal["point_estimate"] = Field(
        default="point_estimate",
        description="One path, no interval: uncertainty comes in roadmap 6.2.",
    )


class BacktestPlot(StrictModel):
    """Every k-th close of the evaluated span (5.2's rule, at most ``cap``), plus every close
    where the position changes while the total stays within the cap."""

    k: int
    cap: int
    thinned: bool = Field(
        description="True when the position changes were too many to add within the cap."
    )
    positions: list[int] = Field(description="Series positions (period f + 1 is the start).")
    source_rows: list[int]
    dates: list[str] | None
    price: list[float]
    equity: list[float] = Field(description="Strategy equity (1 at the start; 0 after ruin).")
    benchmark: list[float] = Field(description="Buy-and-hold equity over the same span.")
    drawdown: list[float] = Field(description="Strategy drawdown at each shown close.")
    position: list[int] = Field(description="Position held after the trade at that close.")


class Ruin(StrictModel):
    period: int
    source_row: int
    date: str | None


class BacktestResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: BacktestSettings
    resolved: BacktestResolved
    strategy: BacktestMetrics
    benchmark: BacktestMetrics
    ruined: Ruin | None
    plot: BacktestPlot
    notes: list[str]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


# ---------------------------------------------------------------- 6.2: out-of-sample validation
MAX_GRID_VALUES = 20
MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer (as 5.3's coverage)

WindowList = Annotated[
    list[Annotated[int, Field(strict=True)]],
    Field(min_length=1, max_length=MAX_GRID_VALUES),
]


def _within(values: list[int], lo: int, hi: int, name: str) -> list[int]:
    if any(not lo <= v <= hi for v in values):
        raise ValueError(f"every {name} must be {lo} to {hi}")
    return sorted(set(values))


class MaCrossoverGrid(StrictModel):
    kind: Literal["ma_crossover"]
    fast: WindowList = Field(description="Fast windows to try (2-999).")
    slow: WindowList = Field(description="Slow windows to try (3-1000); only fast < slow pairs.")

    @field_validator("fast")
    @classmethod
    def _fast(cls, v: list[int]) -> list[int]:
        return _within(v, 2, MAX_WINDOW - 1, "fast window")

    @field_validator("slow")
    @classmethod
    def _slow(cls, v: list[int]) -> list[int]:
        return _within(v, 3, MAX_WINDOW, "slow window")

    @model_validator(mode="after")
    def _pairs(self) -> MaCrossoverGrid:
        if not any(f < s for f in self.fast for s in self.slow):
            raise ValueError("no pair has a fast window shorter than the slow window")
        return self


class MomentumGrid(StrictModel):
    kind: Literal["momentum"]
    lookback: WindowList = Field(description="Lookbacks to try (1-1000).")

    @field_validator("lookback")
    @classmethod
    def _values(cls, v: list[int]) -> list[int]:
        return _within(v, 1, MAX_WINDOW, "lookback")


class MeanReversionGrid(StrictModel):
    kind: Literal["mean_reversion"]
    window: WindowList = Field(description="z-score windows to try (5-1000).")
    entry: list[Annotated[float, Field(strict=True, allow_inf_nan=False)]] = Field(
        min_length=1, max_length=MAX_GRID_VALUES, description="Entry levels to try (0.25-5)."
    )

    @field_validator("window")
    @classmethod
    def _window(cls, v: list[int]) -> list[int]:
        return _within(v, 5, MAX_WINDOW, "window")

    @field_validator("entry")
    @classmethod
    def _entry(cls, v: list[float]) -> list[float]:
        if any(not 0.25 <= e <= 5.0 for e in v):
            raise ValueError("every entry level must be 0.25 to 5")
        return sorted(set(v))


GridSpec = Annotated[
    MaCrossoverGrid | MomentumGrid | MeanReversionGrid, Field(discriminator="kind")
]


class HoldoutSplit(StrictModel):
    kind: Literal["holdout"]
    train_share: float = Field(
        default=0.7,
        ge=0.5,
        le=0.9,
        strict=True,
        allow_inf_nan=False,
        description="Share of the periods used to choose the settings; the rest tests them.",
    )


class WalkForwardSplit(StrictModel):
    kind: Literal["walk_forward"]
    train: int = Field(ge=20, le=50_000, strict=True, description="Train window (periods).")
    test: int = Field(ge=20, le=50_000, strict=True, description="Test window (periods).")
    anchored: bool = Field(
        default=False,
        strict=True,
        description="False: train on the last `train` periods (rolling). True: on everything "
        "since the start (the first window has `train` periods).",
    )


SplitSpec = Annotated[HoldoutSplit | WalkForwardSplit, Field(discriminator="kind")]


class WalkForwardRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    column: ColumnName = Field(description="The price column (every value must be above 0).")
    time_column: ColumnName | None = Field(
        default=None,
        description="A date column giving the time order; without it the file's order is used "
        "and periods_per_year must be given.",
    )
    grid: GridSpec
    split: SplitSpec = Field(default_factory=lambda: HoldoutSplit(kind="holdout"))
    direction: Direction = Field(default="long_only")
    cost_bps: float = Field(default=10.0, ge=0.0, le=500.0, strict=True, allow_inf_nan=False)
    periods_per_year: int | None = Field(default=None, ge=1, le=100_000, strict=True)
    bootstrap_reps: int = Field(
        default=1000, ge=200, le=5000, strict=True, description="Bootstrap replications B."
    )
    block: int | None = Field(
        default=None,
        ge=1,
        le=12_500,
        strict=True,
        description="Mean block length b (at most a quarter of the out-of-sample periods); "
        "null = the smallest b with b³ at least the periods (a rule of thumb).",
    )
    seed: int = Field(default=12345, ge=0, le=MAX_SEED, strict=True, description="Bootstrap seed.")
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: hashes, options, column positions and "
        "the settings; never names or values.",
    )


class WalkForwardSettings(StrictModel):
    """The settings as sent (nulls stay null)."""

    grid: GridSpec
    split: SplitSpec
    direction: Direction
    cost_bps: float
    periods_per_year: int | None
    bootstrap_reps: int
    block: int | None
    seed: int


class WalkForwardResolved(StrictModel):
    n: int = Field(description="Prices in the series.")
    configurations: int
    span_start: int = Field(description="S: the first period every configuration can trade.")
    folds: int
    periods: int = Field(description="Out-of-sample periods evaluated.")
    periods_per_year: int
    periods_per_year_source: Literal["given", "dates"]
    block: int
    block_source: Literal["given", "rule"]
    start: SpanEnd = Field(description="The close where out-of-sample equity is 1.")
    end: SpanEnd = Field(description="The last close evaluated.")


class FoldRow(StrictModel):
    index: int
    train_start: int = Field(description="First train period (series position).")
    train_end: int = Field(description="One past the last train period.")
    test_start: int
    test_end: int
    chosen: int = Field(description="Index into `configurations`.")
    train_sharpe: float | None = Field(
        description="Chosen configuration, train periods, annualised (in-sample)."
    )
    test_sharpe: float | None = Field(
        description="The joined path over this test window, annualised (out-of-sample)."
    )


class BootstrapIntervals(StrictModel):
    reps: int
    block: int
    constant: int = Field(description="Resamples left out: returns constant to rounding.")
    sharpe: tuple[float, float] | None = Field(description="Annualised; approximate.")
    mean_return: tuple[float, float] | None = Field(
        description="Mean period return times periods per year (simple, not compounded); "
        "approximate."
    )
    max_drawdown: tuple[float, float] | None = Field(
        description="Illustrative only: no coverage evidence."
    )


class SharpeUncertainty(StrictModel):
    sharpe: float | None = Field(description="Out-of-sample Sharpe ratio, annualised.")
    mean_return: float | None = Field(
        description="Mean period return times periods per year (simple, not compounded)."
    )
    skew: float | None
    kurtosis: float | None = Field(description="Raw (3 for a normal distribution).")
    lo_se: float | None = Field(description="Lo (2002), annualised; asymptotic, i.i.d.")
    lo_interval: tuple[float, float] | None
    mertens_se: float | None = Field(description="Mertens (2002), annualised; asymptotic, i.i.d.")
    mertens_interval: tuple[float, float] | None
    bootstrap: BootstrapIntervals


class WalkForwardResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    column: SeriesColumn
    time_column: SeriesColumn | None
    settings: WalkForwardSettings
    resolved: WalkForwardResolved
    configurations: list[StrategySpec]
    folds: list[FoldRow]
    out_of_sample: BacktestMetrics
    benchmark: BacktestMetrics
    uncertainty: SharpeUncertainty
    ruined: Ruin | None
    plot: BacktestPlot
    notes: list[str]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


# ---------------------------------------------------------- 6.2: coverage of Sharpe intervals
SharpeScenario = Literal["iid_normal", "iid_t5", "ar1"]


class SharpeCoverageRequest(StrictModel):
    scenario: SharpeScenario = Field(
        default="iid_normal",
        description="iid_normal; iid_t5 (Student-t, 5 df, scaled to SD 1); ar1 (phi 0.3, "
        "stationary start, SD 1).",
    )
    sharpe: float = Field(
        default=0.1,
        ge=-0.2,
        le=0.5,
        strict=True,
        allow_inf_nan=False,
        description="The true per-period Sharpe ratio (mean / SD).",
    )
    n: int = Field(default=250, ge=50, le=2000, strict=True, description="Returns per series.")
    replications: int = Field(default=1000, ge=100, le=5000, strict=True)
    bootstrap: bool = Field(default=False, description="Also run the stationary bootstrap row.")
    bootstrap_reps: int = Field(default=200, ge=100, le=1000, strict=True)
    seed: int = Field(default=12345, ge=0, le=MAX_SEED, strict=True)
    save_experiment: bool = False


class SharpeCoverageRow(StrictModel):
    row: Literal["lo", "mertens", "bootstrap"]
    hits: int
    coverage: float = Field(description="Observed share of 95 % intervals containing the truth.")
    limit_is_nominal: bool = Field(
        description="Whether the large-n coverage limit is 95 % in this scenario."
    )
    limit: float | None = Field(
        description="The large-n coverage by the delta method, where derived (null: bootstrap)."
    )
    limit_note: str
    label: Literal["asymptotic", "approximate"]
    band_low: float | None = Field(
        description="99.9 % binomial range around 95 % (only where the limit is 95 %)."
    )
    band_high: float | None


class SharpeCoverageResponse(StrictModel):
    model: ModelInfo
    scenario: SharpeScenario
    sharpe: float
    n: int
    replications: int
    bootstrap: bool
    bootstrap_reps: int = Field(description="As sent (used only when bootstrap is true).")
    block: int | None
    seed: int
    rows: list[SharpeCoverageRow]
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
