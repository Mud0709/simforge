"""Apply a cleaning recipe to a 1.3 text table (roadmap 5.1, plan D1-D5).

Pure: a :class:`ParsedTable` and a :class:`Recipe` in, a :class:`CleanTable` out. Cells are
never reinterpreted or reformatted: every cell of the result is the exact text of a cell of the
file, or a fill value typed by the user. What a cell *is* (missing, a number, a date) is decided
by 1.3's rules (``quant/profiling/inference.py``), never by pandas.

Pandas holds the table as ``object`` columns of Python ``str`` (plan D4); row operations are
``take`` on that frame. Each column's 1.3 cell kinds are computed once and permuted with the
rows, and recomputed only where a fill changes cells (plan D5), so a long recipe on a large
file does not re-classify every cell at every step.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

import numpy as np
import numpy.typing as npt

from simforge.quant.data.recipe import (
    DropColumns,
    DropDuplicates,
    DropMissing,
    FillMissing,
    FilterCategories,
    FilterRange,
    ForwardFill,
    Operation,
    Recipe,
    RenameColumn,
    SelectColumns,
    SetType,
    Sort,
)
from simforge.quant.profiling.inference import (
    ColumnType,
    ColumnTyping,
    InferredType,
    Kind,
    classify,
    infer,
    parse_date,
    type_column,
)
from simforge.quant.profiling.limits import MAX_DISPLAY_CHARS
from simforge.quant.profiling.parsing import DatasetError, ParsedTable

_KINDS = list(Kind)
_CODE = {k: np.int8(i) for i, k in enumerate(_KINDS)}
_MISSING = _CODE[Kind.MISSING]
_VALID_KINDS: dict[InferredType, frozenset[Kind]] = {
    "empty": frozenset(),
    "numeric": frozenset({Kind.NUMBER, Kind.LEADING_ZERO_NUMBER}),
    "date": frozenset({Kind.DATE}),
    "categorical": frozenset(k for k in Kind if k is not Kind.MISSING),
}
_EPOCH = datetime(1970, 1, 1)
_MICROSECOND = timedelta(microseconds=1)
_DAY_US = 86_400_000_000

BoolArray = npt.NDArray[np.bool_]


class RecipeError(DatasetError):
    """A recipe step cannot be applied. The message names the step ("Step 3 (sort): ...")."""


@dataclass(frozen=True, slots=True)
class StepLog:
    step: int  # 1-based position in the recipe
    op: str
    rows_before: int
    rows_after: int
    cells_changed: int
    note: str


def show(text: str) -> str:
    """Text from the file or the recipe, cut to 1.3's display length (plan D2)."""
    return text if len(text) <= MAX_DISPLAY_CHARS else text[: MAX_DISPLAY_CHARS - 1] + "…"


def date_micros(value: datetime) -> int:
    """A naive 1.3 date as whole microseconds since 1970-01-01 (exact for years 1 to 9999)."""
    return (value - _EPOCH) // _MICROSECOND


@dataclass(frozen=True)
class CleanTable:
    """The cleaned table: header, text rows, where each row came from, and how it was made."""

    header: tuple[str, ...]
    rows: list[tuple[str, ...]]
    source_rows: list[int]  # the original 1-based data row of each kept row
    fixed_types: dict[str, ColumnType]  # types set by the user (set_type or 1.3 overrides)
    markers: frozenset[str]
    log: list[StepLog] = field(default_factory=list)
    # Typing a column classifies every cell; the table never changes, so each is typed once.
    _typings: dict[str, ColumnTyping] = field(default_factory=dict, compare=False, repr=False)

    def _cells(self, name: str) -> list[str]:
        if name not in self.header:
            raise DatasetError(f"There is no column named {show(name)!r}.")
        i = self.header.index(name)
        return [row[i] for row in self.rows]

    def typing(self, name: str) -> ColumnTyping:
        if name not in self._typings:
            self._typings[name] = type_column(
                self._cells(name), self.markers, self.fixed_types.get(name)
            )
        return self._typings[name]

    def _valid(self, name: str) -> tuple[list[str], BoolArray]:
        cells = self._cells(name)
        valid = np.zeros(len(cells), dtype=bool)
        valid[self.typing(name).valid_rows] = True
        return cells, valid

    def numeric(self, name: str) -> tuple[npt.NDArray[np.float64], BoolArray]:
        """Values as float64 (NaN where missing or invalid) and the validity mask."""
        cells, valid = self._valid(name)
        if self.typing(name).type != "numeric":
            raise DatasetError(f"Column {show(name)!r} is not numeric.")
        values = np.array(
            [float(c) if ok else np.nan for c, ok in zip(cells, valid, strict=True)],
            dtype=np.float64,
        )
        return values, valid

    def dates(self, name: str) -> tuple[npt.NDArray[np.int64], BoolArray]:
        """Dates as int64 microseconds since 1970-01-01 (0 where not valid) and the mask."""
        cells, valid = self._valid(name)
        if self.typing(name).type != "date":
            raise DatasetError(f"Column {show(name)!r} is not a date column.")
        out = np.zeros(len(cells), dtype=np.int64)
        for i, (c, ok) in enumerate(zip(cells, valid, strict=True)):
            if ok:
                parsed = parse_date(c.strip())
                assert parsed is not None  # valid date cells parse, by 1.3's rule
                out[i] = date_micros(parsed)
        return out, valid

    def categories(self, name: str) -> tuple[list[str], BoolArray]:
        """Values as trimmed text ("" where not valid) and the validity mask."""
        cells, valid = self._valid(name)
        return [c.strip() if ok else "" for c, ok in zip(cells, valid, strict=True)], valid


class _Table:
    """The working state while a recipe runs."""

    def __init__(
        self, parsed: ParsedTable, markers: frozenset[str], fixed: dict[str, ColumnType]
    ) -> None:
        self.markers = markers
        self._memo: dict[str, np.int8] = {}
        n = len(parsed.rows)
        columns = {name: [row[i] for row in parsed.rows] for i, name in enumerate(parsed.header)}
        import pandas as pd  # half a second of loading that only this page needs

        self.df = pd.DataFrame(columns, dtype=object, index=pd.RangeIndex(n))
        if len(parsed.header) == 0:
            self.df = pd.DataFrame(index=pd.RangeIndex(n))
        self.source = np.arange(1, n + 1, dtype=np.int64)
        self.kinds = {name: self._classify(columns[name]) for name in parsed.header}
        self.fixed = dict(fixed)
        self.date_order: str | None = None  # the date column of the sort still in force

    def _classify(self, cells: list[str]) -> npt.NDArray[np.int8]:
        # Classify each distinct text once: real columns repeat values a great deal.
        memo = self._memo
        out = np.empty(len(cells), dtype=np.int8)
        for i, c in enumerate(cells):
            code = memo.get(c)
            if code is None:
                code = memo[c] = _CODE[classify(c, self.markers)]
            out[i] = code
        return out

    @property
    def header(self) -> list[str]:
        return [str(c) for c in self.df.columns]

    @property
    def n(self) -> int:
        return len(self.source)

    def type_of(self, name: str) -> InferredType:
        if name in self.fixed:
            return self.fixed[name]
        tally = np.bincount(self.kinds[name], minlength=len(_KINDS))
        return infer(Counter({k: int(tally[i]) for i, k in enumerate(_KINDS) if tally[i]}))[0]

    def missing(self, name: str) -> BoolArray:
        return np.asarray(self.kinds[name] == _MISSING)

    def valid(self, name: str) -> BoolArray:
        codes = [_CODE[k] for k in _VALID_KINDS[self.type_of(name)]]
        return np.isin(self.kinds[name], np.array(codes, dtype=np.int8))

    def cells(self, name: str) -> list[str]:
        return list(self.df[name])

    def set_cells(self, name: str, cells: list[str]) -> None:
        import pandas as pd

        self.df[name] = pd.Series(cells, dtype=object, index=self.df.index)
        self.kinds[name] = self._classify(cells)

    def keep(self, rows: npt.NDArray[np.int64] | BoolArray) -> None:
        """Keep (and reorder to) these rows: a boolean mask or an array of positions."""
        idx = np.flatnonzero(rows) if rows.dtype == np.bool_ else rows
        self.df = self.df.take(idx).reset_index(drop=True)
        self.source = self.source[idx]
        self.kinds = {k: v[idx] for k, v in self.kinds.items()}

    def types(self) -> dict[str, InferredType]:
        return {name: self.type_of(name) for name in self.header}


def _fail(step: int, op: str, message: str) -> RecipeError:
    return RecipeError(f"Step {step} ({op}): {message}")


def _need(t: _Table, step: int, op: str, name: str) -> None:
    if name not in t.header:
        raise _fail(
            step,
            op,
            f"there is no column named {show(name)!r} at this step (check earlier "
            "renames and dropped columns).",
        )


def _date_bound(text: str, markers: frozenset[str]) -> datetime | None:
    if classify(text, markers) is not Kind.DATE:
        return None
    return parse_date(text.strip())


def _apply(t: _Table, step: int, op: Operation) -> tuple[int, str]:
    """Apply one operation in place; returns (cells changed, note)."""
    name = op.op
    if isinstance(op, SelectColumns):
        for c in op.columns:
            _need(t, step, name, c)
        if len(set(op.columns)) != len(op.columns):
            raise _fail(step, name, "a column is listed more than once.")
        dropped = [c for c in t.header if c not in op.columns]
        t.df = t.df[list(op.columns)]
        for c in dropped:
            t.kinds.pop(c)
            t.fixed.pop(c, None)
        if t.date_order in dropped:
            t.date_order = None
        return 0, f"Kept {len(op.columns)} column(s), dropped {len(dropped)}."
    if isinstance(op, DropColumns):
        for c in op.columns:
            _need(t, step, name, c)
        remaining = [c for c in t.header if c not in op.columns]
        if not remaining:
            raise _fail(step, name, "this would remove every column; keep at least one.")
        t.df = t.df[remaining]
        for c in set(op.columns):
            t.kinds.pop(c)
            t.fixed.pop(c, None)
        if t.date_order in op.columns:
            t.date_order = None
        return 0, f"Dropped {len(set(op.columns))} column(s)."
    if isinstance(op, RenameColumn):
        _need(t, step, name, op.column)
        new = op.to.strip()
        if not new:
            raise _fail(step, name, "the new name is blank.")
        if new != op.column and new in t.header:
            raise _fail(step, name, f"a column named {show(new)!r} already exists.")
        t.df = t.df.rename(columns={op.column: new})
        t.kinds = {(new if k == op.column else k): v for k, v in t.kinds.items()}
        if op.column in t.fixed:
            t.fixed[new] = t.fixed.pop(op.column)
        if t.date_order == op.column:
            t.date_order = new
        return 0, f"Renamed {show(op.column)!r} to {show(new)!r}."
    if isinstance(op, SetType):
        _need(t, step, name, op.column)
        t.fixed[op.column] = op.type
        if t.date_order == op.column and op.type != "date":
            t.date_order = None
        bad = int(np.sum(~t.missing(op.column) & ~t.valid(op.column)))
        return 0, (
            f"Column {show(op.column)!r} is now {op.type}; {bad} non-missing value(s) do not fit "
            "and count as invalid (left as they are, not converted)."
        )
    if isinstance(op, DropMissing):
        cols = op.columns or t.header
        for c in cols:
            _need(t, step, name, c)
        drop = np.zeros(t.n, dtype=bool)
        for c in cols:
            drop |= t.missing(c)
            if op.include_invalid:
                drop |= ~t.missing(c) & ~t.valid(c)
        t.keep(~drop)
        what = "missing or invalid" if op.include_invalid else "missing"
        return 0, f"Dropped {int(drop.sum())} row(s) {what} in {len(cols)} column(s)."
    if isinstance(op, FillMissing):
        _need(t, step, name, op.column)
        kind = t.type_of(op.column)
        if kind == "empty":
            raise _fail(
                step,
                name,
                f"column {show(op.column)!r} has no values, so its type is unknown; "
                "set its type first.",
            )
        if classify(op.value, t.markers) not in _VALID_KINDS[kind]:
            raise _fail(
                step,
                name,
                f"the fill value {show(op.value)!r} is not a valid {kind} value for "
                f"column {show(op.column)!r}.",
            )
        where = np.flatnonzero(t.missing(op.column))
        if len(where):
            cells = t.cells(op.column)
            for k in where.tolist():
                cells[k] = op.value
            t.set_cells(op.column, cells)
            if t.date_order == op.column:  # filled dates are not in sorted order
                t.date_order = None
        return len(where), (
            f"{len(where)} missing cell(s) now hold {show(op.value)!r}. This changes the counts, "
            "the mean and every spread computed later: a filled value is not a measurement."
        )
    if isinstance(op, ForwardFill):
        _need(t, step, name, op.column)
        if t.date_order is None:
            raise _fail(
                step,
                name,
                "forward fill needs the rows in time order: add a sort by a date "
                "column (ascending) before it, with no other sort in between.",
            )
        key_ok = t.valid(t.date_order)
        missing = t.missing(op.column)
        valid = t.valid(op.column)
        cells = t.cells(op.column)
        changed: list[int] = []
        last: str | None = None
        after_invalid = False
        left = 0  # gaps straight after an invalid cell: there is no usable value to repeat
        for i in range(t.n):
            if not key_ok[i]:
                continue
            if missing[i]:
                if last is not None:
                    cells[i] = last
                    changed.append(i)
                elif after_invalid:
                    left += 1
            else:
                after_invalid = not valid[i]
                last = None if after_invalid else cells[i]
        if changed:
            t.set_cells(op.column, cells)
        return len(changed), (
            f"{len(changed)} missing cell(s) now repeat the previous row's value in "
            f"{show(t.date_order)!r} order. This assumes one ordered series (rows from several "
            "series would be filled across each other), and carried values add zero changes: "
            "they lower measured volatility and raise autocorrelation."
            + (
                f" {left} missing cell(s) after an invalid cell stay missing: an invalid cell "
                "is never copied."
                if left
                else ""
            )
        )
    if isinstance(op, FilterRange):
        return _filter_range(t, step, op)
    if isinstance(op, FilterCategories):
        _need(t, step, name, op.column)
        wanted = {v.strip() for v in op.values}
        text = np.array([c.strip() for c in t.cells(op.column)], dtype=object)
        present = ~t.missing(op.column)
        hit = present & np.isin(text, list(wanted))
        keep = hit if op.keep else ~hit
        t.keep(keep)
        verb = "Kept" if op.keep else "Dropped"
        count = int(hit.sum())
        return (
            0,
            f"{verb} {count} row(s) whose {show(op.column)!r} is one of {len(wanted)} value(s).",
        )
    if isinstance(op, DropDuplicates):
        dup = t.df.duplicated(keep="first").to_numpy(dtype=bool) if t.n else np.zeros(0, bool)
        t.keep(~dup)
        return 0, (
            f"Dropped {int(dup.sum())} row(s) identical, character for character, to an earlier "
            "row (the first is kept)."
        )
    if isinstance(op, Sort):
        return _sort(t, step, op)
    raise AssertionError(f"unhandled operation {name}")  # pragma: no cover


def _filter_range(t: _Table, step: int, op: FilterRange) -> tuple[int, str]:
    name = op.op
    _need(t, step, name, op.column)
    kind = t.type_of(op.column)
    valid = t.valid(op.column)
    if kind == "numeric":
        bounds: list[float | None] = []
        for b in (op.min, op.max):
            if b is None:
                bounds.append(None)
            elif classify(b, t.markers) in _VALID_KINDS["numeric"]:
                bounds.append(float(b))
            else:
                raise _fail(step, name, f"the bound {show(b)!r} is not a finite number.")
        lo, hi = bounds
        if lo is not None and hi is not None and lo > hi:
            raise _fail(step, name, f"min {show(op.min or '')} is above max {show(op.max or '')}.")
        values = np.array(
            [float(c) if ok else 0.0 for c, ok in zip(t.cells(op.column), valid, strict=True)]
        )
        inside = valid.copy()
        if lo is not None:
            inside &= values >= lo
        if hi is not None:
            inside &= values <= hi
    elif kind == "date":
        lo_us = hi_us = None  # inclusive lower, exclusive upper (microseconds)
        if op.min is not None:
            d = _date_bound(op.min, t.markers)
            if d is None:
                raise _fail(step, name, _bad_date(op.min))
            lo_us = date_micros(d)
        if op.max is not None:
            d = _date_bound(op.max, t.markers)
            if d is None:
                raise _fail(step, name, _bad_date(op.max))
            # A date without a time includes that whole day; a time is exact (inclusive).
            date_only = len(op.max.strip()) == 10
            if date_only:
                # The whole day: below the next midnight (none after 9999-12-31).
                end = d + timedelta(days=1) if d.date() < date.max else None
                hi_us = date_micros(end) if end is not None else date_micros(d) + _DAY_US
            else:
                hi_us = date_micros(d) + 1
        if lo_us is not None and hi_us is not None and lo_us >= hi_us:
            raise _fail(step, name, f"min {show(op.min or '')} is after max {show(op.max or '')}.")
        keys = np.zeros(t.n, dtype=np.int64)
        for i, (c, ok) in enumerate(zip(t.cells(op.column), valid, strict=True)):
            if ok:
                parsed = parse_date(c.strip())
                assert parsed is not None
                keys[i] = date_micros(parsed)
        inside = valid.copy()
        if lo_us is not None:
            inside &= keys >= lo_us
        if hi_us is not None:
            inside &= keys < hi_us
    else:
        raise _fail(
            step,
            name,
            f"column {show(op.column)!r} is {kind}; a range needs a numeric or date "
            "column (use set_type, or filter_categories for text).",
        )
    outside = int((valid & ~inside).sum())
    not_valid = int((~valid).sum())
    t.keep(inside)
    return 0, (
        f"Kept {int(inside.sum())} row(s) in range; dropped {outside} outside it and {not_valid} "
        "missing or invalid."
    )


def _bad_date(text: str) -> str:
    return (
        f"the bound {show(text)!r} is not a date in the form YYYY-MM-DD (optionally with a time "
        "HH:MM[:SS]); time zones are not accepted."
    )


def _sort(t: _Table, step: int, op: Sort) -> tuple[int, str]:
    name = op.op
    _need(t, step, name, op.column)
    kind = t.type_of(op.column)
    valid = t.valid(op.column)
    cells = t.cells(op.column)
    key: list[float] | list[int] | list[str]
    idx = [i for i in range(t.n) if valid[i]]
    if kind == "numeric":
        key = [float(cells[i]) for i in idx]
    elif kind == "date":
        parsed = [parse_date(cells[i].strip()) for i in idx]
        key = [date_micros(p) for p in parsed if p is not None]
    else:
        key = [cells[i].strip() for i in idx]
    # Python's sort is stable, also with reverse=True (equal keys keep their order).
    order = [idx[j] for j in sorted(range(len(idx)), key=key.__getitem__, reverse=op.descending)]
    order += [i for i in range(t.n) if not valid[i]]
    t.keep(np.array(order, dtype=np.int64))
    t.date_order = op.column if kind == "date" and not op.descending else None
    direction = "descending" if op.descending else "ascending"
    return 0, (
        f"Sorted by {show(op.column)!r} ({kind}, {direction}); {int((~valid).sum())} missing or "
        "invalid row(s) placed last, in their previous order."
    )


def apply_recipe(
    table: ParsedTable,
    recipe: Recipe,
    markers: frozenset[str],
    overrides: dict[int, ColumnType] | None = None,
) -> CleanTable:
    """Apply ``recipe`` to ``table``. ``overrides`` are 1.3's type overrides by position."""
    fixed = {table.header[i]: t for i, t in (overrides or {}).items()}
    t = _Table(table, markers, fixed)
    log: list[StepLog] = []
    for step, op in enumerate(recipe.steps, start=1):
        before_types = t.types()
        before = t.n
        changed, note = _apply(t, step, op)
        after_types = t.types()
        shifted = [
            f"{show(c)!r} now reads as {after_types[c]} (was {before_types[c]})"
            for c in after_types
            if c in before_types and c not in t.fixed and after_types[c] != before_types[c]
        ]
        if shifted:
            note += " Inferred type changed: " + "; ".join(shifted) + "."
        log.append(StepLog(step, op.op, before, t.n, changed, note))
    rows = [tuple(str(c) for c in r) for r in t.df.itertuples(index=False, name=None)]
    if not t.header:  # pragma: no cover - a recipe cannot remove every column
        rows = [() for _ in range(t.n)]
    return CleanTable(
        header=tuple(t.header),
        rows=rows,
        source_rows=[int(s) for s in t.source],
        fixed_types=dict(t.fixed),
        markers=markers,
        log=log,
    )
