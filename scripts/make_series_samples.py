"""Generate the bundled time-series samples (roadmap 5.5, also used by 5.6) with a fixed seed.

* ``random_walk_prices``: 500 daily prices from 100; log returns i.i.d. N(0.0003, 0.01^2).
* ``ar1_series``: 300 daily values of x_t = 0.7 x_{t-1} + e_t, e_t ~ N(0, 1), after 100 burn-in
  values from x = 0.
* ``monthly_season``: 144 months of 50 + 0.2t + 6 sin(2 pi m / 12) + N(0, 1), t = 0..143 and
  m = t mod 12 (January 0); the sine sums to zero over a year, so the pattern is centred.
* ``momentum_prices`` (roadmap 6.1): 1,000 business-day prices from 100 whose log returns are
  u_t = m_t + e_t: a hidden trend m_t = 0.98 m_(t-1) + h_t (SD of m_t 0.003, m_0 = 0) plus noise
  e_t ~ N(0.0002, 0.01^2). Trends last weeks (half-life about 34 days), so a momentum rule can
  profit even when it trades a day late: a planted momentum edge.
* ``mean_reverting_prices`` (roadmap 6.1): 1,000 business-day prices with
  x_t = ln P_t - ln 100 = 0.97 x_(t-1) + e_t, e_t ~ N(0, 0.01^2), x_0 = 0: a planted
  mean-reversion edge (a discrete Ornstein-Uhlenbeck log price, so prices stay positive).

The 6.1 samples have their own seeds and are drawn after the others, which do not change.

Values are rounded to 4 decimals as written. Run from the repository root:
`python3 scripts/make_series_samples.py` (needs NumPy).
"""

from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np

SEED = 20261211
MOMENTUM_SEED = 202612111
REVERTING_SEED = 202612112
OUT = Path(__file__).parents[1] / "backend/src/simforge/quant/profiling/samples"


def _days(n: int) -> list[str]:
    start = date(2024, 1, 1)
    return [(start + timedelta(days=i)).isoformat() for i in range(n)]


def _business_days(n: int) -> list[str]:
    out: list[str] = []
    day = date(2024, 1, 1)  # a Monday
    while len(out) < n:
        if day.weekday() < 5:
            out.append(day.isoformat())
        day += timedelta(days=1)
    return out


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
        "momentum_prices.csv": _csv("date,price", _business_days(1000), _momentum()),
        "mean_reverting_prices.csv": _csv("date,price", _business_days(1000), _reverting()),
    }


def _momentum() -> np.ndarray:
    rng = np.random.default_rng(MOMENTUM_SEED)
    shocks = rng.normal(0.0, 0.003 * np.sqrt(1.0 - 0.98**2), 999)
    noise = rng.normal(0.0002, 0.01, 999)
    trend = np.zeros(999)
    previous = 0.0
    for t in range(999):
        trend[t] = 0.98 * previous + shocks[t]
        previous = trend[t]
    return 100.0 * np.exp(np.concatenate([[0.0], np.cumsum(trend + noise)]))


def _reverting() -> np.ndarray:
    e = np.random.default_rng(REVERTING_SEED).normal(0.0, 0.01, 999)
    x = np.zeros(1000)
    for t in range(1, 1000):
        x[t] = 0.97 * x[t - 1] + e[t - 1]
    return 100.0 * np.exp(x)


if __name__ == "__main__":
    for name, text in make().items():
        (OUT / name).write_text(text)
        sys.stdout.write(f"wrote {OUT / name}\n")
