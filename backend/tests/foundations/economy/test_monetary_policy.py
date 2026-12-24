"""Monetary policy against values worked by hand, signs from theory and exact fractions."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import random
from fractions import Fraction
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.foundations.economy.monetary_policy import model
from simforge.foundations.economy.monetary_policy.schemas import MonetaryPolicyInputs

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def close(x: float) -> Any:
    return pytest.approx(x, rel=TIGHT, abs=0)


def policy(**kw: Any) -> Any:
    return model.run(MonetaryPolicyInputs(**kw)).result


def test_a_rate_cut_by_hand() -> None:
    # One point off: 20 + 30 = 50 more spending. On the rising part of supply, output is halfway
    # between 900 and spending at a price level of 80: (900 + 970)/2 and (900 + 1020)/2.
    r = policy()
    assert (r.money_after.interest_rate, r.money_after.real_rate) == (4, 2)
    assert (r.consumption_change, r.investment_change) == (20, 30)
    assert (r.before.output, r.after.output) == (935, 960)
    assert (r.before.price_level, r.after.price_level) == (87, 92)
    # 130 short of potential at a price level of 100, so 130/50 = 2.6 points: 2.4 %.
    assert r.closing_rate == close(2.4)
    assert policy(rate_change=-2.6).after.output_gap == pytest.approx(0, abs=1e-9)


def test_more_money_finds_the_same_rate() -> None:
    # 20 more money over 20 per point: one point off the rate, as when it is set directly.
    by_money, by_rate = policy(policy="money"), policy()
    assert by_money.money_after == by_rate.money_after
    assert by_money.money_after.money == 420
    assert by_money.after == by_rate.after


def test_the_rate_stops_at_zero() -> None:
    r = policy(rate_change=-8)
    assert r.at_floor
    assert r.money_after.interest_rate == 0
    assert r.after == policy(rate_change=-5).after
    assert not policy(rate_change=-5).at_floor
    # 200 more money would need −5 %: the first 100 reach 0 and the rest is only held.
    held = policy(policy="money", money_change=200)
    assert held.at_floor
    assert (held.money_after.interest_rate, held.money_after.money) == (0, 600)
    assert held.after == r.after


def test_confidence_scales_the_effect_and_can_stop_it() -> None:
    assert policy(confidence=40).consumption_change == close(8)
    none = policy(confidence=0)
    assert none.output_change == 0
    assert none.closing_rate is None


def test_neoclassical_by_hand() -> None:
    # Spending 870 against 1000: 10x = 870 − 1000 − 5x, x = −130/15; after the cut −80/15.
    r = policy(supply_model="neoclassical")
    assert r.before.price_level == close(100 - 130 / 15)
    assert r.after.output == close(1000 - 800 / 15)
    assert r.after.long_run_price_level == close(100 - 80 / 5)


def test_a_rise_closes_an_inflationary_gap() -> None:
    kw = {"spending": 1100, "supply_model": "neoclassical"}
    r = policy(rate_change=1, **kw)
    assert r.before.output_gap > r.after.output_gap > 0
    assert r.inflation < 0
    assert r.closing_rate == close(7)
    assert policy(rate_change=2, **kw).after.output == close(1000)


def test_signs_and_the_closing_rate_on_many_economies() -> None:
    rng, ran = random.Random(4), 0
    for _ in range(500):
        kw: dict[str, Any] = {
            "supply_model": rng.choice(["keynesian", "neoclassical"]),
            "policy": rng.choice(["rate", "money"]),
            "rate_change": rng.uniform(-6, 6),
            "money_change": rng.uniform(-150, 150),
            "confidence": rng.uniform(1, 100),
            "starting_rate": rng.uniform(0, 12),
            "consumption_response": rng.uniform(0, 40),
            "investment_response": rng.uniform(1, 40),
            "spending": rng.uniform(700, 1200),
            "ad_slope": rng.uniform(1, 12),
        }
        try:
            r = MonetaryPolicyInputs(**kw)
        except ValidationError:
            continue
        ran += 1
        run = model.run(r)
        assert all(c.passed for c in run.checks), (r, run.checks)
        s = run.result
        moved = s.money_after.interest_rate - s.money_before.interest_rate
        assert s.output_change * moved <= 0
        assert s.inflation * moved <= 0
        # The rate that closes the gap, in exact fractions of the same settings.
        per_point = (
            (Fraction(r.consumption_response) + Fraction(r.investment_response))
            * Fraction(r.confidence)
            / 100
        )
        exact = (
            Fraction(r.starting_rate)
            - (Fraction(r.potential_output) - Fraction(r.spending)) / per_point
        )
        assert s.closing_rate == pytest.approx(float(exact), rel=1e-12, abs=1e-12 * 1000)
    assert ran > 250


def test_what_is_refused() -> None:
    with pytest.raises(ValidationError, match="more money than there is"):
        MonetaryPolicyInputs(policy="money", money_change=-400)
    with pytest.raises(ValidationError, match="hold any money"):
        MonetaryPolicyInputs(rate_change=20)
    with pytest.raises(ValidationError, match="output or the price level would be 0"):
        MonetaryPolicyInputs(rate_change=12, investment_response=300)
    # The other policy's setting is not used, so it can't block a run.
    MonetaryPolicyInputs(policy="rate", money_change=-400)


def test_the_response_explains_itself() -> None:
    assert model.MODEL_INFO.id == "economy.foundations.monetary_policy"
    assert model.ASSUMPTIONS
    assert model.EQUATIONS
