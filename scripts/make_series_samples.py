"""Generate the bundled time-series samples (roadmap 5.5, also used by 5.6) with a fixed seed.

* ``random_walk_prices``: 500 daily prices from 100; log returns i.i.d. N(0.0003, 0.01^2).
* ``ar1_series``: 300 daily values of x_t = 0.7 x_{t-1} + e_t, e_t ~ N(0, 1), after 100 burn-in
  values from x = 0.
* ``monthly_season``: 144 months of 50 + 0.2t + 6 sin(2 pi m / 12) + N(0, 1), t = 0..143 and
  m = t mod 12 (January 0); the sine sums to zero over a year, so the pattern is centred.

Values are rounded to 4 decimals as written. Run from the repository root:
`python3 scripts/make_series_samples.py` (needs NumPy).
"""

from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np

SEED = 20261211
OUT = Path(__file__).parents[1] / "backend/src/simforge/quant/profiling/samples"


def _days(n: int) -> list[str]:
    start = date(2024, 1, 1)
    return [(start + timedelta(days=i)).isoformat() for i in range(n)]


def _months(n: int) -> list[str]:
    return [date(2014 + i // 12, i % 12 + 1, 1).isoformat() for i in range(n)]


def _csv(header: str, dates: list[str], values: np.ndarray) -> str:
    lines = [header] + [f"{d},{v:.4f}" for d, v in zip(dates, values, strict=True)]
    return "\n".join(lines) + "\n"


def make() -> dict[str, str]:
    rng = np.random.default_rng(SEED)
    returns = rng.normal(0.0003, 0.01, 499)
    prices = 100.0 * np.exp(np.concatenate([[0.0], np.cumsum(returns)]))

    e = rng.normal(0.0, 1.0, 400)
    x = np.zeros(400)
    for t in range(1, 400):
        x[t] = 0.7 * x[t - 1] + e[t]
    ar1 = x[100:]

    t = np.arange(144)
    season = 50.0 + 0.2 * t + 6.0 * np.sin(2.0 * np.pi * (t % 12) / 12.0) + rng.normal(size=144)
    return {
        "random_walk_prices.csv": _csv("date,price", _days(500), prices),
        "ar1_series.csv": _csv("date,value", _days(300), ar1),
        "monthly_season.csv": _csv("month,value", _months(144), season),
    }


if __name__ == "__main__":
    for name, text in make().items():
        (OUT / name).write_text(text)
        sys.stdout.write(f"wrote {OUT / name}\n")
