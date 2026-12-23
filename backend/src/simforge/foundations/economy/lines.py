"""Straight-line demand and supply for the Economics modules built on E1 (Qd = a - bP, Qs = c + dP).

Here supply starts at a price of 0 or more (c <= 0), as on an IB diagram, so every area is a
triangle or a trapezium. Only + - * /, min and max, with no float literals, so the tests can run
the same code on ``fractions.Fraction``, where the identities hold exactly.
"""

from __future__ import annotations

from typing import Any, Self

from pydantic import Field, model_validator

from simforge.foundations.economy.market import core
from simforge.foundations.kit import KitInputs, Line, Num

MAX_QUANTITY = 1e6
MIN_QUANTITY = 1e-3
MIN_SLOPE = 1e-3
MAX_SLOPE = 1e3


class LinearMarket(KitInputs):
    demand_intercept: Num = Field(
        default=1000.0,
        ge=MIN_QUANTITY,
        le=MAX_QUANTITY,
        description="a in Qd = a - bP: the quantity demanded at a price of 0.",
    )
    demand_slope: Num = Field(
        default=50.0,
        ge=MIN_SLOPE,
        le=MAX_SLOPE,
        description="b in Qd = a - bP: how many fewer units are demanded per $1 on the price.",
    )
    supply_intercept: Num = Field(
        default=-200.0,
        ge=-MAX_QUANTITY,
        le=0.0,
        description="c in Qs = c + dP, 0 or below: nothing is supplied until the price "
        "passes -c/d.",
    )
    supply_slope: Num = Field(
        default=100.0,
        ge=MIN_SLOPE,
        le=MAX_SLOPE,
        description="d in Qs = c + dP: how many more units are supplied per $1 on the price.",
    )

    @model_validator(mode="after")
    def _the_market_trades(self) -> Self:
        a, b, c, d = self.curves
        _, q = core.equilibrium(a, b, c, d)
        if not q > 1e-9 * a:
            raise ValueError(
                f"nothing would be traded: supply starts at a price of {-c / d:.6g}, but no one "
                f"pays more than {a / b:.6g}; raise demand or bring the supply intercept nearer 0"
            )
        return self

    @property
    def curves(self) -> tuple[float, float, float, float]:
        return self.demand_intercept, self.demand_slope, self.supply_intercept, self.supply_slope


def value(a: Any, b: Any, q: Any) -> Any:
    """What the q-th unit is worth to its buyer: the height of the demand line."""
    return (a - q) / b


def cost(c: Any, d: Any, q: Any) -> Any:
    """What the q-th unit costs its seller: the height of the supply line."""
    return (q - c) / d


def wedge_effect(b: Any, d: Any) -> Any:
    """How far the quantity moves per $1 between the two lines: bd/(b + d)."""
    return b * d / (b + d)


def consumer_surplus(a: Any, b: Any, p: Any) -> Any:
    """The triangle under demand and above p (0 when nobody buys)."""
    return max(a / b - p, 0 * a) * core.quantity_demanded(a, b, p) / 2


def producer_surplus(c: Any, d: Any, p: Any) -> Any:
    """The triangle above supply and below p (0 when nobody sells)."""
    return max(p - (-c / d), 0 * c) * core.quantity_supplied(c, d, p) / 2


def straight(
    line_id: str, label: str, start: float, slope: float, end: float, *, below_zero: bool = False
) -> Line:
    """The line height = start + slope·Q from Q = 0 to ``end``. A price can't be negative, so the
    line is cut off where it meets the axis, unless ``below_zero``."""
    low, high = 0.0, end
    if slope != 0 and not below_zero:
        crossing = -start / slope
        if start < 0 < slope:
            low = crossing
        elif slope < 0 < start:
            high = min(end, crossing)
    n = 40
    xs = [low + (high - low) * i / n for i in range(n + 1)]
    ys = [start + slope * x if below_zero else max(start + slope * x, 0.0) for x in xs]
    return Line(id=line_id, label=label, x=xs, y=ys)


def dot(line_id: str, label: str, *points: tuple[float, float]) -> Line:
    return Line(id=line_id, label=label, x=[p[0] for p in points], y=[p[1] for p in points])
