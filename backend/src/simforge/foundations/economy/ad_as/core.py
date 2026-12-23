"""Aggregate demand and two aggregate supply curves, as straight pieces (+ - * / only).

AD: Y = A - alpha (P - 100), with A the total spending at a price level of 100.
Neoclassical: SRAS Y = Yp + beta (P - 100 - kappa); LRAS Y = Yp.
Keynesian: flat at 80 + kappa up to Yp - 100, a straight rise to 100 + kappa at Yp, then
vertical. The numbers 80 and 100 are illustrative; so are the straight pieces.
"""

from __future__ import annotations

from typing import Any, Literal

BASE = 100  # the price level at which spending A is measured
RISE = 20  # how far the Keynesian curve climbs before full employment, in index points
SPAN = 100  # over how much output it climbs

Region = Literal["spare", "bottleneck", "full"]


def spending(total: Any, alpha: Any, price: Any) -> Any:
    """Output demanded at a price level."""
    return total - alpha * (price - BASE)


def neoclassical(total: Any, alpha: Any, beta: Any, potential: Any, kappa: Any) -> tuple[Any, Any]:
    """(P, Y) where AD meets SRAS."""
    x = (total - potential + beta * kappa) / (alpha + beta)
    return BASE + x, total - alpha * x


def long_run_price(total: Any, alpha: Any, potential: Any) -> Any:
    """The price level where AD meets LRAS."""
    return BASE + (total - potential) / alpha


def keynesian(total: Any, alpha: Any, potential: Any, kappa: Any) -> tuple[Any, Any, Region]:
    """(P, Y, part of the curve) where AD meets the Keynesian AS curve."""
    floor = BASE - RISE + kappa
    start = potential - SPAN
    flat = spending(total, alpha, floor)
    if flat <= start:
        return floor, flat, "spare"
    if spending(total, alpha, BASE + kappa) >= potential:
        return long_run_price(total, alpha, potential), potential, "full"
    slope = alpha * RISE / SPAN
    output = (flat + slope * start) / (1 + slope)
    return floor + (output - start) * RISE / SPAN, output, "bottleneck"
