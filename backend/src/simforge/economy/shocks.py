"""Shock paths shared by Economy Lab models (roadmap 3.1, plan D4).

A shock of ``size`` starts at period ``start_period`` (period 0 is the pre-shock steady
state) and decays geometrically with persistence ``rho``: e_s = size, e_{t+1} = rho e_t,
and 0 before s. ``rho = 0`` is a one-off change, ``rho = 1`` a permanent one.
"""

from __future__ import annotations

import numpy as np
from numpy.typing import NDArray
from pydantic import Field

from simforge.core.schemas import StrictModel

FloatArray = NDArray[np.float64]


class ShockProfile(StrictModel):
    size: float = Field(description="Impact of the shock at its start period (model units).")
    start_period: int = Field(ge=1, description="First period the shock is present (>= 1).")
    persistence: float = Field(
        ge=0.0, le=1.0, description="rho: the share of the shock still present next period."
    )


def shock_path(profile: ShockProfile, horizon: int) -> FloatArray:
    """Periods 0..horizon of the shock, by repeated multiplication (error <= gamma_n)."""
    path = np.zeros(horizon + 1)
    x = profile.size
    for t in range(profile.start_period, horizon + 1):
        path[t] = x
        x *= profile.persistence
    return path
