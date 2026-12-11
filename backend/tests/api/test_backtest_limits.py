"""Worst-case request time of the backtest (roadmap 6.1, plan D9 and "Review changes")."""

from __future__ import annotations

import base64
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

from simforge.quant.profiling.limits import MAX_DATA_ROWS, MAX_FILE_BYTES

URL = "/api/v1/quant/backtest/run"
WORST_SECONDS = 4.0


# no_cover: wall-clock test; coverage tracing slows pure Python, so the limit is checked on
# untraced code, as the server runs it.
@pytest.mark.no_cover
def test_worst_request_time(client: TestClient) -> None:
    # The largest request the limits allow: n = 50,000 rows (the data layer's cap) and the
    # largest window, 1000, with mean reversion (two window statistics per window) in
    # long_short, so every run of the six (the full one plus five truncations) does full work.
    # A random walk in logs keeps every price above 0. The plan's target is 4 s on the cloud
    # CPU (the review measured about 0.21 s for the engine run alone).
    n = MAX_DATA_ROWS
    rng = np.random.default_rng(6)
    prices = 100.0 * np.exp(np.cumsum(rng.normal(0.0, 0.01, size=n)))
    data = ("v\n" + "".join(f"{p:.6f}\n" for p in prices)).encode()
    assert len(data) <= MAX_FILE_BYTES  # all 50,000 rows fit the 2 MiB upload limit
    body = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "v",
        "strategy": {"kind": "mean_reversion", "window": 1000, "entry": 1.0},
        "direction": "long_short",
        "periods_per_year": 252,
    }
    start = time.perf_counter()
    r = client.post(URL, json=body)
    elapsed = time.perf_counter() - start
    print(f"\nworst backtest request: {elapsed:.2f} s")
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["resolved"]["n"] == n
    assert all(c["passed"] for c in out["checks"])
    assert elapsed < WORST_SECONDS, elapsed


WF_URL = "/api/v1/quant/backtest/walk-forward"


def _upload(n: int) -> str:
    rng = np.random.default_rng(6)
    prices = 100.0 * np.exp(np.cumsum(rng.normal(0.0, 0.01, size=n)))
    return base64.b64encode(("v\n" + "".join(f"{p:.6f}\n" for p in prices)).encode()).decode()


# Each case sits near one of the three work limits of quant.backtest.walk_forward (plan D10):
# 400 MA settings with anchored folds (ranking), 400 mean-reversion settings with 20 windows
# (signals), 100 rolling folds; each with the bootstrap at its limit (200 x about 50,000).
WF_CASES = {
    "ranking": (
        {"kind": "ma_crossover", "fast": list(range(2, 22)), "slow": list(range(22, 42))},
        {"kind": "walk_forward", "train": 1200, "test": 3100, "anchored": True},
    ),
    "signals": (
        {
            "kind": "mean_reversion",
            "window": list(range(50, 70)),
            "entry": [0.25 + 0.25 * i for i in range(20)],
        },
        {"kind": "walk_forward", "train": 2000, "test": 1000, "anchored": False},
    ),
    "folds": (
        {"kind": "ma_crossover", "fast": list(range(2, 22)), "slow": list(range(22, 42))},
        {"kind": "walk_forward", "train": 4000, "test": 460, "anchored": False},
    ),
}


@pytest.mark.no_cover
@pytest.mark.parametrize("case", list(WF_CASES))
def test_worst_walk_forward_request_time(client: TestClient, case: str) -> None:
    grid, split = WF_CASES[case]
    body = {
        "source": {"kind": "upload", "content_base64": _upload(MAX_DATA_ROWS)},
        "column": "v",
        "grid": grid,
        "split": split,
        "direction": "long_short",
        "periods_per_year": 252,
        "bootstrap_reps": 200,
    }
    start = time.perf_counter()
    r = client.post(WF_URL, json=body)
    elapsed = time.perf_counter() - start
    print(f"\nworst walk-forward request ({case}): {elapsed:.2f} s")
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"])
    assert elapsed < WORST_SECONDS, elapsed


OF_URL = "/api/v1/quant/backtest/overfit"

# Each case sits just under the null limit of quant.backtest.overfit (3,000,000,000 units, plan
# 6.3 D9 and "Review changes"), one per cost shape: 400 MA settings on a short series (the fixed
# cost per setting), 20 mean-reversion windows with one entry each (the fixed cost per window),
# a 10 x 10 mean-reversion grid, long MA windows, and 20 momentum settings on the longest
# series. Units from the model's formula, B = 100 (+ 10 checked shuffles), in the comments.
OF_CASES: dict[str, tuple[int, dict[str, object], float]] = {
    # T = 228: 2.61e9
    "settings": (
        300,
        {"kind": "ma_crossover", "fast": list(range(2, 22)), "slow": list(range(22, 42))},
        0.7,
    ),
    # T = 5,762: 2.93e9
    "windows": (
        6_400,
        {"kind": "mean_reversion", "window": list(range(5, 25)), "entry": [1.0]},
        0.9,
    ),
    # T = 3,655: 2.97e9
    "grid": (
        5_200,
        {
            "kind": "mean_reversion",
            "window": list(range(5, 55, 5)),
            "entry": [0.25 + 0.25 * i for i in range(10)],
        },
        0.7,
    ),
    # T = 3,730: 3.0e9 at n = 5,000; 4,900 gives about 2.96e9
    "long_windows": (
        4_900,
        {"kind": "ma_crossover", "fast": [2, 5, 10, 20], "slow": [200, 400, 600, 800, 1000]},
        0.7,
    ),
    # T = 35,006: 2.81e9
    "long_series": (50_000, {"kind": "momentum", "lookback": list(range(2, 22))}, 0.7),
}


@pytest.mark.no_cover
@pytest.mark.parametrize("case", list(OF_CASES))
def test_worst_overfit_request_time(client: TestClient, case: str) -> None:
    n, grid, share = OF_CASES[case]
    body = {
        "source": {"kind": "upload", "content_base64": _upload(n)},
        "column": "v",
        "grid": grid,
        "train_share": share,
        "direction": "long_short",
        "periods_per_year": 252,
        "null_reps": 100,
    }
    start = time.perf_counter()
    r = client.post(OF_URL, json=body)
    elapsed = time.perf_counter() - start
    print(f"\nworst overfit request ({case}): {elapsed:.2f} s")
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"])
    assert elapsed < WORST_SECONDS, elapsed
