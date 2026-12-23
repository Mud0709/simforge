"""The first intervals of a coverage simulation, kept so a page can draw them one by one.

Each simulation counts how many of thousands of intervals contain the truth; this keeps the ends
of the first ``SHOWN`` and, for each, the same yes or no that was counted.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

SHOWN = 100  # the fewest replications any coverage request allows, so there are always this many


@dataclass(frozen=True, slots=True)
class FirstIntervals:
    method: str
    truth: float
    low: list[float]
    high: list[float]
    contains: list[bool]


def first_intervals(
    method: str,
    truth: float,
    low: npt.NDArray[np.float64],
    high: npt.NDArray[np.float64],
    contains: npt.NDArray[np.bool_],
) -> FirstIntervals:
    """The first ``SHOWN`` rows of one method's interval ends and hits."""
    return FirstIntervals(
        method=method,
        truth=truth,
        low=low[:SHOWN].tolist(),
        high=high[:SHOWN].tolist(),
        contains=contains[:SHOWN].tolist(),
    )
