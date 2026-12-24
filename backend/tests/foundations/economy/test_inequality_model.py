"""The IB inequality model (Track A, E8): hand values, Fraction references, closed forms, refusals.

Every expected number comes from the plan's hand example, exact rational arithmetic
(`fractions.Fraction`), closed forms or invariants, never from the code under test.

Tolerance: G <= 1 and every identity is evaluated with a handful of float operations, so an
absolute allowance of 64 ulp of 1 (64 * 2**-52, about 1.4e-14) is generous; the plan measured a
worst case near 2 ulp.
"""

from __future__ import annotations

import itertools
import random
from fractions import Fraction

import pytest
from pydantic import ValidationError

from simforge.foundations.economy.inequality.model import run
from simforge.foundations.economy.inequality.schemas import PRESETS, InequalityRequest

TOL = 64 * 2**-52


def req(**kw: object) -> InequalityRequest:
    return InequalityRequest.model_validate({"save_experiment": False, **kw})


def trapezium_gini(y: list[int]) -> Fraction:
    y = sorted(y)
    n, total = len(y), sum(y)
    cum = Fraction(0)
    area_sum = Fraction(0)
    for v in y:
        new = cum + Fraction(v, total)
        area_sum += cum + new
        cum = new
    return 1 - area_sum / n


def mad_gini(y: list[int]) -> Fraction:
    n, total = len(y), sum(y)
    return Fraction(sum(abs(a - b) for a in y for b in y), 2 * n * total)


def random_cases(count: int = 200, seed: int = 20261215) -> list[list[int]]:
    rng = random.Random(seed)
    cases = []
    while len(cases) < count:
        n = rng.randint(2, 20)
        y = [rng.randint(0, 1000) for _ in range(n)]
        if sum(y) > 0 and all(v == 0 or v >= 1e-9 * sum(y) for v in y):
            cases.append(y)
    return cases


def assert_checks_pass(r: object) -> None:
    for c in r.checks:  # type: ignore[attr-defined]
        assert c.passed is not False, c.id


def test_hand_example_defaults() -> None:
    r = run(req())
    assert r.gini_before == pytest.approx(0.356, abs=TOL)
    assert r.gini_after == pytest.approx(0.2848, abs=TOL)
    assert r.groups[0].net_rate == pytest.approx(-2.8 / 6, abs=1e-12)
    assert round(r.groups[0].net_rate or 0, 4) == -0.4667
    assert r.groups[0].tax_paid == pytest.approx(1.2)
    assert r.groups[0].transfer_received == pytest.approx(4.0)
    for g in r.groups:
        assert g.average_tax_rate == pytest.approx(0.2, abs=TOL)
        assert g.marginal_tax_rate == 0.2
    assert r.sorted_note is None
    assert_checks_pass(r)


@pytest.mark.parametrize("y", random_cases())
def test_gini_matches_fraction_references(y: list[int]) -> None:
    r = run(req(income_shares=[float(v) for v in y]))
    ref_trap = trapezium_gini(y)
    ref_mad = mad_gini(y)
    assert ref_trap == ref_mad  # the exact identity the model's check C1 relies on
    assert 0 <= float(ref_trap) <= 1
    assert abs(r.gini_before - float(ref_trap)) <= TOL
    assert abs(r.gini_before - float(ref_mad)) <= TOL
    assert_checks_pass(r)


def test_closed_form_after_policy_gini() -> None:
    rng = random.Random(7)
    for _ in range(100):
        y = random_cases(1, seed=rng.randint(0, 10**9))[0]
        t = rng.randint(0, 95) / 100
        s = rng.randint(0, 100) / 100
        r = run(req(income_shares=[float(v) for v in y], tax_rate=t, transfer_share=s))
        tf, sf = Fraction(t), Fraction(s)
        expected = trapezium_gini(y) * (1 - tf) / (1 - tf + sf * tf)
        assert abs(r.gini_after - float(expected)) <= TOL
        assert_checks_pass(r)


def test_no_transfer_leaves_gini_unchanged() -> None:
    r = run(req(tax_rate=0.5, transfer_share=0.0))
    assert abs(r.gini_after - r.gini_before) <= TOL
    for g in r.groups:
        assert g.net_rate == pytest.approx(0.5)


def test_no_tax_changes_nothing() -> None:
    r = run(req(tax_rate=0.0))
    assert r.tax_revenue == 0
    assert r.transfer_per_group == 0
    assert abs(r.gini_after - r.gini_before) <= TOL
    for g in r.groups:
        assert g.income_after == g.income_before
        assert g.net_rate == 0
        assert g.average_tax_rate == 0


@pytest.mark.parametrize("n", range(2, 21))
def test_equal_shares_and_top_only(n: int) -> None:
    equal = run(req(income_shares=[7.0] * n))
    assert abs(equal.gini_before) <= TOL
    top = run(req(income_shares=[0.0] * (n - 1) + [100.0]))
    assert abs(top.gini_before - (1 - 1 / n)) <= TOL
    assert top.max_gini == pytest.approx(1 - 1 / n, abs=TOL)


def test_lower_bound_on_nested_groupings() -> None:
    rng = random.Random(99)
    incomes = sorted(rng.sample(range(1, 100_000), 100))
    assert len(set(incomes)) == 100

    def grouped(k: int) -> float:
        size = 100 // k
        sums = [float(sum(incomes[i : i + size])) for i in range(0, 100, size)]
        return run(req(income_shares=sums)).gini_before

    g5, g10, g20 = grouped(5), grouped(10), grouped(20)
    population = float(mad_gini(incomes))
    assert g5 <= g10 + TOL
    assert g10 <= g20 + TOL
    assert g20 <= population + TOL
    assert g5 < population


def test_unsorted_input_is_sorted_with_note() -> None:
    r = run(req(income_shares=[45.0, 6.0, 22.0, 11.0, 16.0]))
    assert r.sorted_note
    assert [g.income_before for g in r.groups] == [6.0, 11.0, 16.0, 22.0, 45.0]
    assert [g.rank for g in r.groups] == [1, 2, 3, 4, 5]
    assert r.gini_before == pytest.approx(0.356, abs=TOL)
    assert run(req(income_shares=[1.0, 2.0, 3.0])).sorted_note is None


def test_scale_invariance() -> None:
    base = run(req())
    big = run(req(income_shares=[v * 1e6 for v in (6.0, 11.0, 16.0, 22.0, 45.0)]))
    assert abs(big.gini_before - base.gini_before) <= TOL
    assert abs(big.gini_after - base.gini_after) <= TOL
    assert_checks_pass(big)


def test_zero_group_has_undefined_rates() -> None:
    r = run(req(income_shares=[0.0, 10.0, 20.0]))
    assert r.groups[0].net_rate is None
    assert r.groups[0].average_tax_rate is None
    assert r.rate_note
    assert r.summary.bottom_net_rate is None
    assert r.groups[1].net_rate is not None
    assert_checks_pass(r)
    assert run(req()).rate_note is None


@pytest.mark.parametrize("name", list(PRESETS))
def test_every_preset_passes_checks(name: str) -> None:
    r = run(req(**PRESETS[name]))
    assert r.checks
    assert_checks_pass(r)


def test_lorenz_shape_and_conservation() -> None:
    for y in random_cases(50, seed=3):
        t, s = 0.35, 0.6
        r = run(req(income_shares=[float(v) for v in y], tax_rate=t, transfer_share=s))
        n = len(y)
        for curve in (r.lorenz.income_before, r.lorenz.income_after):
            assert len(curve) == n + 1
            assert curve[0] == 0.0
            assert curve[-1] == 1.0
            assert all(b >= a for a, b in itertools.pairwise(curve))
        assert r.lorenz.population[0] == 0.0
        assert r.lorenz.population[-1] == pytest.approx(1.0, abs=TOL)
        before = sum(g.income_before for g in r.groups)
        after = sum(g.income_after for g in r.groups)
        assert after == pytest.approx(before * (1 - t + s * t), rel=1e-13)


def test_integers_accepted() -> None:
    r = InequalityRequest.model_validate({"income_shares": [1, 2, 3], "tax_rate": 0})
    assert run(r).gini_before == pytest.approx(float(trapezium_gini([1, 2, 3])), abs=TOL)


@pytest.mark.parametrize(
    "payload",
    [
        {"income_shares": [0.0, 0.0]},
        {"income_shares": [1.0, -1.0, 5.0]},
        {"income_shares": [5.0]},
        {"income_shares": [1.0] * 21},
        {"tax_rate": 0.96},
        {"tax_rate": -0.01},
        {"transfer_share": 1.01},
        {"transfer_share": -0.01},
        {"income_shares": [True, 2.0, 3.0]},
        {"income_shares": [1.0, 2.0, True]},
        {"tax_rate": True},
        {"transfer_share": False},
        {"income_shares": [float("nan"), 1.0]},
        {"income_shares": [float("inf"), 1.0]},
        {"income_shares": [1.0, 2.0], "tax_rate": float("nan")},
        {"income_shares": [1.0, 2e12]},
        {"income_shares": [1e-101, 1.0, 1.0]},
        {"income_shares": [1e-10, 1.0, 1.0]},
    ],
)
def test_refusals(payload: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        InequalityRequest.model_validate(payload)


def test_boundary_values_accepted() -> None:
    InequalityRequest.model_validate({"income_shares": [1.0, 2.0], "tax_rate": 0.95})
    InequalityRequest.model_validate({"income_shares": [1.0] * 20, "transfer_share": 0.0})
    InequalityRequest.model_validate({"income_shares": [1e12, 1e12]})
    InequalityRequest.model_validate({"income_shares": [2e-9, 1.0]})


# Regressions from the whole-step review (2026-12-15). Exact values: equal incomes have G = 0 by
# definition, and a policy with s = 0 or t = 0 changes no shares.
@pytest.mark.parametrize(
    "body",
    [
        {"income_shares": [0.1] * 10},
        {"income_shares": [1e12] * 20, "tax_rate": 0.95, "transfer_share": 0.0},
        {"income_shares": [1 / 3] * 7, "tax_rate": 0.4, "transfer_share": 0.5},
    ],
)
def test_equal_incomes_give_exactly_zero_and_say_so(body: dict[str, object]) -> None:
    r = run(InequalityRequest.model_validate(body))
    assert r.gini_before == 0.0
    assert r.gini_after == 0.0
    assert r.shares_change is False
    assert "same income" in r.policy_note


@pytest.mark.parametrize(("t", "s"), [(0.3, 0.0), (0.0, 1.0), (0.0, 0.0)])
def test_no_tax_or_no_transfer_changes_no_shares(t: float, s: float) -> None:
    r = run(InequalityRequest(tax_rate=t, transfer_share=s))
    assert r.shares_change is False


def test_tax_with_transfer_changes_shares() -> None:
    assert run(InequalityRequest()).shares_change is True


def test_gini_is_never_negative_on_near_equal_incomes() -> None:
    for k in range(2, 21):
        r = run(InequalityRequest(income_shares=[0.1] * (k - 1) + [0.1 + 1e-15]))
        assert r.gini_before >= 0.0
        assert r.gini_after >= 0.0


@pytest.mark.parametrize(
    ("country", "survey_gini"),
    [("norway", 0.265), ("united_kingdom", 0.324), ("brazil", 0.503), ("south_africa", 0.541)],
)
def test_real_countries_sit_just_below_the_gini_of_the_full_survey(
    country: str, survey_gini: float
) -> None:
    # Independent reference: the World Bank computes its Gini from every household. Five groups
    # hide the gaps inside each fifth, so their Gini can only be lower. How much lower is not
    # fixed by theory; 10 % is the room these four need, and a swapped share would break it.
    shares = PRESETS[country]["income_shares"]
    assert sum(shares) == pytest.approx(100.0, abs=0.05)
    gini = run(req(**PRESETS[country])).summary.gini_before
    assert 0.9 * survey_gini < gini < survey_gini


# --- Tax bands ----------------------------------------------------------------------------


def band_tax(y: Fraction, t: Fraction, allowance: Fraction, start: Fraction, high: Fraction):  # type: ignore[no-untyped-def]
    """The tax as the area under the marginal-rate steps, a different route from the code's."""
    middle = max(min(y, start) - allowance, Fraction(0))
    return t * middle + high * max(y - start, Fraction(0))


def test_bands_hand_example() -> None:
    # 20% from 10 to 25, 40% above: the top fifth pays 0.2*15 + 0.4*20 = 11 of its 45.
    r = run(req(bands={"allowance": 10.0, "higher_from": 25.0, "higher_rate": 0.4}))
    assert [g.tax_paid for g in r.groups] == pytest.approx([0, 0.2, 1.2, 2.4, 11.0], abs=1e-12)
    assert r.tax_revenue == pytest.approx(14.8, abs=1e-12)
    assert r.transfer_per_group == pytest.approx(2.96, abs=1e-12)
    # Shares .0896, .1376, .1776, .2256, .3696: G = 1 - 3.704/5.
    assert r.gini_after == pytest.approx(0.2592, abs=1e-12)
    top = r.groups[-1]
    assert top.average_tax_rate == pytest.approx(11 / 45, abs=1e-12)
    assert [g.marginal_tax_rate for g in r.groups] == [0.0, 0.2, 0.2, 0.2, 0.4]
    assert r.gini_after_closed_form is None
    assert r.shares_change
    assert_checks_pass(r)


def test_random_bands_against_fractions() -> None:
    rng = random.Random(20261223)
    for y in random_cases(150, seed=5):
        allowance, width = rng.randint(0, 800), rng.randint(1, 800)
        t, high = sorted((rng.randint(0, 95), rng.randint(0, 95)))
        s = rng.choice([0.0, 0.5, 1.0])
        bands = {
            "allowance": float(allowance),
            "higher_from": float(allowance + width),
            "higher_rate": high / 100,
        }
        r = run(
            req(
                income_shares=[float(v) for v in y], tax_rate=t / 100, transfer_share=s, bands=bands
            )
        )
        args = [Fraction(v) for v in (t / 100, allowance, allowance + width, high / 100)]
        taxes = [band_tax(Fraction(v), *args) for v in sorted(y)]
        transfer = Fraction(s) * sum(taxes) / len(y)
        after = [v - tax + transfer for v, tax in zip(sorted(y), taxes, strict=True)]
        spread = sum(abs(a - b) for a in after for b in after)
        assert abs(r.gini_after - float(spread / (2 * len(y) * sum(after)))) <= TOL
        # The order of the groups never changes: every marginal rate is below 1.
        assert after == sorted(after)
        shares = [Fraction(v, sum(y)) for v in sorted(y)]
        moved = any(abs(a / sum(after) - b) > 1e-12 for a, b in zip(after, shares, strict=True))
        assert r.shares_change is moved
        assert_checks_pass(r)


def test_one_open_band_is_the_proportional_tax() -> None:
    bands = {"allowance": 0.0, "higher_from": 1000.0, "higher_rate": 0.2}
    a, b = run(req()), run(req(bands=bands))
    assert b.gini_after == pytest.approx(a.gini_after, abs=TOL)
    assert not run(req(bands=bands, transfer_share=0.0)).shares_change


@pytest.mark.parametrize(
    "bands",
    [
        {"allowance": 25.0, "higher_from": 25.0, "higher_rate": 0.4},
        {"allowance": 10.0, "higher_from": 25.0, "higher_rate": 0.1},  # below the main 20%
        {"allowance": -1.0},
        {"higher_rate": 0.96},
    ],
)
def test_bands_refused(bands: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        req(bands=bands)


def test_bands_that_tax_everyone_alike_are_not_called_progressive() -> None:
    flat = {"allowance": 0.0, "higher_from": 25.0, "higher_rate": 0.2}
    assert "proportional" in run(req(bands=flat)).policy_note
    assert "progressive" in run(req(bands={})).policy_note
