"""Sampling against the textbook standard errors, by-hand biases and direct counts."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.foundations.quant.sampling import model
from simforge.foundations.quant.sampling.schemas import SamplingInputs


def run(**kw: Any) -> Any:
    return model.run(SamplingInputs(**kw))


def by_method(**kw: Any) -> dict[str, Any]:
    return {m.method: m for m in run(**kw).result.methods}


def test_the_school_by_hand() -> None:
    # (400 x 9 + 300 x 8 + 200 x 7 + 100 x 6)/1000 = 8.
    assert run().result.true_mean == pytest.approx(8, rel=1e-13)
    hours = model.school(SamplingInputs())
    for start, size, mean in ((0, 400, 9), (400, 300, 8), (700, 200, 7), (900, 100, 6)):
        assert hours[start : start + size].mean() == pytest.approx(mean, rel=1e-13)


def test_a_stratified_sample_copies_the_school() -> None:
    assert run(method="stratified").result.picked_groups == [16, 12, 8, 4]
    assert run(method="quota").result.picked_groups == [16, 12, 8, 4]
    for n in range(10, 501, 10):
        shares = model.quotas(n)
        assert sum(shares) == n
        assert [x * 1000 for x in shares] == [n * size for size in (400, 300, 200, 100)]


def test_sizes_that_no_stratified_sample_could_copy_are_refused() -> None:
    # 7 students can't be split 4 : 3 : 2 : 1, and rounding would lean to the younger years.
    with pytest.raises(ValidationError, match="multiple of 10"):
        SamplingInputs(sample_size=37)


def test_students_who_are_only_easy_to_find_do_no_harm() -> None:
    r = by_method(easy_extra=0, spread=1.5)
    assert r["quota"].lean == 0
    assert r["convenience"].lean == pytest.approx(1, rel=1e-12)  # the youngest: 9 against 8
    assert by_method(easy_extra=0, difference=0)["convenience"].lean == 0


def test_nobody_sleeps_less_than_nothing_or_more_than_a_day() -> None:
    for difference in (0, 1.5):
        for extra in (0, 2):
            hours = model.school(
                SamplingInputs(difference=difference, spread=1.5, easy_extra=extra)
            )
            assert 0 < hours.min() < hours.max() < 24


def test_the_fixed_samples_by_hand() -> None:
    """Without differences between students, only who is easy to find can pull the mean."""
    r = by_method(spread=0, difference=1, easy_extra=0.5, sample_size=40)
    # Quota: everyone asked is easy to find, so every year answers 0.5 too much.
    assert r["quota"].lean == pytest.approx(0.5, rel=1e-12)
    # Convenience: 40 easy ones of the youngest year, 9.5 against 8.
    assert r["convenience"].lean == pytest.approx(1.5, rel=1e-12)
    assert r["quota"].scatter == r["convenience"].scatter == 0


@pytest.mark.parametrize("n", [10, 40, 250])
def test_the_scatter_of_random_and_stratified_samples(n: int) -> None:
    """The formulas for samples without replacement, worked out from the list itself."""
    repeats = 2000
    hours = model.school(SamplingInputs())
    r = by_method(sample_size=n, repeats=repeats)
    simple = math.sqrt(hours.var(ddof=1) / n * (1 - n / 1000))
    layers = 0.0
    for start, size in ((0, 400), (400, 300), (700, 200), (900, 100)):
        m = n * size // 1000
        part = hours[start : start + size].var(ddof=1) / m * (1 - m / size)
        layers += (size / 1000) ** 2 * part
    # A standard deviation from 2000 repeats is itself uncertain by 1/√4000 = 1.6 %.
    assert r["random"].scatter == pytest.approx(simple, rel=5 / math.sqrt(2 * repeats))
    assert r["stratified"].scatter == pytest.approx(
        math.sqrt(layers), rel=5 / math.sqrt(2 * repeats)
    )
    for method, scatter in (("random", simple), ("stratified", math.sqrt(layers))):
        assert abs(r[method].lean) < 5 * scatter / math.sqrt(repeats)
    assert r["stratified"].scatter < r["random"].scatter


def test_systematic_samples_take_every_nth() -> None:
    # 1000/40 = 25: whoever is first, the others follow 25 places apart.
    picked = run(method="systematic").result.picked
    assert picked[0] < 25
    assert set(np.diff(picked)) == {25}
    # All 25 possible samples together are the whole list, so their average is the true mean.
    hours = model.school(SamplingInputs())
    every = [hours[i::25].mean() for i in range(25)]
    assert np.mean(every) == pytest.approx(8, rel=1e-13)
    scatter = by_method(repeats=2000)["systematic"].scatter
    assert scatter == pytest.approx(float(np.std(every)), rel=5 / math.sqrt(4000))
    # A size that doesn't divide 1000 still asks that many different students.
    for n in (30, 330, 490):
        assert len(set(run(method="systematic", sample_size=n, repeats=10).result.picked)) == n


def test_every_student_is_equally_likely() -> None:
    rng = np.random.default_rng(3)
    for method in ("random", "systematic", "stratified"):
        counts = np.zeros(1000)
        for _ in range(4000):
            counts[model.pick(method, 50, rng)] += 1  # type: ignore[arg-type]
        # Expected 200 each, with a standard deviation of √(4000 x 0.05 x 0.95) = 13.8.
        assert np.abs(counts - 200).max() < 6 * 13.8


def test_the_numbers_do_not_depend_on_which_method_is_shown() -> None:
    results = [run(method=m).result for m in model.METHODS]
    assert all(r.methods == results[0].methods for r in results)
    assert [r.chosen.method for r in results] == list(model.METHODS)


def test_checks_at_the_limits() -> None:
    for n in (10, 500):
        for difference, spread, extra in ((0, 0, 0), (1.5, 1.5, 2)):
            out = run(
                sample_size=n, difference=difference, spread=spread, easy_extra=extra, repeats=10
            )
            assert all(c.passed for c in out.checks)
