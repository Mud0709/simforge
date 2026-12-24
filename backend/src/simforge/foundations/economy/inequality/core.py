"""Closed forms for the grouped Lorenz curve and Gini coefficient (Track A, E8).

Pure functions on Python floats, using only + - * /, abs and comparisons in a fixed order, so
every CPU gives the same bits. Groups are equal-sized; incomes must be sorted ascending.
"""

# ruff: noqa: RUF002 (maths symbols are the model's notation)

from __future__ import annotations


def total(incomes: list[float]) -> float:
    s = 0.0
    for y in incomes:
        s += y
    return s


def lorenz(incomes: list[float]) -> list[float]:
    """Y_0 = 0, Y_k = (y_1 + … + y_k)/Σy, with Y_n set to exactly 1."""
    whole = total(incomes)
    points = [0.0]
    running = 0.0
    for y in incomes[:-1]:
        running += y
        points.append(running / whole)
    points.append(1.0)
    return points


def gini_trapezium(cumulative: list[float]) -> float:
    """G = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1}) with X_k = k/n (equal widths 1/n)."""
    n = len(cumulative) - 1
    s = 0.0
    for k in range(1, n + 1):
        s += cumulative[k] + cumulative[k - 1]
    return 1.0 - s / n


def gini_mean_difference(incomes: list[float]) -> float:
    """Σ_i Σ_j |y_i − y_j| / (2 n Σy): the equal-weight form (a second code path, check C1)."""
    n = len(incomes)
    s = 0.0
    for yi in incomes:
        for yj in incomes:
            s += abs(yi - yj)
    return s / (2.0 * n * total(incomes))


def after_policy(incomes: list[float], t: float, s: float) -> tuple[list[float], float, float]:
    """Disposable incomes (1 − t)y + T, the tax revenue tΣy and the transfer T = s t Σy / n."""
    revenue = t * total(incomes)
    transfer = s * revenue / len(incomes)
    return [(1.0 - t) * y + transfer for y in incomes], revenue, transfer


def band_tax(y: float, t: float, allowance: float, higher_from: float, higher: float) -> float:
    """Tax with bands: nothing up to the allowance, then t, then the higher rate on the rest."""
    if y <= allowance:
        return 0.0
    if y <= higher_from:
        return t * (y - allowance)
    return t * (higher_from - allowance) + higher * (y - higher_from)


def after_taxes(
    incomes: list[float], taxes: list[float], s: float
) -> tuple[list[float], float, float]:
    """Disposable incomes y − tax + T, the revenue Σtax and the transfer T = s·revenue/n."""
    revenue = total(taxes)
    transfer = s * revenue / len(incomes)
    pairs = zip(incomes, taxes, strict=True)
    return [y - tax + transfer for y, tax in pairs], revenue, transfer


def gini_after_closed_form(g: float, t: float, s: float) -> float:
    """G' = G(1 − t)/(1 − t + s t): scaling keeps G, adding c multiplies it by μ/(μ + c)."""
    return g * (1.0 - t) / (1.0 - t + s * t)
