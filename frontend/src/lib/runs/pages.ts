import type { ModelId } from "@/lib/api/models";
import { KIT_PAGES } from "@/lib/foundations/kit/ids";
import { ECONOMICS, MATHS, PHYSICS } from "@/lib/nav/foundations";
import { MENUS, pagesOf } from "@/lib/nav/menus";

/** The page that shows each model, so a saved run can be reopened where it was made. */
export const PAGES: Record<ModelId, string> = {
  "physics.projectile": "/physics/projectile",
  "physics.projectile.angle_sweep": "/physics/projectile/best-angle",
  "physics.projectile.integrators": "/physics/projectile/integrators",
  "physics.projectile.quadratic_drag": "/physics/projectile/quadratic-drag",
  "physics.projectile.quadratic_angle_sweep": "/physics/projectile/quadratic-drag/best-angle",
  "physics.oscillator": "/physics/oscillator",
  "physics.oscillator.resonance_sweep": "/physics/oscillator/resonance",
  "physics.oscillator.integrators": "/physics/oscillator/integrators",
  "physics.collisions.line": "/physics/collisions",
  "physics.collisions.discs": "/physics/collisions/discs",
  "physics.orbits.two_body": "/physics/orbits",
  "physics.kinetic.gas": "/physics/gas",
  "physics.orbits.integrators": "/physics/orbits/integrators",
  "physics.pendulum": "/physics/pendulum",
  "physics.charged_particle": "/physics/charged-particle",
  "physics.three_body.figure_eight": "/physics/three-body",
  "physics.collisions.pi": "/physics/collisions/pi",
  "physics.projectile.drag_comparison": "/physics/projectile/drag-comparison",
  // IB Foundations (Track A) live in their own area, apart from the main labs.
  "physics.foundations.collisions": "/foundations/physics/collisions",
  "physics.foundations.gravity": "/foundations/physics/gravity",
  "physics.foundations.shm": "/foundations/physics/shm",
  "physics.foundations.decay": "/foundations/physics/decay",
  "physics.foundations.kinematics": "/foundations/physics/kinematics",
  "economy.solow": "/economy/solow",
  "economy.multiplier": "/economy/multiplier",
  "economy.ad_as": "/economy/ad-as",
  "economy.nk3": "/economy/nk3",
  "economy.nk3.impulse_responses": "/economy/nk3/impulse-responses",
  "economy.nk3.schools": "/economy/nk3/schools",
  "economy.nk3.monte_carlo": "/economy/nk3/monte-carlo",
  "economy.nk3.sensitivity": "/economy/nk3/sensitivity",
  "economy.foundations.market": "/foundations/economy/market",
  "economy.foundations.inequality": "/foundations/economy/inequality",
  "economy.foundations.intervention": "/foundations/economy/intervention",
  "quant.dataset_profile": "/quant/datasets",
  // A saved clean stores no recipe (it could hold values from the file): start from the dataset.
  "quant.data.clean": "/quant/datasets",
  "quant.data.explore": "/quant/explore",
  "quant.stats.correlation": "/quant/correlation",
  "quant.stats.correlation.coverage": "/quant/correlation/coverage",
  "quant.stats.ols": "/quant/regression",
  "quant.stats.ols.coverage": "/quant/regression/coverage",
  "quant.series.analyse": "/quant/series",
  "quant.series.forecast": "/quant/forecast",
  "quant.series.forecast.coverage": "/quant/forecast/coverage",
  "quant.backtest.run": "/quant/backtest",
  "quant.backtest.walk_forward": "/quant/backtest/out-of-sample",
  "quant.backtest.walk_forward.coverage": "/quant/backtest/sharpe-coverage",
  "quant.backtest.overfit": "/quant/overfitting",
  "quant.foundations.descriptive": "/foundations/quant/descriptive",
  "physics.foundations.uncertainty": "/foundations/physics/uncertainty",
  "physics.foundations.graphing": "/foundations/physics/graphing",
  ...KIT_PAGES,
};

/** Link that reopens a run on its page, or null for a model SimForge no longer has. */
export function reopenLink(modelId: string, runId: string): string | null {
  const page = (PAGES as Record<string, string>)[modelId];
  return page ? `${page}?run=${encodeURIComponent(runId)}` : null;
}

const NAMES = new Map([
  ...MENUS.flatMap(pagesOf).map((l) => [l.href, l.label] as const),
  ...[...PHYSICS, ...ECONOMICS, ...MATHS].map((m) => [m.href, m.name] as const),
]);

const QUESTIONS = new Map([
  ...MENUS.flatMap(pagesOf).map((l) => [l.href, l.question] as const),
  ...[...PHYSICS, ...ECONOMICS, ...MATHS].map((m) => [m.href, m.question] as const),
]);

/** A model's page as a report names it: what it is called, what it asks and where it is. */
export function pageOf(modelId: string): { name: string; question?: string; href: string } {
  const href = (PAGES as Record<string, string>)[modelId] ?? "";
  return { name: runName(modelId), question: QUESTIONS.get(href), href };
}

/** The name a run goes by in the log: its page's, or the model id when it has no page. */
export function runName(modelId: string): string {
  if (modelId === "quant.data.clean") return NAMES.get("/quant/clean")!; // reopens at the dataset
  const page = (PAGES as Record<string, string>)[modelId];
  return (page && NAMES.get(page)) ?? modelId;
}
