"""A shared base for the request models of the IB Foundations physics modules.

Subnormal numbers (0 < |x| < 2.2e-308, ``sys.float_info.min``) carry fewer than 53 bits of
precision, and the relative scales of the per-run checks built from them underflow to 0: an
input such as u1 = 5e-324 m/s gave a false check failure, and a launch angle of 5e-324 degrees
a 500 (found 2026-12-10). No classroom quantity is that small, so they are refused at the
boundary; 0 itself stays allowed.
"""

from __future__ import annotations

import sys
from typing import Any

from pydantic import ValidationInfo, field_validator

from simforge.core.schemas import StrictModel

SMALLEST_NORMAL = sys.float_info.min  # 2.2250738585072014e-308


class FoundationsInput(StrictModel):
    """A request model whose float fields must be 0 or at least ``SMALLEST_NORMAL`` in size."""

    @field_validator("*", mode="after")
    @classmethod
    def _no_subnormals(cls, value: Any, info: ValidationInfo) -> Any:
        if isinstance(value, float) and 0 < abs(value) < SMALLEST_NORMAL:
            raise ValueError(
                f"{info.field_name} = {value:.3g} is too close to 0 to compute with; use 0, or "
                f"a value at least {SMALLEST_NORMAL:.3g} in size"
            )
        return value
