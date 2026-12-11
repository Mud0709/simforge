"""Overfitting dashboard API (roadmap 6.3-6.4): shapes, ranks by hand, the noise guide, the
permutation null and PSR/DSR recomputed from the response, every refusal, the no-future
guarantee, stored data and replay.

Expected values come from the plan's formulas worked here (the sample CSVs read directly, a
plain-numpy backtest of the momentum rule, scipy for Spearman and the normal quadrature), never
from the model's own output.
"""

from __future__ import annotations

import base64
import copy
import csv
import fnmatch
import itertools
import json
import math
import random
import warnings
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy import integrate, stats

import simforge.quant.profiling as profiling_pkg
from simforge.api.registry import get_entry

URL = "/api/v1/quant/backtest/overfit"
LOG = "/api/v1/experiments"
SAMPLES = Path(profiling_pkg.__file__).parent / "samples"
Q = 252
REPS = 100  # the smallest allowed B: keeps the suite fast
MOMENTUM = {"kind": "momentum", "lookback": [5, 10, 20]}
MA = {"kind": "ma_crossover", "fast": [5, 10], "slow": [10, 20, 50]}
MR = {"kind": "mean_reversion", "window": [10, 20], "entry": [1.0, 0.5]}
GRIDS = [MOMENTUM, MA, MR]
KINDS = [str(g["kind"]) for g in GRIDS]


def sample_prices(sample_id: str) -> list[float]:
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
        "null_reps": REPS,
    }
    body.update(extra)
    return body


def upload(prices_: list[float], grid: dict[str, Any], **extra: Any) -> dict[str, Any]:
    """An upload without a date column (periods_per_year given), secret column name."""
    data = ("secret_price\n" + "".join(f"{v!r}\n" for v in prices_)).encode()
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_price",
        "time_column": None,
        "periods_per_year": Q,
        "grid": grid,
        "null_reps": REPS,
    }
    body.update(extra)
    return body


def random_walk(n: int, seed: int = 1, drift: float = 0.0003) -> list[float]:
    rng = random.Random(seed)
    p, out = 100.0, []
    for _ in range(n):
        p *= math.exp(rng.gauss(drift, 0.01))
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


def first_signal(grid: dict[str, Any]) -> int:
    if grid["kind"] == "momentum":
        return int(max(grid["lookback"]))
    if grid["kind"] == "ma_crossover":
        return int(max(grid["slow"])) - 1
    return int(max(grid["window"])) - 1


def hand_ranks(values: list[float | None]) -> list[int | None]:
    """1 = best; a tie shares the better rank (1 + the number of strictly better values)."""
    defined = [v for v in values if v is not None]
    return [None if v is None else 1 + sum(d > v for d in defined) for v in values]


def e_max(n: int) -> float:
    """E[max of n standard normals] = integral of x n phi(x) Phi(x)^(n-1) dx, scipy quad."""
    if n == 1:
        return 0.0
    value, _ = integrate.quad(
        lambda x: x * n * stats.norm.pdf(x) * stats.norm.cdf(x) ** (n - 1), -12, 12, epsabs=1e-13
    )
    return float(value)


def momentum_returns(
    p: list[float], k: int, cost: float, start: int, end: int, direction: str = "long_only"
) -> np.ndarray[Any, np.dtype[np.float64]]:
    """Plain-numpy period returns R_t, t = start..end-1, of the lookback-k momentum rule.

    Signal s_t = sign(P_t - P_{t-k}) at close t (long_only maps -1 to 0); the position held
    over period t is w_{t-1} = s_{t-2} (a one-bar delay); R_t = (1 - c |w_{t-1} - w_{t-2}|)
    (1 + w_{t-1}(P_t/P_{t-1} - 1)) - 1.
    """

    def s(t: int) -> int:
        if t < k:
            return 0
        v = int(np.sign(p[t] - p[t - k]))
        return max(v, 0) if direction == "long_only" else v

    out = []
    for t in range(start, end):
        held, before = s(t - 2), s(t - 3)
        growth = 1.0 + held * (p[t] / p[t - 1] - 1.0)
        out.append((1.0 - cost * abs(held - before)) * growth - 1.0)
    return np.array(out)


def split_by_formula(n: int, start: int, share: float) -> int:
    """train_end = S + floor(share (n - S)) (6.2's holdout)."""
    return start + math.floor(share * (n - start))


def strip(out: dict[str, Any]) -> dict[str, Any]:
    d = copy.deepcopy(out)
    d.pop("metadata")  # run id, timings
    return d


# ---------------------------------------------------------------- happy paths: shape


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("sample_id", ["momentum_prices", "mean_reverting_prices"])
def test_shape_resolved_span_and_checks(
    client: TestClient, grid: dict[str, Any], sample_id: str
) -> None:
    out = ok(client, sample(grid, sample_id))
    n = 1000
    assert out["model"]["id"] == "quant.backtest.overfit"
    assert out["configurations"] == expected_configs(grid)
    trials = len(out["configurations"])
    assert len(out["rows"]) == trials == out["resolved"]["trials"]
    assert [r["index"] for r in out["rows"]] == list(range(trials))
    start = first_signal(grid) + 2
    r = out["resolved"]
    assert (r["n"], r["span_start"], r["periods_per_year"]) == (n, start, Q)
    assert r["periods_per_year_source"] == "dates"
    assert r["train_end"] == split_by_formula(n, start, 0.7)
    assert r["train_periods"] == r["train_end"] - start
    assert r["test_periods"] == n - r["train_end"]
    assert out["null"]["reps"] == REPS
    assert out["noise"]["trials"] == out["deflated"]["trials"] == trials
    by_id = {c["id"]: c for c in out["checks"]}
    assert set(by_id) == {
        "selection_in_sample_only",
        "null_in_sample_only",
        "null_seeded",
    }
    for key in ("selection_in_sample_only", "null_in_sample_only"):
        assert by_id[key]["passed"] is True
        assert by_id[key]["kind"] == "exact_identity"
    assert by_id["null_seeded"]["passed"] is None
    assert by_id["null_seeded"]["kind"] == "informational"


@pytest.mark.parametrize("share", [0.5, 0.7, 0.9])
def test_split_follows_train_share(client: TestClient, share: float) -> None:
    out = ok(client, sample(MOMENTUM, train_share=share))
    assert out["resolved"]["train_end"] == split_by_formula(1000, 22, share)
    assert out["settings"]["train_share"] == share


def test_ma_crossover_keeps_only_fast_below_slow_pairs(client: TestClient) -> None:
    out = ok(client, sample({"kind": "ma_crossover", "fast": [10, 20], "slow": [10, 20, 30]}))
    pairs = [(c["fast"], c["slow"]) for c in out["configurations"]]
    assert pairs == [(10, 20), (10, 30), (20, 30)]
    assert len(out["rows"]) == out["resolved"]["trials"] == 3


def test_grids_are_sorted_and_deduplicated(client: TestClient) -> None:
    out = ok(client, sample({"kind": "momentum", "lookback": [20, 5, 10, 5, 20]}))
    assert out["settings"]["grid"]["lookback"] == [5, 10, 20]
    assert out["configurations"] == expected_configs(MOMENTUM)
    assert out["resolved"]["trials"] == 3


# ---------------------------------------------------------------- ranks, best, degradation


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("sample_id", ["momentum_prices", "mean_reverting_prices"])
def test_ranks_best_difference_and_rank_correlation(
    client: TestClient, grid: dict[str, Any], sample_id: str
) -> None:
    out = ok(client, sample(grid, sample_id))
    rows = out["rows"]
    ins = [r["in_sample_sharpe"] for r in rows]
    oos = [r["out_of_sample_sharpe"] for r in rows]
    assert [r["in_sample_rank"] for r in rows] == hand_ranks(ins)
    assert [r["out_of_sample_rank"] for r in rows] == hand_ranks(oos)
    # Best: the largest in-sample Sharpe, the first of any tie.
    best = out["best"]
    top = max(v for v in ins if v is not None)
    assert best["index"] == ins.index(top)
    assert best["in_sample_sharpe"] == rows[best["index"]]["in_sample_sharpe"] == top
    assert best["out_of_sample_sharpe"] == rows[best["index"]]["out_of_sample_sharpe"]
    assert best["out_of_sample_rank"] == rows[best["index"]]["out_of_sample_rank"]
    assert best["ranked"] == sum(v is not None for v in oos)
    # Difference = out of sample minus in sample: rounding of one subtraction only.
    assert best["difference"] == pytest.approx(
        best["out_of_sample_sharpe"] - best["in_sample_sharpe"], rel=1e-12, abs=1e-12
    )
    # Spearman over the settings with both values defined, from scipy.
    pairs = [(a, b) for a, b in zip(ins, oos, strict=True) if a is not None and b is not None]
    assert out["degradation"]["pairs"] == len(pairs)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        want = stats.spearmanr([a for a, _ in pairs], [b for _, b in pairs]).statistic
    assert out["degradation"]["rank_correlation"] == pytest.approx(float(want), abs=1e-12)


def test_ties_share_the_better_rank_and_the_best_goes_to_the_first(client: TestClient) -> None:
    # Window 5 can reach |z| = 4/sqrt(5) = 1.789 at most, so entries 1.7-1.76 trade on a few
    # extreme windows only and settings coincide on this walk (seen: ranks 3, 3, 1, 1).
    grid = {"kind": "mean_reversion", "window": [5], "entry": [1.7, 1.72, 1.74, 1.76]}
    out = ok(client, sample(grid, "random_walk_prices"))
    ins = [r["in_sample_sharpe"] for r in out["rows"]]
    assert len(set(ins)) < len(ins), "the example no longer produces tied settings"
    assert [r["in_sample_rank"] for r in out["rows"]] == hand_ranks(ins)
    assert out["best"]["index"] == ins.index(max(ins))  # first of the tied best
    ranks = [r["in_sample_rank"] for r in out["rows"]]
    assert 1 in ranks
    assert max(ranks) > len(set(ranks))  # a rank number is skipped after a tie


def test_undefined_settings_have_no_rank_and_are_never_best(client: TestClient) -> None:
    # |z| <= 1.789 for window 5: entry 1.78 trades never on the momentum sample (flat: constant
    # zero returns, Sharpe undefined) while 1.75 trades a little.
    grid = {"kind": "mean_reversion", "window": [5], "entry": [1.75, 1.76, 1.77]}
    out = ok(client, sample(grid))
    rows = out["rows"]
    undefined = [r for r in rows if r["in_sample_sharpe"] is None]
    assert undefined, "the example no longer produces an undefined setting"
    for r in undefined:
        assert r["in_sample_rank"] is None
    assert rows[out["best"]["index"]]["in_sample_sharpe"] is not None
    assert out["resolved"]["trials"] == 3  # N counts every setting, defined or not
    assert out["noise"]["trials"] == 3


# ---------------------------------------------------------------- noise guide


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
def test_noise_guide_matches_an_independent_quadrature(
    client: TestClient, grid: dict[str, Any]
) -> None:
    out = ok(client, sample(grid))
    n = len(out["configurations"])
    noise = out["noise"]
    # Numerical quadrature on both sides: agreement far inside the 1e-10 the model promises.
    assert noise["expected_max"] == pytest.approx(e_max(n), abs=1e-9)
    want = e_max(n) / math.sqrt(out["resolved"]["train_periods"]) * math.sqrt(Q)
    assert noise["expected_best_sharpe"] == pytest.approx(want, rel=1e-9)


def test_expected_max_for_three_settings_is_harters_closed_form(client: TestClient) -> None:
    # E[max of 3 normals] = 3 / (2 sqrt(pi)) = 0.846284375321... (closed form).
    out = ok(client, sample(MOMENTUM))
    assert out["noise"]["expected_max"] == pytest.approx(3 / (2 * math.sqrt(math.pi)), abs=1e-10)
    assert out["deflated"]["expected_max"] == out["noise"]["expected_max"]
    # The paper's approximation is close but a different number (approximate, not exact).
    approx = out["noise"]["expected_max_approx"]
    assert approx is not None
    assert abs(approx - out["noise"]["expected_max"]) < 0.1
    assert approx != out["noise"]["expected_max"]
    assert out["deflated"]["expected_max_approx"] == approx


def test_a_single_setting_has_expected_max_zero_and_no_approximation(client: TestClient) -> None:
    out = ok(client, sample({"kind": "momentum", "lookback": [5]}))
    assert out["noise"]["expected_max"] == 0.0
    assert out["noise"]["expected_max_approx"] is None
    assert out["noise"]["expected_best_sharpe"] == 0.0
    assert out["degradation"]["rank_correlation"] is None  # fewer than 3 pairs
    assert out["degradation"]["pairs"] == 1


# ---------------------------------------------------------------- permutation null


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("sample_id", ["momentum_prices", "random_walk_prices"])
def test_null_p_value_from_the_returned_values(
    client: TestClient, grid: dict[str, Any], sample_id: str
) -> None:
    out = ok(client, sample(grid, sample_id))
    null = out["null"]
    values = null["values"]
    assert null["reps"] == REPS
    assert len(values) + null["undefined"] == REPS
    # The observed statistic is the table's best (rebuilt prices: equal to rounding).
    assert null["observed"] == pytest.approx(out["best"]["in_sample_sharpe"], rel=1e-9)
    exceed = sum(v >= null["observed"] for v in values)
    assert null["exceed"] == exceed  # an undefined shuffle counts below the observed value
    assert null["p_value"] == (1 + exceed) / (REPS + 1)
    assert 1 / (REPS + 1) <= null["p_value"] <= 1.0


def test_seed_reproduces_and_a_different_seed_changes_only_the_null(client: TestClient) -> None:
    a = ok(client, sample(MA, seed=7))
    b = ok(client, sample(MA, seed=7))
    c = ok(client, sample(MA, seed=8))
    assert strip(a) == strip(b)
    assert a["null"]["values"] != c["null"]["values"]
    assert c["null"]["seed"] == 8
    assert a["rows"] == c["rows"]  # the table does not depend on the shuffles
    assert a["best"] == c["best"]
    assert a["deflated"] == c["deflated"]
    assert a["null"]["observed"] == c["null"]["observed"]


def test_more_shuffles_extend_the_same_stream(client: TestClient) -> None:
    """One PCG64 stream, one permutation per replication in order: B = 150 begins with B = 100."""
    a = ok(client, sample(MOMENTUM, null_reps=100, seed=3))
    b = ok(client, sample(MOMENTUM, null_reps=150, seed=3))
    if a["null"]["undefined"] == 0 and b["null"]["undefined"] == 0:
        assert b["null"]["values"][:100] == a["null"]["values"]


# ---------------------------------------------------------------- PSR and DSR


@pytest.mark.parametrize("k_best_grid", [MOMENTUM, {"kind": "momentum", "lookback": [3, 7, 15]}])
@pytest.mark.parametrize("direction", ["long_only", "long_short"])
@pytest.mark.parametrize("cost_bps", [0.0, 25.0])
def test_psr_and_dsr_from_independently_recomputed_returns(
    client: TestClient, k_best_grid: dict[str, Any], direction: str, cost_bps: float
) -> None:
    out = ok(
        client,
        sample(k_best_grid, direction=direction, cost_bps=cost_bps, null_reps=REPS),
    )
    p = sample_prices("momentum_prices")
    r = out["resolved"]
    start, t_end = r["span_start"], r["train_end"]
    cost = cost_bps / 1e4
    lookbacks = [c["lookback"] for c in out["configurations"]]
    # In-sample returns of every setting, plain numpy: Sharpe per period, ddof 1.
    sharpes = []
    for k in lookbacks:
        x = momentum_returns(p, k, cost, start, t_end, direction)
        sharpes.append(float(x.mean() / x.std(ddof=1)))
    for row, s in zip(out["rows"], sharpes, strict=True):
        assert row["in_sample_sharpe"] == pytest.approx(s * math.sqrt(Q), rel=1e-9)
    best = out["best"]["index"]
    assert best == int(np.argmax(sharpes))
    x = momentum_returns(p, lookbacks[best], cost, start, t_end, direction)
    n = len(x)
    mean = x.mean()
    m2 = np.mean((x - mean) ** 2)
    skew = float(np.mean((x - mean) ** 3) / m2**1.5)
    kurt = float(np.mean((x - mean) ** 4) / m2**2)  # not excess
    sr = float(mean / x.std(ddof=1))
    d = out["deflated"]
    assert d["periods"] == n == r["train_periods"]
    assert d["sharpe"] == pytest.approx(sr, rel=1e-9)
    assert d["skew"] == pytest.approx(skew, rel=1e-9, abs=1e-12)
    assert d["kurtosis"] == pytest.approx(kurt, rel=1e-9)

    def psr(bench: float) -> float:
        v = 1 - skew * sr + (kurt - 1) * sr * sr / 4
        return float(stats.norm.cdf((sr - bench) * math.sqrt(n - 1) / math.sqrt(v)))

    assert d["psr"] == pytest.approx(psr(0.0), rel=1e-9, abs=1e-12)
    variance = float(np.var(sharpes, ddof=1))
    assert d["variance"] == pytest.approx(variance, rel=1e-9)
    assert d["expected_max"] == pytest.approx(e_max(len(lookbacks)), abs=1e-9)
    bench = math.sqrt(variance) * e_max(len(lookbacks))
    assert d["benchmark"] == pytest.approx(bench, rel=1e-8)
    assert d["benchmark_annual"] == pytest.approx(bench * math.sqrt(Q), rel=1e-8)
    assert d["dsr"] == pytest.approx(psr(bench), rel=1e-8, abs=1e-10)
    assert d["dsr"] <= d["psr"] + 1e-12  # a positive benchmark can only lower the PSR


def test_psr_and_dsr_formula_from_the_returned_moments(client: TestClient) -> None:
    """The same algebra on a bigger grid, from the response's own moments."""
    out = ok(
        client, sample({"kind": "mean_reversion", "window": [10, 20], "entry": [0.5, 1.0, 1.5]})
    )
    d = out["deflated"]
    sr, n, g3, g4 = d["sharpe"], d["periods"], d["skew"], d["kurtosis"]
    v = 1 - g3 * sr + (g4 - 1) * sr * sr / 4
    assert d["psr"] == pytest.approx(
        stats.norm.cdf(sr * math.sqrt(n - 1) / math.sqrt(v)), rel=1e-12
    )
    assert d["benchmark"] == pytest.approx(math.sqrt(d["variance"]) * d["expected_max"], rel=1e-12)
    want = stats.norm.cdf((sr - d["benchmark"]) * math.sqrt(n - 1) / math.sqrt(v))
    assert d["dsr"] == pytest.approx(want, rel=1e-12)
    # V is the ddof-1 variance of the settings' per-period in-sample Sharpe ratios.
    per_period = [r["in_sample_sharpe"] / math.sqrt(Q) for r in out["rows"]]
    assert d["variance"] == pytest.approx(float(np.var(per_period, ddof=1)), rel=1e-9)


def test_dsr_at_one_setting_equals_psr(client: TestClient) -> None:
    out = ok(client, sample({"kind": "momentum", "lookback": [5]}))
    d = out["deflated"]
    assert d["trials"] == 1
    assert d["benchmark"] == 0.0
    assert d["benchmark_annual"] == 0.0
    assert d["variance"] is None  # one Sharpe ratio has no variance
    assert d["psr"] is not None
    assert d["dsr"] == d["psr"]
    sr, n, g3, g4 = d["sharpe"], d["periods"], d["skew"], d["kurtosis"]
    v = 1 - g3 * sr + (g4 - 1) * sr * sr / 4
    assert d["psr"] == pytest.approx(
        stats.norm.cdf(sr * math.sqrt(n - 1) / math.sqrt(v)), rel=1e-12
    )


def test_reference_dsr_is_below_psr_when_there_are_many_settings(client: TestClient) -> None:
    out = ok(client, sample(MA))
    d = out["deflated"]
    assert d["benchmark"] > 0.0
    assert d["dsr"] < d["psr"]


# ---------------------------------------------------------------- reference 9: no future


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
def test_prices_after_the_train_end_change_no_in_sample_result(
    client: TestClient, grid: dict[str, Any]
) -> None:
    n = 600
    a = random_walk(n, seed=11)
    probe = ok(client, upload(a, grid))
    t_end = probe["resolved"]["train_end"]
    wild = [x * (1.0 + 4.0 * ((i * 37) % 11) / 11.0) for i, x in enumerate(random_walk(n, seed=99))]
    b = a[:t_end] + wild[t_end:]  # the same length, the same split, a different future
    assert b[:t_end] == a[:t_end]
    assert b[t_end:] != a[t_end:]
    out_b = ok(client, upload(b, grid))
    out_a = ok(client, upload(a, grid))
    assert out_b["resolved"]["train_end"] == out_a["resolved"]["train_end"] == t_end
    assert [r["in_sample_sharpe"] for r in out_a["rows"]] == [
        r["in_sample_sharpe"] for r in out_b["rows"]
    ]
    assert [r["in_sample_rank"] for r in out_a["rows"]] == [
        r["in_sample_rank"] for r in out_b["rows"]
    ]
    assert out_a["best"]["index"] == out_b["best"]["index"]
    assert out_a["best"]["in_sample_sharpe"] == out_b["best"]["in_sample_sharpe"]
    assert out_a["null"] == out_b["null"]  # observed, every value, exceed, p
    assert out_a["deflated"] == out_b["deflated"]
    assert out_a["noise"] == out_b["noise"]
    # The out-of-sample side does see the new future.
    assert [r["out_of_sample_sharpe"] for r in out_a["rows"]] != [
        r["out_of_sample_sharpe"] for r in out_b["rows"]
    ]


# ---------------------------------------------------------------- reference 5 (observed)


def test_the_momentum_sample_has_a_lag_one_return_autocorrelation() -> None:
    """Why a momentum edge exists on the sample: positively autocorrelated returns (plain
    numpy, independent of the model)."""
    p = np.array(sample_prices("momentum_prices"))
    g = p[1:] / p[:-1] - 1.0
    rho = float(np.corrcoef(g[1:], g[:-1])[0, 1])
    # Observed 0.110 on this file; its standard error under independence is about 1/sqrt(999)
    # = 0.032, so the value is 3.5 standard errors above zero. Assert only a clear positive.
    assert rho > 0.05


@pytest.mark.parametrize("seed", [1, 2, 3])
def test_regression_guard_edge_found_on_momentum_and_not_on_noise(
    client: TestClient, seed: int
) -> None:
    """Observed, not a reference: p-values at B = 100, the 3-lookback momentum grid.

    Observed: the momentum sample gives the smallest possible p (1/101 = 0.0099) for seeds 1-5;
    the random walk gives 0.29-0.41. Under exchangeability P(p <= 0.01) <= 0.01 for the noise
    series, so a failure of the second assertion would flag a broken null, not bad luck.
    """
    edge = ok(client, sample(MOMENTUM, "momentum_prices", seed=seed))
    noise = ok(client, sample(MOMENTUM, "random_walk_prices", seed=seed))
    assert edge["null"]["p_value"] <= 0.05
    assert noise["null"]["p_value"] > 0.01
    assert edge["null"]["p_value"] < noise["null"]["p_value"]


# ---------------------------------------------------------------- None paths


def test_constant_prices_give_undefined_everything_and_best_index_zero(
    client: TestClient,
) -> None:
    out = ok(client, upload([100.0] * 200, {"kind": "momentum", "lookback": [5, 10]}))
    assert [r["in_sample_sharpe"] for r in out["rows"]] == [None, None]
    assert [r["out_of_sample_sharpe"] for r in out["rows"]] == [None, None]
    assert [r["in_sample_rank"] for r in out["rows"]] == [None, None]
    best = out["best"]
    assert best["index"] == 0
    assert best["in_sample_sharpe"] is None
    assert best["difference"] is None
    assert best["out_of_sample_rank"] is None
    assert best["ranked"] == 0
    assert out["degradation"] == {"rank_correlation": None, "pairs": 0}
    null = out["null"]
    assert null["observed"] is None
    assert null["p_value"] is None
    assert null["values"] == []
    assert null["undefined"] == REPS
    assert out["deflated"]["psr"] is None
    assert out["deflated"]["dsr"] is None
    assert out["deflated"]["sharpe"] is None
    # N is still the grid's size, so the noise guide is still defined.
    assert out["noise"]["trials"] == 2
    assert out["noise"]["expected_max"] == pytest.approx(1 / math.sqrt(math.pi), abs=1e-10)
    assert all(c["passed"] in (True, None) for c in out["checks"])


def test_long_short_ruin_gives_undefined_settings_and_no_p_value(client: TestClient) -> None:
    """A falling series (momentum is short) whose price jumps x5 in-sample: a short position
    loses more than 100 % in that period, so the setting has no Sharpe ratio."""
    n = 200
    p = [100 * 0.99**t for t in range(n)]
    for i in range(60, n):
        p[i] *= 5
    out = ok(client, upload(p, {"kind": "momentum", "lookback": [1, 2]}, direction="long_short"))
    assert out["resolved"]["train_end"] > 60  # the jump is in-sample
    assert [r["in_sample_sharpe"] for r in out["rows"]] == [None, None]
    assert out["best"]["index"] == 0
    assert out["degradation"]["rank_correlation"] is None
    assert out["null"]["p_value"] is None
    assert out["deflated"]["psr"] is None
    assert out["deflated"]["dsr"] is None
    assert any("ruin" in note.lower() or "undefined" in note.lower() for note in out["notes"])


# ---------------------------------------------------------------- refusals

BAD_GRIDS: list[Any] = [
    {"kind": "momentum", "lookback": [0]},
    {"kind": "momentum", "lookback": [1001]},
    {"kind": "momentum", "lookback": []},
    {"kind": "momentum", "lookback": list(range(1, 22))},  # 21 values
    {"kind": "momentum", "lookback": [5.0]},
    {"kind": "momentum", "lookback": ["5"]},
    {"kind": "momentum", "lookback": [True]},
    {"kind": "momentum", "lookback": [5], "extra": 1},
    {"kind": "ma_crossover", "fast": [1], "slow": [20]},
    {"kind": "ma_crossover", "fast": [5], "slow": [2]},
    {"kind": "ma_crossover", "fast": [5], "slow": [1001]},
    {"kind": "ma_crossover", "fast": [10], "slow": [10]},  # no pair fast < slow
    {"kind": "ma_crossover", "fast": [20, 30], "slow": [10, 20]},  # still none
    {"kind": "ma_crossover", "fast": list(range(2, 23)), "slow": [50]},  # 21 values
    {"kind": "ma_crossover", "fast": [5], "slow": list(range(10, 31))},  # 21 values
    {"kind": "ma_crossover", "fast": [], "slow": [20]},
    {"kind": "mean_reversion", "window": [4], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [1001], "entry": [1.0]},
    {"kind": "mean_reversion", "window": [20], "entry": [0.2]},
    {"kind": "mean_reversion", "window": [20], "entry": [5.01]},
    {"kind": "mean_reversion", "window": [20], "entry": []},
    {"kind": "mean_reversion", "window": list(range(5, 26)), "entry": [1.0]},  # 21 values
    {"kind": "mean_reversion", "window": [20], "entry": [0.25 + 0.2 * i for i in range(21)]},
    {"kind": "mean_reversion", "window": [20]},  # entry required
    {"kind": "buy_and_hold"},
    {"lookback": [5]},  # no kind
]


@pytest.mark.parametrize("bad", BAD_GRIDS)
def test_bad_grids_are_refused(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, sample(bad))


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_non_finite_numbers_are_refused(client: TestClient, literal: str) -> None:
    head = (
        '{"source": {"kind": "sample", "sample_id": "momentum_prices"}, "column": "price", '
        '"time_column": "date", "save_experiment": true, '
    )
    grid = '"grid": {"kind": "momentum", "lookback": [5]}'
    refused(
        client,
        head + f'"grid": {{"kind": "mean_reversion", "window": [10], "entry": [{literal}]}}}}',
    )
    refused(client, head + grid + f', "cost_bps": {literal}}}')
    refused(client, head + grid + f', "train_share": {literal}}}')


@pytest.mark.parametrize(
    "bad",
    [
        {"train_share": 0.49},
        {"train_share": 0.91},
        {"train_share": 0.0},
        {"train_share": 1.0},
        {"train_share": "0.7"},
        {"train_share": True},
        {"null_reps": 99},
        {"null_reps": 2001},
        {"null_reps": 100.0},
        {"null_reps": "100"},
        {"null_reps": True},
        {"null_reps": 0},
        {"seed": -1},
        {"seed": 2**53},
        {"seed": 1.0},
        {"seed": "1"},
        {"cost_bps": -0.01},
        {"cost_bps": 500.01},
        {"cost_bps": "10"},
        {"periods_per_year": 0},
        {"periods_per_year": 100_001},
        {"periods_per_year": 252.0},
        {"direction": "short_only"},
        {"secret_extra": 1},  # extra top-level field
        {"split": {"kind": "holdout"}},  # 6.2's field is not accepted here
        {"strategy": {"kind": "momentum", "lookback": 5}},
        {"column": ""},
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, sample(MOMENTUM, **bad))


def test_bounds_are_inclusive(client: TestClient) -> None:
    for share in (0.5, 0.9):
        assert ok(client, sample(MOMENTUM, train_share=share))["settings"]["train_share"] == share
    for cost in (0.0, 500.0):
        assert ok(client, sample(MOMENTUM, cost_bps=cost))["settings"]["cost_bps"] == cost
    for reps in (100, 2000):
        assert (
            ok(client, sample({"kind": "momentum", "lookback": [5]}, null_reps=reps))["null"][
                "reps"
            ]
            == reps
        )
    for seed in (0, 2**53 - 1):
        assert ok(client, sample(MOMENTUM, seed=seed))["null"]["seed"] == seed


def test_missing_periods_per_year_without_a_date_column_is_refused(client: TestClient) -> None:
    body = upload(random_walk(200), MOMENTUM)
    del body["periods_per_year"]
    assert "periods_per_year" in refused(client, body)
    assert ok(client, {**body, "periods_per_year": 12})["resolved"]["periods_per_year"] == 12


def test_a_date_column_supplies_periods_per_year(client: TestClient) -> None:
    out = ok(client, sample(MOMENTUM))
    assert out["resolved"]["periods_per_year"] == Q
    assert out["settings"]["periods_per_year"] is None  # nulls stay null in the echoed settings


@pytest.mark.parametrize("bad_value", [0.0, -5.0])
def test_non_positive_prices_are_refused(client: TestClient, bad_value: float) -> None:
    p = random_walk(200)
    p[100] = bad_value
    refused(client, upload(p, MOMENTUM))


def test_too_few_periods_for_the_holdout_is_refused_with_the_counts(client: TestClient) -> None:
    # Momentum [5]: S = 7. 40 prices give 33 periods: floor(0.7 * 33) = 23 train, 10 test.
    text = refused(client, upload(random_walk(40), {"kind": "momentum", "lookback": [5]}))
    assert "20" in text
    assert "33" in text
    # 47 prices at share 0.5: 20 train and 20 test, exactly the minimum.
    out = ok(
        client,
        upload(random_walk(47), {"kind": "momentum", "lookback": [5]}, train_share=0.5),
    )
    assert (out["resolved"]["train_periods"], out["resolved"]["test_periods"]) == (20, 20)
    refused(
        client,
        upload(random_walk(46), {"kind": "momentum", "lookback": [5]}, train_share=0.5),
    )


# ------------------------------------------------------------------ work limits


def long_walk(n: int = 50_000) -> list[float]:
    return random_walk(n, seed=3)


def test_signal_work_limit_is_stated(client: TestClient) -> None:
    # Charge = n x sum(distinct window + 1) x 2 = 50,000 x (1001 + 901 + 801 + 701) x 2
    # = 340.4 million > 300,300,000.
    grid = {"kind": "momentum", "lookback": [1000, 900, 800, 700]}
    text = refused(client, upload(long_walk(), grid))
    assert "limit of 300,300,000" in text
    assert "signals" in text


def test_shuffle_work_limit_is_stated_for_a_large_grid_at_the_largest_b(
    client: TestClient,
) -> None:
    grid = {
        "kind": "mean_reversion",
        "window": list(range(5, 25)),
        "entry": [0.25 + 0.25 * i for i in range(20)],
    }
    assert len(expected_configs(grid)) == 400
    body = upload(random_walk(300), grid, null_reps=2000)
    text = refused(client, body)
    assert "limit of 3,000,000,000" in text
    assert "shuffled reruns" in text


def test_shuffle_work_limit_refuses_the_largest_grid_at_the_default_b(
    client: TestClient,
) -> None:
    # 210 shuffles x 400 settings x (35 T + 50,000), T = 228, is about 5.1e9 units alone,
    # over 3,000,000,000 (at B = 100 the same grid fits: test_backtest_limits times it).
    grid = {
        "kind": "mean_reversion",
        "window": list(range(5, 25)),
        "entry": [0.25 + 0.25 * i for i in range(20)],
    }
    refused(client, upload(random_walk(300), grid, null_reps=200))


def test_a_medium_grid_with_many_shuffles_is_accepted(client: TestClient) -> None:
    grid = {"kind": "mean_reversion", "window": [10, 20], "entry": [0.5, 1.0]}
    out = ok(client, upload(random_walk(120), grid, null_reps=2000))
    assert out["null"]["reps"] == 2000
    assert len(out["null"]["values"]) + out["null"]["undefined"] == 2000
    # p is a (1 + k) / (B + 1) fraction on this denominator.
    assert out["null"]["p_value"] * 2001 == pytest.approx(round(out["null"]["p_value"] * 2001))


# --------------------------------------------------------------- stored data and replay


def test_a_saved_run_stores_positions_not_names_or_values_and_replays(client: TestClient) -> None:
    import datetime as dt

    values = [7777.3125 + 13.0 * ((t * 5) % 9) + 0.25 * t for t in range(160)]
    rows = "".join(
        f"{dt.date(1999, 1, 4) + dt.timedelta(days=t)},{v!r},lbl{t}\n" for t, v in enumerate(values)
    )
    data = ("secret_day,secret_price,secret_label\n" + rows).encode()
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    grid = {"kind": "mean_reversion", "window": [5, 8], "entry": [0.75, 1.0]}
    body = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_price",
        "time_column": "secret_day",
        "recipe": recipe,
        "grid": grid,
        "direction": "long_short",
        "null_reps": REPS,
        "seed": 99,
        "save_experiment": True,
    }
    out = ok(client, body)
    run_id = out["metadata"]["run_id"]
    record = client.get(f"{LOG}/{run_id}").json()
    inputs = record["inputs"]
    assert record["model_id"] == "quant.backtest.overfit"
    # Columns are positions in the cleaned table (label dropped: day 0, price 1), not names.
    assert inputs["column"] == 1
    assert inputs["time_column"] == 0
    assert inputs["recipe"] == {"sha256": out["recipe_sha256"], "steps": 1}
    assert inputs["grid"] == grid
    assert inputs["direction"] == "long_short"
    assert inputs["seed"] == 99
    assert inputs["null_reps"] == REPS
    assert inputs["train_share"] == 0.7
    assert inputs["periods_per_year"] is None
    stored = json.dumps(record)
    for secret in ("secret_day", "secret_price", "secret_label", "lbl", "7777", "1999-"):
        assert secret not in stored, secret
    # The summary holds counts and headline numbers, not series.
    s = record["summary"]
    assert s["settings"] == len(out["configurations"])
    assert s["best"] == out["best"]["index"]
    assert s["p_value"] == out["null"]["p_value"]
    assert s["null_exceed"] == out["null"]["exceed"]
    assert s["rank_correlation"] == out["degradation"]["rank_correlation"]
    assert s["psr"] == out["deflated"]["psr"]
    assert s["dsr"] == out["deflated"]["dsr"]
    assert s["in_sample_sharpe"] == out["best"]["in_sample_sharpe"]
    assert s["out_of_sample_sharpe"] == out["best"]["out_of_sample_sharpe"]
    assert s["periods_per_year"] == out["resolved"]["periods_per_year"]
    file = {"content_base64": base64.b64encode(data).decode()}
    replay = client.post(f"{LOG}/{run_id}/replay", json={"dataset": file, "recipe": recipe})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


@pytest.mark.parametrize("grid", GRIDS, ids=KINDS)
@pytest.mark.parametrize("direction", ["long_only", "long_short"])
def test_sample_runs_replay_identically(
    client: TestClient, grid: dict[str, Any], direction: str
) -> None:
    out = ok(client, sample(grid, direction=direction, save_experiment=True, seed=5))
    replay = client.post(f"{LOG}/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


def test_every_summary_key_has_exactly_one_tolerance_rule(client: TestClient) -> None:
    out = ok(client, sample(MA, save_experiment=True))
    record = client.get(f"{LOG}/{out['metadata']['run_id']}").json()
    entry = get_entry("quant.backtest.overfit")
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    for key in record["summary"]:
        matching = [pat for pat in rules if fnmatch.fnmatchcase(key, pat)]
        assert len(matching) == 1, (key, matching)
    # Every rule belongs to a real key (no dead rules).
    for pat in rules:
        assert any(fnmatch.fnmatchcase(key, pat) for key in record["summary"]), pat
    # Counts, labels and the seeded p are exact; Sharpe-type values are within 1e-9.
    for key in ("settings", "best", "null_reps", "seed", "train_share", "p_value", "null_exceed"):
        assert (rules[key].relative, rules[key].absolute) == (0.0, 0.0), key
    for key in ("in_sample_sharpe", "out_of_sample_sharpe", "rank_correlation", "psr", "dsr"):
        assert rules[key].relative == 1e-9, key


def test_an_unsaved_run_leaves_the_log_empty(client: TestClient) -> None:
    ok(client, sample(MOMENTUM))
    assert client.get(LOG).json() == []


def test_out_of_sample_sharpe_matches_a_plain_numpy_backtest(client: TestClient) -> None:
    """Independent reference for the out-of-sample column (plan 6.3 D2, review): momentum
    long/short by hand. s_t = sign(P_t - P_{t-L}) for t >= L, w_t = s_{t-1}; for one setting
    alone the position before the first test period, w[test_start - 2], is 0 (it starts flat
    and pays to enter); R_t = (1 - c |w_{t-1} - w_{t-2}|)(1 + w_{t-1} g_t) - 1 for
    t = test_start..n-1. Tolerance 1e-9 relative: the same few rounded operations per period
    in another order (sums of at most a few hundred terms, about 1e-13)."""
    prices = np.array(random_walk(400, seed=11), dtype=np.float64)
    lookbacks = [3, 10, 25]
    cost = 25.0 / 1e4
    out = ok(
        client,
        upload(
            prices.tolist(),
            {"kind": "momentum", "lookback": lookbacks},
            direction="long_short",
            cost_bps=25.0,
        ),
    )
    ts = out["resolved"]["train_end"]
    q = out["resolved"]["periods_per_year"]
    n = len(prices)
    for row, lb in zip(out["rows"], lookbacks, strict=True):
        s = np.zeros(n)
        s[lb:] = np.sign(prices[lb:] - prices[:-lb])
        w = np.zeros(n)
        w[1:] = s[:-1]
        w[: ts - 1] = 0.0  # flat through test_start - 2
        r = []
        for t in range(ts, n):
            g = prices[t] / prices[t - 1] - 1.0
            tau = abs(w[t - 1] - w[t - 2])
            r.append((1.0 - cost * tau) * (1.0 + w[t - 1] * g) - 1.0)
        arr = np.array(r)
        expected = arr.mean() / arr.std(ddof=1) * math.sqrt(q)
        assert row["out_of_sample_sharpe"] == pytest.approx(expected, rel=1e-9)
