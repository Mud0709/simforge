"""API contract for cleaning recipes (roadmap 5.1).

Identity: a cleaned table is fully determined by (model version, file bytes, parse options,
recipe). The input hash covers the file's SHA-256 and size, the options and the recipe's
SHA-256. The experiment log stores the recipe's hash and length only, never the recipe: it
names columns and holds values from the file (plan D6).
"""

from __future__ import annotations

from typing import Annotated

from pydantic import Field

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.quant.data.recipe import Recipe
from simforge.quant.profiling.schemas import (
    ColumnProfile,
    DatasetIdentity,
    DuplicateSummary,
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
