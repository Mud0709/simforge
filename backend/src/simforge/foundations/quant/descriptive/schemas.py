"""Validated request and response for IB Foundations Q1, describing a data set.

Values are in the data's own unit. The bounds keep every exact sum and square far from float
overflow once rounded (|x| <= 1e12 and n <= 1000 give variances below 1e24, transformed
values below 2e15) and far from underflow: a nonzero value, a or b must be at least 1e-100 in
size, so a nonzero spread (at least about 1e-117 between two distinct values written with up
to 17 digits) has a normal, not subnormal, variance and every rounding bound holds. They are
not claims about which data are realistic.
"""

from __future__ import annotations

import math
from typing import Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck

MIN_VALUES = 2
MAX_VALUES = 1000
MAX_ABS_VALUE = 1e12
MAX_ABS_SCALE = 1e3
MAX_ABS_SHIFT = 1e12
MIN_ABS_NONZERO = 1e-100
MAX_CLASSES = 100

_DEFAULT_VALUES = [12.0, 15.0, 15.0, 17.0, 18.0, 20.0, 21.0, 23.0, 24.0, 41.0]


class DescriptiveRequest(StrictModel):
    values: list[float] = Field(
        default_factory=lambda: list(_DEFAULT_VALUES),
        min_length=MIN_VALUES,
        max_length=MAX_VALUES,
        description="The data set, in its own unit; order does not matter.",
    )
    scale: float = Field(
        default=1.0,
        ge=-MAX_ABS_SCALE,
        le=MAX_ABS_SCALE,
        description="a in the transformation y = a x + b (dimensionless).",
    )
    shift: float = Field(
        default=0.0,
        ge=-MAX_ABS_SHIFT,
        le=MAX_ABS_SHIFT,
        description="b in the transformation y = a x + b, in the data's unit.",
    )
    class_width: float | None = Field(
        default=None,
        gt=0,
        le=MAX_ABS_VALUE,
        description="Width of the classes of the grouped table and histogram, in the data's "
        "unit; left out, a round width giving about 5 to 10 classes is chosen.",
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _values_are_bounded(self) -> Self:
        for i, x in enumerate(self.values, start=1):
            if not (math.isfinite(x) and abs(x) <= MAX_ABS_VALUE):
                raise ValueError(
                    f"value {i} is {x!r}; every value must be between -{MAX_ABS_VALUE:.0e} "
                    f"and {MAX_ABS_VALUE:.0e}"
                )
            if x != 0 and abs(x) < MIN_ABS_NONZERO:
                raise ValueError(
                    f"value {i} is {x!r}; a nonzero value must be at least "
                    f"{MIN_ABS_NONZERO:.0e} in size (rescale the data)"
                )
        for name, v in (("scale a", self.scale), ("shift b", self.shift)):
            if v != 0 and abs(v) < MIN_ABS_NONZERO:
                raise ValueError(
                    f"{name} is {v!r}; it must be 0 or at least {MIN_ABS_NONZERO:.0e} in size"
                )
        w = self.class_width
        if w is not None:
            if w < MIN_ABS_NONZERO:
                raise ValueError(f"the class width must be at least {MIN_ABS_NONZERO:.0e}")
            if (max(self.values) - min(self.values)) / w > MAX_CLASSES - 2:
                raise ValueError(
                    f"a class width of {w:.6g} would need more than {MAX_CLASSES} classes: use a "
                    f"width of at least {(max(self.values) - min(self.values)) / 50:.3g}"
                )
        return self


class IbConventions(StrictModel):
    """What the IB (and a TI-84 or Casio GDC) reports."""

    q1: float = Field(description="Median of the lower half (median excluded when n is odd).")
    q3: float = Field(description="Median of the upper half.")
    iqr: float = Field(description="Q3 - Q1.")
    variance: float = Field(description="sigma^2 = sum (x - mean)^2 / n.")
    standard_deviation: float = Field(description="sigma, dividing by n.")
    lower_fence: float = Field(description="Q1 - 1.5 IQR.")
    upper_fence: float = Field(description="Q3 + 1.5 IQR.")
    outliers: list[float] = Field(description="Values strictly beyond a fence, ascending.")
    whisker_low: float = Field(description="Smallest value that is not an outlier.")
    whisker_high: float = Field(description="Largest value that is not an outlier.")


class InterpolatedConventions(StrictModel):
    """What the Quant lab's profiler, NumPy's default percentile and Excel's QUARTILE.INC and
    STDEV.S report."""

    q1: float = Field(description="Type 7 quantile at p = 0.25.")
    q3: float = Field(description="Type 7 quantile at p = 0.75.")
    iqr: float
    variance: float = Field(description="s^2 = sum (x - mean)^2 / (n - 1).")
    standard_deviation: float = Field(description="s, dividing by n - 1.")


class TransformStats(StrictModel):
    mean: float
    median: float
    q1: float
    q3: float
    iqr: float
    standard_deviation: float = Field(description="sigma (IB convention).")


class GroupedData(StrictModel):
    """The same data sorted into classes of equal width, as in a grouped frequency table."""

    class_width: float
    boundaries: list[float] = Field(
        description="Class k holds boundaries[k] <= x < boundaries[k + 1]."
    )
    midpoints: list[float]
    frequencies: list[int]
    cumulative: list[int] = Field(
        description="How many values lie below each boundary, starting at 0."
    )
    modal_classes: list[int] = Field(description="Indices of the classes with most values.")
    estimated_mean: float = Field(description="sum(frequency x midpoint) / n.")
    estimated_median: float = Field(
        description="Read off the straight-line cumulative graph at n/2."
    )
    estimated_q1: float = Field(description="Read off the same graph at n/4.")
    estimated_q3: float = Field(description="Read off the same graph at 3n/4.")


class DescriptiveResponse(StrictModel):
    model: ModelInfo
    units: dict[str, str]
    assumptions: list[Assumption]
    values: list[float] = Field(description="The data set as sent, in its original order.")
    n: int
    sorted_values: list[float]
    mean: float
    median: float
    modes: list[float] = Field(description="Most frequent values; empty if all occur once.")
    mode_count: int = Field(description="How often each mode occurs (1 = no repeats).")
    min: float
    max: float
    range: float
    ib: IbConventions
    interpolated: InterpolatedConventions
    class_width: float | None = Field(
        description="The class width asked for; null when it was chosen automatically."
    )
    grouped: GroupedData
    scale: float
    shift: float
    transformed: TransformStats = Field(
        description="Statistics of y = a x + b, recomputed from the transformed data."
    )
    predicted: TransformStats = Field(
        description="The same statistics predicted by the transformation rules from the "
        "original ones (mean -> a mean + b, sigma -> |a| sigma, and so on)."
    )
    checks: list[ValidationCheck]
    method_note: str
    metadata: RunMetadata
