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
