"""The shape shared by the later IB Foundations modules (Track A), used in all three labs.

A module supplies its inputs, a typed ``result``, the headline ``summary`` stored in the
experiment log, the lines of its graph and its checks; everything else a page shows (equations,
assumptions, units, how it was computed) has the same place in every response.
"""

from __future__ import annotations

import math
import sys
import time
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal

from pydantic import Field, ValidationInfo, field_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation

EPS = 2.0**-52
ROUNDING = 64 * EPS  # about 1.4e-14 of a stated scale: room for a few dozen rounded operations
SMALLEST_NORMAL = sys.float_info.min

#: A float that refuses true/false (integers such as 6 are still read as 6.0).
Num = Annotated[float, Field(strict=True)]


class KitInputs(StrictModel):
    """Inputs whose floats must be 0 or large enough to be held at full precision."""

    @field_validator("*", mode="after")
    @classmethod
    def _no_subnormals(cls, value: Any, info: ValidationInfo) -> Any:
        for v in value if isinstance(value, list) else [value]:
            if isinstance(v, float) and 0 < abs(v) < SMALLEST_NORMAL:
                raise ValueError(
                    f"{info.field_name} = {v:.3g} is too close to 0 to compute with; use 0, or a "
                    f"value at least {SMALLEST_NORMAL:.3g} in size"
                )
        return value


class Line(StrictModel):
    """One line, set of points or outline of an area on a module's graph."""

    id: str = Field(description="Stable name; the page picks the colour and style by it.")
    label: str = Field(description="What the legend says.")
    x: list[float]
    y: list[float]


class KitResponse(StrictModel):
    """What every module returns; each adds its own parameters, result and summary."""

    model: ModelInfo
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    lines: list[Line]
    checks: list[ValidationCheck]
    notes: list[str] = Field(description="What a reader must know about this run.")
    method_note: str
    metadata: RunMetadata


@dataclass(frozen=True, slots=True)
class KitRun[Result: StrictModel, Summary: StrictModel]:
    result: Result
    summary: Summary
    lines: list[Line]
    checks: list[ValidationCheck]
    elapsed_ms: float
    notes: list[str] = field(default_factory=list)


def clock() -> float:
    """Milliseconds, for timing a run."""
    return time.perf_counter() * 1e3


def check(
    check_id: str,
    label: str,
    a: float,
    b: float,
    scale: float,
    note: str,
    *,
    allowance: float = ROUNDING,
    kind: Literal["exact_identity", "numerical_diagnostic"] = "exact_identity",
) -> ValidationCheck:
    """|a - b| as a fraction of ``scale``, against ``allowance``."""
    gap = abs(a - b)
    value = gap / scale if scale > 0 else (0.0 if gap == 0 else math.inf)
    return ValidationCheck(
        id=check_id,
        label=label,
        value=value if math.isfinite(value) else 1e300,
        threshold=allowance,
        passed=value <= allowance,
        kind=kind,
        note=f"{note} The gap is relative to the size of the numbers it is made of.",
    )
