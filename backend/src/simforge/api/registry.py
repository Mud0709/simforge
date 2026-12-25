"""The model registry: every model the API serves, looked up by its stable id.

A plain tuple and a lookup function; the entries themselves live next to their routes.
"""

from __future__ import annotations

from typing import Any

from simforge.api.routes.collisions import DISCS, LINE
from simforge.api.routes.economy import (
    AD_AS,
    IRF,
    MONTE_CARLO,
    MULTIPLIER,
    NK3,
    SCHOOLS,
    SENSITIVITY,
    SOLOW,
)
from simforge.api.routes.foundations_economy import INEQUALITY, INTERVENTION, MARKET
from simforge.api.routes.foundations_economy_kit import (
    COMMONS,
    EXCHANGE_RATE,
    EXTERNALITIES,
    FISCAL_POLICY,
    FOUNDATIONS_AD_AS,
    GDP,
    MARKET_POWER,
    MONETARY_POLICY,
    PHILLIPS,
    TRADE,
)
from simforge.api.routes.foundations_physics import COLLISIONS as FOUNDATIONS_COLLISIONS
from simforge.api.routes.foundations_physics import DECAY as FOUNDATIONS_DECAY
from simforge.api.routes.foundations_physics import GRAPHING as FOUNDATIONS_GRAPHING
from simforge.api.routes.foundations_physics import GRAVITY as FOUNDATIONS_GRAVITY
from simforge.api.routes.foundations_physics import KINEMATICS as FOUNDATIONS_KINEMATICS
from simforge.api.routes.foundations_physics import SHM as FOUNDATIONS_SHM
from simforge.api.routes.foundations_physics import UNCERTAINTY as FOUNDATIONS_UNCERTAINTY
from simforge.api.routes.foundations_physics_kit import (
    BACKGROUND,
    CHARGES,
    CIRCUITS,
    DEFLECTION,
    DOPPLER,
    ENERGY,
    FISSION,
    FLUID,
    GAS_LAWS,
    GOLD_FOIL,
    GREENHOUSE,
    HEATING,
    INDUCTION,
    INTERFERENCE,
    LEVELS,
    QUANTUM,
    REFRACTION,
    RELATIVITY,
    RESISTANCE,
    ROTATION,
    SLOPE,
    SPRINGS,
    STANDING_WAVES,
    STARS,
    THERMODYNAMICS,
    WAVES,
)
from simforge.api.routes.foundations_quant import DESCRIPTIVE
from simforge.api.routes.foundations_quant_kit import (
    DISTRIBUTIONS,
    EXPECTED_VALUE,
    FOUNDATIONS_REGRESSION,
    INVERSE_NORMAL,
    PROBABILITY,
    SAMPLING,
)
from simforge.api.routes.kinetic import GAS
from simforge.api.routes.orbit_integrators import ORBIT_INTEGRATORS
from simforge.api.routes.orbits import TWO_BODY
from simforge.api.routes.oscillator import (
    OSCILLATOR,
    OSCILLATOR_INTEGRATORS,
    RESONANCE_SWEEP,
)
from simforge.api.routes.physics import (
    ANGLE_SWEEP,
    INTEGRATOR_STUDY,
    PROJECTILE,
    QUADRATIC_ANGLE_SWEEP,
    QUADRATIC_DRAG,
)
from simforge.api.routes.physics_more import CHARGED, COMPARISON, FIGURE_EIGHT, PENDULUM, PI
from simforge.api.routes.quant import (
    BACKTEST_OVERFIT,
    BACKTEST_RUN,
    BACKTEST_SHARPE_COVERAGE,
    BACKTEST_WALK_FORWARD,
    DATA_CLEAN,
    DATA_EXPLORE,
    DATASET_PROFILE,
    SERIES_ANALYSE,
    SERIES_FORECAST,
    SERIES_FORECAST_COVERAGE,
    STATS_CORRELATION,
    STATS_CORRELATION_COVERAGE,
    STATS_OLS,
    STATS_OLS_COVERAGE,
)
from simforge.api.runs import ModelEntry

ENTRIES: tuple[ModelEntry[Any, Any, Any], ...] = (
    PROJECTILE,
    INTEGRATOR_STUDY,
    ANGLE_SWEEP,
    SOLOW,
    DATASET_PROFILE,
    DATA_CLEAN,
    DATA_EXPLORE,
    STATS_CORRELATION,
    STATS_CORRELATION_COVERAGE,
    STATS_OLS,
    STATS_OLS_COVERAGE,
    SERIES_ANALYSE,
    SERIES_FORECAST,
    SERIES_FORECAST_COVERAGE,
    BACKTEST_RUN,
    BACKTEST_WALK_FORWARD,
    BACKTEST_OVERFIT,
    BACKTEST_SHARPE_COVERAGE,
    QUADRATIC_DRAG,
    QUADRATIC_ANGLE_SWEEP,
    OSCILLATOR,
    OSCILLATOR_INTEGRATORS,
    RESONANCE_SWEEP,
    MULTIPLIER,
    AD_AS,
    NK3,
    IRF,
    SCHOOLS,
    MONTE_CARLO,
    SENSITIVITY,
    LINE,
    DISCS,
    TWO_BODY,
    ORBIT_INTEGRATORS,
    FOUNDATIONS_COLLISIONS,
    DESCRIPTIVE,
    MARKET,
    FOUNDATIONS_GRAVITY,
    FOUNDATIONS_SHM,
    FOUNDATIONS_KINEMATICS,
    GAS,
    FOUNDATIONS_DECAY,
    FOUNDATIONS_UNCERTAINTY,
    FOUNDATIONS_GRAPHING,
    INEQUALITY,
    INTERVENTION,
    PENDULUM,
    CHARGED,
    FISCAL_POLICY,
    MARKET_POWER,
    INVERSE_NORMAL,
    REFRACTION,
    GREENHOUSE,
    LEVELS,
    GOLD_FOIL,
    FISSION,
    STARS,
    ROTATION,
    RELATIVITY,
    THERMODYNAMICS,
    INDUCTION,
    QUANTUM,
    FIGURE_EIGHT,
    PI,
    COMPARISON,
    EXTERNALITIES,
    FOUNDATIONS_AD_AS,
    EXCHANGE_RATE,
    TRADE,
    GDP,
    SLOPE,
    ENERGY,
    STANDING_WAVES,
    DOPPLER,
    HEATING,
    GAS_LAWS,
    CIRCUITS,
    FOUNDATIONS_REGRESSION,
    DISTRIBUTIONS,
    WAVES,
    SPRINGS,
    FLUID,
    RESISTANCE,
    BACKGROUND,
    INTERFERENCE,
    MONETARY_POLICY,
    PROBABILITY,
    COMMONS,
    PHILLIPS,
    EXPECTED_VALUE,
    SAMPLING,
    CHARGES,
    DEFLECTION,
)

_BY_ID = {entry.info.id: entry for entry in ENTRIES}
if len(_BY_ID) != len(ENTRIES):  # pragma: no cover - a programming error caught at import
    raise RuntimeError("two registry entries share a model id")


def get_entry(model_id: str) -> ModelEntry[Any, Any, Any] | None:
    return _BY_ID.get(model_id)
