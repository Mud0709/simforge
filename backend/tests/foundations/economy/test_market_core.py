"""The market core in exact arithmetic (Track A, A1). References: the closed forms and model
identities proved in docs/plans/TRACK_A_A1_PLAN.md, evaluated in fractions.Fraction, and
hand-worked textbook examples. No tolerance appears here: every check is exact."""

from __future__ import annotations

import random
from fractions import Fraction

import pytest

from simforge.foundations.economy.market import core

F = Fraction

# The textbook market of the plan: Qd = 1000 - 50P, Qs = -200 + 100P.
A, B, C, D = F(1000), F(50), F(-200), F(100)


def _random_market(rng: random.Random) -> tuple[F, F, F, F]:
    """A market with a positive equilibrium price and quantity (rejection sampling)."""
    while True:
        a = F(rng.randint(1, 10_000), rng.randint(1, 20))
        b = F(rng.randint(1, 500), rng.randint(1, 20))
        c = F(rng.randint(-10_000, 10_000), rng.randint(1, 20))
        d = F(rng.randint(1, 500), rng.randint(1, 20))
        p, q = core.equilibrium(a, b, c, d)
        if p > 0 and q > 0:
            return a, b, c, d


def test_hand_worked_equilibrium() -> None:
    # 1000 - 50P = -200 + 100P  =>  150P = 1200  =>  P* = 8, Q* = 1000 - 400 = 600.
    assert core.equilibrium(A, B, C, D) == (8, 600)
    # Demand shifts right by 300: 1300 - 50P = -200 + 100P  =>  P* = 10, Q* = 800.
    assert core.equilibrium(A + 300, B, C, D) == (10, 800)


def test_hand_worked_surpluses() -> None:
    # After the shift: choke price 1300/50 = 26, CS = (26 - 10) * 800 / 2 = 6400.
    assert core.consumer_surplus(A + 300, B, F(10), F(800)) == 6400
    # Supply starts at P = 200/100 = 2: PS = (10 - 2) * 800 / 2 = 3200.
    assert core.supply_start_price(C, D) == 2
    assert core.producer_surplus(C, D, F(10), F(800)) == 3200


def test_producer_surplus_with_positive_intercept_is_a_trapezium() -> None:
    # Qs = 100 + 50P, P* = 4: the area from P = 0 to 4 under the price line and above supply is
    # the integral of (100 + 50P) dP = 100*4 + 25*16 = 800.
    assert core.producer_surplus(F(100), F(50), F(4), F(300)) == 800


def test_hand_worked_elasticities() -> None:
    # On Qd = 1300 - 50P, from P = 10 (Q = 800) to 11 (Q = 750): %dQ = -6.25%, %dP = 10%.
    assert core.ib_elasticity(F(800), F(750), F(10), F(11)) == F(-5, 8)
    # Back from 11 to 10: %dQ = 50/750, %dP = -1/11, PED = -11/15.
    assert core.ib_elasticity(F(750), F(800), F(11), F(10)) == F(-11, 15)
    # Midpoint: (-50/1550) / (1/21) = -21/31.
    assert core.midpoint_elasticity(F(800), F(750), F(10), F(11)) == F(-21, 31)
    # Point: -50 * 10 / 800.
    assert core.point_price_elasticity(-B, F(10), F(800)) == F(-5, 8)
    assert core.unit_elastic_price(F(1300), B) == 13
    assert core.max_revenue(F(1300), B) == 8450


@pytest.mark.parametrize("seed", range(4))
def test_identities_hold_exactly_on_random_markets(seed: int) -> None:
    rng = random.Random(seed)
    for _ in range(500):
        a, b, c, d = _random_market(rng)
        p, q = core.equilibrium(a, b, c, d)
        assert isinstance(p, F)
        assert isinstance(q, F)
        # The market clears.
        assert core.quantity_demanded(a, b, p) == q == core.quantity_supplied(c, d, p)
        # IB PED from P0 equals the point PED at P0, for any size of change (plan proof).
        p0 = p * F(rng.randint(1, 19), 10)
        r = F(rng.choice([-1, 1]) * rng.randint(1, 50), 100)
        p1 = p0 * (1 + r)
        q0, q1 = a - b * p0, a - b * p1
        if q0 > 0 and q1 > 0:
            ib = core.ib_elasticity(q0, q1, p0, p1)
            assert isinstance(ib, F)
            assert ib == core.point_price_elasticity(-b, p0, q0)
            # In reverse it is the point PED at P1 instead.
            assert core.ib_elasticity(q1, q0, p1, p0) == core.point_price_elasticity(-b, p1, q1)
            # Revenue moves with the price exactly when |midpoint PED| < 1.
            dtr = core.total_revenue(p1, q1) - core.total_revenue(p0, q0)
            assert dtr == (p1 - p0) * (a - b * (p0 + p1))
            mid = abs(core.midpoint_elasticity(q0, q1, p0, p1))
            if mid != 1:
                assert (dtr > 0) == ((p1 > p0) == (mid < 1))
            else:
                assert dtr == 0
        # PES likewise.
        s0, s1 = c + d * p0, c + d * p1
        if s0 > 0 and s1 > 0:
            assert core.ib_elasticity(s0, s1, p0, p1) == core.point_price_elasticity(d, p0, s0)

        # Surpluses as integrals: CS = integral of Qd from P* to a/b, PS = integral of Qs from
        # Pmin to P*, by the antiderivatives aP - bP^2/2 and cP + dP^2/2 (independent of the
        # triangle and trapezium formulas the core uses).
        pmin = max(-c / d, F(0))
        k = a / b
        assert core.consumer_surplus(a, b, p, q) == (a * k - b * k * k / 2) - (
            a * p - b * p * p / 2
        )
        assert core.producer_surplus(c, d, p, q) == (c * p + d * p * p / 2) - (
            c * pmin + d * pmin * pmin / 2
        )


def test_revenue_is_largest_at_the_unit_elastic_price() -> None:
    rng = random.Random(7)
    for _ in range(200):
        a, b, _, _ = _random_market(rng)
        top = core.unit_elastic_price(a, b)
        assert core.total_revenue(top, a - b * top) == core.max_revenue(a, b)
        assert core.point_price_elasticity(-b, top, a - b * top) == -1
        # Any other price on the line gives less: TR(top) - TR(top + h) = b h^2 > 0.
        h = F(rng.randint(1, 100), 37) * rng.choice([-1, 1])
        if a - b * (top + h) >= 0 and top + h >= 0:
            assert core.max_revenue(a, b) - core.total_revenue(top + h, a - b * (top + h)) == (
                b * h * h
            )


def test_comparative_statics_signs() -> None:
    # IB diagrams: demand up raises P* and Q*; supply up lowers P* and raises Q*.
    rng = random.Random(11)
    for _ in range(300):
        a, b, c, d = _random_market(rng)
        p, q = core.equilibrium(a, b, c, d)
        k = F(rng.randint(1, 1000), 7)
        pd, qd = core.equilibrium(a + k, b, c, d)
        ps, qs = core.equilibrium(a, b, c + k, d)
        assert pd > p
        assert qd > q
        assert ps < p
        assert qs > q
        # Both up by the same amount: Q* rises by exactly k, P* is unchanged.
        pb, qb = core.equilibrium(a + k, b, c + k, d)
        assert pb == p
        assert qb == q + k


def test_quantities_never_negative() -> None:
    assert core.quantity_demanded(A, B, F(30)) == 0  # above the choke price 20
    assert core.quantity_supplied(C, D, F(1)) == 0  # below the start price 2
