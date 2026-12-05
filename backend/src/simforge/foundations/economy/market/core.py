"""The arithmetic of a competitive market with straight-line demand and supply (IB Econ 2.1-2.6).

Demand: Qd = a - bP.  Supply: Qs = c + dP.  (a, c in units of the good per period; b, d in
units per currency unit of price; b, d > 0.)

Every function uses only + - * /, min and max, and no float literals, so the same code runs on
floats (the app) and on ``fractions.Fraction`` (the tests, where the identities hold exactly).
A quantity is never negative: above the choke price nothing is bought, and below the price
where the supply line starts nothing is sold (the curves end at the axes, as on an IB diagram).
"""

from __future__ import annotations

from typing import Any

# Any number type that supports + - * / and comparison (float or Fraction).
Num = Any


def quantity_demanded(a: Num, b: Num, p: Num) -> Num:
    """Qd at price p, never below 0."""
    return max(a - b * p, 0 * a)


def quantity_supplied(c: Num, d: Num, p: Num) -> Num:
    """Qs at price p, never below 0."""
    return max(c + d * p, 0 * c)


def equilibrium(a: Num, b: Num, c: Num, d: Num) -> tuple[Num, Num]:
    """(P*, Q*) where the two straight lines cross: a - bP = c + dP."""
    p = (a - c) / (b + d)
    q = (a * d + b * c) / (b + d)
    return p, q


def choke_price(a: Num, b: Num) -> Num:
    """The price at which quantity demanded falls to 0 (where demand meets the price axis)."""
    return a / b


def supply_start_price(c: Num, d: Num) -> Num:
    """The lowest price at which anything is supplied: -c/d, or 0 if the line starts above 0."""
    return max(-c / d, 0 * c)


def consumer_surplus(a: Num, b: Num, p_star: Num, q_star: Num) -> Num:
    """The triangle under demand and above P*, from Q = 0 to Q*."""
    return (choke_price(a, b) - p_star) * q_star / 2


def producer_surplus(c: Num, d: Num, p_star: Num, q_star: Num) -> Num:
    """The area above supply and below P*: a trapezium (exact for a straight line).

    It runs from the supply line's start price to P*; when c > 0 the start price is 0 and the
    shape includes a rectangle, because the first c units are assumed to cost nothing to supply.
    """
    p_min = supply_start_price(c, d)
    return (p_star - p_min) * (quantity_supplied(c, d, p_min) + q_star) / 2


def proportional_change(old: Num, new: Num) -> Num:
    """(new - old) / old: the IB "percentage change" divided by 100."""
    return (new - old) / old


def ib_elasticity(q0: Num, q1: Num, x0: Num, x1: Num) -> Num:
    """The IB formula %dQ / %dX, with both changes measured from the starting values."""
    return proportional_change(q0, q1) / proportional_change(x0, x1)


def midpoint_elasticity(q0: Num, q1: Num, x0: Num, x1: Num) -> Num:
    """Changes measured from the averages, so the answer is the same in either direction."""
    return ((q1 - q0) / (q0 + q1)) / ((x1 - x0) / (x0 + x1))


def point_price_elasticity(slope: Num, p: Num, q: Num) -> Num:
    """(dQ/dP)(P/Q) at one point: -bP/Q for demand (slope = -b), dP/Q for supply."""
    return slope * p / q


def total_revenue(p: Num, q: Num) -> Num:
    """TR = P x Q (the rectangle under the demand curve at that price)."""
    return p * q


def unit_elastic_price(a: Num, b: Num) -> Num:
    """The midpoint of the demand line, P = a/(2b), where |PED| = 1 and TR is largest."""
    return a / (2 * b)


def max_revenue(a: Num, b: Num) -> Num:
    """The largest total revenue on the demand line, a^2/(4b)."""
    return a * a / (4 * b)
