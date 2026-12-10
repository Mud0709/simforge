"""The shared series loader (roadmap 5.5, reused by 5.6): one column in a stated time order.

One rule for gaps: refuse, never bridge. Leaving a row out joins its neighbours, so a two-step
change would look like one step; a missing value, a row without a valid date and a repeated
date are each refused with the count and the first file row, pointing to the recipe."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.quant.data.clean import CleanTable, show
from simforge.quant.data.order import time_order
from simforge.quant.profiling.parsing import DatasetError

FloatArray = npt.NDArray[np.float64]
IntArray = npt.NDArray[np.int64]


@dataclass(frozen=True)
class Series:
    values: FloatArray  # in time order
    dates: IntArray | None  # microseconds since 1970, same order (None without a date column)
    source_rows: IntArray  # 1-based data rows (header not counted), same order
    position: int  # the value column's position in the cleaned table
    time_position: int | None


def _position(table: CleanTable, name: str) -> int:
    if name not in table.header:
        raise DatasetError(f"There is no column named {show(name)!r} in the cleaned table.")
    return table.header.index(name)


def _refuse(count: int, what: str, first_row: int, fix: str) -> DatasetError:
    return DatasetError(
        f"{count} row(s) {what} (first: data row {first_row}). {fix} "
        "A series never bridges a gap, because a two-step change would look like one step."
    )


def load_series(table: CleanTable, column: str, time_column: str | None) -> Series:
    position = _position(table, column)
    if table.typing(column).type != "numeric":
        raise DatasetError(f"Column {show(column)!r} is not numeric.")
    values, valid = table.numeric(column)
    rows = np.array(table.source_rows, dtype=np.int64)
    dates: IntArray | None = None
    time_position: int | None = None
    if time_column is not None:
        time_position = _position(table, time_column)
        if table.typing(time_column).type != "date":
            raise DatasetError(f"Column {show(time_column)!r} is not a date column.")
        all_dates, date_valid = table.dates(time_column)
        undated = np.flatnonzero(~date_valid)
        if len(undated):
            raise _refuse(
                len(undated),
                f"have no valid date in {show(time_column)!r}",
                int(rows[undated[0]]),
                "Drop them with the recipe (drop missing on the date column) first.",
            )
        order = time_order(all_dates, date_valid)
        dates = all_dates[order]
        same = np.flatnonzero(dates[1:] == dates[:-1])
        if len(same):
            raise _refuse(
                len(same),
                f"repeat an earlier date in {show(time_column)!r}",
                int(rows[order][same[0] + 1]),
                "A series has one value per time; filter the table to one series first.",
            )
    else:
        order = np.arange(len(values), dtype=np.int64)
    values, valid, rows = values[order], valid[order], rows[order]
    missing = np.flatnonzero(~valid)
    if len(missing):
        raise _refuse(
            len(missing),
            f"have no value in {show(column)!r}",
            int(rows[missing[0]]),
            "Drop those rows or forward-fill them with the recipe first.",
        )
    return Series(values, dates, rows, position, time_position)
