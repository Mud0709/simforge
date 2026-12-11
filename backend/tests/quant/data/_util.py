"""Small helpers shared by the data-layer tests (tables are built from hand-written CSV text)."""

from __future__ import annotations

from typing import Any

from simforge.quant.data.clean import CleanTable, apply_recipe
from simforge.quant.data.recipe import Recipe
from simforge.quant.profiling.inference import ColumnType
from simforge.quant.profiling.parsing import ParsedTable, parse_csv

MARKERS = frozenset({"N/A", "NA", "NaN", "None", "null"})  # the 1.3 defaults


def table(csv: str) -> ParsedTable:
    return parse_csv(csv.encode(), "comma")


def recipe(*steps: dict[str, Any]) -> Recipe:
    return Recipe.model_validate({"steps": list(steps)})


def clean(
    csv: str, *steps: dict[str, Any], overrides: dict[int, ColumnType] | None = None
) -> CleanTable:
    ct = apply_recipe(table(csv), recipe(*steps), MARKERS, overrides)
    assert_all_str(ct)
    return ct


def assert_all_str(ct: CleanTable) -> None:
    assert all(isinstance(h, str) for h in ct.header)
    assert all(isinstance(cell, str) for row in ct.rows for cell in row)
    assert all(len(row) == len(ct.header) for row in ct.rows)
    assert len(ct.source_rows) == len(ct.rows)


def rows(*lines: str) -> list[tuple[str, ...]]:
    """Expected rows written compactly: ``rows("a,1", "b,2")`` (no quoting or embedded commas)."""
    return [tuple(line.split(",")) for line in lines]
