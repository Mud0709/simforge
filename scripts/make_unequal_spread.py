"""Generate the bundled `unequal_spread` sample (roadmap 5.4) with a fixed seed.

True model: y = 1 + 2x + e, x ~ log-normal(0, 1), e ~ N(0, (0.5 x)^2): the spread of y grows
with x (unequal error variances). Values are rounded to 4 decimals as written.
Run from the repository root: `python3 scripts/make_unequal_spread.py` (needs NumPy).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

SEED = 20261210
N = 200
OUT = Path(__file__).parents[1] / "backend/src/simforge/quant/profiling/samples/unequal_spread.csv"


def make() -> str:
    rng = np.random.default_rng(SEED)
    x = rng.lognormal(0.0, 1.0, N)
    y = 1.0 + 2.0 * x + rng.normal(size=N) * 0.5 * x
    lines = ["x,y"] + [f"{a:.4f},{b:.4f}" for a, b in zip(x, y, strict=True)]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    OUT.write_text(make())
    sys.stdout.write(f"wrote {OUT}\n")
