"""Cleaning recipes: an ordered list of small, named, pure operations (roadmap 5.1, plan D1).

A recipe is data. It is applied to the 1.3 text table of the original file, never to an edited
copy, so the cleaned table can always be rebuilt and audited. Columns are named by their
(unique) header names as they stand at that step, after any earlier renames.

Recipes name columns and hold values taken from the file, so they are treated like the file
itself: a saved run stores only the recipe's SHA-256 and its length (plan D6).
"""

from __future__ import annotations

import hashlib
import json
from typing import Annotated, Literal

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.quant.profiling.inference import ColumnType

MAX_OPERATIONS = 30
MAX_TEXT_CHARS = 200  # a column name, a new name, a fill value, a category value or a bound
MAX_LIST_ITEMS = 100
MAX_RECIPE_BYTES = 32 * 1024  # canonical JSON of the whole recipe

Text = Annotated[str, Field(min_length=1, max_length=MAX_TEXT_CHARS)]
Names = Annotated[list[Text], Field(max_length=MAX_LIST_ITEMS)]


class SelectColumns(StrictModel):
    op: Literal["select_columns"]
    columns: Annotated[list[Text], Field(min_length=1, max_length=MAX_LIST_ITEMS)]


class DropColumns(StrictModel):
    op: Literal["drop_columns"]
    columns: Annotated[list[Text], Field(min_length=1, max_length=MAX_LIST_ITEMS)]


class RenameColumn(StrictModel):
    op: Literal["rename_column"]
    column: Text
    to: Text


class SetType(StrictModel):
    op: Literal["set_type"]
    column: Text
    type: ColumnType


class DropMissing(StrictModel):
    op: Literal["drop_missing"]
    columns: Names = Field(
        default_factory=list, description="Columns to check; empty means every column."
    )
    include_invalid: bool = Field(
        default=True, description="Also drop rows whose value does not fit the column's type."
    )


class FillMissing(StrictModel):
    op: Literal["fill_missing"]
    column: Text
    value: Annotated[str, Field(min_length=1, max_length=MAX_TEXT_CHARS)]


class ForwardFill(StrictModel):
    op: Literal["forward_fill"]
    column: Text


class FilterRange(StrictModel):
    op: Literal["filter_range"]
    column: Text
    min: Annotated[str, Field(min_length=1, max_length=MAX_TEXT_CHARS)] | None = Field(
        default=None, description="Inclusive lower bound: a number, or an ISO 8601 date."
    )
    max: Annotated[str, Field(min_length=1, max_length=MAX_TEXT_CHARS)] | None = Field(
        default=None,
        description="Inclusive upper bound: a number, or an ISO 8601 date. A date without a "
        "time includes that whole day.",
    )

    @model_validator(mode="after")
    def _one_bound(self) -> FilterRange:
        if self.min is None and self.max is None:
            raise ValueError("filter_range needs a min, a max or both")
        return self


class FilterCategories(StrictModel):
    op: Literal["filter_categories"]
    column: Text
    values: Annotated[list[Text], Field(min_length=1, max_length=MAX_LIST_ITEMS)]
    keep: bool = Field(default=True, description="True keeps these values, false drops them.")


class DropDuplicates(StrictModel):
    op: Literal["drop_duplicates"]


class Sort(StrictModel):
    op: Literal["sort"]
    column: Text
    descending: bool = False


Operation = Annotated[
    SelectColumns
    | DropColumns
    | RenameColumn
    | SetType
    | DropMissing
    | FillMissing
    | ForwardFill
    | FilterRange
    | FilterCategories
    | DropDuplicates
    | Sort,
    Field(discriminator="op"),
]


class Recipe(StrictModel):
    steps: Annotated[list[Operation], Field(max_length=MAX_OPERATIONS)] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def _size(self) -> Recipe:
        size = len(canonical_json(self))
        if size > MAX_RECIPE_BYTES:
            raise ValueError(
                f"the recipe is {size:,} bytes as JSON; the limit is {MAX_RECIPE_BYTES:,}"
            )
        return self


def canonical_json(recipe: Recipe) -> bytes:
    """The recipe as canonical JSON (sorted keys, no spaces, UTF-8): what its hash covers."""
    return json.dumps(
        recipe.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode()


def recipe_sha256(recipe: Recipe) -> str:
    return hashlib.sha256(canonical_json(recipe)).hexdigest()


# The key under which a replay passes a re-supplied, hash-checked recipe to the model's
# rebuild (``api/rerun.py``); never stored.
RECIPE_SUPPLIED = "recipe_supplied"
