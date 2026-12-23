"""IB Economics modules E4-E7 and E9 against references that do not come from the code.

Three kinds: values worked by hand (shown beside each), the same geometry in exact fractions or
by brute-force summing under the curves, and limits (no policy, no shock) that must give the
starting point back. The random cases use fixed seeds.
"""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import random
from fractions import Fraction
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.foundations.economy.ad_as import model as ad_as
from simforge.foundations.economy.ad_as.schemas import FoundationsAdAsInputs
from simforge.foundations.economy.exchange_rate import model as exchange_rate
from simforge.foundations.economy.exchange_rate.schemas import ExchangeRateInputs
from simforge.foundations.economy.externalities import model as externalities
from simforge.foundations.economy.externalities.schemas import ExternalitiesInputs
from simforge.foundations.economy.gdp import model as gdp
from simforge.foundations.economy.gdp.schemas import GdpInputs
from simforge.foundations.economy.trade import model as trade
from simforge.foundations.economy.trade.schemas import TradeInputs
from tests.approx import rel_approx

TIGHT = 1e-12  # a few dozen rounded operations on numbers of similar size lose far less


def market(rng: random.Random) -> dict[str, float]:
    return {
        "demand_intercept": rng.uniform(50, 5000),
        "demand_slope": rng.uniform(0.5, 200),
        "supply_intercept": -rng.uniform(0, 500),
        "supply_slope": rng.uniform(0.5, 200),
    }


def valid(cls: Any, make: Any, seed: int, n: int) -> list[Any]:
    """``n`` random inputs the schema accepts."""
    rng = random.Random(seed)
    out: list[Any] = []
    for _ in range(60 * n):
        try:
            out.append(cls(**make(rng)))
        except ValidationError:
            continue
        if len(out) == n:
            return out
    raise AssertionError(f"only {len(out)} of {n} random inputs were valid")


# --- E4: externalities ---------------------------------------------------------------------


def e4(**kw: Any) -> Any:
    return externalities.run(ExternalitiesInputs(**kw)).result


def test_externality_by_hand() -> None:
    # Q* = (1000·100 − 200·50)/150 = 600. $3 of harm moves it by 3 × 50·100/150 = 100, to 500.
    # Welfare loss = ½ × 3 × 100 = 150.
    r = e4()
    assert r.market.quantity == rel_approx(600, TIGHT)
    assert r.best.quantity == rel_approx(500, TIGHT)
    assert r.market.welfare_loss == rel_approx(150, TIGHT)
    assert r.best.welfare_loss == 0


@pytest.mark.parametrize("kind", ["production", "consumption"])
def test_the_right_rate_reaches_the_best_quantity(kind: str) -> None:
    taxed = e4(externality=f"negative_{kind}", policy="tax", policy_rate=3)
    assert taxed.after.quantity == rel_approx(500, TIGHT)
    assert taxed.after.welfare_loss == 0
    assert taxed.government_revenue == rel_approx(1500, TIGHT)
    # Demand at 500 is (1000 − 500)/50 = $10; supply is (500 + 200)/100 = $7.
    assert (taxed.after.buyers_pay, taxed.after.sellers_get) == (
        rel_approx(10, TIGHT),
        rel_approx(7, TIGHT),
    )
    helped = e4(externality=f"positive_{kind}", policy="subsidy", policy_rate=3)
    assert helped.after.quantity == rel_approx(700, TIGHT)
    assert helped.government_revenue == rel_approx(-2100, TIGHT)
    assert helped.after.welfare_loss == 0


def test_twice_the_right_tax_loses_as_much_as_no_tax() -> None:
    # The loss is a square of the distance from the best quantity: 100 too few = 100 too many.
    assert e4(policy="tax", policy_rate=6).after.welfare_loss == rel_approx(150, TIGHT)


def test_a_tax_makes_a_positive_externality_worse() -> None:
    r = e4(externality="positive_consumption", policy="tax", policy_rate=1)
    assert r.after.welfare_loss > r.market.welfare_loss


def test_permits() -> None:
    # 450 permits: a buyer pays (1000 − 450)/50 = 11, a seller needs (450 + 200)/100 = 6.5.
    r = e4(policy="permits", permit_quantity=450)
    assert r.permit_price == rel_approx(4.5, TIGHT)
    assert r.permit_value == rel_approx(2025, TIGHT)
    assert r.government_revenue == 0
    loose = e4(policy="permits", permit_quantity=700)
    assert (loose.binding, loose.permit_price, loose.after.quantity) == (
        False,
        0,
        loose.market.quantity,
    )


def test_welfare_loss_against_summing_thin_slices() -> None:
    # Midpoint slices are exact for a straight line, whatever their number.
    r = e4(externality="negative_consumption", external_amount=2, policy="tax", policy_rate=0.5)
    q0, q1, n = r.best.quantity, r.after.quantity, 1000
    width = (q1 - q0) / n
    total = 0.0
    for i in range(n):
        q = q0 + (i + 0.5) * width
        total += ((q + 200) / 100 - ((1000 - q) / 50 - 2)) * width
    assert r.after.welfare_loss == rel_approx(total, 1e-10)  # 1000 rounded sums


def test_externality_random_cases_pass_their_checks() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return market(rng) | {
            "externality": rng.choice(
                [
                    f"{s}_{k}"
                    for s in ("negative", "positive")
                    for k in ("production", "consumption")
                ]
            ),
            "external_amount": 10 ** rng.uniform(-3, 2),
            "policy": rng.choice(["none", "tax", "subsidy", "permits"]),
            "policy_rate": 10 ** rng.uniform(-3, 2),
            "permit_quantity": rng.uniform(1, 3000),
        }

    for r in valid(ExternalitiesInputs, make, 4, 400):
        assert all(c.passed for c in externalities.run(r).checks), r


@pytest.mark.parametrize(
    ("kw", "words"),
    [
        ({"external_amount": 18}, "less than $18"),  # 600/(100/3) = 18
        ({"externality": "positive_production", "external_amount": 13}, "at most $12"),
        ({"policy": "tax", "policy_rate": 18}, "ends all trade"),
        ({"policy": "subsidy", "policy_rate": 12.5}, "below 0"),
        ({"demand_intercept": 10, "supply_intercept": -900}, "nothing would be traded"),
        ({"supply_intercept": 5}, "less than or equal to 0"),
        ({"external_amount": True}, "valid number"),
        ({"external_amount": float("nan")}, "finite"),
        ({"policy_rate": 5e-324}, "too close to 0"),
    ],
)
def test_externality_refusals(kw: dict[str, Any], words: str) -> None:
    with pytest.raises(ValidationError, match=words.replace("$", r"\$")):
        ExternalitiesInputs(**kw)


# --- E5: the AD-AS diagram -----------------------------------------------------------------


def e5(**kw: Any) -> Any:
    return ad_as.run(FoundationsAdAsInputs(**kw)).result


def test_spare_capacity_raises_output_only() -> None:
    # Spending 730 at P = 100; at P = 80 it is 730 + 5 × 20 = 830, still below 900.
    r = e5()
    assert (r.before.output, r.before.price_level) == (830, 80)
    assert (r.after.output, r.after.price_level) == (880, 80)
    assert (r.inflation, r.after.region, r.after.output_gap) == (0, "spare", -120)


def test_the_same_spending_raises_prices_in_the_neoclassical_model() -> None:
    # 1000 + 10x = 730 − 5x gives x = −18; with 50 more, 15x = −220.
    r = e5(supply_model="neoclassical")
    assert r.before.price_level == rel_approx(82, TIGHT)
    assert r.before.output == rel_approx(820, TIGHT)
    assert r.after.price_level == rel_approx(100 - 220 / 15, TIGHT)
    assert r.after.output == rel_approx(1000 - 2200 / 15, TIGHT)
    # In the long run output is 1000, so 780 − 5x = 1000: x = −44.
    assert r.after.long_run_price_level == rel_approx(56, TIGHT)


def test_full_employment_raises_prices_only() -> None:
    # Spending 1050, then 1100, against potential 1000: 1050 − 5x = 1000 gives x = 10, then 20.
    r = e5(consumption=770)
    assert (r.before.output, r.after.output, r.after.region) == (1000, 1000, "full")
    assert r.before.price_level == rel_approx(110, TIGHT)
    assert r.after.price_level == rel_approx(120, TIGHT)
    assert r.after.output_gap == rel_approx(100, TIGHT)  # wanted at P = 100, beyond potential


def test_bottleneck_section_by_hand() -> None:
    # Spending 900 at P = 100. On the rise P = 80 + (Y − 900)/5, so
    # Y = 900 − 5((Y − 900)/5 − 20) = 1900 − Y, Y = 950.
    r = e5(consumption=570, government_change=50)
    assert r.after.region == "bottleneck"
    assert r.after.output == rel_approx(950, TIGHT)
    assert r.after.price_level == rel_approx(90, TIGHT)


def test_a_cost_shock_is_stagflation_and_fades_in_the_long_run() -> None:
    r = e5(supply_model="neoclassical", government_change=0, cost_shock=5)
    assert r.after.output < r.before.output
    assert r.after.price_level > r.before.price_level
    assert r.after.long_run_price_level == r.before.long_run_price_level


@pytest.mark.parametrize("supply", ["keynesian", "neoclassical"])
def test_no_change_changes_nothing(supply: str) -> None:
    r = e5(supply_model=supply, government_change=0)
    assert (r.output_change, r.inflation) == (0, 0)
    assert r.before == r.after


def test_ad_as_random_cases_pass_their_checks() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return {
            "supply_model": rng.choice(["keynesian", "neoclassical"]),
            "consumption": rng.uniform(100, 1200),
            "government_change": rng.uniform(-300, 300),
            "cost_shock": rng.uniform(-40, 60),
            "potential_output": rng.uniform(300, 1500),
            "potential_change": rng.uniform(-200, 300),
            "ad_slope": 10 ** rng.uniform(-0.5, 1.5),
            "sras_slope": 10 ** rng.uniform(-1, 2),
        }

    seen = set()
    for r in valid(FoundationsAdAsInputs, make, 5, 400):
        out = ad_as.run(r)
        seen.add(out.result.after.region)
        assert all(c.passed for c in out.checks), (r, out.checks)
    assert seen == {"spare", "bottleneck", "full", "short_run"}


@pytest.mark.parametrize(
    ("kw", "words"),
    [
        ({"potential_change": -950}, "potential output after"),
        ({"government_change": -1000}, "0 or less"),
        ({"supply_model": "neoclassical", "ad_slope": 0.5}, "0 or less"),
    ],
)
def test_ad_as_refusals(kw: dict[str, Any], words: str) -> None:
    with pytest.raises(ValidationError, match=words):
        FoundationsAdAsInputs(**kw)


# --- E6: exchange rates --------------------------------------------------------------------


def e6(**kw: Any) -> Any:
    return exchange_rate.run(ExchangeRateInputs(**kw)).result


def test_floating_rate_by_hand() -> None:
    # (1500 + 100)/1280 = 1.25; with 128 more wanted, 1728/1280 = 1.35: up 8 %.
    r = e6()
    assert r.rate_before == rel_approx(1.25, TIGHT)
    assert r.rate_after == rel_approx(1.35, TIGHT)
    assert r.pound_change == rel_approx(0.08, 1e-11)  # a difference of close numbers
    assert r.dollar_change == rel_approx(1.25 / 1.35 - 1, 1e-11)
    assert (r.export_price_before, r.export_price_after) == (
        rel_approx(25, TIGHT),
        rel_approx(27, TIGHT),
    )
    assert (r.import_price_before, r.import_price_after) == (
        rel_approx(40, TIGHT),
        rel_approx(50 / 1.35, TIGHT),
    )
    assert (r.bank_buys, r.reserves_change) == (0, 0)


def test_fixed_rate_by_hand() -> None:
    # 128 more pounds wanted at 1.25: the bank sells £128 m and takes in $160 m.
    r = e6(system="fixed")
    assert (r.rate_after, r.pound_change) == (r.rate_before, 0)
    assert r.bank_buys == -128
    assert r.reserves_change == rel_approx(160, TIGHT)
    assert r.market_rate_after == rel_approx(1.35, TIGHT)
    weak = e6(system="fixed", demand_shift=0, supply_shift=64)
    assert weak.bank_buys == 64
    assert weak.reserves_change == rel_approx(-80, TIGHT)


def test_exchange_rate_random_cases_pass_their_checks() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return market(rng) | {
            "demand_shift": rng.uniform(-500, 500),
            "supply_shift": rng.uniform(-500, 500),
            "system": rng.choice(["floating", "fixed"]),
        }

    for r in valid(ExchangeRateInputs, make, 6, 400):
        assert all(c.passed for c in exchange_rate.run(r).checks), r


def test_exchange_rate_refusals() -> None:
    with pytest.raises(ValidationError, match="smaller shifts"):
        ExchangeRateInputs(demand_shift=-1700)
    with pytest.raises(ValidationError, match="nobody would buy"):
        ExchangeRateInputs(system="fixed", demand_shift=-600)
    with pytest.raises(ValidationError, match="nobody would sell"):
        ExchangeRateInputs(system="fixed", supply_shift=-600)


# --- E7: trade -----------------------------------------------------------------------------


def e7(**kw: Any) -> Any:
    return trade.run(TradeInputs(**kw)).result


def welfare(s: Any) -> tuple[Any, ...]:
    return tuple(
        rel_approx(v, TIGHT) if v else 0
        for v in (s.consumer_surplus, s.producer_surplus, s.government)
    )


def test_free_trade_by_hand() -> None:
    # No trade: P = 8, Q = 600, CS = ½·12·600, PS = ½·6·600. At $5: buy 750, make 300.
    r = e7()
    assert welfare(r.no_trade) == (3600, 1800, 0)
    assert welfare(r.free_trade) == (5625, 450, 0)
    assert r.free_trade.imports == rel_approx(450, TIGHT)
    assert r.free_trade.trade_value == rel_approx(2250, TIGHT)
    assert r.gain_from_trade == rel_approx(675, TIGHT)  # ½ × 3 × 450


def test_tariff_by_hand() -> None:
    # $6: buy 700, make 400, import 300. Triangles ½·1·50 + ½·1·100.
    r = e7(policy="tariff", tariff=1)
    assert welfare(r.after) == (4900, 800, 300)
    assert (r.consumption_loss, r.production_loss) == (25, 50)
    assert r.after.trade_value == rel_approx(1500, TIGHT)  # at the world price


def test_quota_by_hand() -> None:
    # Imports of 150 need 1200 − 150P = 150, P = 7.
    r = e7(policy="quota", quota=150)
    assert r.after.buyers_pay == rel_approx(7, TIGHT)
    assert welfare(r.after) == (4225, 1250, 0)
    assert (r.quota_rent, r.consumption_loss + r.production_loss) == (300, 300)
    assert r.after.trade_value == rel_approx(1050, TIGHT)


def test_subsidy_by_hand() -> None:
    r = e7(policy="subsidy", subsidy=1)
    assert welfare(r.after) == (5625, 800, -400)
    assert (r.consumption_loss, r.production_loss) == (0, 50)
    assert r.after.imports == rel_approx(350, TIGHT)


def test_when_home_firms_supply_nothing() -> None:
    # Firms start at $2. World price 1: import 950. A 50c tariff still leaves them out.
    r = e7(world_price=1, policy="tariff", tariff=0.5)
    assert (r.after.made, r.production_loss) == (0, 0)
    assert r.consumption_loss == rel_approx(0.5 * 0.5 * 25, TIGHT)
    # A quota of 940 with no home supply: (1000 − 940)/50 = $1.20.
    q = e7(world_price=1, policy="quota", quota=940)
    assert q.after.buyers_pay == rel_approx(1.2, TIGHT)
    assert q.after.imports == rel_approx(940, TIGHT)


def test_policies_that_change_nothing() -> None:
    assert not e7(policy="tariff", tariff=0).binding
    assert not e7(policy="quota", quota=451).binding
    exporter = e7(world_price=10, policy="tariff", tariff=2)
    assert exporter.exporter
    assert not exporter.binding
    assert exporter.after == exporter.free_trade
    assert exporter.after.imports == rel_approx(-300, TIGHT)  # buy 500, make 800


def test_a_subsidy_reaches_exporters_and_can_turn_imports_into_exports() -> None:
    # At $10 firms make 800 and buyers take 500. $1 more: 900 made, $900 paid, ½·1·100 wasted.
    r = e7(world_price=10, policy="subsidy", subsidy=1)
    assert r.binding
    assert (r.after.made, r.after.government) == (900, -900)
    assert r.after.imports == rel_approx(-400, TIGHT)
    assert r.free_trade.welfare - r.after.welfare == rel_approx(50, TIGHT)
    # At $5, $6 per unit brings home output to 900 against 750 bought.
    assert e7(policy="subsidy", subsidy=6).after.imports == rel_approx(-150, TIGHT)


def test_a_subsidy_too_small_to_start_production_changes_nothing() -> None:
    assert not e7(world_price=1, policy="subsidy", subsidy=0.5).binding  # firms start at $2


def test_a_quota_of_zero_is_no_trade() -> None:
    odd = {"demand_intercept": 832, "demand_slope": 12, "supply_intercept": -226}
    r = e7(**odd, supply_slope=117, policy="quota", quota=0)
    assert r.after == r.no_trade
    assert (r.after.imports, r.quota_rent) == (0, 0)


def test_every_marked_point_is_on_the_graph() -> None:
    out = trade.run(TradeInputs(world_price=15))
    at = {line.id: line for line in out.lines}
    assert max(at["supply"].x) >= max(at["units"].x)
    # A benefit to everyone that is negative keeps its line: the loss triangle's corner is on it.
    low = externalities.run(
        ExternalitiesInputs(externality="negative_consumption", external_amount=11)
    )
    msb = next(line for line in low.lines if line.id == "msb")
    assert min(msb.y) < 0
    assert min(y for line in low.lines if line.id == "loss" for y in line.y) >= min(msb.y)


def test_a_prohibitive_tariff_is_no_trade() -> None:
    r = e7(policy="tariff", tariff=3.5)
    assert r.after == r.no_trade
    assert r.consumption_loss + r.production_loss == rel_approx(675, TIGHT)


def test_trade_random_cases_pass_their_checks() -> None:
    def make(rng: random.Random) -> dict[str, Any]:
        return market(rng) | {
            "world_price": 10 ** rng.uniform(-2, 2),
            "policy": rng.choice(["none", "tariff", "quota", "subsidy"]),
            "tariff": 10 ** rng.uniform(-2, 1.5),
            "quota": rng.uniform(0, 3000),
            "subsidy": 10 ** rng.uniform(-2, 1),
        }

    for r in valid(TradeInputs, make, 7, 600):
        out = trade.run(r)
        assert all(c.passed for c in out.checks), (r, out.checks)


def test_trade_refusals() -> None:
    with pytest.raises(ValidationError, match="nobody at home buys"):
        TradeInputs(world_price=20)


# --- E9: GDP and inflation -----------------------------------------------------------------


def test_gdp_by_hand() -> None:
    r = gdp.run(GdpInputs()).result
    assert r.year_1.real_gdp_per_person == rel_approx(10_000, TIGHT)
    assert r.year_2.real_gdp == rel_approx(530 / 1.04, TIGHT)
    assert r.year_2.real_gdp_per_person == rel_approx(530e9 / 1.04 / 51.5e6, TIGHT)
    assert r.year_1.nominal_gni == 490
    assert r.growth.nominal_gdp == rel_approx(0.06, 1e-11)
    assert r.growth.real_gdp_per_person < 0 < r.growth.real_gdp
    # 0.2·8 + 0.35·5 − 0.15·2 + 0.3·3 = 3.95 %.
    assert r.inflation == rel_approx(0.0395, TIGHT)
    assert r.price_index == rel_approx(103.95, TIGHT)


def test_gdp_against_exact_fractions() -> None:
    rng = random.Random(9)
    for _ in range(200):
        kw = {
            "nominal_gdp_1": rng.uniform(1, 900),
            "nominal_gdp_2": rng.uniform(1, 900),
            "deflator_1": rng.uniform(50, 200),
            "deflator_2": rng.uniform(50, 200),
            "population_1": rng.uniform(1, 90),
            "population_2": rng.uniform(1, 90),
            "income_abroad_1": 0.0,
            "income_abroad_2": rng.uniform(0, 50),
        }
        out = gdp.run(GdpInputs(**kw))
        x = {k: Fraction(v) for k, v in kw.items()}
        before = x["nominal_gdp_1"] / x["deflator_1"] / x["population_1"]
        after = x["nominal_gdp_2"] / x["deflator_2"] / x["population_2"]
        # Growth is a difference, so its error is measured against 1 + growth.
        assert 1 + out.result.growth.real_gdp_per_person == rel_approx(float(after / before), TIGHT)
        assert all(c.passed for c in out.checks)


def test_checks_allow_for_rounding_after_a_collapse() -> None:
    # 1 + growth near 0 loses digits, which is rounding and not a broken identity.
    rng = random.Random(3)
    for _ in range(300):
        out = gdp.run(GdpInputs(deflator_1=100 * rng.random() + 100, deflator_2=rng.random() + 0.5))
        assert all(c.passed for c in out.checks), out.checks


def test_gdp_refusals() -> None:
    with pytest.raises(ValidationError, match="spending share"):
        GdpInputs(food_weight=0, housing_weight=0, transport_weight=0, other_weight=0)
    with pytest.raises(ValidationError, match="no national income"):
        GdpInputs(income_abroad_1=-500)


# --- the shared kit ------------------------------------------------------------------------


@pytest.mark.parametrize("module", [externalities, ad_as, exchange_rate, trade, gdp])
def test_every_response_explains_itself(module: Any) -> None:
    for part in (module.ASSUMPTIONS, module.EQUATIONS, module.UNITS, module.METHOD_NOTE):
        assert part
