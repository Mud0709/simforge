"""Each per-run check of the intervention model (Track A, A3) can fail.

The plan asks for a corrupted result to show every check is live: a check that cannot fail
proves nothing. Each test takes a real run on the plan's defaults (Qd = 1000 - 50P,
Qs = -200 + 100P, P* = 8, Q* = 600), confirms the check passes, then feeds the check a value
off by far more than its rounding bound (about 1e-11 here) and expects a failure.
"""

from __future__ import annotations

from typing import Any

from simforge.foundations.economy.intervention import model
from simforge.foundations.economy.intervention.schemas import InterventionInputs

A, B, C, D = 1000.0, 50.0, -200.0, 100.0
SP, SQ = 20.0, 1000.0  # generous price and quantity scales for the defaults


def run(iv: dict[str, Any]) -> Any:
    x = InterventionInputs(
        demand_intercept=A, demand_slope=B, supply_intercept=C, supply_slope=D, intervention=iv
    )
    return model.run(x)


def check(r: Any, check_id: str) -> Any:
    return next(c for c in r.checks if c.id == check_id)


def test_every_check_passes_on_the_defaults() -> None:
    for iv in (
        {"kind": "tax", "per_unit": 3, "levied_on": "sellers"},
        {"kind": "subsidy", "per_unit": 3, "levied_on": "buyers"},
        {"kind": "price_ceiling", "price": 6},
        {"kind": "price_floor", "price": 10},
    ):
        assert all(c.passed is True for c in run(iv).checks), iv


def test_loss_check_fails_on_a_wrong_deadweight_loss() -> None:
    r = run({"kind": "tax", "per_unit": 3, "levied_on": "sellers"})
    bad = r.after.model_copy(update={"deadweight_loss": r.after.deadweight_loss + 1e-6})
    c = model._loss_check(A, B, C, D, 600.0, bad, 500.0, 500.0, SP, SQ, 150.0)
    assert c.passed is False


def test_levy_check_fails_when_the_sides_disagree() -> None:
    c = model._levy_check((10.0, 7.0, 500.0), (10.0 + 1e-6, 7.0, 500.0), B, D, SP, SQ)
    assert c.passed is False
    assert model._levy_check((10.0, 7.0, 500.0), (10.0, 7.0, 500.0), B, D, SP, SQ).passed


def test_share_check_fails_on_a_wrong_share() -> None:
    assert model._share_check(2 / 3, B, D, SP, 3.0).passed is True
    assert model._share_check(2 / 3 + 1e-6, B, D, SP, 3.0).passed is False


def test_excess_check_fails_when_the_long_side_is_traded() -> None:
    r = run({"kind": "price_ceiling", "price": 6})
    assert check(r, "shortage_or_surplus").passed is True
    bad = r.after.model_copy(update={"quantity_traded": r.after.quantity_demanded})
    c = model._excess_check(A, B, C, D, 8.0, 6.0, bad, SQ, True)
    assert c.passed is False
