"""Numbers as people read them, for one-line headlines. Trailing zeros are dropped: they
would imply precision the number does not have."""

from __future__ import annotations

import math
from collections.abc import Mapping
from decimal import ROUND_HALF_UP, Decimal


def sig(x: float, digits: int = 6) -> str:
    """``digits`` significant figures; scientific notation outside [1e-3, 1e6)."""
    if not math.isfinite(x):
        return "—"
    if x == 0:
        return "0"
    if not 1e-3 <= abs(x) < 1e6:
        return exp(x, digits)
    text = repr(float(f"{x:.{digits}g}"))
    return text.removesuffix(".0")


def exp(x: float, digits: int = 2) -> str:
    """Scientific notation with ``digits`` significant figures, e.g. 2.2e-12."""
    if not math.isfinite(x):
        return "—"
    if x == 0:
        return "0"
    mantissa, exponent = f"{x:.{digits - 1}e}".split("e")
    if "." in mantissa:
        mantissa = mantissa.rstrip("0").rstrip(".")
    return f"{mantissa}e{int(exponent)}"


def words(x: float, digits: int = 3) -> str:
    """A number for a sentence: three figures, 12,300, "226 million"; tiny ones as 2.2e-12."""
    if not math.isfinite(x):
        return "—"
    x = float(f"{x:.{digits}g}")
    if x == 0:
        return "0"
    size = abs(x)
    for unit, name in ((1e12, "trillion"), (1e9, "billion"), (1e6, "million")):
        if size >= unit:
            return exp(x, digits) if size >= 1e15 else f"{x / unit:g} {name}"
    if size < 1e-3:
        return exp(x, digits)
    return f"{x:,.0f}" if size >= 1e4 else f"{x:g}"


def plus_minus(value: float, uncertainty: float) -> str:
    """A result as it is reported: the uncertainty to one figure, the value to the same place."""
    if not (math.isfinite(value) and math.isfinite(uncertainty)):
        return "—"
    if uncertainty <= 0:
        return words(value)
    # Half goes up, as in the IB rule: 2.5 is reported as 3.
    exact = Decimal(repr(uncertainty))
    u = float(exact.quantize(Decimal((0, (1,), exact.adjusted())), ROUND_HALF_UP))
    place = -math.floor(math.log10(u))
    if not (-4 < place < 7):
        return f"{exp(value, 3)} ± {exp(u, 1)}"
    return f"{round(value, place):,.{max(place, 0)}f} ± {u:,.{max(place, 0)}f}"


def duration(seconds: float) -> str:
    """A time in the largest unit that keeps it above 1: "7.68 hours", "365 days"."""
    if not math.isfinite(seconds):
        return "—"
    for unit, name in ((365.25 * 86400 * 2, "years"), (86400.0, "days"), (3600.0, "hours")):
        if seconds >= unit:
            return f"{words(seconds / (365.25 * 86400 if name == 'years' else unit))} {name}"
    return f"{words(seconds)} s"


def moved(before: float, after: float) -> str:
    """ "rose from 10 to 12", "stayed at 10": judged on the figures that are shown."""
    a, b = words(before), words(after)
    if a == b:
        return f"stayed at {a}"
    return f"{'rose' if after > before else 'fell'} from {a} to {b}"


def count(n: int, one: str) -> str:
    """ "1 row", "1,200 rows"."""
    return f"{n:,} {one}" if n == 1 else f"{n:,} {one}s"


def ends(change: float, up: str, down: str, same: str) -> str:
    """ "5 higher", "2.1 lower", or ``same`` when the shown figure is 0."""
    shown = words(abs(change))
    if shown == "0":
        return same
    return f"{shown} {up if change > 0 else down}"


_METHODS = {
    "euler": "Euler",
    "rk4": "RK4",
    "symplectic_euler": "Symplectic Euler",
    "velocity_verlet": "Velocity Verlet",
}


def fastest(orders: Mapping[str, float | None]) -> str:
    """The method whose error falls fastest as the step shrinks (the highest measured order)."""
    measured = {k: v for k, v in orders.items() if v is not None}
    if not measured:
        return f"{count(len(orders), 'method')} compared"
    best = max(measured, key=lambda k: measured[k])
    return f"{_METHODS.get(best, best)} gains most from smaller steps"
