"""The Phillips curve against values worked by hand and signs from theory."""

from __future__ import annotations

import random
from typing import Any

from simforge.foundations.economy.phillips import model
from simforge.foundations.economy.phillips.schemas import PhillipsInputs

TIGHT = 1e-12


def run(**kw: Any) -> Any:
    return model.run(PhillipsInputs(**kw))


def test_more_spending_by_hand() -> None:
    # Two points under the natural 5 % add two points to the expected 2 %.
    r = run().result
    assert (r.short.unemployment, r.short.inflation) == (3, 4)
    # Back at 5 %, with the 4 % that people now expect.
    assert (r.long.unemployment, r.long.inflation) == (5, 4)
    # Held at 3 %, each year adds another two points.
    assert r.held == [2, 4, 6, 8, 10, 12, 14]


def test_disinflation_costs_jobs_only_for_a_while() -> None:
    r = run(unemployment_wanted=6.5, expected_inflation=8, slope=2).result
    assert r.short.inflation == 5  # 8 - 2 x 1.5
    assert (r.long.unemployment, r.long.inflation) == (5, 5)


def test_dearer_production_by_hand() -> None:
    # The curve moves up by 4, and unemployment of 7 % takes 2 off: 2 + 4 - 2.
    r = run(event="cost").result
    assert (r.short.unemployment, r.short.inflation) == (7, 4)
    assert r.long == r.before
    assert r.held == []


def test_no_change_and_a_flat_curve() -> None:
    same = run(unemployment_wanted=5).result
    assert same.before == same.short == same.long
    flat = run(slope=0).result
    assert flat.short.inflation == flat.before.inflation


def test_every_point_lies_on_its_curves() -> None:
    rng = random.Random(5)
    for _ in range(300):
        kw = {
            "event": rng.choice(["demand", "cost"]),
            "natural": rng.uniform(0, 30),
            "expected_inflation": rng.uniform(-10, 100),
            "slope": rng.uniform(0, 10),
            "unemployment_wanted": rng.uniform(0, 40),
            "cost_push": rng.uniform(0, 50),
            "unemployment_cost": rng.uniform(0, 40),
        }
        out = run(**kw)
        assert all(c.passed for c in out.checks), kw
        lines = {line.id: line for line in out.lines}

        def on(line: Any, point: Any) -> bool:
            (x0, x1), (y0, y1) = line.x, line.y
            read = y0 + (y1 - y0) * (point.unemployment - x0) / (x1 - x0)
            size = abs(y0) + abs(y1) + 1
            return abs(read - point.inflation) < 1e-12 * size

        r = out.result
        assert on(lines["srpc"], r.before)
        if kw["event"] == "demand":
            # The short run is a move along the first curve; the long run is on the second one.
            assert on(lines["srpc"], r.short)
            assert on(lines["srpc_after"], r.long)
        else:
            assert on(lines["srpc_after"], r.short)
            assert on(lines["srpc"], r.long)
