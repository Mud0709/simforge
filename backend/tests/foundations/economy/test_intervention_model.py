"""Taxes, subsidies and price controls (Track A, A3) against independent references.

References, all written here and never taken from the code under test: the plan's hand-worked
table (docs/plans/TRACK_A_A3_PLAN.md); the closed forms in exact rationals (fractions.Fraction)
from the same float inputs, built on value-minus-cost welfare V(q) - C(q) rather than the
core's price-axis triangles; SciPy quad on the tests' own inverse curves.
"""

from __future__ import annotations

import math
import random
from fractions import Fraction
from typing import Any

import pytest
from pydantic import ValidationError
from scipy.integrate import quad

from simforge.foundations.economy.intervention import model
from simforge.foundations.economy.intervention.schemas import InterventionInputs
from tests.approx import rel_approx

F = Fraction
U = 2.0**-53
PRICES = ("consumer_price", "producer_price")
QUANTITIES = ("quantity_demanded", "quantity_supplied", "quantity_traded", "excess_demand")


def run(intervention: dict[str, Any], **market: float) -> Any:
    return model.run(InterventionInputs(intervention=intervention, **market))


def passed(check: Any) -> bool | None:
    """True for a pass, False for a fail, None for informational (either schema spelling)."""
    status = getattr(check, "status", None)
    if status is not None:
        return {"pass": True, "fail": False}.get(status)
    return check.passed


# --- The plan's hand-worked table (Qd = 1000 - 50P, Qs = -200 + 100P) -------------------------
TABLE = {
    # kind: (intervention, Pc, Pp, Qd, Qs, traded, CS, PS, Gov, DWL, allocation)
    "tax": ({"kind": "tax", "per_unit": 3.0, "levied_on": "sellers"},
            10, 7, 500, 500, 500, 2500, 1250, 1500, 150, "under"),
    "subsidy": ({"kind": "subsidy", "per_unit": 3.0, "levied_on": "sellers"},
                6, 9, 700, 700, 700, 4900, 2450, -2100, 150, "over"),
    "ceiling": ({"kind": "price_ceiling", "price": 6.0},
                6, 6, 700, 400, 400, 4000, 800, 0, 600, "under"),
    "floor": ({"kind": "price_floor", "price": 10.0},
              10, 10, 500, 800, 500, 2500, 3200, -3000, 2700, "over"),
    # 100%: 1000 - 100Pp = -200 + 100Pp, so Pp = 6, Pc = 12, t = 6 on 400 units.
    "percentage": ({"kind": "percentage_tax", "percent": 100.0},
                   12, 6, 400, 400, 400, 1600, 800, 2400, 600, "under"),
    # 500 are hired at 10; the 500th worker would work for 7: PS = 500(10 - (2 + 7)/2).
    "wage": ({"kind": "minimum_wage", "wage": 10.0},
             10, 10, 500, 800, 500, 2500, 2750, 0, 150, "under"),
}  # fmt: skip


@pytest.mark.parametrize("kind", list(TABLE))
def test_hand_worked_table(kind: str) -> None:
    iv, pc, pp, qd, qs, traded, cs, ps, gov, dwl, alloc = TABLE[kind]
    r = run(iv)
    # Every intermediate is a small integer or exact short binary fraction, so the results are
    # exact; 16u leaves room for any order of the few correctly rounded operations.
    tol = 16 * U
    b = r.before
    assert (b.consumer_price, b.producer_price, b.quantity_traded) == (8.0, 8.0, 600.0)
    assert b.consumer_surplus == rel_approx(3600.0, tol)
    assert b.producer_surplus == rel_approx(1800.0, tol)
    assert b.total_welfare == rel_approx(5400.0, tol)
    assert b.government_balance == 0.0
    assert b.deadweight_loss == 0.0
    a = r.after
    for got, want in [
        (a.consumer_price, pc),
        (a.producer_price, pp),
        (a.quantity_demanded, qd),
        (a.quantity_supplied, qs),
        (a.quantity_traded, traded),
        (a.consumer_surplus, cs),
        (a.producer_surplus, ps),
        (a.deadweight_loss, dwl),
        (a.consumer_expenditure, pc * traded),
        (a.producer_revenue, pp * (qd if kind == "wage" else qs)),
        (a.total_welfare, 5400 - dwl),
    ]:
        assert got == rel_approx(float(want), tol)
    assert a.government_balance == (rel_approx(float(gov), tol) if gov else 0.0)
    assert a.excess_demand == (rel_approx(float(qd - qs), tol) if qd != qs else 0.0)
    # Each row sums back to W* = 5400 with the government column and the deadweight loss.
    assert a.consumer_surplus + a.producer_surplus + a.government_balance + dwl == 5400.0
    assert r.binding is True
    assert r.allocation == alloc
    assert r.floor_loss is None or kind == "floor"
    # Every check is a pass on the defaults, not merely informational (plan, Acceptance).
    assert r.checks
    assert all(passed(c) is True for c in r.checks), [(c.id, passed(c)) for c in r.checks]


def test_tax_and_subsidy_incidence_on_the_defaults() -> None:
    # PED = -bP*/Q* = -50*8/600 = -2/3, PES = 100*8/600 = 4/3: consumers bear 2/3.
    for kind in ("tax", "subsidy"):
        inc = run(TABLE[kind][0]).incidence
        assert inc is not None
        assert inc.consumer_share == rel_approx(2 / 3, 16 * U)
        assert inc.producer_share == rel_approx(1 / 3, 16 * U)
        assert inc.ped_point == rel_approx(-2 / 3, 16 * U)
        assert inc.pes_point == rel_approx(4 / 3, 16 * U)
        assert inc.elasticity_form == rel_approx(2 / 3, 16 * U)


def test_floor_loss_splits_into_the_plans_two_parts() -> None:
    fl = run(TABLE["floor"][0]).floor_loss
    assert fl is not None
    # Lost consumption: triangle 100 * 3 / 2; wasted production: (1000^2 - 700^2)/200.
    assert fl.lost_consumption == rel_approx(150.0, 16 * U)
    assert fl.wasted_production == rel_approx(2550.0, 16 * U)
    assert run(TABLE["tax"][0]).floor_loss is None
    assert run(TABLE["ceiling"][0]).incidence is None
    assert run(TABLE["floor"][0]).incidence is None


def test_default_intervention_is_a_tax_of_3_on_sellers() -> None:
    r = model.run(InterventionInputs())
    assert (r.after.consumer_price, r.after.producer_price) == (10.0, 7.0)
    assert {c.id for c in r.checks} == {
        "deadweight_loss_two_ways",
        "levy_side_equivalence",
        "incidence_share",
    }
    assert model.MODEL_INFO.id == "economy.foundations.intervention"
    assert model.MODEL_INFO.version == "1.0.0"


def test_control_check_ids() -> None:
    for kind in ("ceiling", "floor"):
        ids = {c.id for c in run(TABLE[kind][0]).checks}
        assert ids == {"deadweight_loss_two_ways", "shortage_or_surplus"}


# --- Closed forms in exact rationals -------------------------------------------------------
def reference(x: InterventionInputs) -> dict[str, Any]:
    """The plan's closed forms on Fractions; welfare as value minus cost on the quantity axis."""
    a, b = F(x.demand_intercept), F(x.demand_slope)
    c, d = F(x.supply_intercept), F(x.supply_slope)
    iv = x.intervention

    def v(q: Fraction) -> Fraction:  # area under inverse demand (a - q)/b from 0 to q
        return (a * q - q * q / 2) / b

    def cost(q: Fraction) -> Fraction:  # area under S^-1(q) = max(0, (q - c)/d) from 0 to q
        if c <= 0:
            return (q * q / 2 - c * q) / d
        return F(0) if q <= c else (q - c) ** 2 / (2 * d)

    def outcome(
        pc: Fraction, pp: Fraction, qd: Fraction, qs: Fraction, gov: Fraction, unsold: bool = False
    ) -> Any:
        # Traded = the short side; consumers value the units they get by V (efficient
        # rationing under a ceiling, D5); producers sell all Qs (a floor's surplus to the
        # government, D6) at a cost C(Qs).
        # A wage floor leaves its surplus unsold, so only Qt is produced and paid for.
        qt = min(qd, qs)
        made = qt if unsold else qs
        return {"pc": pc, "pp": pp, "qd": qd, "qs": qs, "qt": qt, "exp": pc * qt,
                "rev": pp * made, "gov": gov, "cs": v(qt) - pc * qt,
                "ps": pp * made - cost(made)}  # fmt: skip

    p0 = (a - c) / (b + d)
    q0 = a - b * p0
    w0 = v(q0) - cost(q0)
    free = outcome(p0, p0, q0, q0, F(0))
    ref: dict[str, Any] = {"before": free, "binding": True, "floor": None, "incidence": None}
    if iv.kind in ("tax", "subsidy"):
        t = F(iv.per_unit) if iv.kind == "tax" else -F(iv.per_unit)  # a subsidy is a negative tax
        pc = p0 + t * d / (b + d)
        q = a - b * pc
        after = outcome(pc, pc - t, q, q, t * q)
        ref["alloc"] = "under" if iv.kind == "tax" else "over"
        ref["incidence"] = {"share": d / (b + d), "ped": -b * p0 / q0, "pes": d * p0 / q0}
        ref["dwl_closed"] = t * t * b * d / (2 * (b + d))
    elif iv.kind == "percentage_tax":  # sellers keep Pp, buyers pay (1 + r)Pp
        r = F(iv.percent) / 100
        pp = (a - c) / (b * (1 + r) + d)
        t = r * pp
        q = c + d * pp
        after = outcome(pp + t, pp, q, q, t * q)
        ref["alloc"] = "under"
        ref["incidence"] = {"share": d / (b + d), "ped": -b * p0 / q0, "pes": d * p0 / q0}
        ref["dwl_closed"] = t * t * b * d / (2 * (b + d))
        ref["amount"] = float(t)
    else:
        p = F(iv.wage if iv.kind == "minimum_wage" else iv.price)
        qd, qs = a - b * p, c + d * p
        gap = qd - qs
        binding = gap > 0 if iv.kind == "price_ceiling" else gap < 0
        ref["binding"], ref["gap"] = binding, gap
        if not binding:
            after, ref["alloc"] = dict(free), "none"
        elif iv.kind == "price_ceiling":
            after, ref["alloc"] = outcome(p, p, qd, qs, F(0)), "under"
        elif iv.kind == "minimum_wage":
            after, ref["alloc"] = outcome(p, p, qd, qs, F(0), unsold=True), "under"
        else:  # the government buys Qs - Qd at the floor; the bought units give no value
            after, ref["alloc"] = outcome(p, p, qd, qs, -p * (qs - qd)), "over"
            ref["floor"] = {
                "lost": (v(q0) - v(qd)) - (cost(q0) - cost(qd)),
                "wasted": cost(qs) - cost(qd),
            }
    after["ed"] = after["qd"] - after["qs"]
    after["tw"] = after["cs"] + after["ps"] + after["gov"]
    after["dwl"] = w0 - after["tw"]
    ref["after"], ref["w0"] = after, w0
    return ref


FIELDS = {
    "consumer_price": "pc", "producer_price": "pp", "quantity_demanded": "qd",
    "quantity_supplied": "qs", "quantity_traded": "qt", "consumer_expenditure": "exp",
    "producer_revenue": "rev", "government_balance": "gov", "consumer_surplus": "cs",
    "producer_surplus": "ps",
}  # fmt: skip


def scales(x: InterventionInputs) -> tuple[float, float, float]:
    """Absolute rounding scales for prices, quantities and money.

    Every price is a few correctly rounded operations on terms no larger than Sp (the
    intercept ratios, the per-unit amount or the controlled price), so its error is a few u*Sp
    even when the result itself is small (P* = (a - c)/(b + d) can cancel). A quantity is
    a - bP or c + dP, so its error is a few u*Sq; money is a product or a difference of
    products, a few u*Sp*Sq. DWL and the shares are differences, so only these absolute
    bounds are honest for them.
    """
    a, b, c, d = x.demand_intercept, x.demand_slope, x.supply_intercept, x.supply_slope
    iv = x.intervention
    keys = {"tax": "per_unit", "subsidy": "per_unit", "minimum_wage": "wage"}
    # A percentage tax takes less per unit than Pc, which is below a/b, already counted.
    percentage = iv.kind == "percentage_tax"
    amount = 0.0 if percentage else getattr(iv, keys.get(iv.kind, "price"))
    sp = (abs(a) + abs(c)) / (b + d) + a / b + abs(c) / d + amount
    sq = abs(a) + abs(c) + (b + d) * sp
    return sp, sq, sp * sq


def close(got: float, want: Fraction, scale: float, k: int = 64) -> bool:
    # 64u per scale unit: about ten rounded operations, each at most 1u of its operands'
    # magnitude, with a factor of about six for alternative orders of evaluation.
    return math.isfinite(got) and abs(F(got) - want) <= k * F(U) * F(scale)


def assert_matches_reference(x: InterventionInputs, r: Any) -> None:
    ref = reference(x)
    sp, sq, sm = scales(x)
    for state, want in (("before", ref["before"]), ("after", ref["after"])):
        got = getattr(r, state)
        for name, key in FIELDS.items():
            s = sp if name in PRICES else sq if name in QUANTITIES else sm
            assert close(getattr(got, name), want[key], s), (state, name, x)
    a = r.after
    assert close(a.excess_demand, ref["after"]["ed"], sq), x
    assert close(a.total_welfare, ref["after"]["tw"], sm), x
    assert close(a.deadweight_loss, ref["after"]["dwl"], sm), x
    assert r.before.deadweight_loss == 0.0
    assert close(r.before.total_welfare, ref["w0"], sm), x
    if "dwl_closed" in ref:  # the plan's t^2 bd / (2(b + d)), a second independent form
        assert close(a.deadweight_loss, ref["dwl_closed"], sm), x
    if ref["binding"] is not None and (
        "gap" not in ref or abs(ref["gap"]) > F(1e-9) * F(sq)  # skip a rounding-level tie
    ):
        assert r.binding is ref["binding"], x
        assert r.allocation == ref["alloc"], x
    if ref["incidence"] is None:
        assert r.incidence is None
    else:
        inc, ri = ref["incidence"], r.incidence
        amount = ref.get("amount") or x.intervention.per_unit
        # The share is (Pc - P*)/t: a difference of prices of size Sp divided by t.
        assert close(ri.consumer_share, inc["share"], sp / amount), x
        assert close(ri.producer_share, 1 - inc["share"], sp / amount), x
        # Point elasticities are ratios of P* and Q*: relative error a few u times their
        # condition numbers (P* and Q* as differences of terms of sizes Sp and Sq).
        cond = (sp / float(ref["before"]["pc"])) + (sq / float(ref["before"]["qt"]))
        assert ri.ped_point == rel_approx(float(inc["ped"]), 64 * U * cond)
        assert ri.pes_point == rel_approx(float(inc["pes"]), 64 * U * cond)
        assert ri.elasticity_form == rel_approx(float(inc["share"]), 64 * U * cond)
    if ref["floor"] is None or not r.binding:
        assert r.floor_loss is None
    else:
        assert close(r.floor_loss.lost_consumption, ref["floor"]["lost"], sm), x
        assert close(r.floor_loss.wasted_production, ref["floor"]["wasted"], sm), x
    assert all(passed(ch) is not False for ch in r.checks), [ch.id for ch in r.checks]


def random_inputs(rng: random.Random, kind: str) -> InterventionInputs:
    """An interior case well inside the plan's D3 domain, chosen in exact arithmetic."""
    while True:
        a = rng.uniform(1, 1e6)
        b, d = 10 ** rng.uniform(-3, 3), 10 ** rng.uniform(-3, 3)
        c = rng.uniform(0, a) if rng.random() < 0.5 else rng.uniform(max(-1e6, -a * d / b), 0)
        fa, fb, fc, fd = F(a), F(b), F(c), F(d)
        p0 = (fa - fc) / (fb + fd)
        q0 = fa - fb * p0
        start = max(-fc / fd, F(0))
        if not (p0 - start > p0 * F(1e-6) and q0 > F(1e-6) * (abs(fa) + abs(fc))):
            continue
        u = F(rng.uniform(0.01, 0.99))
        side = rng.choice(["sellers", "buyers"])
        if kind == "tax":
            amt = float(u * (p0 - start) * (fb + fd) / fb)
            iv: dict[str, Any] = {"kind": kind, "per_unit": amt, "levied_on": side}
        elif kind == "subsidy":
            amt = float(u * p0 * (fb + fd) / fd)
            iv = {"kind": kind, "per_unit": amt, "levied_on": side}
        elif kind == "price_ceiling":  # binding below P*, not binding above
            amt = float(start + u * (fa / fb - start))
            iv = {"kind": kind, "price": amt}
        elif kind == "percentage_tax":
            # Sellers keep more than the supply start price: r < ((a - c)/start - d)/b - 1.
            top = ((fa - fc) / start - fd) / fb - 1 if start > 0 else F(10)
            amt = float(100 * u * min(top, F(10)))
            if not 2e-4 <= amt <= 1000:
                continue
            return InterventionInputs(
                demand_intercept=a, demand_slope=b, supply_intercept=c, supply_slope=d,
                intervention={"kind": kind, "percent": amt},
            )  # fmt: skip
        else:
            amt = float(u * fa / fb)
            iv = {"kind": kind, ("wage" if kind == "minimum_wage" else "price"): amt}
        if not (2e-6 * float(p0) <= amt <= 1e6) or abs(F(amt) - p0) < F(1e-9) * p0:
            continue
        return InterventionInputs(
            demand_intercept=a, demand_slope=b, supply_intercept=c, supply_slope=d,
            intervention=iv,
        )  # fmt: skip


@pytest.mark.parametrize(
    "kind",
    ["tax", "percentage_tax", "subsidy", "price_ceiling", "price_floor", "minimum_wage"],
)
def test_random_runs_agree_with_exact_closed_forms(kind: str) -> None:
    rng = random.Random(f"A3-{kind}")
    for _ in range(300):
        x = random_inputs(rng, kind)
        assert_matches_reference(x, model.run(x))


@pytest.mark.parametrize("kind", ["tax", "subsidy"])
def test_levy_side_does_not_change_the_outcome(kind: str) -> None:
    # Same incidence whichever side pays: both runs match one side-free closed form (above)
    # and each other to the same rounding scale.
    rng = random.Random(f"side-{kind}")
    for _ in range(100):
        x = random_inputs(rng, kind)
        other = "buyers" if x.intervention.levied_on == "sellers" else "sellers"
        y = x.model_copy(update={"intervention": x.intervention.model_copy(
            update={"levied_on": other})})  # fmt: skip
        r1, r2 = model.run(x), model.run(y)
        sp, sq, _ = scales(x)
        for name, s in (("consumer_price", sp), ("producer_price", sp),
                        ("quantity_traded", sq)):  # fmt: skip
            assert close(getattr(r1.after, name), F(getattr(r2.after, name)), s, k=128)


# --- SciPy quad on the tests' own inverse curves ----------------------------------------------
def quad_welfare(x: InterventionInputs, lo: float, hi: float, net: bool) -> float:
    a, b, c, d = x.demand_intercept, x.demand_slope, x.supply_intercept, x.supply_slope

    def s_inv(q: float) -> float:
        return max(0.0, (q - c) / d)

    def f(q: float) -> float:
        return ((a - q) / b - s_inv(q)) if net else s_inv(q)

    pts = [c] if lo < c < hi else None
    val, _ = quad(f, lo, hi, points=pts, epsabs=0, epsrel=1e-13)
    return val


def within(got: float, want: float, w0: float) -> bool:
    # 1e-12 relative for quad on linear pieces, plus 64u of W* for the model's subtraction.
    return abs(got - want) <= 1e-12 * abs(want) + 64 * U * w0


@pytest.mark.parametrize("c", [-200.0, 100.0, 450.0])
@pytest.mark.parametrize(
    "iv",
    [
        {"kind": "tax", "per_unit": 3.0, "levied_on": "sellers"},
        {"kind": "subsidy", "per_unit": 2.5, "levied_on": "buyers"},
        {"kind": "price_ceiling", "price": 4.5},
        {"kind": "price_floor", "price": 15.0},
        {"kind": "percentage_tax", "percent": 40.0},
        {"kind": "minimum_wage", "wage": 15.0},
    ],
)
def test_deadweight_loss_matches_quad(c: float, iv: dict[str, Any]) -> None:
    # The integrands are linear on each side of the kink at q = c (split there), so Gauss-
    # Kronrod is exact up to rounding: 1e-12 relative (the plan's figure) plus the model's own
    # cancellation in W* - (CS + PS + R - G), a few u of W*.
    x = InterventionInputs(supply_intercept=c, intervention=iv)
    r = model.run(x)
    q0, qd, qs = r.before.quantity_traded, r.after.quantity_demanded, r.after.quantity_supplied
    w0 = quad_welfare(x, 0.0, q0, net=True)
    if iv["kind"] == "subsidy":  # units beyond Q* cost more than they are worth
        dwl = -quad_welfare(x, q0, qs, net=True)
    elif iv["kind"] == "price_floor":
        lost = quad_welfare(x, qd, q0, net=True)
        wasted = quad_welfare(x, qd, qs, net=False)
        dwl = lost + wasted
        assert within(r.floor_loss.lost_consumption, lost, w0)
        assert within(r.floor_loss.wasted_production, wasted, w0)
    else:
        dwl = quad_welfare(x, r.after.quantity_traded, q0, net=True)
    assert r.before.total_welfare == rel_approx(w0, 1e-12)
    assert within(r.after.deadweight_loss, dwl, w0)


def test_a_tiny_tax_approaches_the_free_market() -> None:
    # t -> 0: the wedge t, the consumers' part 2t/3 and DWL = t^2 bd/(2(b + d)) = 50t^2/3 -> 0.
    for t in (1e-2, 1e-4, 1e-5):
        r = run({"kind": "tax", "per_unit": t, "levied_on": "sellers"})
        assert abs(r.after.consumer_price - 8.0) <= t
        assert abs(r.after.producer_price - 8.0) <= t
        assert r.after.deadweight_loss <= 50 * t * t / 3 + 64 * U * 5400
        assert all(passed(ch) is not False for ch in r.checks)


# --- Non-binding controls (D4: decided by the sign of Qd - Qs, never by a rounded P*) ---------
@pytest.mark.parametrize("kind", ["price_ceiling", "price_floor"])
def test_a_control_exactly_at_a_representable_equilibrium_does_not_bind(kind: str) -> None:
    r = run({"kind": kind, "price": 8.0})  # Qd = Qs = 600 exactly
    assert r.binding is False
    assert r.allocation == "none"
    assert r.after == r.before
    assert all(passed(ch) is not False for ch in r.checks)


@pytest.mark.parametrize(("kind", "price"), [("price_ceiling", 9.0), ("price_floor", 7.0)])
def test_a_control_on_the_wrong_side_gives_the_free_market(kind: str, price: float) -> None:
    r = run({"kind": kind, "price": price})
    assert r.binding is False
    assert r.allocation == "none"
    assert r.after == r.before
    assert r.after.consumer_price == 8.0  # the market price, not the control price
    assert r.floor_loss is None


@pytest.mark.parametrize("kind", ["price_ceiling", "price_floor"])
@pytest.mark.parametrize("ulps", [-2, -1, 0, 1, 2])
def test_controls_at_an_unrepresentable_equilibrium(kind: str, ulps: int) -> None:
    # a = 1000, b = 1, c = 0, d = 2: P* = 1000/3 has no float. At float(P*) and its neighbours
    # a control binds by at most a rounding amount, so whatever 'binding' says the outcome must
    # be the free market to rounding, with no failed check and a consistent label.
    p = float(F(1000, 3))
    for _ in range(abs(ulps)):
        p = math.nextafter(p, math.inf if ulps > 0 else -math.inf)
    x = InterventionInputs(
        demand_intercept=1000.0, demand_slope=1.0, supply_intercept=0.0, supply_slope=2.0,
        intervention={"kind": kind, "price": p},
    )  # fmt: skip
    r = model.run(x)
    assert_matches_reference(x, r)
    # DWL is W* minus a sum, so near 0 its honest bound is absolute (see scales()).
    assert abs(r.after.deadweight_loss) <= 64 * U * scales(x)[2]
    if r.binding:
        assert r.allocation == ("under" if kind == "price_ceiling" else "over")
    else:
        assert r.allocation == "none"


# --- Domain (D3) and schema refusals ------------------------------------------------------
C_POS = {"supply_intercept": 100.0}  # P* = 900/150 = 6, supply starts at 0, choke price 20

REFUSED = [
    ({}, {"kind": "tax", "per_unit": 18.0, "levied_on": "sellers"}),  # Pp = 2 = start
    ({}, {"kind": "tax", "per_unit": 20.0, "levied_on": "buyers"}),
    (C_POS, {"kind": "tax", "per_unit": 18.0, "levied_on": "sellers"}),  # Pp = 0
    ({}, {"kind": "subsidy", "per_unit": 12.0, "levied_on": "sellers"}),  # Pc = 0
    ({}, {"kind": "subsidy", "per_unit": 15.0, "levied_on": "buyers"}),
    ({}, {"kind": "price_ceiling", "price": 2.0}),  # at the supply start price
    ({}, {"kind": "price_ceiling", "price": 1.0}),
    ({}, {"kind": "price_floor", "price": 20.0}),  # at the choke price
    ({}, {"kind": "price_floor", "price": 25.0}),
    ({}, {"kind": "minimum_wage", "wage": 20.0}),  # nobody would be hired
    ({}, {"kind": "percentage_tax", "percent": 900.0}),  # Pp = 1200/600 = 2 = start
    ({}, {"kind": "percentage_tax", "percent": 1e-5}),
    ({}, {"kind": "percentage_tax", "percent": 1001.0}),
    ({}, {"kind": "percentage_tax", "percent": 40.0, "levied_on": "sellers"}),
    ({}, {"kind": "tax", "per_unit": 7.9e-6, "levied_on": "sellers"}),  # below 1e-6 * P*
    ({}, {"kind": "subsidy", "per_unit": 7.9e-6, "levied_on": "sellers"}),
    ({}, {"kind": "tax", "per_unit": 0.0, "levied_on": "sellers"}),
    ({}, {"kind": "tax", "per_unit": -1.0, "levied_on": "sellers"}),
    ({}, {"kind": "price_ceiling", "price": 0.0}),
    ({}, {"kind": "price_floor", "price": -5.0}),
    ({}, {"kind": "tax", "per_unit": 3.0, "levied_on": "government"}),
    ({}, {"kind": "tax", "per_unit": 3.0}),  # the side must be stated
    ({}, {"kind": "quota", "per_unit": 3.0, "levied_on": "sellers"}),
    ({}, {"kind": "price_ceiling", "price": 6.0, "per_unit": 1.0}),  # extra field
    ({}, {"kind": "tax", "per_unit": math.nan, "levied_on": "sellers"}),
    ({}, {"kind": "price_floor", "price": math.inf}),
    ({"supply_intercept": 2000.0}, {"kind": "price_ceiling", "price": 6.0}),  # no equilibrium
]


@pytest.mark.parametrize(("market", "iv"), REFUSED)
def test_refusals(market: dict[str, float], iv: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        InterventionInputs(**market, intervention=iv)


ACCEPTED = [
    ({}, {"kind": "tax", "per_unit": 17.99, "levied_on": "sellers"}),
    (C_POS, {"kind": "tax", "per_unit": 17.99, "levied_on": "buyers"}),
    ({}, {"kind": "subsidy", "per_unit": 11.99, "levied_on": "buyers"}),
    ({}, {"kind": "price_ceiling", "price": 2.01}),
    (C_POS, {"kind": "price_ceiling", "price": 1e-3}),
    ({}, {"kind": "price_floor", "price": 19.99}),
    ({}, {"kind": "tax", "per_unit": 8.1e-6, "levied_on": "sellers"}),
    # Floors in the c > 0 market with Qd below, at and above c = 100 (the cost kink).
    (C_POS, {"kind": "price_floor", "price": 19.0}),
    (C_POS, {"kind": "price_floor", "price": 18.0}),
    (C_POS, {"kind": "price_floor", "price": 17.0}),
]


@pytest.mark.parametrize(("market", "iv"), ACCEPTED)
def test_just_inside_the_domain_runs_and_matches_the_closed_forms(
    market: dict[str, float], iv: dict[str, Any]
) -> None:
    x = InterventionInputs(**market, intervention=iv)
    assert_matches_reference(x, model.run(x))


@pytest.mark.parametrize(
    "iv",
    [
        {"kind": "tax", "per_unit": 1e6, "levied_on": "sellers"},
        {"kind": "subsidy", "per_unit": 1e6, "levied_on": "buyers"},
        {"kind": "price_ceiling", "price": 1e6},
        {"kind": "price_floor", "price": 1e6},
    ],
)
@pytest.mark.parametrize(
    "market",
    [  # P* = 5e8 (a control of 1e6 is below it) and P* ~ 2000 (a floor of 1e6 binds)
        {
            "demand_intercept": 1e6,
            "demand_slope": 1e-3,
            "supply_intercept": 0.0,
            "supply_slope": 1e-3,
        },
        {
            "demand_intercept": 1e6,
            "demand_slope": 1e-3,
            "supply_intercept": -1e6,
            "supply_slope": 1e3,
        },
    ],
)
def test_schema_maxima(market: dict[str, float], iv: dict[str, Any]) -> None:
    try:
        x = InterventionInputs(**market, intervention=iv)
    except ValidationError:
        # Only a D3 domain rule may refuse a maximum; check the reason is one, not a bound.
        ref_p = (F(market["demand_intercept"]) - F(market["supply_intercept"])) / (
            F(market["demand_slope"]) + F(market["supply_slope"])
        )
        assert iv["kind"] == "subsidy"
        assert F(iv["per_unit"]) >= ref_p * (
            F(market["demand_slope"]) + F(market["supply_slope"])
        ) / F(market["supply_slope"])
        return
    assert_matches_reference(x, model.run(x))


@pytest.mark.parametrize("field", ["per_unit", "price"])
def test_amounts_above_the_schema_maximum_are_refused(field: str) -> None:
    iv: dict[str, Any] = (
        {"kind": "tax", "per_unit": 1.0000001e6, "levied_on": "sellers"}
        if field == "per_unit"
        else {"kind": "price_ceiling", "price": 1.0000001e6}
    )
    with pytest.raises(ValidationError):
        InterventionInputs(demand_intercept=1e6, demand_slope=1e-3, supply_intercept=0.0,
                           supply_slope=1e-3, intervention=iv)  # fmt: skip


def test_every_kind_has_plain_words_in_the_log() -> None:
    from simforge.api.routes.foundations_economy import INTERVENTION

    for iv, *_ in TABLE.values():
        line = INTERVENTION.headline(run(iv).summary.model_dump())
        assert "_" not in line
        assert ("hired" in line) is (iv["kind"] == "minimum_wage")
    idle = INTERVENTION.headline(run({"kind": "minimum_wage", "wage": 7.0}).summary.model_dump())
    assert idle == "Minimum wage has no effect: the wage stays at 8"
