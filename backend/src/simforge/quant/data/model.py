"""Cleaning recipes, model ``quant.data.clean`` (roadmap 5.1).

Reads the file as 1.3 does, applies the recipe (``clean.py``), then profiles the cleaned table
with 1.3's own description (``describe_table``), so a cleaned profile and a profile of the same
cleaned bytes agree by construction of the shared code, and by test (reference (1) of the plan).
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from itertools import pairwise

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.data.clean import CleanTable, apply_recipe
from simforge.quant.data.recipe import DropDuplicates, DropMissing, recipe_sha256
from simforge.quant.data.schemas import CleanRequest, RecipeStepLog
from simforge.quant.data.table import read_source
from simforge.quant.profiling.limits import PREVIEW_ROWS
from simforge.quant.profiling.model import TableDescription, _overrides, describe_table
from simforge.quant.profiling.parsing import ParsedTable
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions

MODEL_INFO = ModelInfo(
    id="quant.data.clean",
    version="1.0.0",
    name="Cleaning recipe",
    description="Applies an ordered list of named cleaning steps to a CSV file and profiles "
    "the result, logging what every step changed.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="recipe_not_edit",
        statement="The file is never edited. The recipe is applied to the original bytes "
        "every time, so the cleaned table can always be rebuilt and checked step by step.",
    ),
    Assumption(
        id="names_at_each_step",
        statement="Steps name columns as they are at that step, after any earlier renames. A "
        "recipe that names a column the file does not have is refused, never guessed.",
    ),
    Assumption(
        id="cells_unchanged",
        statement="Cells keep their exact text ('1.50' stays '1.50'). What a cell is (missing, "
        "a number, a date) follows the dataset profile's rules; a type that is not set by a "
        "step is inferred again from the rows that remain.",
    ),
    Assumption(
        id="filling_changes_statistics",
        statement="A filled value is not a measurement. Filling with a constant changes "
        "counts, the mean and every spread; carrying the last value forward adds zero changes "
        "to a series. Mean filling is not offered because it shrinks the variance and every "
        "standard error computed later.",
    ),
    Assumption(
        id="forward_fill_order",
        statement="Forward fill needs the rows in time order, so it is allowed only after an "
        "ascending sort by a date column that is still in force. Rows without a valid date are "
        "never filled. It assumes the file holds one series.",
    ),
    Assumption(
        id="sort_and_ties",
        statement="Sorting is stable: rows with equal values keep their order, ascending or "
        "descending. Missing and invalid values go last in both directions. Numbers compare "
        "as double-precision values; dates to the microsecond.",
    ),
    Assumption(
        id="ranges",
        statement="Ranges are inclusive. A date bound without a time covers that whole day. "
        "Rows missing or invalid in the filtered column are dropped and counted separately.",
    ),
]

METHOD_NOTE = (
    "Every count in the step log is exact. The cleaned table is then profiled by the same "
    "rules as the dataset profile. The recipe's SHA-256 identifies its exact steps; together "
    "with the file's SHA-256 and the options it identifies the cleaned table."
)


@dataclass(frozen=True, slots=True)
class CleanComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows_in: int
    table: CleanTable
    description: TableDescription
    preview_source_rows: list[int]
    checks: list[ValidationCheck]
    elapsed_ms: float


# Steps after which a property established earlier still holds (plan D9).
_KEEPS_DISTINCT = {
    "filter_range",
    "filter_categories",
    "drop_missing",
    "drop_duplicates",
    "sort",
    "rename_column",
    "set_type",
}
_KEEPS_COMPLETE = {"filter_range", "filter_categories", "drop_missing", "drop_duplicates", "sort"}


def _recipe_checks(request: CleanRequest, n_in: int, table: CleanTable) -> list[ValidationCheck]:
    log = table.log
    chained = all(a.rows_after == b.rows_before for a, b in pairwise(log))
    ends = (not log and n_in == len(table.rows)) or (
        bool(log) and log[0].rows_before == n_in and log[-1].rows_after == len(table.rows)
    )
    accounting_ok = chained and ends
    checks = [
        ValidationCheck(
            id="row_accounting",
            label="Rows in, minus rows dropped by each step, = rows out",
            value=0.0 if accounting_ok else 1.0,
            threshold=0.0,
            passed=accounting_ok,
            kind="exact_identity",
            note=f"{n_in} rows read, {len(table.rows)} kept; every step starts with the rows "
            "the previous one left.",
        )
    ]
    steps = request.recipe.steps
    dedup = [i for i, st in enumerate(steps) if isinstance(st, DropDuplicates)]
    if dedup and all(st.op in _KEEPS_DISTINCT for st in steps[dedup[-1] + 1 :]):
        seen: set[tuple[str, ...]] = set()
        repeats = 0
        for row in table.rows:
            repeats += row in seen
            seen.add(row)
        checks.append(
            ValidationCheck(
                id="no_duplicates_left",
                label="No duplicate rows after dropping duplicates",
                value=float(repeats),
                threshold=0.0,
                passed=repeats == 0,
                kind="exact_identity",
                note="Every later step only removes, reorders, renames or retypes, so no "
                "duplicate may remain.",
            )
        )
    for i, st in enumerate(steps):
        if not isinstance(st, DropMissing) or not all(
            later.op in _KEEPS_COMPLETE for later in steps[i + 1 :]
        ):
            continue
        names = st.columns or list(table.header)
        left = 0
        for name in names:
            typing = table.typing(name)
            left += typing.missing + (typing.invalid if st.include_invalid else 0)
        checks.append(
            ValidationCheck(
                id=f"none_missing_after_step_{i + 1}",
                label=f"Nothing missing{' or invalid' if st.include_invalid else ''} left "
                f"where step {i + 1} dropped it",
                value=float(left),
                threshold=0.0,
                passed=left == 0,
                kind="exact_identity",
                note="Every later step only removes or reorders rows, so such a value would "
                "mean a row was kept that should have been dropped.",
            )
        )
    return checks


def run(request: CleanRequest) -> CleanComputation:
    start = time.perf_counter()
    identity, parsed = read_source(request.source, request.options)
    overrides = _overrides(request.options, len(parsed.header))
    markers = frozenset(request.options.missing_markers)
    table = apply_recipe(parsed, request.recipe, markers, overrides)
    cleaned = ParsedTable(
        header=table.header,
        rows=table.rows,
        row_lines=[0] * len(table.rows),  # not used by the description
        blank_lines_skipped=0,
        had_bom=parsed.had_bom,
    )
    fixed = {i: table.fixed_types[n] for i, n in enumerate(table.header) if n in table.fixed_types}
    description = describe_table(cleaned, request.options, fixed)
    checks = _recipe_checks(request, len(parsed.rows), table) + description.checks
    return CleanComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows_in=len(parsed.rows),
        table=table,
        description=description,
        preview_source_rows=table.source_rows[:PREVIEW_ROWS],
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )


def step_logs(table: CleanTable) -> list[RecipeStepLog]:
    return [
        RecipeStepLog(
            step=s.step,
            op=s.op,
            rows_before=s.rows_before,
            rows_after=s.rows_after,
            cells_changed=s.cells_changed,
            note=s.note,
        )
        for s in table.log
    ]
