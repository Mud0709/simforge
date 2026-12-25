"""Fiscal policy against values worked by hand, a round-by-round sum and exact fractions."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import random
from fractions import Fraction
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.foundations.economy.fiscal_policy import model
from simforge.foundations.economy.fiscal_policy.schemas import FiscalPolicyInputs

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def close(x: float) -> Any:
    return pytest.approx(x, rel=TIGHT, abs=0)


def policy(**kw: Any) -> Any:
    return model.run(FiscalPolicyInputs(**kw)).result


def test_more_spending_by_hand() -> None:
    # On the rising part of supply, output is halfway between 900 and spending at a price level
    # of 80: (900 + 970)/2 and (900 + 1010)/2.
    r = policy()
    assert (r.before.output, r.after.output) == (935, 955)
    assert (r.before.price_level, r.after.price_level) == (87, 91)
    # A deficit of 10, 40 more spent, and 25% of the 20 of extra output comes back as tax.
    assert (r.budget_before, r.budget_after) == (-10, -45)
    # Spending at a price level of 100 is 130 short of potential.
    assert r.closing_spending == close(130)
    assert policy(government_change=130).after.output == close(1000)


def test_the_multiplier_by_hand() -> None:
    # 1/(0.10 + 0.25 + 0.15) = 2.
    r = policy(rounds="all")
    assert r.multiplier == close(2)
    assert r.spending_change == close(80)
    assert r.after.output == close((900 + 1050) / 2)
    assert r.closing_spending == close(65)


def test_a_tax_cut_is_weaker_than_the_same_spending() -> None:
    # Of $100 left after tax, 15 parts of 75... : saved 10 and imported 15 out of 75, so 50/75.
    r = policy(government_change=0, tax_change=-30)
    assert r.from_taxes == close(20)
    # The balanced budget: $30 more of both still adds 30 − 20 = 10.
    assert policy(government_change=30, tax_change=30).spending_change == close(10)


def test_crowding_out() -> None:
    half = policy(crowding_out=50)
    assert half.investment_change == -20
    assert half.spending_change == 20
    none_left = policy(crowding_out=100)
    assert none_left.spending_change == 0
    assert none_left.closing_spending is None
    # −60 + 70 × 65/70 − 5 is 0, which floats miss by 1e-14.
    none = policy(
        saved=0, imported=5, taxed=30, government_change=-60, tax_change=-70, crowding_out=50
    )
    assert none.first_round == 0
    # Paid for by taxes, nothing is borrowed, so nothing is crowded out.
    assert policy(crowding_out=100, tax_change=40).investment_change == 0


def test_against_rounds_and_fractions() -> None:
    rng = random.Random(3)
    ran = 0
    while ran < 200:
        kw = {
            "rounds": rng.choice(["first", "all"]),
            "supply_model": rng.choice(["keynesian", "neoclassical"]),
            "government_change": rng.randint(-80, 120),
            "tax_change": rng.randint(-80, 80),
            "saved": rng.randint(0, 40),
            "taxed": rng.randint(0, 40),
            "imported": rng.randint(0, 20),
            "crowding_out": rng.choice([0, rng.randint(0, 99)]),
            "spending": rng.randint(800, 1100),
        }
        try:
            out = model.run(FiscalPolicyInputs(**kw))  # type: ignore[arg-type]
        except ValidationError:
            continue
        ran += 1
        assert all(c.passed for c in out.checks), (kw, out.checks)
        r = out.result
        g, t = Fraction(kw["government_change"]), Fraction(kw["tax_change"])
        leaks = [Fraction(kw[k], 100) for k in ("saved", "taxed", "imported")]
        home = 1 - sum(leaks)
        # One dollar left after tax, followed by hand: it is split as the untaxed part of income.
        first = g - t * home / (1 - leaks[1]) - Fraction(kw["crowding_out"], 100) * (g - t)
        scale = float(abs(g) + abs(t)) or 1.0
        assert r.first_round == pytest.approx(float(first), abs=TIGHT * scale)
        total, spent = Fraction(0), first
        for _ in range(1 if kw["rounds"] == "first" else 2000):  # 0.95^2000 is below 1e-44
            total += spent
            spent = Fraction(float(spent * home))
        assert r.spending_change == pytest.approx(float(total), abs=1e-11 * scale)


def test_policies_that_make_no_sense_are_refused() -> None:
    for kw, words in (
        ({"saved": 50, "taxed": 40, "imported": 20}, r"\$110 of each extra \$100"),
        ({"rounds": "all", "saved": 1, "taxed": 1, "imported": 1}, "hardly ever fade"),
        ({"government_change": -300}, "can't cut more"),
        ({"tax_change": -300}, "can't be cut by more"),
        ({"government_change": 1e6}, "less than or equal to 100000"),
    ):
        with pytest.raises(ValidationError, match=words):
            FiscalPolicyInputs(**kw)  # type: ignore[arg-type]
