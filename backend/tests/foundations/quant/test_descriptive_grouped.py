"""Grouped data (IB AA 4.2-4.3): a table worked by hand, NumPy's histogram and interpolation as
an independent route, and the half-class bound on the estimated mean."""

from __future__ import annotations

import random

import numpy as np
import pytest
from pydantic import ValidationError

from simforge.foundations.quant.descriptive.model import run
from simforge.foundations.quant.descriptive.schemas import DescriptiveRequest


def test_hand_worked_table() -> None:
    # 12 | 15 15 17 18 | 20 21 23 24 | - | - | - | 41 in classes of 5 from 10.
    g = run(DescriptiveRequest()).grouped
    assert g.class_width == 5
    assert g.boundaries == [10, 15, 20, 25, 30, 35, 40, 45]
    assert g.frequencies == [1, 4, 4, 0, 0, 0, 1]
    assert g.cumulative == [0, 1, 5, 9, 9, 9, 9, 10]
    assert g.modal_classes == [1, 2]
    # (12.5 + 4(17.5) + 4(22.5) + 42.5)/10; the raw mean is 20.6.
    assert g.estimated_mean == 21.5
    assert (g.estimated_q1, g.estimated_median, g.estimated_q3) == (16.875, 20.0, 23.125)


def test_against_numpy() -> None:
    rng = random.Random(4)
    for _ in range(200):
        width = rng.choice([1, 2, 4, 5, 10])
        xs = [float(rng.randint(-45, 45)) for _ in range(rng.randint(2, 60))]
        r = run(DescriptiveRequest(values=xs, class_width=float(width)))
        g = r.grouped
        edges = np.array(g.boundaries)
        assert edges[0] <= min(xs)
        assert max(xs) < edges[-1]
        assert np.all(np.diff(edges) == width)
        # NumPy closes its last bin on the right; no value sits on the last boundary here.
        assert np.histogram(xs, edges)[0].tolist() == g.frequencies
        assert g.estimated_mean == pytest.approx(
            np.average(edges[:-1] + width / 2, weights=g.frequencies), abs=1e-12
        )
        assert abs(g.estimated_mean - np.mean(xs)) <= width / 2 + 1e-12
        for p, got in ((0.25, g.estimated_q1), (0.5, g.estimated_median), (0.75, g.estimated_q3)):
            # np.interp needs a rising graph, so only heights between two steps are compared.
            if p * len(xs) not in g.cumulative:
                keep = np.append(True, np.diff(g.cumulative) > 0)
                keep[:-1] |= np.diff(g.cumulative) > 0  # both ends of every rising step
                want = np.interp(p * len(xs), np.array(g.cumulative)[keep], edges[keep])
                assert got == pytest.approx(want, abs=1e-10)
        assert all(c.passed is not False for c in r.checks)


def test_a_flat_stretch_reads_its_middle() -> None:
    # Half of the values lie below 10 and half above 30, so the graph is flat from 10 to 30.
    g = run(DescriptiveRequest(values=[5, 6, 31, 32], class_width=10)).grouped
    assert g.estimated_median == 20


def test_decimals_and_equal_values_fall_in_the_class_as_written() -> None:
    # 0.3 is on a boundary of width 0.1, although 0.3/0.1 < 3 in floating point.
    g = run(DescriptiveRequest(values=[0.1, 0.3, 0.3], class_width=0.1)).grouped
    assert g.frequencies == [1, 0, 2]
    g = run(DescriptiveRequest(values=[7, 7, 7])).grouped
    assert g.frequencies == [3]
    assert g.estimated_mean == 7.5


@pytest.mark.parametrize("width", [0.0, -1.0, 0.01, float("nan"), 1e-101])
def test_widths_refused(width: float) -> None:
    with pytest.raises(ValidationError):
        DescriptiveRequest(class_width=width)
