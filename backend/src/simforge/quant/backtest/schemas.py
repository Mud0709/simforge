"""Request and response schemas of the backtest models (roadmap Phase 6)."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, model_validator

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
