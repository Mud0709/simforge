"""Market power against values worked by hand and a search over every output."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.foundations.economy.market_power import model
from simforge.foundations.economy.market_power.schemas import MarketPowerInputs

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def close(x: float) -> Any:
    return pytest.approx(x, rel=TIGHT, abs=0)


def firm(**kw: Any) -> Any:
    return model.run(MarketPowerInputs(**kw)).result


def test_a_monopoly_by_hand() -> None:
    # MR = 20 − 0.24Q and MC = 4 + 0.08Q meet at Q = 50, where P = 14 and both are 8.
    r = firm()
    assert r.quantity == close(50)
    assert (r.price, r.marginal_revenue, r.marginal_cost) == (close(14), close(8), close(8))
    # Cost 200 + 200 + 100, so AC = 10 and the profit is 4 × 50.
    assert (r.average_cost, r.profit, r.profit_kind) == (close(10), close(200), "abnormal")
    # P = MC at Q = 80, P = 10.4. The triangle: (14 − 8) × 30 ÷ 2.
    assert (r.best_quantity, r.best_price, r.welfare_loss) == (close(80), close(10.4), close(90))
    assert r.elasticity == close(14 / 0.12 / 50)
    # Its price stays where it is, whatever others would like to do.
    assert firm(horizon="long") == r


def test_a_price_limit() -> None:
    # At 11, buyers want 75 and the last one costs 10 to make.
    r = firm(rule="cap", price_cap=11)
    assert r.capped
    assert (r.quantity, r.profit, r.shortage) == (close(75), close(100), 0)
    # At the best price the welfare loss is gone.
    best = firm(rule="cap", price_cap=10.4)
    assert best.quantity == close(80)
    assert best.welfare_loss == pytest.approx(0, abs=1e-9)
    # Below that it stops where MC = 9, at 62.5, and buyers want 91.7.
    low = firm(rule="cap", price_cap=9)
    assert (low.quantity, low.shortage) == (close(62.5), close(11 / 0.12 - 62.5))
    assert low.profit_kind == "loss"
    # A limit above its price changes nothing, and one below its first cost stops it.
    assert firm(rule="cap", price_cap=15) == firm()
    assert firm(rule="cap", price_cap=3).quantity == 0


def test_perfect_competition() -> None:
    # 12 = 4 + 0.08Q at Q = 100; cost 200 + 400 + 400.
    r = firm(market="perfect")
    assert (r.quantity, r.profit, r.welfare_loss) == (close(100), close(200), 0)
    # The lowest average cost, 4 + 2√(200 × 0.04), at Q = √(200/0.04).
    long = firm(market="perfect", horizon="long")
    assert long.price == close(4 + 2 * math.sqrt(8))
    assert long.quantity == close(math.sqrt(5000))
    assert (long.profit, long.profit_kind) == (0, "normal")
    assert firm(market="perfect", market_price=9).profit_kind == "loss"
    shut = firm(market="perfect", market_price=3)
    assert (shut.quantity, shut.profit) == (0, -200)


def test_monopolistic_competition_in_the_long_run() -> None:
    r = firm(market="monopolistic", horizon="long")
    assert (r.profit, r.profit_kind) == (0, "normal")
    # Demand touches average cost: same height (above) and same slope, −b = d − F/Q².
    assert 0.04 - 200 / r.quantity**2 == close(-0.12)
    # Less than the output with the lowest average cost: spare capacity.
    assert r.quantity < math.sqrt(200 / 0.04)


def test_against_a_search_over_every_output() -> None:
    rng = random.Random(4)
    for _ in range(150):
        kw = {
            "market": rng.choice(["monopoly", "monopolistic", "perfect"]),
            "rule": rng.choice(["none", "cap"]),
            "price_cap": rng.uniform(3, 25),
            "market_price": rng.uniform(1, 40),
            "top_price": rng.uniform(12, 50),
            "demand_slope": 10 ** rng.uniform(-2, 0),
            "first_cost": rng.uniform(0, 11),
            "cost_rise": 10 ** rng.uniform(-3, 0),
            "fixed_cost": 10 ** rng.uniform(0, 3),
        }
        out = model.run(MarketPowerInputs(**kw))  # type: ignore[arg-type]
        assert all(c.passed for c in out.checks), (kw, out.checks)
        r = out.result
        a, b, c, d = (kw[k] for k in ("top_price", "demand_slope", "first_cost", "cost_rise"))
        q = np.linspace(0, max(3 * r.quantity, 1.0), 300_001)
        if kw["market"] == "perfect":
            each = np.full_like(q, kw["market_price"])
        else:
            each = a - b * q
            if kw["market"] == "monopoly" and kw["rule"] == "cap":
                each = np.minimum(each, kw["price_cap"])
        profit = each * q - (kw["fixed_cost"] + c * q + d * q * q)
        size = r.revenue + r.total_cost
        assert profit.max() == pytest.approx(r.profit, abs=1e-8 * size), kw
        if kw["market"] != "perfect":
            # The welfare lost, added up in thin slices of value minus cost.
            span = np.linspace(r.quantity, r.best_quantity, 2001)
            lost = np.trapezoid(a - b * span - c - 2 * d * span, span)
            assert r.welfare_loss == pytest.approx(lost, abs=1e-9 * size), kw


def test_a_product_nobody_would_pay_for_is_refused() -> None:
    with pytest.raises(ValidationError, match="nobody would pay more"):
        MarketPowerInputs(top_price=4)
    MarketPowerInputs(top_price=4, market="perfect")  # not used there
    MarketPowerInputs(top_price=4, market="monopolistic", horizon="long")
