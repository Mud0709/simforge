"""Recompute a stored run's full outputs (roadmap 1.6, decisions D1 and D2).

The log stores inputs, not series (ARCHITECTURE decision 5), so a past run's curves exist
only after computing it again. This does exactly what replay does up to the comparison: the
same refusals (one shared helper), the same rebuilt request, the same code path. It never
saves anything. The stored output digest then says whether the recomputed answer is
bit-identical to the original one.
"""

from __future__ import annotations

from typing import Annotated, Any

from pydantic import Discriminator, Field, Tag

from simforge.api.rerun import DatasetSupply, prepare_rerun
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
from simforge.api.runs import execute_run
from simforge.core.schemas import StrictModel
from simforge.economy.ad_as.schemas import AdAsResponse
from simforge.economy.multiplier.schemas import MultiplierResponse
from simforge.economy.nk3.schemas import Nk3Response
from simforge.economy.nk3_irf.schemas import ImpulseResponse
from simforge.economy.nk3_mc.schemas import MonteCarloResponse
from simforge.economy.nk3_schools.schemas import SchoolsResponse
from simforge.economy.nk3_sens.schemas import SensitivityResponse
from simforge.economy.solow.schemas import SolowResponse
from simforge.foundations.economy.ad_as.schemas import FoundationsAdAsResponse
from simforge.foundations.economy.commons.schemas import CommonsResponse
from simforge.foundations.economy.exchange_rate.schemas import ExchangeRateResponse
from simforge.foundations.economy.externalities.schemas import ExternalitiesResponse
from simforge.foundations.economy.fiscal_policy.schemas import FiscalPolicyResponse
from simforge.foundations.economy.gdp.schemas import GdpResponse
from simforge.foundations.economy.inequality.schemas import InequalityResponse
from simforge.foundations.economy.intervention.schemas import InterventionResponse
from simforge.foundations.economy.market.schemas import MarketResponse
from simforge.foundations.economy.market_power.schemas import MarketPowerResponse
from simforge.foundations.economy.monetary_policy.schemas import MonetaryPolicyResponse
from simforge.foundations.economy.phillips.schemas import PhillipsResponse
from simforge.foundations.economy.trade.schemas import TradeResponse
from simforge.foundations.physics.background.schemas import BackgroundResponse
from simforge.foundations.physics.charges.schemas import ChargesResponse
from simforge.foundations.physics.circuits.schemas import CircuitsResponse
from simforge.foundations.physics.collisions.schemas import FoundationsCollisionsResponse
from simforge.foundations.physics.decay.schemas import FoundationsDecayResponse
from simforge.foundations.physics.deflection.schemas import DeflectionResponse
from simforge.foundations.physics.doppler.schemas import DopplerResponse
from simforge.foundations.physics.energy.schemas import EnergyResponse
from simforge.foundations.physics.fission.schemas import FissionResponse
from simforge.foundations.physics.fluid.schemas import FluidResponse
from simforge.foundations.physics.gas_laws.schemas import GasLawsResponse
from simforge.foundations.physics.gold_foil.schemas import GoldFoilResponse
from simforge.foundations.physics.graphing.schemas import FoundationsGraphingResponse
from simforge.foundations.physics.gravity.schemas import FoundationsGravityResponse
from simforge.foundations.physics.greenhouse.schemas import GreenhouseResponse
from simforge.foundations.physics.heating.schemas import HeatingResponse
from simforge.foundations.physics.induction.schemas import InductionResponse
from simforge.foundations.physics.interference.schemas import InterferenceResponse
from simforge.foundations.physics.kinematics.schemas import FoundationsKinematicsResponse
from simforge.foundations.physics.levels.schemas import LevelsResponse
from simforge.foundations.physics.quantum.schemas import QuantumResponse
from simforge.foundations.physics.refraction.schemas import RefractionResponse
from simforge.foundations.physics.relativity.schemas import RelativityResponse
from simforge.foundations.physics.resistance.schemas import ResistanceResponse
from simforge.foundations.physics.rotation.schemas import RotationResponse
from simforge.foundations.physics.shm.schemas import FoundationsShmResponse
from simforge.foundations.physics.slope.schemas import SlopeResponse
from simforge.foundations.physics.springs.schemas import SpringsResponse
from simforge.foundations.physics.standing_waves.schemas import StandingWavesResponse
from simforge.foundations.physics.stars.schemas import StarsResponse
from simforge.foundations.physics.thermodynamics.schemas import ThermodynamicsResponse
from simforge.foundations.physics.uncertainty.schemas import FoundationsUncertaintyResponse
from simforge.foundations.physics.waves.schemas import WavesResponse
from simforge.foundations.quant.descriptive.schemas import DescriptiveResponse
from simforge.foundations.quant.distributions.schemas import DistributionsResponse
from simforge.foundations.quant.expected_value.schemas import ExpectedValueResponse
from simforge.foundations.quant.inverse_normal.schemas import InverseNormalResponse
from simforge.foundations.quant.probability.schemas import ProbabilityResponse
from simforge.foundations.quant.regression.schemas import FoundationsRegressionResponse
from simforge.foundations.quant.sampling.schemas import SamplingResponse
from simforge.persistence.experiments import ExperimentRecord, ExperimentRepository
from simforge.physics.charged.schemas import ChargedResponse
from simforge.physics.collisions.discs_schemas import DiscsResponse
from simforge.physics.collisions.pi_schemas import PiResponse
from simforge.physics.collisions.schemas import LineResponse
from simforge.physics.kinetic.gas_schemas import GasResponse
from simforge.physics.orbits.integrator_schemas import OrbitIntegratorResponse
from simforge.physics.orbits.schemas import TwoBodyResponse
from simforge.physics.oscillator.integrator_schemas import OscillatorIntegratorResponse
from simforge.physics.oscillator.resonance_sweep_schemas import ResonanceSweepResponse
from simforge.physics.oscillator.schemas import OscillatorResponse
from simforge.physics.pendulum.schemas import PendulumResponse
from simforge.physics.projectile.comparison_schemas import DragComparisonResponse
from simforge.physics.projectile.integrator_schemas import IntegratorStudyResponse
from simforge.physics.projectile.quadratic_schemas import (
    QuadraticAngleSweepResponse,
    QuadraticDragResponse,
)
from simforge.physics.projectile.schemas import AngleSweepResponse, ProjectileResponse
from simforge.physics.three_body.schemas import FigureEightResponse
from simforge.quant.backtest.schemas import (
    BacktestResponse,
    OverfitResponse,
    SharpeCoverageResponse,
    WalkForwardResponse,
)
from simforge.quant.data.recipe import Recipe
from simforge.quant.data.schemas import CleanResponse, ExploreResponse
from simforge.quant.profiling.schemas import ProfileResponse
from simforge.quant.series.schemas import (
    ForecastCoverageResponse,
    ForecastResponse,
    SeriesResponse,
)
from simforge.quant.stats.schemas import (
    CorrelationResponse,
    CoverageResponse,
    OlsCoverageResponse,
    OlsResponse,
)


def _model_id(value: Any) -> str | None:
    """Which model a response came from: its ``model.id`` (a dict when validating JSON, an
    object when validating a response built here)."""
    model = value.get("model") if isinstance(value, dict) else getattr(value, "model", None)
    model_id = model.get("id") if isinstance(model, dict) else getattr(model, "id", None)
    return model_id if isinstance(model_id, str) else None


# The responses share no literal field to discriminate on, and adding one would change every
# output digest, so the union is told apart by ``model.id`` (one schema checked, not thirteen).
ModelResponse = Annotated[
    Annotated[ProjectileResponse, Tag(PROJECTILE.info.id)]
    | Annotated[IntegratorStudyResponse, Tag(INTEGRATOR_STUDY.info.id)]
    | Annotated[AngleSweepResponse, Tag(ANGLE_SWEEP.info.id)]
    | Annotated[SolowResponse, Tag(SOLOW.info.id)]
    | Annotated[ProfileResponse, Tag(DATASET_PROFILE.info.id)]
    | Annotated[CleanResponse, Tag(DATA_CLEAN.info.id)]
    | Annotated[ExploreResponse, Tag(DATA_EXPLORE.info.id)]
    | Annotated[CorrelationResponse, Tag(STATS_CORRELATION.info.id)]
    | Annotated[CoverageResponse, Tag(STATS_CORRELATION_COVERAGE.info.id)]
    | Annotated[OlsResponse, Tag(STATS_OLS.info.id)]
    | Annotated[OlsCoverageResponse, Tag(STATS_OLS_COVERAGE.info.id)]
    | Annotated[SeriesResponse, Tag(SERIES_ANALYSE.info.id)]
    | Annotated[ForecastResponse, Tag(SERIES_FORECAST.info.id)]
    | Annotated[ForecastCoverageResponse, Tag(SERIES_FORECAST_COVERAGE.info.id)]
    | Annotated[BacktestResponse, Tag(BACKTEST_RUN.info.id)]
    | Annotated[WalkForwardResponse, Tag(BACKTEST_WALK_FORWARD.info.id)]
    | Annotated[SharpeCoverageResponse, Tag(BACKTEST_SHARPE_COVERAGE.info.id)]
    | Annotated[OverfitResponse, Tag(BACKTEST_OVERFIT.info.id)]
    | Annotated[QuadraticDragResponse, Tag(QUADRATIC_DRAG.info.id)]
    | Annotated[QuadraticAngleSweepResponse, Tag(QUADRATIC_ANGLE_SWEEP.info.id)]
    | Annotated[OscillatorResponse, Tag(OSCILLATOR.info.id)]
    | Annotated[OscillatorIntegratorResponse, Tag(OSCILLATOR_INTEGRATORS.info.id)]
    | Annotated[ResonanceSweepResponse, Tag(RESONANCE_SWEEP.info.id)]
    | Annotated[MultiplierResponse, Tag(MULTIPLIER.info.id)]
    | Annotated[AdAsResponse, Tag(AD_AS.info.id)]
    | Annotated[Nk3Response, Tag(NK3.info.id)]
    | Annotated[ImpulseResponse, Tag(IRF.info.id)]
    | Annotated[SchoolsResponse, Tag(SCHOOLS.info.id)]
    | Annotated[MonteCarloResponse, Tag(MONTE_CARLO.info.id)]
    | Annotated[SensitivityResponse, Tag(SENSITIVITY.info.id)]
    | Annotated[LineResponse, Tag(LINE.info.id)]
    | Annotated[DiscsResponse, Tag(DISCS.info.id)]
    | Annotated[TwoBodyResponse, Tag(TWO_BODY.info.id)]
    | Annotated[OrbitIntegratorResponse, Tag(ORBIT_INTEGRATORS.info.id)]
    | Annotated[FoundationsCollisionsResponse, Tag(FOUNDATIONS_COLLISIONS.info.id)]
    | Annotated[DescriptiveResponse, Tag(DESCRIPTIVE.info.id)]
    | Annotated[MarketResponse, Tag(MARKET.info.id)]
    | Annotated[FoundationsGravityResponse, Tag(FOUNDATIONS_GRAVITY.info.id)]
    | Annotated[FoundationsShmResponse, Tag(FOUNDATIONS_SHM.info.id)]
    | Annotated[FoundationsKinematicsResponse, Tag(FOUNDATIONS_KINEMATICS.info.id)]
    | Annotated[GasResponse, Tag(GAS.info.id)]
    | Annotated[FoundationsDecayResponse, Tag(FOUNDATIONS_DECAY.info.id)]
    | Annotated[FoundationsUncertaintyResponse, Tag(FOUNDATIONS_UNCERTAINTY.info.id)]
    | Annotated[FoundationsGraphingResponse, Tag(FOUNDATIONS_GRAPHING.info.id)]
    | Annotated[InequalityResponse, Tag(INEQUALITY.info.id)]
    | Annotated[InterventionResponse, Tag(INTERVENTION.info.id)]
    | Annotated[PendulumResponse, Tag(PENDULUM.info.id)]
    | Annotated[ChargedResponse, Tag(CHARGED.info.id)]
    | Annotated[FigureEightResponse, Tag(FIGURE_EIGHT.info.id)]
    | Annotated[PiResponse, Tag(PI.info.id)]
    | Annotated[DragComparisonResponse, Tag(COMPARISON.info.id)]
    | Annotated[ExternalitiesResponse, Tag(EXTERNALITIES.info.id)]
    | Annotated[FoundationsAdAsResponse, Tag(FOUNDATIONS_AD_AS.info.id)]
    | Annotated[ExchangeRateResponse, Tag(EXCHANGE_RATE.info.id)]
    | Annotated[TradeResponse, Tag(TRADE.info.id)]
    | Annotated[GdpResponse, Tag(GDP.info.id)]
    | Annotated[SlopeResponse, Tag(SLOPE.info.id)]
    | Annotated[EnergyResponse, Tag(ENERGY.info.id)]
    | Annotated[StandingWavesResponse, Tag(STANDING_WAVES.info.id)]
    | Annotated[DopplerResponse, Tag(DOPPLER.info.id)]
    | Annotated[HeatingResponse, Tag(HEATING.info.id)]
    | Annotated[GasLawsResponse, Tag(GAS_LAWS.info.id)]
    | Annotated[CircuitsResponse, Tag(CIRCUITS.info.id)]
    | Annotated[FoundationsRegressionResponse, Tag(FOUNDATIONS_REGRESSION.info.id)]
    | Annotated[DistributionsResponse, Tag(DISTRIBUTIONS.info.id)]
    | Annotated[WavesResponse, Tag(WAVES.info.id)]
    | Annotated[BackgroundResponse, Tag(BACKGROUND.info.id)]
    | Annotated[ResistanceResponse, Tag(RESISTANCE.info.id)]
    | Annotated[FluidResponse, Tag(FLUID.info.id)]
    | Annotated[SpringsResponse, Tag(SPRINGS.info.id)]
    | Annotated[InterferenceResponse, Tag(INTERFERENCE.info.id)]
    | Annotated[MonetaryPolicyResponse, Tag(MONETARY_POLICY.info.id)]
    | Annotated[ProbabilityResponse, Tag(PROBABILITY.info.id)]
    | Annotated[CommonsResponse, Tag(COMMONS.info.id)]
    | Annotated[PhillipsResponse, Tag(PHILLIPS.info.id)]
    | Annotated[ExpectedValueResponse, Tag(EXPECTED_VALUE.info.id)]
    | Annotated[SamplingResponse, Tag(SAMPLING.info.id)]
    | Annotated[ChargesResponse, Tag(CHARGES.info.id)]
    | Annotated[FiscalPolicyResponse, Tag(FISCAL_POLICY.info.id)]
    | Annotated[MarketPowerResponse, Tag(MARKET_POWER.info.id)]
    | Annotated[InverseNormalResponse, Tag(INVERSE_NORMAL.info.id)]
    | Annotated[RefractionResponse, Tag(REFRACTION.info.id)]
    | Annotated[GreenhouseResponse, Tag(GREENHOUSE.info.id)]
    | Annotated[LevelsResponse, Tag(LEVELS.info.id)]
    | Annotated[GoldFoilResponse, Tag(GOLD_FOIL.info.id)]
    | Annotated[FissionResponse, Tag(FISSION.info.id)]
    | Annotated[StarsResponse, Tag(STARS.info.id)]
    | Annotated[RotationResponse, Tag(ROTATION.info.id)]
    | Annotated[RelativityResponse, Tag(RELATIVITY.info.id)]
    | Annotated[ThermodynamicsResponse, Tag(THERMODYNAMICS.info.id)]
    | Annotated[InductionResponse, Tag(INDUCTION.info.id)]
    | Annotated[QuantumResponse, Tag(QUANTUM.info.id)]
    | Annotated[DeflectionResponse, Tag(DEFLECTION.info.id)],
    Discriminator(_model_id),
]


class RecomputeRequest(StrictModel):
    record: str | None = Field(
        default=None,
        description="The saved run itself, only for a server that stores no runs: the text of "
        "metadata.saved_run, unchanged. Its inputs are checked like any request's.",
    )
    dataset: DatasetSupply | None = Field(
        default=None, description="Only for a dataset run of an uploaded file."
    )
    recipe: Recipe | None = Field(
        default=None,
        description="Only for a cleaning run whose recipe had steps: the same recipe, checked "
        "against the stored SHA-256 (recipes are not stored).",
    )


class RecomputedOutputs(StrictModel):
    original_run_id: str
    digest_match: bool | None = Field(
        description="True if every recomputed output value is bit-identical to the stored "
        "run's (the output digests are equal). False if both digests exist and differ "
        "(another CPU or library can round the last bits differently). Null if the stored "
        "record is v1 and has no output digest, so bit-identity cannot be checked."
    )
    response: ModelResponse = Field(
        description="The model's normal response, computed again from the stored inputs. Its "
        "metadata describes this recomputation (a new run id); it is never saved."
    )


async def recompute_outputs(
    record: ExperimentRecord, body: RecomputeRequest, repo: ExperimentRepository
) -> RecomputedOutputs:
    entry, request = prepare_rerun(record, body.dataset, body.recipe)
    outcome = await execute_run(
        entry, request, repo, save=False, expected_input_hash=record.input_hash
    )
    digest = outcome.response.metadata.output_digest
    return RecomputedOutputs(
        original_run_id=record.run_id,
        digest_match=None if record.output_digest is None else record.output_digest == digest,
        response=outcome.response,
    )
