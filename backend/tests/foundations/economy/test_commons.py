"""Common pool resources against values worked by hand, exact fractions and a plain step solver."""

from __future__ import annotations

import random
from fractions import Fraction
from typing import Any

import pytest

from simforge.foundations.economy.commons import model
from simforge.foundations.economy.commons.schemas import CommonsInputs

TIGHT = 1e-12  # a few rounded operations on numbers of similar size lose far less


def run(**kw: Any) -> Any:
    return model.run(CommonsInputs(**kw))


def test_the_default_by_hand() -> None:
    # A boat earns 2000 x 1% of the fish and costs 8000, so it breaks even at 400 t. There
    # 0.4 x 400 x 0.6 = 96 t are born a year, and one boat catches 4 t: 24 boats.
    r = run().result
    assert (r.free.boats, r.free.fish, r.free.catch) == pytest.approx((24, 400, 96), rel=TIGHT)
    assert r.free.surplus == pytest.approx(0, abs=1e-6)
    # Half the boats: 700 t left, 7 t each, 84 t sold for 168,000 against a cost of 96,000.
    assert (r.best.boats, r.best.fish, r.best.catch) == pytest.approx((12, 700, 84), rel=TIGHT)
    assert r.best.surplus == pytest.approx(72_000, rel=TIGHT)
    assert not r.policy_bites


def test_a_limit_and_the_right_tax_reach_the_best_number() -> None:
    limit = run(policy="limit", licences=12).result
    assert limit.settled.surplus == pytest.approx(72_000, rel=TIGHT)
    # With 12 boats a boat catches 7 t, worth 14,000. That leaves 6000 for the tax to take.
    tax = run(policy="tax", tax=6000).result
    assert tax.best_tax == pytest.approx(6000, rel=TIGHT)
    assert tax.settled.boats == pytest.approx(12, rel=TIGHT)


def test_policies_that_do_nothing_or_everything() -> None:
    loose = run(policy="limit", licences=30).result
    assert loose.settled == loose.free
    assert not loose.policy_bites
    closed = run(policy="limit", licences=0)
    assert (closed.result.settled.boats, closed.result.settled.fish) == (0, 1000)
    assert set(closed.lines[0].y) == {1000.0}
    assert run(policy="tax", tax=20_000).result.settled.boats == 0
    dear = run(boat_cost=25_000).result
    assert (dear.free.boats, dear.best.boats, dear.best_tax) == (0, 0, 0)


def test_the_best_number_on_many_grounds() -> None:
    """Searched in exact fractions: no other number of boats has a larger surplus."""
    rng = random.Random(7)
    for _ in range(60):
        kw = {
            "price": rng.uniform(100, 9000),
            "boat_cost": rng.uniform(100, 20_000),
            "fish_at_first": rng.uniform(100, 9000),
            "growth": rng.uniform(5, 150),
            "catch_share": rng.uniform(0.1, 5),
        }
        out = run(**kw)
        assert all(c.passed for c in out.checks), kw
        p, c, k = (Fraction(kw[n]) for n in ("price", "boat_cost", "fish_at_first"))
        g, q = Fraction(kw["growth"]) / 100, Fraction(kw["catch_share"]) / 100

        def surplus(
            boats: Fraction,
            p: Fraction = p,
            c: Fraction = c,
            k: Fraction = k,
            g: Fraction = g,
            q: Fraction = q,
        ) -> Fraction:
            return p * q * boats * k * (1 - q * boats / g) - c * boats

        best = Fraction(out.result.best.boats)
        top = surplus(best)
        assert float(top) == pytest.approx(out.result.best.surplus, rel=1e-9, abs=1e-6)
        slack = abs(top) / 10**12 + Fraction(1, 10**6)
        for i in range(101):
            assert surplus(g / q * i / 100) <= top + slack


def test_the_road_against_small_plain_steps() -> None:
    """Euler's method with 60,000 steps, written here from the assumptions."""
    fish, boats, dt = 1000.0, 2.0, 1e-3
    seen = {}
    for step in range(60_001):
        if step % 10_000 == 0:
            seen[step // 1000] = (fish, boats)
        profit = 2000 * 0.01 * fish / 8000 - 1  # per $ of cost
        margin = 1 - 1 / (profit + 1)
        born = 0.4 * fish * (1 - fish / 1000)
        fish, boats = (
            fish + dt * (born - 0.01 * boats * fish),
            boats + dt * 0.3 * max(-1.0, margin) * boats,
        )
    lines = {line.id: line for line in run().lines}
    for year, (f, b) in seen.items():
        # Euler's error is of the order of dt times the rates: well under half a percent here.
        assert lines["fish"].y[4 * year] == pytest.approx(f, rel=5e-3)
        assert lines["boats"].y[4 * year] == pytest.approx(b, rel=5e-3)


@pytest.mark.parametrize(
    "kw", [{}, {"policy": "limit"}, {"policy": "tax"}, {"policy": "limit", "licences": 5}]
)
def test_the_road_ends_near_where_things_settle(kw: dict[str, Any]) -> None:
    out = run(**kw)
    lines = {line.id: line for line in out.lines}
    assert lines["fish"].y[-1] == pytest.approx(out.result.settled.fish, rel=0.03)
    assert lines["boats"].y[-1] == pytest.approx(out.result.settled.boats, rel=0.03)


def test_the_limits_of_the_inputs_finish_quickly() -> None:
    """Extreme grounds: the solver must neither stall nor return anything that isn't finite."""
    rng = random.Random(3)
    for _ in range(80):
        kw = {
            "policy": rng.choice(["none", "limit", "tax"]),
            "licences": rng.choice([0, 1, 5, 40, 10_000]),
            "tax": 10 ** rng.uniform(0, 9),
            "price": 10 ** rng.uniform(0, 6),
            "boat_cost": 10 ** rng.uniform(0, 9),
            "fish_at_first": 10 ** rng.uniform(0, 6),
            "growth": 10 ** rng.uniform(0, 2.3),
            "catch_share": 10 ** rng.uniform(-2, 1),
        }
        out = run(**kw)
        assert all(c.passed for c in out.checks), kw
        assert out.elapsed_ms < 5000  # usually under 20 ms
