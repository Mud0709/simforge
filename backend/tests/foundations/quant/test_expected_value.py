"""Expected value against sums worked by hand, exact fractions and the luck they predict."""

from __future__ import annotations

import math
import random
from fractions import Fraction
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.foundations.quant.expected_value import model
from simforge.foundations.quant.expected_value.schemas import ExpectedValueInputs


def run(**kw: Any) -> Any:
    return model.run(ExpectedValueInputs(**kw))


def test_the_default_by_hand() -> None:
    # 0.6 + 0.75 + 1 = 2.35. E(X²) = 1.2 + 3.75 + 20 = 24.95, less 2.35² = 5.5225: 19.4275.
    r = run().result
    assert r.chances == [0.5, 0.3, 0.15, 0.05]
    assert (r.expected, r.gain, r.variance) == (2.35, -0.65, 19.4275)
    assert r.spread == pytest.approx(math.sqrt(19.4275), rel=1e-15)
    assert not r.fair


def test_a_fair_game_is_decided_exactly() -> None:
    # In binary 0.3 x 2 + 0.15 x 5 + 0.05 x 20 isn't exactly 2.35; as fractions it is.
    assert run(price=2.35).result.fair
    assert not run(price=2.3500001).result.fair
    # A die that pays its number up to 4 tickets: 1/10 each of 1, 2, 3 and 7/10 of 0.
    r = run(prize_1=1, prize_2=2, prize_3=3, prize_4=0, chance_1=0.1, chance_2=0.1, chance_3=0.1)
    assert r.result.expected == 0.6


def test_sure_and_impossible_prizes() -> None:
    sure = run(chance_1=0, chance_2=1, chance_3=0, games=500).result
    assert sure.won == [0, 500, 0, 0]
    assert (sure.average, sure.variance, sure.typical_gap) == (2, 0, 0)
    for seed in range(20):  # a chance of 0 never comes up, wherever it stands on the wheel
        won = run(chance_1=0.5, chance_2=0, chance_3=0.5, seed=seed).result.won
        assert won[1] == won[3] == 0


def test_the_games_follow_the_chances() -> None:
    """Pearson's statistic over 40 seeds: its mean is 3 with a standard error of √(6/40)."""
    total, gaps = 0.0, []
    for seed in range(40):
        r = run(seed=seed, games=5000).result
        total += sum(
            (n - 5000 * p) ** 2 / (5000 * p) for n, p in zip(r.won, r.chances, strict=True)
        )
        gaps.append((r.average - r.expected) / r.typical_gap)
        assert r.balance == pytest.approx(5000 * (r.average - 3), rel=1e-12)
    assert abs(total / 40 - 3) < 5 * math.sqrt(6 / 40)
    # Averages miss E(X) by about one typical gap, on both sides.
    assert abs(math.fsum(gaps) / 40) < 5 / math.sqrt(40)
    assert 0.5 < math.sqrt(math.fsum(g * g for g in gaps) / 40) < 1.6


def test_the_same_seed_repeats_the_luck() -> None:
    assert run(seed=9).result == run(seed=9).result
    assert run(seed=9).result.won != run(seed=10).result.won


def test_many_wheels_in_exact_fractions() -> None:
    rng = random.Random(2)
    for _ in range(100):
        cents = sorted(rng.sample(range(101), 3))
        parts = [cents[0], cents[1] - cents[0], cents[2] - cents[1]]
        prizes = [rng.randrange(0, 5000) for _ in range(4)]
        kw = {f"chance_{i + 1}": parts[i] / 100 for i in range(3)}
        kw |= {f"prize_{i + 1}": prizes[i] / 100 for i in range(4)}
        out = run(**kw, price=1, games=50)
        chances = [Fraction(n, 100) for n in [*parts, 100 - sum(parts)]]
        mean = sum(Fraction(p, 100) * c for p, c in zip(prizes, chances, strict=True))
        square = sum(
            (Fraction(p, 100) - mean) ** 2 * c for p, c in zip(prizes, chances, strict=True)
        )
        assert out.result.expected == float(mean)
        assert out.result.variance == float(square)
        assert all(c.passed for c in out.checks), kw


def test_chances_above_one_are_refused() -> None:
    with pytest.raises(ValidationError, match="add up to more than 1"):
        ExpectedValueInputs(chance_1=0.7, chance_2=0.4)
    # Adding these in binary gives a little more than 1; the typed decimals add up to exactly 1.
    assert ExpectedValueInputs(chance_1=0.7, chance_2=0.1, chance_3=0.2)
