"""One run of the market lab (Track A, A1) against independent references: hand-worked
values, closed forms in exact rationals, SciPy's bounded Brent maximiser and quad integration."""

from __future__ import annotations

import math
import random
from fractions import Fraction

import pytest
from pydantic import ValidationError
from scipy.integrate import quad
from scipy.optimize import minimize_scalar

from simforge.foundations.economy.market import model
from simforge.foundations.economy.market.schemas import MarketInputs, MarketRequest
from tests.approx import rel_approx

F = Fraction
U = 2.0**-53


def test_default_run_matches_the_hand_worked_example() -> None:
    # Qd = 1000 - 50P, Qs = -200 + 100P, demand +300, income 2000, h = 0.15 (plan's example).
    r = model.run(MarketRequest())
    assert (r.before.equilibrium_price, r.before.equilibrium_quantity) == (8.0, 600.0)
    assert (r.after.equilibrium_price, r.after.equilibrium_quantity) == (10.0, 800.0)
    assert r.after.consumer_surplus == 6400.0
    assert r.after.producer_surplus == 3200.0
    assert r.at_price.situation == "equilibrium"
    assert r.at_price.excess_demand == 0.0
    e = r.demand_elasticity
    assert e is not None
    # P 10 -> 11, Q 800 -> 750; every value below is a short decimal, so these are near-exact
    # (relative 4u covers the few roundings of 1.1 and the divisions).
    assert e.ped_ib == rel_approx(-0.625, 4 * U)
    assert e.ped_ib_reverse == rel_approx(-11 / 15, 8 * U)
    assert e.band == "inelastic"
    assert e.revenue_change == rel_approx(250.0, 8 * U)  # 8250 - 8000: inelastic, rises
    assert e.unit_elastic_price == 13.0
    assert e.max_revenue == 8450.0
    i = r.income_elasticity
    assert i is not None
    # +10% income: +0.15 * 200 = 30 units on 800: YED = (30/800)/0.1 = 0.375, a necessity.
    assert i.yed == rel_approx(0.375, 8 * U)
    assert i.band == "necessity"
    s = r.supply_elasticity
    assert s is not None
    assert s.pes_ib == rel_approx(1.25, 8 * U)
    assert s.band == "elastic"
    assert all(c.passed is not False for c in r.checks)
    assert {c.id for c in r.checks} == {
        "market_clears",
        "ped_ib_equals_point",
        "revenue_rule",
        "pes_ib_equals_point",
    }


def test_shortage_and_surplus() -> None:
    below = model.run(MarketRequest(price_gap=-4.0))  # P = 6: Qd 1000, Qs 400
    assert below.at_price.situation == "shortage"
    assert below.at_price.excess_demand == 600.0
    assert below.at_price.quantity_traded == 400.0
    above = model.run(MarketRequest(price_gap=4.0))  # P = 14: Qd 600, Qs 1200
    assert above.at_price.situation == "surplus"
    assert above.at_price.excess_demand == -600.0
    assert above.at_price.quantity_traded == 600.0


def test_undefined_elasticities_are_null_with_a_reason() -> None:
    # P = 25 and 27.5 on new demand (choke 26): nothing demanded at P1.
    r = model.run(MarketRequest(price_gap=15.0))
    assert r.demand_elasticity is None
    assert r.demand_elasticity_note
    assert r.summary.ped_ib is None
    assert r.summary.revenue_change is None
    assert r.supply_elasticity is not None
    # P = 1 is below supply's start price 2: PES undefined, PED defined.
    r = model.run(MarketRequest(price_gap=-9.0))
    assert r.supply_elasticity is None
    assert r.supply_elasticity_note
    assert r.demand_elasticity is not None


def _random_inputs(rng: random.Random) -> MarketInputs:
    while True:
        try:
            return MarketInputs(
                demand_intercept=rng.uniform(1, 1e6),
                demand_slope=10 ** rng.uniform(-3, 3),
                supply_intercept=rng.uniform(-1e6, 1e6),
                supply_slope=10 ** rng.uniform(-3, 3),
                demand_shift=rng.uniform(-1e5, 1e5),
                supply_shift=rng.uniform(-1e5, 1e5),
                price_gap=0.0,
                price_change_pct=rng.choice([-1, 1]) * rng.uniform(0.1, 50),
                income=rng.uniform(1, 1e6),
                income_effect=rng.uniform(-1, 1),
                income_change_pct=rng.uniform(0.1, 50),
            )
        except ValidationError:
            continue


def test_random_runs_agree_with_exact_closed_forms() -> None:
    # Reference: the closed forms evaluated in exact rationals from the same float inputs,
    # written here independently of the core. Tolerance: each value is a few correctly
    # rounded operations of well-conditioned terms, except P* = (a - c)/(b + d) whose
    # subtraction can cancel; the bound below is 8u times the condition number.
    rng = random.Random(3)
    for _ in range(300):
        x = _random_inputs(rng)
        r = model.run(x)
        a, c = F(x.demand_intercept) + F(x.demand_shift), F(x.supply_intercept) + F(x.supply_shift)
        b, d = F(x.demand_slope), F(x.supply_slope)
        p = (a - c) / (b + d)
        q = (a * d + b * c) / (b + d)
        cond_p = (abs(a) + abs(c)) / abs(a - c)
        cond_q = (abs(a * d) + abs(b * c)) / abs(a * d + b * c)
        assert r.after.equilibrium_price == rel_approx(float(p), float(16 * U * cond_p))
        assert r.after.equilibrium_quantity == rel_approx(
            float(q), float(16 * U * (cond_p + cond_q))
        )
        assert all(ch.passed is not False for ch in r.checks), [ch.id for ch in r.checks]


@pytest.mark.parametrize(("a", "b"), [(1000.0, 50.0), (1300.0, 50.0), (7.5, 0.003), (1e6, 999.0)])
def test_revenue_peak_matches_brent(a: float, b: float) -> None:
    # SciPy's bounded Brent maximiser is an independent method. Near a maximum TR changes with
    # the square of the price error, so rounding of order u*TR hides price errors of order
    # sqrt(u) relative: the price tolerance is 1e-7 relative (about sqrt(u) = 1e-8 with margin
    # for Brent's own xatol). The peak value is compared to a few u.
    r = model.run(
        MarketInputs(
            demand_intercept=a,
            demand_slope=b,
            supply_intercept=0.0,
            supply_slope=1.0,
            demand_shift=0.0,
            price_change_pct=-10.0,
        )
    )
    e = r.demand_elasticity
    assert e is not None
    choke = a / b
    found = minimize_scalar(
        lambda p: -(p * (a - b * p)),
        bounds=(0, choke),
        method="bounded",
        options={"xatol": 1e-12 * choke},
    )
    assert e.unit_elastic_price == rel_approx(found.x, 1e-7)
    assert e.max_revenue == rel_approx(-found.fun, 8 * U)


def test_surpluses_match_numerical_integration() -> None:
    # quad on the clamped curves (points= marks the kinks), independent of the core's triangle
    # and trapezium formulas. quad's own error estimate is about 1e-10 relative on these smooth
    # pieces; 1e-9 relative leaves a margin.
    x = MarketInputs(supply_intercept=150.0)  # c > 0: the trapezium case
    r = model.run(x)
    a, c = x.demand_intercept + x.demand_shift, x.supply_intercept + x.supply_shift
    b, d = x.demand_slope, x.supply_slope
    p, choke = r.after.equilibrium_price, r.after.choke_price
    cs, _ = quad(lambda t: max(a - b * t, 0.0), p, choke)
    pmin = max(-c / d, 0.0)
    ps, _ = quad(lambda t: max(c + d * t, 0.0), pmin, p)
    assert r.after.consumer_surplus == rel_approx(cs, 1e-9)
    assert r.after.producer_surplus == rel_approx(ps, 1e-9)


def test_ib_vs_point_bound_holds_for_the_smallest_change() -> None:
    # The refused-below limit 0.1%: check C2 must still pass (its bound scales with 1/|r|).
    for pct in (0.1, -0.1, 0.1000001):
        r = model.run(
            MarketInputs(
                price_change_pct=pct,
                demand_intercept=987654.321,
                demand_slope=0.0123,
                supply_intercept=-5.5,
            )
        )
        assert all(ch.passed is not False for ch in r.checks)


@pytest.mark.parametrize(
    "bad",
    [
        {"price_change_pct": 0.0},
        {"price_change_pct": 0.05},
        {"income_change_pct": -0.01},
        {"demand_slope": 0.0},
        {"supply_slope": -1.0},
        {"income": 0.0},
        {"demand_intercept": math.inf},
        {"demand_intercept": math.nan},
        {"supply_intercept": 2000.0, "demand_shift": 0.0},  # supply starts above the choke price
        {"demand_shift": -1000.0},  # demand intercept 0 after the shift
        {"price_gap": -10.0},  # the examined price would be 0
        {"price_change_pct": -60.0},
        {"income": 5e-324},  # a subnormal income: Y(1 + s) would round back to Y
        {"demand_intercept": 1e-320, "supply_intercept": -1e-320, "demand_shift": 0.0},
        {"price_gap": 26.5},  # P = 10 + 26.5, above the new choke price 26
    ],
)
def test_refusals(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        MarketRequest(**bad)


# Defaults after the shifts: P* = 10, choke price 1300/50 = 26 (worked in test_market_core.py).
# The rule is on the examined price P* + gap, not the gap alone (fixed 2026-12-10: a gap of 19
# put the price at 29, above the choke price, and was accepted).
@pytest.mark.parametrize("gap", [16.5, 19.0, 20.5])
def test_an_examined_price_above_the_choke_price_is_refused(gap: float) -> None:
    with pytest.raises(ValidationError, match="above the choke price 26"):
        MarketRequest(price_gap=gap)


@pytest.mark.parametrize("gap", [15.0, 16.0])
def test_an_examined_price_up_to_the_choke_price_runs(gap: float) -> None:
    # At P = 26 exactly nothing is demanded; the elasticity is then null with a reason.
    r = model.run(MarketRequest(price_gap=gap))
    assert r.at_price.situation == "surplus"


def test_yed_bands() -> None:
    assert model.run(MarketInputs(income_effect=-0.1)).income_elasticity.band == "inferior"  # type: ignore[union-attr]
    assert model.run(MarketInputs(income_effect=0.0)).income_elasticity.band == "no income effect"  # type: ignore[union-attr]
    # h*Y/Q = 0.5 * 2000 / 800 = 1.25 > 1.
    assert model.run(MarketInputs(income_effect=0.5)).income_elasticity.band == "luxury"  # type: ignore[union-attr]
