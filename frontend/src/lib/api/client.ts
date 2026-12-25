import {
  type KeptRun,
  RUNS_IN_BROWSER,
  exportLink,
  findRun,
  keepRun,
  labelRun,
  listRuns,
  removeRun,
} from "@/lib/runs/browserRuns";
import { startRun } from "./running";
import { noteAnswer, serverStarting } from "./waking";
import type { components } from "./schema";

type Schemas = components["schemas"];
export type ProjectileParameters = Schemas["ProjectileParameters"];
export type WindProjectileParameters = Schemas["WindProjectileParameters"];
export type SolverSettings = Schemas["SolverSettings"];
export type ProjectileRequest = Schemas["ProjectileRequest"];
export type ProjectileResponse = Schemas["ProjectileResponse"];
export type QuadraticDragParameters = Schemas["QuadraticDragParameters"];
export type WindQuadraticDragParameters = Schemas["WindQuadraticDragParameters"];
export type QuadraticDragRequest = Schemas["QuadraticDragRequest"];
export type QuadraticDragResponse = Schemas["QuadraticDragResponse"];
export type QuadraticAngleSweepRequest = Schemas["QuadraticAngleSweepRequest"];
export type QuadraticAngleSweepResponse = Schemas["QuadraticAngleSweepResponse"];
export type OscillatorParameters = Schemas["OscillatorParameters"];
export type OscillatorRequest = Schemas["OscillatorRequest"];
export type OscillatorResponse = Schemas["OscillatorResponse"];
export type ResonanceSweepParameters = Schemas["ResonanceSweepParameters"];
export type ResonanceSweepRequest = Schemas["ResonanceSweepRequest"];
export type ResonanceSweepResponse = Schemas["ResonanceSweepResponse"];
export type RunMetadata = Schemas["RunMetadata"];
export type LoggedRun = Schemas["LoggedRun"];
export type ReplayRequest = Schemas["ReplayRequest"];
export type RunLabels = Schemas["RunLabels"];
export type ReplayResponse = Schemas["ReplayResponse"];
export type Lab = "physics" | "economy" | "quant";
export type ErrorMetric = Schemas["ErrorMetric"];
export type AngleSweepRequest = Schemas["AngleSweepRequest"];
export type AngleSweepResponse = Schemas["AngleSweepResponse"];
export type IntegratorStudyRequest = Schemas["IntegratorStudyRequest"];
export type IntegratorStudyResponse = Schemas["IntegratorStudyResponse"];
export type MethodStudyResult = Schemas["MethodStudyResult"];
export type IntegratorMethod = MethodStudyResult["method"];
export type OscillatorIntegratorRequest = Schemas["OscillatorIntegratorRequest"];
export type OscillatorIntegratorResponse = Schemas["OscillatorIntegratorResponse"];
export type SolowParameters = Schemas["SolowParameters"];
export type SavingsPolicy = Schemas["SavingsPolicy"];
export type SolowRequest = Schemas["SolowRequest"];
export type SolowResponse = Schemas["SolowResponse"];
export type SolowPath = Schemas["SolowPathResponse"];
export type MultiplierParameters = Schemas["MultiplierParameters"];
export type MultiplierShock = Schemas["MultiplierShock"];
export type MultiplierRequest = Schemas["MultiplierRequest"];
export type MultiplierResponse = Schemas["MultiplierResponse"];
export type AdAsParameters = Schemas["AdAsParameters"];
export type AdAsShock = Schemas["AdAsShock"];
export type AdAsRequest = Schemas["AdAsRequest"];
export type AdAsResponse = Schemas["AdAsResponse"];
export type Nk3Parameters = Schemas["Nk3Parameters"];
export type Nk3Shock = Schemas["Nk3Shock"];
export type Nk3Request = Schemas["Nk3Request"];
export type Nk3Response = Schemas["Nk3Response"];
export type ImpulseRequest = Schemas["ImpulseRequest"];
export type ImpulseResponse = Schemas["ImpulseResponse"];
export type ImpulseSummary = Schemas["ImpulseSummary"];
export type SeriesMetrics = Schemas["SeriesMetrics"];
/** One preset of the NK shock library (roadmap 3.4, D2), as GET .../library lists it. */
export interface ImpulseLibraryEntry {
  id: ImpulseRequest["preset"] & string;
  kind: string;
  profile: string;
  name: string;
  description: string;
}
/** One named school set of roadmap 3.5 (plan D3), as GET .../schools/sets lists it. */
export interface SchoolSetEntry {
  id: string;
  name: string;
  assumes: string[];
  policy_views: string;
  parameters: Nk3Parameters;
}
export type SchoolsRequest = Schemas["SchoolsRequest"];
export type SchoolsResponse = Schemas["SchoolsResponse"];
export type SchoolResult = Schemas["SchoolResult"];
export type MonteCarloRequest = Schemas["MonteCarloRequest"];
export type MonteCarloResponse = Schemas["MonteCarloResponse"];
export type SensitivityRequest = Schemas["SensitivityRequest"];
export type SensitivityResponse = Schemas["SensitivityResponse"];
export type LineRequest = Schemas["LineRequest"];
export type LineResponse = Schemas["LineResponse"];
export type CollisionBlock = Schemas["Block"];
export interface LinePreset {
  id: string;
  note: string;
  request: Partial<LineRequest>;
}
export type DiscsRequest = Schemas["DiscsRequest"];
export type DiscsResponse = Schemas["DiscsResponse"];
export type CollisionDisc = Schemas["Disc"];
export interface DiscsPreset {
  id: string;
  note: string;
  request: Partial<DiscsRequest>;
}
export type GasRequest = Schemas["GasRequest"];
export type GasResponse = Schemas["GasResponse"];
export type GasSpecies = Schemas["GasSpecies"];
export interface GasPreset {
  id: string;
  note: string;
  request: Partial<GasRequest>;
}
export type DescriptiveRequest = Schemas["DescriptiveRequest"];
export type DescriptiveResponse = Schemas["DescriptiveResponse"];
export type PendulumRequest = Schemas["PendulumRequest"];
export type PendulumResponse = Schemas["PendulumResponse"];
export type ChargedRequest = Schemas["ChargedRequest"];
export type ChargedResponse = Schemas["ChargedResponse"];
export type FigureEightRequest = Schemas["FigureEightRequest"];
export type FigureEightResponse = Schemas["FigureEightResponse"];
export type PiRequest = Schemas["PiRequest"];
export type PiResponse = Schemas["PiResponse"];
export type DragComparisonRequest = Schemas["DragComparisonRequest"];
export type DragComparisonResponse = Schemas["DragComparisonResponse"];
/** A preset of a page whose settings are a plain list of numbers. */
export interface SettingsPreset {
  id: string;
  note: string;
  request: Record<string, unknown>;
}
export type TwoBodyRequest = Schemas["TwoBodyRequest"];
export type TwoBodyResponse = Schemas["TwoBodyResponse"];
export interface TwoBodyPreset {
  id: string;
  note: string;
  request: Partial<TwoBodyRequest>;
}
export type OrbitIntegratorRequest = Schemas["OrbitIntegratorRequest"];
export type OrbitIntegratorResponse = Schemas["OrbitIntegratorResponse"];
export type OrbitIntegratorRun = Schemas["OrbitIntegratorRun"];
export type OrbitIntegratorMethod = OrbitIntegratorRun["method"];
export interface OrbitIntegratorPreset {
  id: string;
  note: string;
  request: Partial<OrbitIntegratorRequest>;
}
export type FoundationsCollisionsRequest = Schemas["FoundationsCollisionsRequest"];
export type FoundationsCollisionsResponse = Schemas["FoundationsCollisionsResponse"];
export type FoundationsCollisionsSetup = NonNullable<FoundationsCollisionsRequest["setup"]>;
export interface FoundationsCollisionsPreset {
  id: string;
  note: string;
  request: Partial<FoundationsCollisionsRequest>;
}
export type MarketRequest = Schemas["MarketRequest"];
export type MarketResponse = Schemas["MarketResponse"];
export type InequalityRequest = Schemas["InequalityRequest"];
export type InequalityResponse = Schemas["InequalityResponse"];
export interface InequalityPreset {
  id: string;
  note: string;
  request: Partial<InequalityRequest>;
}
export type InterventionRequest = Schemas["InterventionRequest"];
export type InterventionResponse = Schemas["InterventionResponse"];
export type FoundationsGravityRequest = Schemas["FoundationsGravityRequest"];
export type FoundationsGravityResponse = Schemas["FoundationsGravityResponse"];
export type FoundationsGravitySetup = NonNullable<FoundationsGravityRequest["setup"]>;
export interface FoundationsGravityPreset {
  id: string;
  note: string;
  request: Partial<FoundationsGravityRequest>;
}
export type FoundationsShmRequest = Schemas["FoundationsShmRequest"];
export type FoundationsShmResponse = Schemas["FoundationsShmResponse"];
export type FoundationsShmSetup = NonNullable<FoundationsShmRequest["setup"]>;
export interface FoundationsShmPreset {
  id: string;
  note: string;
  request: Partial<FoundationsShmRequest>;
}
export type FoundationsDecayRequest = Schemas["FoundationsDecayRequest"];
export type FoundationsDecayResponse = Schemas["FoundationsDecayResponse"];
export interface FoundationsDecayPreset {
  id: string;
  note: string;
  request: Partial<FoundationsDecayRequest>;
}
export type FoundationsUncertaintyRequest = Schemas["FoundationsUncertaintyRequest"];
export type FoundationsUncertaintyResponse = Schemas["FoundationsUncertaintyResponse"];
export interface FoundationsUncertaintyPreset {
  id: string;
  note: string;
  request: Partial<FoundationsUncertaintyRequest>;
}
export type FoundationsGraphingRequest = Schemas["FoundationsGraphingRequest"];
export type FoundationsGraphingResponse = Schemas["FoundationsGraphingResponse"];
export interface FoundationsGraphingPreset {
  id: string;
  note: string;
  request: Partial<FoundationsGraphingRequest>;
}
export type FoundationsKinematicsRequest = Schemas["FoundationsKinematicsRequest"];
export type FoundationsKinematicsResponse = Schemas["FoundationsKinematicsResponse"];
export type FoundationsKinematicsSetup = NonNullable<FoundationsKinematicsRequest["setup"]>;
export interface FoundationsKinematicsPreset {
  id: string;
  note: string;
  request: Partial<FoundationsKinematicsRequest>;
}
export type TornadoRow = Schemas["TornadoRow"];
export type SeriesBands = Schemas["SeriesBands"];
export type RandomShockSpec = Schemas["RandomShockSpec"];
export type Equation = Schemas["Equation"];
export type ValidationCheck = Schemas["ValidationCheck"];
export type Assumption = Schemas["Assumption"];
export type ProfileRequest = Schemas["ProfileRequest"];
export type ProfileResponse = Schemas["ProfileResponse"];
export type ParseOptions = Schemas["ParseOptions"];
export type ColumnProfile = Schemas["ColumnProfile"];
export type ColumnType = Schemas["ColumnOverride"]["type"];
export type Delimiter = NonNullable<ParseOptions["delimiter"]>;
export type SampleInfo = Schemas["SampleInfo"];
export type SampleId = SampleInfo["id"];
export type CleanRequest = Schemas["CleanRequest"];
export type CleanResponse = Schemas["CleanResponse"];
export type ExploreRequest = Schemas["ExploreRequest"];
export type ExploreResponse = Schemas["ExploreResponse"];
export type CorrelationRequest = Schemas["CorrelationRequest"];
export type CorrelationResponse = Schemas["CorrelationResponse"];
export type CoverageRequest = Schemas["CoverageRequest"];
export type IntervalTrack = Schemas["IntervalTrack"];
export type CoverageResponse = Schemas["CoverageResponse"];
export type OlsRequest = Schemas["OlsRequest"];
export type OlsResponse = Schemas["OlsResponse"];
export type OlsCoverageRequest = Schemas["OlsCoverageRequest"];
export type OlsCoverageResponse = Schemas["OlsCoverageResponse"];
export type SeriesRequest = Schemas["SeriesRequest"];
export type SeriesResponse = Schemas["SeriesResponse"];
export type ForecastRequest = Schemas["ForecastRequest"];
export type ForecastResponse = Schemas["ForecastResponse"];
export type ForecastCoverageRequest = Schemas["ForecastCoverageRequest"];
export type ForecastCoverageResponse = Schemas["ForecastCoverageResponse"];
export type BacktestRequest = Schemas["BacktestRequest"];
export type BacktestResponse = Schemas["BacktestResponse"];
export type WalkForwardRequest = Schemas["WalkForwardRequest"];
export type WalkForwardResponse = Schemas["WalkForwardResponse"];
export type OverfitRequest = Schemas["OverfitRequest"];
export type OverfitResponse = Schemas["OverfitResponse"];
export type SharpeCoverageRequest = Schemas["SharpeCoverageRequest"];
export type SharpeCoverageResponse = Schemas["SharpeCoverageResponse"];
export type Recipe = Schemas["Recipe"];
export type RecipeStep = NonNullable<Recipe["steps"]>[number];
export type RecipeOp = RecipeStep["op"];
export type RecomputeRequest = Schemas["RecomputeRequest"];
export type RecomputedOutputs = Schemas["RecomputedOutputs"];
/** Any model's response: the union the recompute route returns. */
export type ModelResponse = RecomputedOutputs["response"];

const API_BASE = "/api/v1";

/** An error returned by the API, with a human-readable message extracted from FastAPI's body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type FastApiDetail = string | { loc?: (string | number)[]; msg?: string; type?: string }[];

/** A cleaning step left blank arrives as recipe.steps.<i>.<operation>.<field>: say which step. */
function blankRecipeField(d: { loc?: (string | number)[]; type?: string }): string | null {
  if (d.type !== "string_too_short" && d.type !== "too_short") return null;
  const loc = (d.loc ?? []).filter((p) => p !== "body");
  const [recipe, steps, index, , field] = loc;
  if (recipe !== "recipe" || steps !== "steps" || typeof index !== "number" || !field) return null;
  return `Step ${index + 1}: fill in "${String(field).replace(/_/g, " ")}"`;
}

/**
 * launch_angle_deg as the page says it: launch angle. Text in quotes is a column or a value the
 * reader typed, so it stays as it is.
 */
const plainNames = (text: string) =>
  text.replace(/"[^"]*"|'[^']*'|“[^”]*”|(?<![\w.])[a-z][a-z0-9]+(?:_[a-z0-9]+)+\b/g, (word) =>
    /^["'“]/.test(word) ? word : word.replace(/_deg$/, "").replaceAll("_", " "),
  );

/** Groups of the request that the reader never sees: only the setting inside has a name. */
const GROUPS = new Set<string | number>(["body", "parameters", "setup", "solver", "options"]);

/** Settings whose name in the request is a symbol or a statistician's word. */
const SAID: Record<string, string> = {
  rho: "correlation ρ",
  n: "number of values n",
  replications: "number of samples",
};

/** The checker's own wording ("Input should be less than or equal to 0.99") as a page says it. */
const LIMITS: [RegExp, string][] = [
  [/^Input should be less than or equal to /, "must be at most "],
  [/^Input should be greater than or equal to /, "must be at least "],
  [/^Input should be a valid integer.*/, "must be a whole number"],
  [/^Input should be a (valid|finite) number.*/, "must be a number"],
  [/^Input should be /, "must be "],
];

/** "mass must be greater than 0"; a message that is not about a limit keeps its colon. */
function sentence(field: string, msg: string): string {
  const limit = LIMITS.find(([pattern]) => pattern.test(msg));
  if (!field) return msg;
  return limit ? `${field} ${msg.replace(...limit)}` : `${field}: ${msg}`;
}

export function describeError(detail: FastApiDetail | undefined, status: number): string {
  if (typeof detail === "string") return plainNames(detail);
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const blank = blankRecipeField(d);
        if (blank) return blank;
        // Keep the part of the field path the user recognises, counting from 1 as the page does.
        const field = (d.loc ?? [])
          .filter((p) => !GROUPS.has(p))
          .map((p) => (typeof p === "number" ? p + 1 : (SAID[p] ?? plainNames(p))))
          .join(" ");
        const msg = plainNames((d.msg ?? "invalid value").replace(/^Value error, /, ""));
        return sentence(field, msg);
      })
      .join("; ");
  }
  return `Request failed with status ${status}`;
}

/** Asks the API. A POST computes something, so it can be cancelled (`lib/api/running.ts`). */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method !== "POST") return send(path, init);
  const { signal, resent, done } = startRun();
  const run = () => send<T>(path, { ...init, signal });
  try {
    const start = serverStarting(signal);
    if (start) await start;
    signal.throwIfAborted();
    return await run().catch(async (err: unknown) => {
      // Only a lost connection, once: a refusal would be the same again. And only where the server
      // stores nothing, because one with its own log may already have saved this run.
      if (!(err instanceof ConnectionLost) || !RUNS_IN_BROWSER || signal.aborted) throw err;
      resent();
      await new Promise((resolve) => {
        setTimeout(resolve, RESEND_AFTER);
        signal.addEventListener("abort", resolve); // cancelled: no need to wait
      });
      if (signal.aborted) throw err;
      return run();
    });
  } catch (err) {
    if (signal.aborted) throw new ApiError(0, "Run cancelled.");
    throw err;
  } finally {
    done();
  }
}

/** The request got no answer, or only part of one. */
class ConnectionLost extends ApiError {
  constructor() {
    super(
      0,
      RUNS_IN_BROWSER
        ? "Could not reach SimForge. Check your connection and try again."
        : "Could not reach the SimForge API. Is the backend running on :8000?",
    );
  }
}
const RESEND_AFTER = 500; // ms, for the browser to give up the broken connection

async function send<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ConnectionLost();
  }
  if (res.ok) noteAnswer();
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: FastApiDetail };
    throw new ApiError(res.status, describeError(body.detail, res.status));
  }
  if (res.status === 204) return undefined as T; // nothing to read
  const body: unknown = await res.json().catch((err: unknown) => {
    // A SyntaxError is a whole answer that isn't JSON. Anything else was cut off part-way, and
    // browsers name that differently (Firefox can call it an AbortError).
    throw err instanceof SyntaxError ? err : new ConnectionLost();
  });
  return keepSavedRun(body as T);
}

/** A server that stores no runs hands a saved run back in the response: keep it here, and say
 *  it was not saved if the browser refuses. */
function keepSavedRun<T>(body: T): T {
  const metadata = (body as { metadata?: RunMetadata } | null)?.metadata;
  if (metadata?.saved_run && !keepRun(metadata.saved_run)) metadata.experiment_saved = false;
  return body;
}

/** The kept run a rerun must send along, or nothing when the server has its own log. */
function sentRun(runId: string): { record?: string } {
  return RUNS_IN_BROWSER ? { record: keptRun(runId).text } : {};
}

function keptRun(runId: string): KeptRun {
  const kept = findRun(runId);
  if (!kept) throw new ApiError(404, "This run isn't saved in this browser.");
  return kept;
}

export function simulateProjectile(body: ProjectileRequest): Promise<ProjectileResponse> {
  return request("/physics/projectile/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function simulateQuadraticDrag(body: QuadraticDragRequest): Promise<QuadraticDragResponse> {
  return request("/physics/projectile/quadratic-drag/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateOscillator(body: OscillatorRequest): Promise<OscillatorResponse> {
  return request("/physics/oscillator/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function runAngleSweep(body: AngleSweepRequest): Promise<AngleSweepResponse> {
  return request("/physics/projectile/angle-sweep", { method: "POST", body: JSON.stringify(body) });
}

export function runQuadraticAngleSweep(
  body: QuadraticAngleSweepRequest,
): Promise<QuadraticAngleSweepResponse> {
  return request("/physics/projectile/quadratic-drag/angle-sweep", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runResonanceSweep(body: ResonanceSweepRequest): Promise<ResonanceSweepResponse> {
  return request("/physics/oscillator/resonance-sweep", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runIntegratorStudy(body: IntegratorStudyRequest): Promise<IntegratorStudyResponse> {
  return request("/physics/projectile/integrators", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runOscillatorIntegrators(
  body: OscillatorIntegratorRequest,
): Promise<OscillatorIntegratorResponse> {
  return request("/physics/oscillator/integrators", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateSolow(body: SolowRequest): Promise<SolowResponse> {
  return request("/economy/solow/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function simulateMultiplier(body: MultiplierRequest): Promise<MultiplierResponse> {
  return request("/economy/multiplier/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function simulateAdAs(body: AdAsRequest): Promise<AdAsResponse> {
  return request("/economy/ad-as/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function simulateNk3(body: Nk3Request): Promise<Nk3Response> {
  return request("/economy/nk3/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function getImpulseLibrary(): Promise<ImpulseLibraryEntry[]> {
  return request("/economy/nk3/impulse-responses/library");
}

export function runImpulseResponses(body: ImpulseRequest): Promise<ImpulseResponse> {
  return request("/economy/nk3/impulse-responses/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runSchools(body: SchoolsRequest): Promise<SchoolsResponse> {
  return request("/economy/nk3/schools/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runMonteCarlo(body: MonteCarloRequest): Promise<MonteCarloResponse> {
  return request("/economy/nk3/monte-carlo/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runSensitivity(body: SensitivityRequest): Promise<SensitivityResponse> {
  return request("/economy/nk3/sensitivity/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateCollisionsLine(body: LineRequest): Promise<LineResponse> {
  return request("/physics/collisions/line/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listCollisionPresets(): Promise<LinePreset[]> {
  return request("/physics/collisions/line/presets");
}

export function simulateCollisionsDiscs(body: DiscsRequest): Promise<DiscsResponse> {
  return request("/physics/collisions/discs/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listDiscsPresets(): Promise<DiscsPreset[]> {
  return request("/physics/collisions/discs/presets");
}

/** Roadmap 4.5: a kinetic-theory gas of hard discs. */
export function simulateKineticGas(body: GasRequest): Promise<GasResponse> {
  return request("/physics/kinetic/gas/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listGasPresets(): Promise<GasPreset[]> {
  return request("/physics/kinetic/gas/presets");
}

export function simulateOrbitsTwoBody(body: TwoBodyRequest): Promise<TwoBodyResponse> {
  return request("/physics/orbits/two-body/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateOrbitIntegrators(
  body: OrbitIntegratorRequest,
): Promise<OrbitIntegratorResponse> {
  return request("/physics/orbits/integrators/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listOrbitIntegratorPresets(): Promise<OrbitIntegratorPreset[]> {
  return request("/physics/orbits/integrators/presets");
}

/** IB Foundations Q1: describe one data set with the IB conventions. */
export function runDescriptive(body: DescriptiveRequest): Promise<DescriptiveResponse> {
  return request("/foundations/quant/descriptive/run", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listOrbitsPresets(): Promise<TwoBodyPreset[]> {
  return request("/physics/orbits/two-body/presets");
}

export function simulateFoundationsCollisions(
  body: FoundationsCollisionsRequest,
): Promise<FoundationsCollisionsResponse> {
  return request("/foundations/physics/collisions/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsCollisionsPresets(): Promise<FoundationsCollisionsPreset[]> {
  return request("/foundations/physics/collisions/presets");
}

export function simulateMarket(body: MarketRequest): Promise<MarketResponse> {
  return request("/foundations/economy/market/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Runs any IB Foundations module of the kit, by its definition's address. */
export function simulateKit<R>(path: string, body: Record<string, unknown>): Promise<R> {
  return request(path, { method: "POST", body: JSON.stringify(body) });
}

export function simulateInequality(body: InequalityRequest): Promise<InequalityResponse> {
  return request("/foundations/economy/inequality/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateIntervention(body: InterventionRequest): Promise<InterventionResponse> {
  return request("/foundations/economy/intervention/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listInequalityPresets(): Promise<InequalityPreset[]> {
  return request("/foundations/economy/inequality/presets");
}

export function simulateFoundationsGravity(
  body: FoundationsGravityRequest,
): Promise<FoundationsGravityResponse> {
  return request("/foundations/physics/gravity/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsGravityPresets(): Promise<FoundationsGravityPreset[]> {
  return request("/foundations/physics/gravity/presets");
}

export function simulateFoundationsShm(
  body: FoundationsShmRequest,
): Promise<FoundationsShmResponse> {
  return request("/foundations/physics/shm/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsShmPresets(): Promise<FoundationsShmPreset[]> {
  return request("/foundations/physics/shm/presets");
}

export function simulateFoundationsDecay(
  body: FoundationsDecayRequest,
): Promise<FoundationsDecayResponse> {
  return request("/foundations/physics/decay/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsDecayPresets(): Promise<FoundationsDecayPreset[]> {
  return request("/foundations/physics/decay/presets");
}

export function simulateFoundationsUncertainty(
  body: FoundationsUncertaintyRequest,
): Promise<FoundationsUncertaintyResponse> {
  return request("/foundations/physics/uncertainty/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsUncertaintyPresets(): Promise<FoundationsUncertaintyPreset[]> {
  return request("/foundations/physics/uncertainty/presets");
}

export function simulateFoundationsGraphing(
  body: FoundationsGraphingRequest,
): Promise<FoundationsGraphingResponse> {
  return request("/foundations/physics/graphing/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsGraphingPresets(): Promise<FoundationsGraphingPreset[]> {
  return request("/foundations/physics/graphing/presets");
}

export function simulateFoundationsKinematics(
  body: FoundationsKinematicsRequest,
): Promise<FoundationsKinematicsResponse> {
  return request("/foundations/physics/kinematics/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFoundationsKinematicsPresets(): Promise<FoundationsKinematicsPreset[]> {
  return request("/foundations/physics/kinematics/presets");
}

export function listSampleDatasets(): Promise<SampleInfo[]> {
  return request("/quant/datasets/samples");
}

export function profileDataset(body: ProfileRequest): Promise<ProfileResponse> {
  return request("/quant/datasets/profile", { method: "POST", body: JSON.stringify(body) });
}

export function cleanDataset(body: CleanRequest): Promise<CleanResponse> {
  return request("/quant/data/clean", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.2: summaries, lag-1 autocorrelation, scatter subset and time plots. */
export function exploreDataset(body: ExploreRequest): Promise<ExploreResponse> {
  return request("/quant/data/explore", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.3: Pearson and Spearman matrices with intervals and p-values. */
export function correlateDataset(body: CorrelationRequest): Promise<CorrelationResponse> {
  return request("/quant/stats/correlation", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.3: how often the correlation intervals contain a known true value. */
export function runCorrelationCoverage(body: CoverageRequest): Promise<CoverageResponse> {
  return request("/quant/stats/correlation/coverage", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Roadmap 5.4: least squares with classical and robust errors and residual diagnostics. */
export function fitOls(body: OlsRequest): Promise<OlsResponse> {
  return request("/quant/stats/ols", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.5: one column in time order: transform, rolling SD, ACF, PACF, tests, STL. */
export function analyseSeries(body: SeriesRequest): Promise<SeriesResponse> {
  return request("/quant/series/analyse", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.6: forecasts from four baselines and an AR(p), scored by rolling origin. */
export function forecastSeries(body: ForecastRequest): Promise<ForecastResponse> {
  return request("/quant/series/forecast", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 6.1: one strategy on one price series, beside buy-and-hold. */
export function runBacktest(body: BacktestRequest): Promise<BacktestResponse> {
  return request("/quant/backtest/run", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 6.2: settings chosen in-sample, judged out-of-sample, with Sharpe intervals. */
export function runWalkForward(body: WalkForwardRequest): Promise<WalkForwardResponse> {
  return request("/quant/backtest/walk-forward", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 6.2: how often Sharpe-ratio intervals contain the true Sharpe ratio. */
export function runSharpeCoverage(body: SharpeCoverageRequest): Promise<SharpeCoverageResponse> {
  return request("/quant/backtest/walk-forward/coverage", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Roadmap 6.3: one grid on a holdout split, in- and out-of-sample Sharpe, a shuffle null, DSR. */
export function runOverfit(body: OverfitRequest): Promise<OverfitResponse> {
  return request("/quant/backtest/overfit", { method: "POST", body: JSON.stringify(body) });
}

/** Roadmap 5.6: how often forecast intervals catch the simulated future. */
export function runForecastCoverage(
  body: ForecastCoverageRequest,
): Promise<ForecastCoverageResponse> {
  return request("/quant/series/forecast/coverage", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Roadmap 5.4: how often the slope intervals contain the true slope. */
export function runOlsCoverage(body: OlsCoverageRequest): Promise<OlsCoverageResponse> {
  return request("/quant/stats/ols/coverage", { method: "POST", body: JSON.stringify(body) });
}

/** One saved run. */
export async function getExperiment(runId: string): Promise<LoggedRun> {
  if (RUNS_IN_BROWSER) return keptRun(runId).run;
  return request(`/experiments/${encodeURIComponent(runId)}`);
}

/** Set a run's name and note (omitted: kept; "" or null: cleared). Results never change. */
export function labelExperiment(runId: string, labels: RunLabels): Promise<LoggedRun> {
  const labelled = sendLabels(runId, labels);
  const done = () => {
    if (labelling === sent) labelling = null;
  };
  const sent: Promise<void> = labelled.then(done, done); // its own caller says what went wrong
  labelling = sent;
  return labelled;
}

/** The last name on its way: a list asked for meanwhile waits for it, so that it shows the name. */
let labelling: Promise<void> | null = null;

async function sendLabels(runId: string, labels: RunLabels): Promise<LoggedRun> {
  if (RUNS_IN_BROWSER) {
    const run = labelRun(runId, labels);
    if (!run) throw new ApiError(404, "Could not save the name in this browser.");
    return run;
  }
  return request(`/experiments/${encodeURIComponent(runId)}`, {
    method: "PATCH",
    body: JSON.stringify(labels),
  });
}

/** Remove a saved run for good. */
export async function deleteExperiment(runId: string): Promise<void> {
  if (RUNS_IN_BROWSER) {
    if (!removeRun(runId)) throw new ApiError(404, "Could not delete the run in this browser.");
    return;
  }
  return request(`/experiments/${encodeURIComponent(runId)}`, { method: "DELETE" });
}

/** Rerun a saved run and get the reproducibility verdict. */
export async function replayExperiment(
  runId: string,
  body: ReplayRequest,
): Promise<ReplayResponse> {
  return request(`/experiments/${encodeURIComponent(runId)}/replay`, {
    method: "POST",
    body: JSON.stringify({ ...body, ...sentRun(runId) }),
  });
}

/**
 * Compute a saved run again from its stored inputs, for its full outputs (never saved). The
 * answer says whether they are bit-identical to the original's. Refused with 409 if the
 * model's version has changed, and 422 for an uploaded file's profile sent without its file.
 */
export async function recomputeOutputs(
  runId: string,
  body: RecomputeRequest = {},
): Promise<RecomputedOutputs> {
  return request(`/experiments/${encodeURIComponent(runId)}/outputs`, {
    method: "POST",
    body: JSON.stringify({ ...body, ...sentRun(runId) }),
  });
}

/** Where a saved run's versioned JSON record downloads from (a plain link, not a fetch). */
export function exportUrl(run: LoggedRun): string {
  if (RUNS_IN_BROWSER) return exportLink(run);
  return `${API_BASE}/experiments/${encodeURIComponent(run.run_id)}/export`;
}

/** Saved runs, newest first; optionally one lab, one page at a time. */
export async function listExperiments(
  options: { lab?: Lab; limit?: number; offset?: number } = {},
): Promise<LoggedRun[]> {
  if (labelling) await labelling;
  if (RUNS_IN_BROWSER) return listRuns(options);
  const query = new URLSearchParams({
    limit: String(options.limit ?? 50),
    offset: String(options.offset ?? 0),
  });
  if (options.lab) query.set("lab", options.lab);
  return request(`/experiments?${query.toString()}`);
}

export function simulatePendulum(body: PendulumRequest): Promise<PendulumResponse> {
  return request("/physics/pendulum/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function listPendulumPresets(): Promise<SettingsPreset[]> {
  return request("/physics/pendulum/presets");
}

export function simulateCharged(body: ChargedRequest): Promise<ChargedResponse> {
  return request("/physics/charged-particle/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listChargedPresets(): Promise<SettingsPreset[]> {
  return request("/physics/charged-particle/presets");
}

export function simulateFigureEight(body: FigureEightRequest): Promise<FigureEightResponse> {
  return request("/physics/three-body/figure-eight/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listFigureEightPresets(): Promise<SettingsPreset[]> {
  return request("/physics/three-body/figure-eight/presets");
}

export function simulatePi(body: PiRequest): Promise<PiResponse> {
  return request("/physics/collisions/pi/simulate", { method: "POST", body: JSON.stringify(body) });
}

export function listPiPresets(): Promise<SettingsPreset[]> {
  return request("/physics/collisions/pi/presets");
}

export function simulateDragComparison(
  body: DragComparisonRequest,
): Promise<DragComparisonResponse> {
  return request("/physics/projectile/drag-comparison/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listDragComparisonPresets(): Promise<SettingsPreset[]> {
  return request("/physics/projectile/drag-comparison/presets");
}
