import type { KitResponses } from "@/lib/foundations/kit/types";
import type {
  FoundationsGraphingResponse,
  FoundationsUncertaintyResponse,
  AdAsResponse,
  DescriptiveResponse,
  AngleSweepResponse,
  ImpulseResponse,
  IntegratorStudyResponse,
  DiscsResponse,
  FoundationsCollisionsResponse,
  GasResponse,
  InequalityResponse,
  FoundationsGravityResponse,
  FoundationsShmResponse,
  FoundationsDecayResponse,
  FoundationsKinematicsResponse,
  LineResponse,
  InterventionResponse,
  MarketResponse,
  ModelResponse,
  MonteCarloResponse,
  SensitivityResponse,
  MultiplierResponse,
  Nk3Response,
  OscillatorIntegratorResponse,
  OscillatorResponse,
  CleanResponse,
  ExploreResponse,
  CorrelationResponse,
  CoverageResponse,
  OlsCoverageResponse,
  OlsResponse,
  SeriesResponse,
  ForecastResponse,
  ForecastCoverageResponse,
  BacktestResponse,
  SharpeCoverageResponse,
  WalkForwardResponse,
  OverfitResponse,
  ProfileResponse,
  ProjectileResponse,
  QuadraticAngleSweepResponse,
  QuadraticDragResponse,
  ResonanceSweepResponse,
  SchoolsResponse,
  SolowResponse,
  OrbitIntegratorResponse,
  PendulumResponse,
  ChargedResponse,
  FigureEightResponse,
  PiResponse,
  DragComparisonResponse,
  TwoBodyResponse,
} from "./client";

/** Each model id and the response it returns. */
export interface ResponseOf extends KitResponses {
  "physics.projectile": ProjectileResponse;
  "physics.projectile.angle_sweep": AngleSweepResponse;
  "physics.projectile.integrators": IntegratorStudyResponse;
  "physics.projectile.quadratic_drag": QuadraticDragResponse;
  "physics.projectile.quadratic_angle_sweep": QuadraticAngleSweepResponse;
  "physics.oscillator": OscillatorResponse;
  "physics.oscillator.integrators": OscillatorIntegratorResponse;
  "physics.oscillator.resonance_sweep": ResonanceSweepResponse;
  "physics.collisions.line": LineResponse;
  "physics.collisions.discs": DiscsResponse;
  "physics.orbits.two_body": TwoBodyResponse;
  "physics.kinetic.gas": GasResponse;
  "physics.orbits.integrators": OrbitIntegratorResponse;
  "physics.pendulum": PendulumResponse;
  "physics.charged_particle": ChargedResponse;
  "physics.three_body.figure_eight": FigureEightResponse;
  "physics.collisions.pi": PiResponse;
  "physics.projectile.drag_comparison": DragComparisonResponse;
  "physics.foundations.collisions": FoundationsCollisionsResponse;
  "physics.foundations.gravity": FoundationsGravityResponse;
  "physics.foundations.shm": FoundationsShmResponse;
  "physics.foundations.decay": FoundationsDecayResponse;
  "physics.foundations.kinematics": FoundationsKinematicsResponse;
  "economy.solow": SolowResponse;
  "economy.multiplier": MultiplierResponse;
  "economy.ad_as": AdAsResponse;
  "economy.nk3": Nk3Response;
  "economy.nk3.impulse_responses": ImpulseResponse;
  "economy.nk3.schools": SchoolsResponse;
  "economy.nk3.monte_carlo": MonteCarloResponse;
  "economy.nk3.sensitivity": SensitivityResponse;
  "economy.foundations.market": MarketResponse;
  "economy.foundations.inequality": InequalityResponse;
  "economy.foundations.intervention": InterventionResponse;
  "quant.dataset_profile": ProfileResponse;
  "quant.data.clean": CleanResponse;
  "quant.data.explore": ExploreResponse;
  "quant.stats.correlation": CorrelationResponse;
  "quant.stats.correlation.coverage": CoverageResponse;
  "quant.stats.ols": OlsResponse;
  "quant.stats.ols.coverage": OlsCoverageResponse;
  "quant.series.analyse": SeriesResponse;
  "quant.series.forecast": ForecastResponse;
  "quant.series.forecast.coverage": ForecastCoverageResponse;
  "quant.backtest.run": BacktestResponse;
  "quant.backtest.walk_forward": WalkForwardResponse;
  "quant.backtest.walk_forward.coverage": SharpeCoverageResponse;
  "quant.backtest.overfit": OverfitResponse;
  "quant.foundations.descriptive": DescriptiveResponse;
  "physics.foundations.uncertainty": FoundationsUncertaintyResponse;
  "physics.foundations.graphing": FoundationsGraphingResponse;
}

export type ModelId = keyof ResponseOf;

/**
 * Narrows a response to one model by its `model.id`. The OpenAPI union has no discriminator
 * mapping (the server tells the responses apart by `model.id` too), so TypeScript cannot
 * narrow it on its own.
 */
export function isModelResponse<K extends ModelId>(
  response: ModelResponse,
  id: K,
): response is ResponseOf[K] {
  return response.model.id === id;
}
