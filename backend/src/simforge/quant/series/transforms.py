"""Transforms and the trailing rolling standard deviation (roadmap 5.5).

Pure functions on float arrays in time order. Returns are computed from differences, so nothing
cancels: (x_t - x_{t-1})/x_{t-1} is exact when neighbours are within a factor of 2, where
x_t/x_{t-1} - 1 loses up to about 1e-6 relative on returns of size 1e-6 (measured, plan)."""

from __future__ import annotations

import math
from typing import Literal

import numpy as np
import numpy.typing as npt
from numpy.lib.stride_tricks import sliding_window_view

from simforge.quant.series.numerics import centred, pow2_scale

FloatArray = npt.NDArray[np.float64]
Transform = Literal["none", "log", "difference", "simple_return", "log_return"]
NEEDS_POSITIVE: frozenset[str] = frozenset({"log", "simple_return", "log_return"})
CHUNK_BYTES = 25_000_000


def transform(x: FloatArray, kind: Transform) -> FloatArray:
    """The transformed series; the caller has checked positivity where ``NEEDS_POSITIVE``.
    Overflow gives inf, which the caller refuses."""
    with np.errstate(over="ignore", invalid="ignore", divide="ignore"):
        if kind == "none":
            return x.astype(np.float64, copy=True)
        if kind == "log":
            return np.log(x)
        step = x[1:] - x[:-1]
        if kind == "difference":
            return step
        ratio = step / x[:-1]
        if kind == "simple_return":
            return ratio
        return np.log1p(ratio)


def rolling_sd(x: FloatArray, window: int) -> FloatArray:
    """Sample SD (divide by w - 1) of each trailing window ending at t; NaN for t < w - 1.

    Each window is centred on its own mean, corrected by the mean of the deviations (two
    passes), on values scaled by a power of two, in chunks of about 25 MB."""
    n = len(x)
    out = np.full(n, np.nan)
    if window < 2 or window > n:
        raise ValueError("window must be 2..n")
    scale = pow2_scale(x)
    xs = x * scale
    windows = sliding_window_view(xs, window)
    chunk = max(1, CHUNK_BYTES // (8 * window))
    for start in range(0, len(windows), chunk):
        block = windows[start : start + chunk]
        d = block - block.mean(axis=1)[:, None]
        d = d - d.mean(axis=1)[:, None]
        out[window - 1 + start : window - 1 + start + len(block)] = np.sqrt(
            np.sum(d * d, axis=1) / (window - 1)
        )
    with np.errstate(over="ignore"):
        return out / scale  # overflow gives inf, which the caller refuses


def window_sd_fsum(values: FloatArray) -> float:
    """One window's sample SD by math.fsum two passes (the per-run check's reference)."""
    scale = pow2_scale(values)
    d = centred(values * scale)
    return math.sqrt(math.fsum((d * d).tolist()) / (len(values) - 1)) / scale
