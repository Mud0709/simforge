"""Walk-forward API (roadmap 6.2, slice 3): shapes, hand-computed folds, the benchmark and the
uncertainty formulas recomputed from the response, every refusal, stored data and replay.

Expected values come from the plan's formulas worked here (and the sample CSV read directly),
never from the model's own output.
"""

from __future__ import annotations

import base64
import copy
import csv
import datetime as dt
import itertools
import json
import math
import random
import re
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scipy import stats

import simforge.quant.profiling as profiling_pkg

URL = "/api/v1/quant/backtest/walk-forward"
LOG = "/api/v1/experiments"
SAMPLES = Path(profiling_pkg.__file__).parent / "samples"
Z95 = float(stats.norm.ppf(0.975))
MOMENTUM = {"kind": "momentum", "lookback": [5, 10, 20]}
MA = {"kind": "ma_crossover", "fast": [5, 10], "slow": [10, 20, 50]}
MR = {"kind": "mean_reversion", "window": [10, 20], "entry": [1.0, 0.5]}
GRIDS = [MOMENTUM, MA, MR]
KINDS = [str(g["kind"]) for g in GRIDS]


def prices(sample_id: str) -> list[float]:
    with (SAMPLES / f"{sample_id}.csv").open() as f:
        return [float(row["price"]) for row in csv.DictReader(f)]


def sample(
    grid: dict[str, Any], sample_id: str = "momentum_prices", **extra: Any
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "sample", "sample_id": sample_id},
        "column": "price",
        "time_column": "date",
        "grid": grid,
    }
    body.update(extra)
    return body


def walk(prices_: list[float], grid: dict[str, Any], **extra: Any) -> dict[str, Any]:
    """An upload without a date column (periods_per_year given), secret column name."""
    data = ("secret_price\n" + "".join(f"{v!r}\n" for v in prices_)).encode()
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_price",
        "time_column": None,
        "periods_per_year": 252,
        "grid": grid,
    }
    body.update(extra)
    return body


def random_walk(n: int, seed: int = 1) -> list[float]:
    rng = random.Random(seed)
    p, out = 100.0, []
    for _ in range(n):
        p *= math.exp(rng.gauss(0.0003, 0.01))
        out.append(p)
    return out


def ok(client: TestClient, body: dict[str, Any]) -> dict[str, Any]:
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


def refused(client: TestClient, body: dict[str, Any] | str) -> str:
    """POST with saving on; assert 422 and an empty log; return the message text."""
    if isinstance(body, str):
        r = client.post(URL, content=body, headers={"Content-Type": "application/json"})
    else:
        r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    assert client.get(LOG).json() == []  # nothing stored for a refused request
    return r.text


# ------------------------------------------------------------ hand-worked expectations


def first_signal(grid: dict[str, Any]) -> int:
    if grid["kind"] == "momentum":
        return int(max(grid["lookback"]))
    if grid["kind"] == "ma_crossover":
        return int(max(grid["slow"])) - 1
    return int(max(grid["window"])) - 1


def expected_configs(grid: dict[str, Any]) -> list[dict[str, Any]]:
    if grid["kind"] == "momentum":
        return [{"kind": "momentum", "lookback": k} for k in sorted(set(grid["lookback"]))]
    if grid["kind"] == "ma_crossover":
        return [
            {"kind": "ma_crossover", "fast": f, "slow": s}
            for f, s in itertools.product(sorted(set(grid["fast"])), sorted(set(grid["slow"])))
            if f < s
        ]
    return [
        {"kind": "mean_reversion", "window": w, "entry": e}
        for w, e in itertools.product(sorted(set(grid["window"])), sorted(set(grid["entry"])))
    ]


def expected_folds(start: int, n: int, split: dict[str, Any]) -> list[tuple[int, int, int, int]]:
    """(train_start, train_end, test_start, test_end) by the plan's D3, worked by hand."""
    if split["kind"] == "holdout":
        k = math.floor(split["train_share"] * (n - start))
        return [(start, start + k, start + k, n)]
    out = []
    t = start + split["train"]
    while t < n:
        first = start if split["anchored"] else t - split["train"]
        out.append((first, t, t, min(t + split["test"], n)))
        t += split["test"]
    return out


def block_rule(m: int) -> int:
    b = 1
    while b**3 < m:
        b += 1
    return min(b, max(1, m // 4))


SPLITS = [
    {"kind": "holdout"},
    {"kind": "holdout", "train_share": 0.5},
    {"kind": "holdout", "train_share": 0.9},
    {"kind": "walk_forward", "train": 200, "test": 100, "anchored": False},
    {"kind": "walk_forward", "train": 200, "test": 100, "anchored": True},
    {"kind": "walk_forward", "train": 150, "test": 130},  # last window cut: default rolling
]


def with_defaults(split: dict[str, Any]) -> dict[str, Any]:
    d = (
        {"kind": "holdout", "train_share": 0.7}
        if split["kind"] == "holdout"
        else {"anchored": False}
    )
    return {**d, **split}


# ---------------------------------------------------------------- happy paths


@pytest.mark.parametrize("split", SPLITS, ids=lambda s: json.dumps(s, sort_keys=True))
@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
def test_shape_folds_checks_and_configuration_order(
    client: TestClient, grid: dict[str, Any], split: dict[str, Any]
) -> None:
    out = ok(client, sample(grid, split=split))
    n = 1000
    assert out["model"]["id"] == "quant.backtest.walk_forward"
    # Configurations: lexicographic order of the parameter tuples, MA pairs only fast < slow.
    assert out["configurations"] == expected_configs(grid)
    # Folds by hand from S = max first signal + 2.
    start = first_signal(grid) + 2
    assert out["resolved"]["span_start"] == start
    assert out["resolved"]["n"] == n
    assert out["resolved"]["configurations"] == len(out["configurations"])
    want = expected_folds(start, n, with_defaults(split))
    got = [(f["train_start"], f["train_end"], f["test_start"], f["test_end"]) for f in out["folds"]]
    assert got == want
    assert out["resolved"]["folds"] == len(want)
    assert [f["index"] for f in out["folds"]] == list(range(len(want)))
    assert all(0 <= f["chosen"] < len(out["configurations"]) for f in out["folds"])
    assert out["resolved"]["periods"] == n - want[0][2]
    assert len(out["plot"]["equity"]) == out["resolved"]["periods"] + 1  # E_0 = 1 included
    assert out["out_of_sample"]["periods"] == out["resolved"]["periods"]
    # Every check passed; the informational one carries None.
    by_id = {c["id"]: c for c in out["checks"]}
    assert set(by_id) == {"selection_no_future", "oos_positions_match", "bootstrap_seeded"}
    assert by_id["selection_no_future"]["passed"] is True
    assert by_id["oos_positions_match"]["passed"] is True
    assert by_id["bootstrap_seeded"]["passed"] is None
    assert by_id["bootstrap_seeded"]["kind"] == "informational"
    assert out["out_of_sample"]["label"] == "point_estimate"


@pytest.mark.parametrize("sample_id", ["momentum_prices", "mean_reverting_prices"])
@pytest.mark.parametrize("direction", ["long_only", "long_short"])
def test_checks_pass_on_both_samples_and_directions(
    client: TestClient, sample_id: str, direction: str
) -> None:
    out = ok(client, sample(MA, sample_id, direction=direction))
    assert [c["passed"] for c in out["checks"] if c["kind"] == "exact_identity"] == [True, True]


def test_grids_are_sorted_and_deduplicated(client: TestClient) -> None:
    out = ok(client, sample({"kind": "momentum", "lookback": [20, 5, 10, 5, 20]}))
    assert out["settings"]["grid"]["lookback"] == [5, 10, 20]
    assert out["configurations"] == expected_configs(MOMENTUM)
    out = ok(
        client, sample({"kind": "mean_reversion", "window": [20, 10, 10], "entry": [1.0, 0.5, 1.0]})
    )
    assert out["settings"]["grid"] == {
        "kind": "mean_reversion",
        "window": [10, 20],
        "entry": [0.5, 1.0],
    }
    assert [(c["window"], c["entry"]) for c in out["configurations"]] == [
        (10, 0.5),
        (10, 1.0),
        (20, 0.5),
        (20, 1.0),
    ]


def test_ma_grid_drops_pairs_that_are_not_fast_below_slow(client: TestClient) -> None:
    out = ok(client, sample({"kind": "ma_crossover", "fast": [10, 20], "slow": [10, 20, 30]}))
    pairs = [(c["fast"], c["slow"]) for c in out["configurations"]]
    assert pairs == [(10, 20), (10, 30), (20, 30)]  # (10,10), (20,10), (20,20) dropped
    assert out["resolved"]["configurations"] == 3


def test_one_walk_forward_fold_equals_the_holdout_with_the_same_train_length(
    client: TestClient,
) -> None:
    """D3 invariant: S = 22, M = 978, holdout 0.7 trains 684 periods and tests the other 294;
    a walk-forward of train 684, test 294 has exactly one such fold."""
    a = ok(client, sample(MOMENTUM, split={"kind": "holdout", "train_share": 0.7}))
    b = ok(client, sample(MOMENTUM, split={"kind": "walk_forward", "train": 684, "test": 294}))
    assert len(b["folds"]) == 1
    assert a["folds"] == b["folds"]
    assert a["out_of_sample"] == b["out_of_sample"]
    assert a["uncertainty"] == b["uncertainty"]


# ------------------------------------------------- benchmark and uncertainty from the response


@pytest.mark.parametrize("cost_bps", [0.0, 10.0, 250.0])
@pytest.mark.parametrize("split", SPLITS[:1] + SPLITS[3:5], ids=["holdout", "rolling", "anchored"])
def test_benchmark_total_return_by_hand_from_the_csv(
    client: TestClient, split: dict[str, Any], cost_bps: float
) -> None:
    out = ok(client, sample(MA, split=split, cost_bps=cost_bps))
    p = prices("momentum_prices")
    t1 = out["folds"][0]["test_start"]
    c = cost_bps / 1e4
    # Long from close T1 - 1 (one entry cost), held to the last close; no exit cost.
    want = (1 - c) * p[-1] / p[t1 - 1] - 1
    # Tolerance: a product of ~300 ratios in float; the error is a few 1e-16 per step, < 1e-12.
    assert out["benchmark"]["total_return"] == pytest.approx(want, rel=1e-12, abs=1e-14)
    assert out["benchmark"]["periods"] == out["out_of_sample"]["periods"]


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("sample_id", ["momentum_prices", "mean_reverting_prices"])
def test_sharpe_standard_errors_and_intervals_by_formula(
    client: TestClient, grid: dict[str, Any], sample_id: str
) -> None:
    out = ok(client, sample(grid, sample_id))
    u = out["uncertainty"]
    q = out["resolved"]["periods_per_year"]
    m = out["resolved"]["periods"]
    assert q == 252
    assert u["sharpe"] == pytest.approx(out["out_of_sample"]["sharpe"], rel=1e-12)
    sr = u["sharpe"] / math.sqrt(q)  # per period
    # Lo (2002): sqrt((1 + SR^2/2)/m) per period, annualised by sqrt(q). Pure algebra on the
    # response's own Sharpe: float rounding only.
    lo = math.sqrt((1 + sr * sr / 2) / m) * math.sqrt(q)
    assert u["lo_se"] == pytest.approx(lo, rel=1e-12)
    # Mertens (2002) from the response's own skew and raw kurtosis.
    v = 1 + sr * sr / 2 - u["skew"] * sr + (u["kurtosis"] - 3) * sr * sr / 4
    assert u["mertens_se"] == pytest.approx(math.sqrt(v / m) * math.sqrt(q), rel=1e-12)
    # Intervals SR +- z SE with z = Phi^-1(0.975) from scipy: rounding only.
    for se, iv in [(u["lo_se"], u["lo_interval"]), (u["mertens_se"], u["mertens_interval"])]:
        assert iv[0] == pytest.approx(u["sharpe"] - Z95 * se, rel=1e-12)
        assert iv[1] == pytest.approx(u["sharpe"] + Z95 * se, rel=1e-12)
    # Bootstrap: percentile intervals are ordered, a drawdown is a share, labels stated.
    b = u["bootstrap"]
    assert b["reps"] == 1000
    assert b["block"] == block_rule(m)
    assert out["resolved"]["block"] == b["block"]
    assert out["resolved"]["block_source"] == "rule"
    for key in ("sharpe", "mean_return", "max_drawdown"):
        assert b[key][0] <= b[key][1]
    assert 0.0 <= b["max_drawdown"][0] <= b["max_drawdown"][1] <= 1.0
    assert b["constant"] == 0


def test_block_rule_and_given_block(client: TestClient) -> None:
    # The smallest b with b^3 >= m, capped at m // 4; shares of the sample give varied m.
    for share in (0.5, 0.7, 0.9):
        out = ok(client, sample(MOMENTUM, split={"kind": "holdout", "train_share": share}))
        m = out["resolved"]["periods"]
        assert out["resolved"]["block"] == block_rule(m)
        assert (out["resolved"]["block"] - 1) ** 3 < m <= out["resolved"]["block"] ** 3
    # A short out-of-sample span: 70 prices after the first signal (S = 7), holdout 0.5.
    out = ok(
        client,
        walk(
            random_walk(60),
            {"kind": "momentum", "lookback": [5]},
            split={"kind": "holdout", "train_share": 0.5},
        ),
    )
    m = out["resolved"]["periods"]
    assert m == 27  # S = 7, M = 53, train floor(26.5) = 26, test 27
    assert out["resolved"]["block"] == block_rule(m) == 3  # 3^3 = 27 >= 27 > 2^3
    # A given block is used as is, up to m // 4 inclusive.
    m = ok(client, sample(MOMENTUM))["resolved"]["periods"]
    cap = m // 4
    out = ok(client, sample(MOMENTUM, block=cap))
    assert out["resolved"]["block"] == cap
    assert out["resolved"]["block_source"] == "given"
    assert out["uncertainty"]["bootstrap"]["block"] == cap


# ----------------------------------------------------------------------- seeds


def strip(out: dict[str, Any], *, bootstrap: bool) -> dict[str, Any]:
    d = copy.deepcopy(out)
    d.pop("metadata")
    if bootstrap:
        d["uncertainty"].pop("bootstrap")
        d["settings"].pop("seed")
        d["checks"] = [c for c in d["checks"] if c["id"] != "bootstrap_seeded"]
    return d


def test_seed_reproduces_and_a_different_seed_changes_only_the_bootstrap(
    client: TestClient,
) -> None:
    a = ok(client, sample(MA, seed=7))
    b = ok(client, sample(MA, seed=7))
    c = ok(client, sample(MA, seed=8))
    assert strip(a, bootstrap=False) == strip(b, bootstrap=False)  # identical bodies
    assert a["uncertainty"]["bootstrap"] != c["uncertainty"]["bootstrap"]
    assert strip(a, bootstrap=True) == strip(c, bootstrap=True)  # nothing else moves
    assert c["settings"]["seed"] == 8


# ---------------------------------------------------------------------- refusals

BAD_GRIDS: list[Any] = [
    {"kind": "momentum", "lookback": [0]},
    {"kind": "momentum", "lookback": [1001]},
    {"kind": "momentum", "lookback": []},
    {"kind": "momentum", "lookback": list(range(1, 22))},  # 21 values
    {"kind": "momentum", "lookback": ["5"]},
    {"kind": "momentum", "lookback": [5.0]},
    {"kind": "momentum", "lookback": [True]},
    {"kind": "momentum", "lookback": 5},  # not a list
    {"kind": "momentum", "lookback": [5], "extra": 1},
    {"kind": "ma_crossover", "fast": [1], "slow": [20]},
    {"kind": "ma_crossover", "fast": [1000], "slow": [1000]},
    {"kind": "ma_crossover", "fast": [5], "slow": [2]},
    {"kind": "ma_crossover", "fast": [5], "slow": [1001]},
    {"kind": "ma_crossover", "fast": [10], "slow": [10]},  # no pair fast < slow
    {"kind": "ma_crossover", "fast": [20, 30], "slow": [10, 20]},  # still none
    {"kind": "ma_crossover", "fast": [], "slow": [20]},
    {"kind": "ma_crossover", "fast": [5], "slow": []},
    {"kind": "ma_crossover", "fast": list(range(2, 23)), "slow": [50]},
    {"kind": "ma_crossover", "fast": ["5"], "slow": [20]},
    {"kind": "ma_crossover", "fast": [5.0], "slow": [20]},
    {"kind": "ma_crossover", "fast": [5], "slow": [20.0]},
    {"kind": "mean_reversion", "window": [4], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [1001], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [20], "entry": [0.2]},
    {"kind": "mean_reversion", "window": [20], "entry": [5.01]},
    {"kind": "mean_reversion", "window": [20], "entry": []},
    {"kind": "mean_reversion", "window": [], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [20], "entry": [0.25 + 0.2 * i for i in range(21)][:21]},
    {"kind": "mean_reversion", "window": list(range(5, 26)), "entry": [1.0]},
    {"kind": "mean_reversion", "window": ["20"], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [20.0], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [20], "entry": ["1.0"]},
    {"kind": "mean_reversion", "window": [20]},  # entry required
    {"kind": "buy_and_hold"},  # not a grid kind
    {"kind": "pairs", "lookback": [5]},
    {"lookback": [5]},  # no kind
]


@pytest.mark.parametrize("bad", BAD_GRIDS)
def test_bad_grids_are_refused(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, sample(bad))


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_grid_values_are_refused(client: TestClient, literal: str) -> None:
    raw = (
        '{"source": {"kind": "sample", "sample_id": "momentum_prices"}, "column": "price", '
        '"time_column": "date", "grid": {"kind": "mean_reversion", "window": [10], '
        f'"entry": [{literal}]}}, "save_experiment": true}}'
    )
    refused(client, raw)


@pytest.mark.parametrize("literal", ["NaN", "Infinity"])
def test_non_finite_cost_and_share_are_refused(client: TestClient, literal: str) -> None:
    head = (
        '{"source": {"kind": "sample", "sample_id": "momentum_prices"}, "column": "price", '
        '"time_column": "date", "grid": {"kind": "momentum", "lookback": [5]}, '
    )
    refused(client, head + f'"cost_bps": {literal}}}')
    refused(client, head + f'"split": {{"kind": "holdout", "train_share": {literal}}}}}')


@pytest.mark.parametrize(
    "bad",
    [
        {"split": {"kind": "holdout", "train_share": 0.49}},
        {"split": {"kind": "holdout", "train_share": 0.91}},
        {"split": {"kind": "holdout", "train_share": 0.0}},
        {"split": {"kind": "holdout", "train_share": "0.7"}},
        {"split": {"kind": "holdout", "extra": 1}},
        {"split": {"kind": "walk_forward", "train": 19, "test": 50}},
        {"split": {"kind": "walk_forward", "train": 50, "test": 19}},
        {"split": {"kind": "walk_forward", "train": 50_001, "test": 50}},
        {"split": {"kind": "walk_forward", "train": 50.0, "test": 50}},
        {"split": {"kind": "walk_forward", "train": "50", "test": 50}},
        {"split": {"kind": "walk_forward", "train": 50}},  # test required
        {"split": {"kind": "expanding"}},
        {"bootstrap_reps": 199},
        {"bootstrap_reps": 5001},
        {"bootstrap_reps": 1000.0},
        {"bootstrap_reps": "1000"},
        {"block": 0},
        {"block": 12_501},
        {"block": 5.0},
        {"seed": -1},
        {"seed": 2**53},
        {"seed": 1.0},
        {"cost_bps": -0.01},
        {"cost_bps": 500.01},
        {"periods_per_year": 0},
        {"periods_per_year": 100_001},
        {"periods_per_year": 252.0},
        {"direction": "short_only"},
        {"secret_extra": 1},  # extra top-level field
        {"column": ""},
        {"strategy": {"kind": "momentum", "lookback": 5}},  # 6.1's field is not accepted here
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, sample(MOMENTUM, **bad))


def test_cost_and_share_bounds_are_inclusive(client: TestClient) -> None:
    for cost in (0.0, 500.0):
        assert ok(client, sample(MOMENTUM, cost_bps=cost))["settings"]["cost_bps"] == cost
    for share in (0.5, 0.9):
        split = {"kind": "holdout", "train_share": share}
        assert ok(client, sample(MOMENTUM, split=split))["folds"]
    for reps in (200, 5000):
        assert (
            ok(client, sample(MOMENTUM, bootstrap_reps=reps))["uncertainty"]["bootstrap"]["reps"]
            == reps
        )


def test_missing_periods_per_year_without_a_date_column_is_refused(client: TestClient) -> None:
    body = walk(random_walk(200), MOMENTUM)
    del body["periods_per_year"]
    assert "periods_per_year" in refused(client, body)
    assert ok(client, {**body, "periods_per_year": 12})["resolved"]["periods_per_year"] == 12


def test_too_few_periods_for_a_split_is_refused_with_the_counts(client: TestClient) -> None:
    # Momentum [5]: S = 7. 40 prices give M = 33: k = floor(0.7 * 33) = 23 train, 10 test.
    text = refused(client, walk(random_walk(40), {"kind": "momentum", "lookback": [5]}))
    assert "20" in text
    assert "33" in text
    # 7 + 40 = 47 prices give M = 40 and share 0.5: 20 and 20, exactly the minimum: accepted.
    out = ok(
        client,
        walk(
            random_walk(47),
            {"kind": "momentum", "lookback": [5]},
            split={"kind": "holdout", "train_share": 0.5},
        ),
    )
    assert [
        (f["train_end"] - f["train_start"], f["test_end"] - f["test_start"]) for f in out["folds"]
    ] == [(20, 20)]
    # One period fewer leaves 19 test periods: refused.
    refused(
        client,
        walk(
            random_walk(46),
            {"kind": "momentum", "lookback": [5]},
            split={"kind": "holdout", "train_share": 0.5},
        ),
    )


def test_walk_forward_with_no_room_for_a_full_test_window_is_refused(client: TestClient) -> None:
    grid = {"kind": "momentum", "lookback": [5]}
    split = {"kind": "walk_forward", "train": 30, "test": 30}
    # S = 7: needs 7 + 30 + 30 = 67 prices.
    refused(client, walk(random_walk(66), grid, split=split))
    assert len(ok(client, walk(random_walk(67), grid, split=split))["folds"]) == 1


def test_the_last_test_window_is_cut_at_the_series_end_whatever_its_length(
    client: TestClient,
) -> None:
    grid = {"kind": "momentum", "lookback": [5]}
    split = {"kind": "walk_forward", "train": 30, "test": 30}
    # 7 + 30 + 30 + 3 = 70 prices: folds test [37, 67) and [67, 70): the last has 3 periods.
    out = ok(client, walk(random_walk(70), grid, split=split))
    assert [(f["test_start"], f["test_end"]) for f in out["folds"]] == [(37, 67), (67, 70)]


def test_more_than_100_folds_is_refused_and_exactly_100_is_accepted(client: TestClient) -> None:
    grid = {"kind": "momentum", "lookback": [5]}
    split = {"kind": "walk_forward", "train": 20, "test": 20}
    # S = 7, folds start at 27 and step 20: n = 27 + 20 * 100 = 2027 gives exactly 100 folds.
    out = ok(client, walk(random_walk(2027), grid, split=split))
    assert len(out["folds"]) == 100
    text = refused(client, walk(random_walk(2028), grid, split=split))  # a 101st (1-period) fold
    assert "100" in text


def test_block_above_a_quarter_of_the_out_of_sample_periods_is_refused(client: TestClient) -> None:
    m = ok(client, sample(MOMENTUM))["resolved"]["periods"]  # 294
    text = refused(client, sample(MOMENTUM, block=m // 4 + 1))
    assert "quarter" in text
    assert str(m) in text


# ------------------------------------------------------------------ work limits


def long_walk(n: int = 50_000) -> list[float]:
    return random_walk(n, seed=3)


def test_signal_work_limit_is_stated(client: TestClient) -> None:
    # Charge = n x sum(window + 1) x 4 = 50,000 x (1,001 + 801) x 4 = 360 million > 300,300,000.
    text = refused(client, walk(long_walk(), {"kind": "momentum", "lookback": [800, 1000]}))
    assert "limit of 300,300,000" in text
    assert "signals" in text


def test_ranking_work_limit_is_stated(client: TestClient) -> None:
    # 400 configurations x (50,000 + the anchored train windows, 100 folds of about 25,000 on
    # average) is about 1e9 > 200,000,000; signals (about 70 million) pass.
    grid = {
        "kind": "mean_reversion",
        "window": list(range(5, 25)),
        "entry": [0.25 + 0.25 * i for i in range(20)],
    }
    split = {"kind": "walk_forward", "train": 20, "test": 500, "anchored": True}
    text = refused(client, walk(long_walk(), grid, split=split))
    assert "limit of 200,000,000" in text
    assert "ranking" in text


def test_bootstrap_work_limit_is_stated(client: TestClient) -> None:
    # B x m = 5,000 x about 15,000 out-of-sample periods = 75 million > 10,000,000.
    body = walk(long_walk(), {"kind": "momentum", "lookback": [1]}, bootstrap_reps=5000)
    text = refused(client, body)
    assert "limit of 10,000,000" in text
    assert "bootstrap" in text


# --------------------------------------------------------------- stored data and replay


def test_a_saved_run_stores_positions_not_names_or_values_and_replays(client: TestClient) -> None:
    values = [7777.3125 + 13.0 * ((t * 5) % 9) + 0.25 * t for t in range(120)]
    rows = "".join(
        f"{dt.date(1999, 1, 4) + dt.timedelta(days=t)},{v!r},lbl{t}\n" for t, v in enumerate(values)
    )
    data = ("secret_day,secret_price,secret_label\n" + rows).encode()
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    grid = {"kind": "mean_reversion", "window": [5, 8], "entry": [0.75, 1.0]}
    split = {"kind": "walk_forward", "train": 30, "test": 25, "anchored": True}
    body = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_price",
        "time_column": "secret_day",
        "recipe": recipe,
        "grid": grid,
        "split": split,
        "direction": "long_short",
        "seed": 99,
        "save_experiment": True,
    }
    out = ok(client, body)
    run_id = out["metadata"]["run_id"]
    record = client.get(f"{LOG}/{run_id}").json()
    inputs = record["inputs"]
    assert record["model_id"] == "quant.backtest.walk_forward"
    # Columns are positions in the cleaned table (label dropped: day 0, price 1), not names.
    assert inputs["column"] == 1
    assert inputs["time_column"] == 0
    assert inputs["recipe"] == {"sha256": out["recipe_sha256"], "steps": 1}
    assert inputs["grid"] == grid
    assert inputs["split"] == split
    assert inputs["direction"] == "long_short"
    assert inputs["seed"] == 99
    assert inputs["bootstrap_reps"] == 1000
    assert inputs["block"] is None
    assert inputs["periods_per_year"] is None
    stored = repr(record)
    for secret in ("secret_day", "secret_price", "secret_label", "lbl", "7777", "1999-"):
        assert secret not in stored, secret
    # The summary holds counts and the headline numbers, not series.
    s = record["summary"]
    assert s["folds"] == len(out["folds"])
    assert s["sharpe"] == pytest.approx(out["out_of_sample"]["sharpe"], rel=1e-12)
    assert s["total_return"] == pytest.approx(out["out_of_sample"]["total_return"], rel=1e-12)
    file = {"content_base64": base64.b64encode(data).decode()}
    replay = client.post(f"{LOG}/{run_id}/replay", json={"dataset": file, "recipe": recipe})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("split", [SPLITS[0], SPLITS[3]], ids=["holdout", "rolling"])
def test_sample_runs_replay_identically(
    client: TestClient, grid: dict[str, Any], split: dict[str, Any]
) -> None:
    out = ok(client, sample(grid, split=split, direction="long_short", save_experiment=True))
    replay = client.post(f"{LOG}/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"
    stored = client.get(f"{LOG}/{out['metadata']['run_id']}").json()["summary"]
    assert stored["sharpe"] == pytest.approx(out["out_of_sample"]["sharpe"], rel=1e-9)


def test_an_unsaved_run_leaves_the_log_empty(client: TestClient) -> None:
    ok(client, sample(MOMENTUM))
    assert client.get(LOG).json() == []


def _ruin_body(lift_from: int) -> dict[str, object]:
    """A falling series (momentum lookback 1 is short) whose price jumps x5 at a test period."""
    import base64

    n = 200
    p = [100 * 0.99**t for t in range(n)]
    for i in range(lift_from, n):
        p[i] *= 5
    data = ("x\n" + "".join(f"{v!r}\n" for v in p)).encode()
    return {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "x",
        "periods_per_year": 252,
        "grid": {"kind": "momentum", "lookback": [1]},
        "direction": "long_short",
    }


@pytest.mark.parametrize("offset", [1, 10])
def test_ruined_out_of_sample_path_gives_no_intervals(client: TestClient, offset: int) -> None:
    # Holdout 0.7 of 197 periods from span start 3: test starts at period 3 + 137 = 140. A x5
    # jump while short ruins the path at that period (offset 1: one period left before ruin,
    # fewer than the bootstrap needs; offset 10: more, but the metrics stop at the ruin).
    r = client.post(WF_URL_RUIN, json=_ruin_body(140 + offset))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["ruined"] is not None
    u = out["uncertainty"]
    assert u["sharpe"] is None
    assert u["lo_interval"] is None
    assert u["bootstrap"]["sharpe"] is None
    assert any("ruined" in note for note in out["notes"])


WF_URL_RUIN = "/api/v1/quant/backtest/walk-forward"


@pytest.mark.parametrize("path", ["run", "walk-forward", "overfit"])
@pytest.mark.parametrize("n", [1, 2])
def test_a_dated_series_too_short_for_any_spacing_is_refused(
    client: TestClient, path: str, n: int
) -> None:
    # One date has no spacing to suggest periods per year from: a refusal, not a crash.
    rows = "".join(f"2024-01-0{i + 1},{100 + i}\n" for i in range(n))
    source = {
        "kind": "upload",
        "content_base64": base64.b64encode(f"date,price\n{rows}".encode()).decode(),
    }
    body: dict[str, Any] = {
        "source": source,
        "column": "price",
        "time_column": "date",
        "save_experiment": False,
    }
    if path == "run":
        body["strategy"] = {"kind": "momentum", "lookback": 5}
    else:
        body["grid"] = {"kind": "momentum", "lookback": [5, 10]}
    r = client.post(f"/api/v1/quant/backtest/{path}", json=body)
    assert r.status_code == 422, r.text
    detail = r.json()["detail"]
    assert isinstance(detail, str), detail  # the model's own words, not a schema error
    assert re.search(r"-\d", detail) is None, detail  # no negative period counts
