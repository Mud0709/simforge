"""Time order shared by the Quant models (5.2 exploration, 5.4 Durbin-Watson, 5.5-5.6 series)."""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

BoolArray = npt.NDArray[np.bool_]
IntArray = npt.NDArray[np.int64]


def time_order(dates: IntArray, valid: BoolArray) -> IntArray:
    """Rows with a valid date, sorted stably by it (ties keep the table's order)."""
    rows = np.flatnonzero(valid).astype(np.int64)
    return rows[np.argsort(dates[rows], kind="stable")]
