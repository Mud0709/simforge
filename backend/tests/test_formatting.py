"""Numbers as the experiment log says them: expected strings worked out by hand."""

from __future__ import annotations

import pytest

from simforge.core import formatting as fmt


@pytest.mark.parametrize(
    ("x", "shown"),
    [
        (34.0987, "34.1"),
        (12345.0, "12,300"),
        (2.25967e8, "226 million"),
        (-1.5e11, "-150 billion"),
        (999_999.0, "1 million"),  # rounds up into the next word
        (3.0e18, "3e18"),
        (2.2e-12, "2.2e-12"),
        (0.0, "0"),
        (float("nan"), "—"),
    ],
)
def test_words(x: float, shown: str) -> None:
    assert fmt.words(x) == shown


@pytest.mark.parametrize(
    ("value", "uncertainty", "shown"),
    [
        (2.11, 0.0333333, "2.11 ± 0.03"),
        (0.140507, 0.0341773, "0.14 ± 0.03"),
        (1234.5, 96.0, "1,200 ± 100"),  # 96 rounds to 1 x 10^2, so hundreds
        (9.81, 0.0, "9.81"),
        (5.0, 0.8, "5.0 ± 0.8"),
        (6.02e23, 1.0e21, "6.02e23 ± 1e21"),
        (50.0, 2.5, "50 ± 3"),  # the usual rule: a half goes up
        (1.0, 0.96, "1 ± 1"),
    ],
)
def test_plus_minus(value: float, uncertainty: float, shown: str) -> None:
    assert fmt.plus_minus(value, uncertainty) == shown


@pytest.mark.parametrize(
    ("seconds", "shown"),
    [
        (0.54, "0.54 s"),
        (27663.1, "7.68 hours"),
        (31558149.5, "365 days"),
        (2.377e9, "75.3 years"),  # 2.377e9 / 31557600
    ],
)
def test_duration(seconds: float, shown: str) -> None:
    assert fmt.duration(seconds) == shown


def test_moved_judges_by_the_figures_shown() -> None:
    assert fmt.moved(10.0, 12.0) == "rose from 10 to 12"
    assert fmt.moved(0.45, 0.32) == "fell from 0.45 to 0.32"
    assert fmt.moved(10.0, 10.001) == "stayed at 10"


def test_ends_and_count() -> None:
    assert fmt.ends(-21.74, "higher", "lower", "same") == "21.7 lower"
    assert fmt.ends(0.0, "higher", "lower", "same") == "same"
    assert (fmt.count(1, "row"), fmt.count(1200, "row")) == ("1 row", "1,200 rows")
