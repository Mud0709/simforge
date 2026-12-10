"""Exploration (roadmap 5.2): NIST StRD univariate certified values, and hand-worked cases.

NIST references: the certified mean, standard deviation and lag-1 autocorrelation of nine
datasets, read from the files in ``tests/quant/nist/`` (never typed by hand). The accuracy
ceiling is set by the inputs: each decimal in the file becomes the nearest double, which on
NumAcc3-4 (values near 1e7 with spread 0.1) moves s by about 1e-8 relative even in exact
arithmetic. So for each statistic the test computes C, the log relative error (LRE, digits
correct) of an exact ``Fraction`` computation on the same doubles, and requires the code's LRE
>= min(13, C - 0.5): at most half a digit lost beyond what the inputs allow. Separately, the code
must agree with that exact computation to 13 digits (the method's own accuracy).
"""

from __future__ import annotations

import base64
import math
import re
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest

from simforge.quant.data.explore import every_kth, find_gaps, lag1_autocorrelation
from simforge.quant.data.explore_model import ExploreComputation
from simforge.quant.data.explore_model import run as run_explore
from simforge.quant.data.schemas import ExploreRequest
from simforge.quant.profiling.statistics import numeric_stats

NIST = Path(__file__).parents[1] / "nist"
UNIVARIATE = [
    "PiDigits",
    "Lottery",
    "Lew",
    "Mavro",
    "Michelso",
    "NumAcc1",
    "NumAcc2",
    "NumAcc3",
    "NumAcc4",
]


def read_nist(name: str) -> tuple[dict[str, Fraction], list[str]]:
    text = (NIST / f"{name}.dat").read_text().replace("\r", "")
    lines = text.split("\n")
    first, last = map(int, re.search(r"Data\s*: lines\s+(\d+) to\s+(\d+)", text).groups())  # type: ignore[union-attr]
    certified = {}
    for key, label in (("mean", "ybar:"), ("s", "s:"), ("r1", "r(1):")):
        line = next(x for x in lines if label in x and "Sample" in x)
        certified[key] = Fraction(line.split(label)[1].split()[0])
    data = [x.strip() for x in lines[first - 1 : last] if x.strip()]
    return certified, data


def exact_stats(xs: list[Fraction]) -> dict[str, Fraction]:
    n = len(xs)
    m = sum(xs, Fraction(0)) / n
    ss = sum(((x - m) ** 2 for x in xs), Fraction(0))
    num = sum(((xs[i] - m) * (xs[i + 1] - m) for i in range(n - 1)), Fraction(0))
    return {"mean": m, "var": ss / (n - 1), "r1": num / ss}


def lre(value: float, ref: Fraction) -> float:
    if ref == 0:
        return -math.log10(abs(value)) if value != 0 else 16.0
    err = abs(Fraction(value) - ref) / abs(ref)
    return 16.0 if err == 0 else min(16.0, -math.log10(float(err)))


@pytest.mark.parametrize("name", UNIVARIATE)
def test_nist_univariate_certified_values(name: str) -> None:
    certified, data = read_nist(name)
    floats = [float(v) for v in data]
    exact = exact_stats([Fraction(f) for f in floats])  # exact arithmetic on the same doubles
    exact_s = Fraction(math.sqrt(exact["var"]))  # one rounding; far below the bounds below

    stats = numeric_stats(floats)
    x = np.array(floats)
    r1 = lag1_autocorrelation(x, np.ones(len(x), dtype=bool), stats.mean)
    assert r1.value is not None
    assert r1.pairs == len(x) - 1
    assert stats.std is not None

    got = {"mean": stats.mean, "s": stats.std, "r1": r1.value}
    ref_exact = {"mean": exact["mean"], "s": exact_s, "r1": exact["r1"]}
    for key in ("mean", "s", "r1"):
        ceiling = lre(float(ref_exact[key]), certified[key])
        assert lre(got[key], certified[key]) >= min(13.0, ceiling - 0.5), (key, ceiling)
        assert lre(got[key], ref_exact[key]) >= 13.0, key


def test_lag1_hand_worked() -> None:
    # 1,2,3,4: mean 2.5, deviations -1.5,-0.5,0.5,1.5; numerator 0.75-0.25+0.75 = 1.25;
    # denominator 5; r1 = 0.25.
    one = lag1_autocorrelation(np.array([1.0, 2, 3, 4]), np.ones(4, bool), 2.5)
    assert one.value == 0.25
    # 1,-1,1,-1: mean 0; numerator -3; denominator 4; r1 = -0.75.
    alt = lag1_autocorrelation(np.array([1.0, -1, 1, -1]), np.ones(4, bool), 0.0)
    assert alt.value == -0.75


def test_lag1_with_a_missing_value_uses_only_valid_adjacent_pairs() -> None:
    # 1, 2, (missing), 4, 5: mean 3, deviations -2,-1,_,1,2. Pairs (1,2) and (4,5):
    # numerator 2 + 2 = 4; denominator 4+1+1+4 = 10; r1 = 0.4, from 2 pairs.
    x = np.array([1.0, 2, np.nan, 4, 5])
    valid = np.array([True, True, False, True, True])
    r = lag1_autocorrelation(x, valid, 3.0)
    assert r.value == pytest.approx(0.4, rel=1e-15, abs=0)
    assert r.pairs == 2


def test_lag1_is_none_without_pairs_or_variance() -> None:
    alternating = np.array([1.0, np.nan, 2, np.nan, 3])
    valid = ~np.isnan(alternating)
    assert lag1_autocorrelation(alternating, valid, 2.0).value is None
    flat = np.array([5.0, 5, 5, 5])
    assert lag1_autocorrelation(flat, np.ones(4, bool), 5.0).value is None
    assert lag1_autocorrelation(np.array([1.0, 2]), np.ones(2, bool), 1.5).value is None


def test_row_order_changes_r1_but_not_mean_or_s() -> None:
    a = [1.0, 2, 3, 4]
    b = [1.0, 3, 2, 4]
    sa, sb = numeric_stats(a), numeric_stats(b)
    assert (sa.mean, sa.std) == (sb.mean, sb.std)
    # b: deviations -1.5, 0.5, -0.5, 1.5; numerator -0.75 - 0.25 - 0.75 = -1.75; r1 = -0.35.
    rb = lag1_autocorrelation(np.array(b), np.ones(4, bool), 2.5)
    assert rb.value == pytest.approx(-0.35, rel=1e-15, abs=0)


def test_lag1_near_the_double_limit_does_not_overflow() -> None:
    big = np.array([1.7e308, -1.7e308, 1.7e308, -1.7e308])
    r = lag1_autocorrelation(big, np.ones(4, bool), 0.0)
    assert r.value == -0.75  # the alternating case, scaled


def test_lag1_of_subnormal_values_neither_overflows_nor_underflows() -> None:
    # 1, 2, 3, 4 times 2^-1070 (exact subnormals): scaling is exact, so r1 is exactly 0.25 as
    # for 1, 2, 3, 4; unscaled, the squares would underflow to 0 and r1 would be null.
    tiny = np.array([1.0, 2, 3, 4]) * 2.0**-1070
    assert list(tiny / 2.0**-1070) == [1.0, 2, 3, 4]  # the values are exact
    r = lag1_autocorrelation(tiny, np.ones(4, bool), float(np.mean(tiny)))
    assert r.value == 0.25


def test_every_kth_counts_complete_rows_only() -> None:
    complete = np.ones(5_001, dtype=bool)
    rows, k = every_kth(complete, 5_000)
    assert k == 2
    assert rows[0] == 0
    assert rows[-1] == 5_000
    assert len(rows) == 2_501
    rows, k = every_kth(np.ones(5_000, dtype=bool), 5_000)
    assert k == 1
    assert len(rows) == 5_000
    # Incomplete rows interleaved: positions among the complete rows, then mapped back.
    mixed = np.array([True, False, True, True, False, True, True])  # complete: 0,2,3,5,6
    rows, k = every_kth(mixed, 2)  # n = 5, k = 3: complete rows 0 and 3 -> positions 0, 5
    assert k == 3
    assert rows.tolist() == [0, 5]


DAY = 86_400_000_000


def test_gaps_on_a_daily_series_with_a_missing_week() -> None:
    days = list(range(0, 10)) + list(range(17, 20))  # days 10-16 missing
    g = find_gaps(np.array([d * DAY for d in days], dtype=np.int64))
    assert g.median_interval == DAY
    assert g.total == 1
    assert (g.starts, g.ends) == ([9 * DAY], [17 * DAY])
    assert g.repeated == 0


def test_repeated_and_single_timestamps() -> None:
    g = find_gaps(np.array([0, 0, DAY, 2 * DAY], dtype=np.int64))
    assert g.repeated == 1
    assert g.total == 0
    one = find_gaps(np.array([5, 5], dtype=np.int64))
    assert one.median_interval is None
    assert one.total == 0
    assert one.repeated == 1


def test_gaps_listed_are_capped_but_counted() -> None:
    # 150 groups of four daily timestamps, 5 days between groups: 599 intervals, median 1 day,
    # and the 5-day jump lies between groups only, so 149 gaps.
    t, times = 0, []
    for _ in range(150):
        for step in (1, 1, 1, 5):
            times.append(t)
            t += step * DAY
    g = find_gaps(np.array(times, dtype=np.int64), listed=100)
    assert g.total == 149
    assert len(g.starts) == 100


def _explore(csv: bytes, **extra: object) -> ExploreComputation:
    source = {"kind": "upload", "content_base64": base64.b64encode(csv).decode()}
    return run_explore(ExploreRequest.model_validate({"source": source, **extra}))


def test_permuting_rows_keeps_mean_and_s_but_changes_r1() -> None:
    # 1,2,3,4 has r1 = 0.25 (hand-worked above); 1,3,2,4 has deviations -1.5,0.5,-0.5,1.5:
    # products -0.75 - 0.25 - 0.75 = -1.75 over 5, r1 = -0.35.
    a = _explore(b"x\n1\n2\n3\n4\n")
    b = _explore(b"x\n1\n3\n2\n4\n")
    sa, sb = a.columns[0].summary, b.columns[0].summary
    assert sa is not None
    assert sb is not None
    assert (sa.mean, sa.std) == (sb.mean, sb.std)
    assert a.columns[0].lag1 == 0.25
    assert b.columns[0].lag1 == -0.35


def test_time_order_keeps_ties_in_table_order_and_leaves_out_missing_dates() -> None:
    # Sorted stably by date: 2024-01-01 (x=1), then the tie on 01-02 in table order (x=2, then
    # x=3), then 01-03 (x=4); the row without a date (x=9) is left out: r1 of 1,2,3,4 = 0.25.
    # Its mean is 2.5 while the summary's (all five values) is 19/5.
    csv = b"d,x\n2024-01-02,2\n2024-01-01,1\nNA,9\n2024-01-02,3\n2024-01-03,4\n"
    result = _explore(csv, time_column="d")
    col = result.columns[0]
    assert col.lag1 == 0.25
    assert col.lag1_pairs == 3
    assert col.summary is not None
    assert col.summary.mean == 19 / 5
    assert result.time is not None
    assert result.time.values == [[1, 2, 3, 4]]
    assert result.time.repeated == 1
    assert result.time.rows_left_out == 1


def test_scatter_shows_every_kth_complete_row_of_a_large_table() -> None:
    # 10,002 rows: odd rows miss y, so 5,001 complete rows (data rows 1, 3, ..., 10,001),
    # k = ceil(5001 / 5000) = 2: shown data rows 1, 5, 9, ..., 10,001 (2,501 rows).
    lines = [b"x,y"] + [b"%d,%s" % (i, b"1" if i % 2 == 0 else b"NA") for i in range(10_002)]
    result = _explore(b"\n".join(lines) + b"\n")
    assert result.scatter.n_complete == 5_001
    assert result.scatter.k == 2
    assert result.scatter.source_rows[:3] == [1, 5, 9]
    assert result.scatter.source_rows[-1] == 10_001
    assert len(result.scatter.source_rows) == 2_501
    assert all(c.passed for c in result.checks)
