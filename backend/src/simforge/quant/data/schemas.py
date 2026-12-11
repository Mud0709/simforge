"""API contract for cleaning recipes (roadmap 5.1) and exploration (roadmap 5.2).

Identity: a cleaned table is fully determined by (model version, file bytes, parse options,
recipe). The input hash covers the file's SHA-256 and size, the options and the recipe's
SHA-256. The experiment log stores the recipe's hash and length only, never the recipe: it
names columns and holds values from the file (plan D6).
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import MAX_TEXT_CHARS, Recipe
from simforge.quant.profiling.schemas import (
    ColumnProfile,
    DatasetIdentity,
    DuplicateSummary,
    NumericSummary,
    ParseOptions,
    Preview,
    SampleSource,
    UploadSource,
)


class CleanRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored: the file's hash and size, the options, "
        "the recipe's SHA-256 and number of steps, and a few counts. Not stored: rows, the "
        "file name, column names or the recipe itself, so a replay asks for the file and the "
        "recipe again.",
    )


class RecipeStepLog(StrictModel):
    step: int = Field(description="1-based position in the recipe.")
    op: str
    rows_before: int
    rows_after: int
    cells_changed: int
    note: str


class CleanResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str = Field(description="SHA-256 of the recipe's canonical JSON.")
    recipe_log: list[RecipeStepLog]
    n_rows_in: int
    n_rows: int
    n_columns: int
    missing_cells: int
    duplicates: DuplicateSummary
    columns: list[ColumnProfile]
    preview: Preview
    preview_source_rows: list[int] = Field(
        description="The original 1-based data row of each preview row."
    )
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata


MAX_EXPLORE_COLUMNS = 8
ColumnName = Annotated[str, Field(min_length=1, max_length=MAX_TEXT_CHARS)]


class ExploreRequest(StrictModel):
    source: Annotated[UploadSource | SampleSource, Field(discriminator="kind")]
    options: ParseOptions = Field(default_factory=ParseOptions)
    recipe: Recipe = Field(default_factory=Recipe)
    columns: list[ColumnName] = Field(
        default_factory=list,
        max_length=MAX_EXPLORE_COLUMNS,
        description="Numeric columns of the cleaned table to explore; empty = the first 8.",
    )
    time_column: ColumnName | None = Field(
        default=None, description="A date column of the cleaned table for the time plots."
    )
    save_experiment: bool = Field(
        default=False,
        description="Opt in to logging this run. Stored as for a cleaning run, plus the chosen "
        "columns as positions in the cleaned table, never their names.",
    )

    @field_validator("columns")
    @classmethod
    def _distinct(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("each column may be chosen only once")
        return value


class ExploreColumn(StrictModel):
    index: int = Field(description="Position in the cleaned table (0-based).")
    name: str
    summary: NumericSummary | None = Field(description="1.3's summary; None if no valid value.")
    lag1: float | None = Field(
        description="Lag-1 autocorrelation in `lag1_order`; None with fewer than 3 valid "
        "values, no adjacent valid pair, or zero variance."
    )
    lag1_pairs: int = Field(description="Adjacent pairs where both values are valid.")
    lag1_order: Literal["time", "table"]


class PairCount(StrictModel):
    a: int = Field(description="Position in `columns`.")
    b: int
    complete: int = Field(description="Rows where both columns hold a valid value.")


class ScatterSubset(StrictModel):
    n_complete: int = Field(description="Rows where every chosen column is valid.")
    k: int = Field(description="Every k-th complete row is shown, k = ceil(n_complete / cap).")
    cap: int
    source_rows: list[int] = Field(description="Original 1-based data row of each shown row.")
    values: list[list[float]] = Field(description="Per column, the shown rows' values.")
    pair_counts: list[PairCount]


class TimeGap(StrictModel):
    start: str = Field(description="The timestamp before the gap (ISO 8601).")
    end: str
    days: float


class TimePlot(StrictModel):
    column: str
    index: int = Field(description="The date column's position in the cleaned table.")
    rows_left_out: int = Field(description="Rows with a missing or invalid date.")
    k: int
    cap: int
    times: list[str] = Field(description="Shown timestamps in time order (ISO 8601).")
    values: list[list[float | None]] = Field(description="Per column; None where not valid.")
    repeated: int = Field(description="Timestamps equal to an earlier one (all rows).")
    median_interval_days: float | None
    gaps: list[TimeGap] = Field(description="At most 100, in time order.")
    gaps_total: int


class ExploreResponse(StrictModel):
    model: ModelInfo
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int = Field(description="Rows of the cleaned table.")
    columns: list[ExploreColumn]
    scatter: ScatterSubset
    time: TimePlot | None
    assumptions: list[Assumption]
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
