"""Conditional probability against textbook cases, counting and a simulation."""

# ruff: noqa: RUF003 (maths symbols are the notation)

from __future__ import annotations

import itertools
import random
from fractions import Fraction
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.foundations.quant.probability import model
from simforge.foundations.quant.probability.schemas import ProbabilityInputs


def result(**kw: Any) -> Any:
    return model.run(ProbabilityInputs(**kw)).result


def test_the_medical_test_by_hand() -> None:
    # Of 1000 people 10 are ill and 9 of them test positive; 0.09 × 990 = 89.1 healthy ones do.
    r = result()
    assert r.p_b == 0.0981
    assert r.a_given_b == float(Fraction(90, 981))
    assert [b.after for b in r.branches] == [float(Fraction(90, 981)), float(Fraction(891, 981))]
    assert r.people == [[9, 1], [89, 901]]
    assert r.rounded
    assert not r.independent


def test_a_table_of_counts_by_hand() -> None:
    # 80 people: 30 in A, 40 in B, 18 in both.
    r = result(kind="table")
    assert (r.p_a, r.p_b, r.p_both, r.p_either) == (0.375, 0.5, 0.225, 0.65)
    assert r.a_given_b == 0.45
    assert r.branches[0].clue_chance == 0.6
    assert (r.crowd, r.rounded, r.people) == (80, False, [[18, 12], [22, 28]])


def test_independence_is_exact() -> None:
    # 15 of 30 against 25 of 50.
    kw = {"kind": "table", "both": 15, "only_a": 15, "only_b": 25, "neither": 25}
    assert result(**kw).independent
    assert not result(**{**kw, "both": 16}).independent
    # 0.1 + 0.2 trouble: typed decimals are taken as written.
    assert result(base=0.3, hit=0.1, false_alarm=0.1).independent
    assert not result(base=0.3, hit=0.1, false_alarm=0.1000000001).independent


def test_three_sources_by_hand() -> None:
    # 0.5 × 0.01, 0.3 × 0.02 and 0.2 × 0.05: 5, 6 and 10 faulty in 1000.
    r = result(kind="three")
    assert r.p_b == 0.021
    assert [b.after for b in r.branches] == [float(Fraction(n, 21)) for n in (5, 6, 10)]
    assert r.branches[2].chance == 0.2


def test_against_counting_every_outcome_of_two_dice() -> None:
    # A: the sum is at least 9. B: the first die shows a 5.
    rolls = list(itertools.product(range(1, 7), repeat=2))
    a = {r for r in rolls if sum(r) >= 9}
    b = {r for r in rolls if r[0] == 5}
    r = result(
        kind="table",
        both=len(a & b),
        only_a=len(a - b),
        only_b=len(b - a),
        neither=len(set(rolls) - a - b),
    )
    assert r.a_given_b == 0.5  # 5 with 4, 5 or 6
    assert r.p_a == float(Fraction(10, 36))


def test_against_a_simulation() -> None:
    # A statistical check: 10⁶ people, seed fixed. Four standard errors of the share among the
    # about 98,100 positives: 4 × √(0.0917 × 0.908/98,100) = 0.0037.
    rng = np.random.default_rng(20261224)
    ill = rng.random(1_000_000) < 0.01
    positive = rng.random(1_000_000) < np.where(ill, 0.9, 0.09)
    assert abs(ill[positive].mean() - result().a_given_b) < 0.0037


def test_random_cases_keep_the_rules() -> None:
    rng = random.Random(5)
    for _ in range(400):
        kind = rng.choice(["test", "table", "three"])
        chance = lambda: round(rng.random(), rng.randint(1, 6))  # noqa: E731
        kw: dict[str, Any] = {"kind": kind}
        if kind == "table":
            kw |= {k: rng.randint(0, 400) for k in ("both", "only_a", "only_b", "neither")}
        elif kind == "test":
            kw |= {k: chance() for k in ("base", "hit", "false_alarm")}
        else:
            kw |= {f"chance_{i}": chance() for i in (1, 2, 3)}
        try:
            r = ProbabilityInputs(**kw)
        except ValidationError:
            continue
        run = model.run(r)
        assert all(c.passed for c in run.checks), (r, run.checks)
        s = run.result
        assert sum(map(sum, s.people)) == s.crowd
        assert all(n >= 0 for pair in s.people for n in pair)
        assert max(s.p_a, s.p_b) <= s.p_either <= 1
        # The crowd is within one person of the chances.
        for branch, (with_b, _) in zip(s.branches, s.people, strict=True):
            assert abs(branch.with_clue * s.crowd - with_b) < 1


def test_a_branch_that_never_happens_has_no_given_chance() -> None:
    r = result(kind="table", only_a=0, both=0)
    assert r.branches[0].clue_chance is None
    assert r.a_given_b == 0


@pytest.mark.parametrize(
    ("kw", "message"),
    [
        ({"hit": 0, "false_alarm": 0}, "nobody ever tests positive"),
        ({"kind": "table", "both": 0, "only_b": 0}, "nobody is in B"),
        ({"kind": "table", "both": 0, "only_a": 0, "only_b": 0, "neither": 0}, "at least one"),
        ({"kind": "three", "share_1": 0.7, "share_2": 0.31}, "add up to 1 or less"),
    ],
)
def test_what_is_refused(kw: dict[str, Any], message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        ProbabilityInputs(**kw)


def test_shares_that_add_up_to_one_as_typed_are_accepted() -> None:
    # In binary 0.7 + 0.3 is fine but 0.1 + 0.9 style sums can miss 1; as typed they don't.
    assert result(kind="three", share_1=0.9, share_2=0.1).branches[2].chance == 0
