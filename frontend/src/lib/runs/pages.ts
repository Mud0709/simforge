/** The page that shows each model, so a saved run can be reopened where it was made. */
const PAGES: Record<string, string> = {
  "physics.projectile": "/physics/projectile",
  // A sweep starts from the projectile page's parameters.
  "physics.projectile.angle_sweep": "/physics/projectile",
  "physics.projectile.integrators": "/physics/projectile/integrators",
  "physics.projectile.quadratic_drag": "/physics/projectile/quadratic-drag",
  // Each drag law's sweep starts from its own page's parameters (plan D2).
  "physics.projectile.quadratic_angle_sweep": "/physics/projectile/quadratic-drag",
  "physics.oscillator": "/physics/oscillator",
  // The sweep has its own inputs, in its own panel on the oscillator page.
  "physics.oscillator.resonance_sweep": "/physics/oscillator",
  "physics.oscillator.integrators": "/physics/oscillator/integrators",
  "physics.collisions.line": "/physics/collisions",
  // Discs in a box are the second view of the same page (4.2, plan D11).
  "physics.collisions.discs": "/physics/collisions",
  "physics.orbits.two_body": "/physics/orbits",
  "physics.kinetic.gas": "/physics/gas",
  "physics.orbits.integrators": "/physics/orbits/integrators",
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
  "economy.nk3.impulse_responses": "/economy/nk3",
  "economy.nk3.schools": "/economy/nk3",
  "economy.nk3.monte_carlo": "/economy/nk3",
  "economy.nk3.sensitivity": "/economy/nk3",
  "economy.foundations.market": "/foundations/economy/market",
  "economy.foundations.inequality": "/foundations/economy/inequality",
  "economy.foundations.intervention": "/foundations/economy/intervention",
  "quant.dataset_profile": "/quant/datasets",
  "quant.data.clean": "/quant/datasets",
  "quant.data.explore": "/quant/explore",
  "quant.stats.correlation": "/quant/correlation",
  "quant.stats.correlation.coverage": "/quant/correlation",
  "quant.stats.ols": "/quant/regression",
  "quant.stats.ols.coverage": "/quant/regression",
  "quant.series.analyse": "/quant/series",
  "quant.series.forecast": "/quant/forecast",
  "quant.series.forecast.coverage": "/quant/forecast",
  "quant.backtest.run": "/quant/backtest",
  "quant.backtest.walk_forward": "/quant/backtest",
  "quant.backtest.walk_forward.coverage": "/quant/backtest",
  "quant.backtest.overfit": "/quant/overfitting",
  "quant.foundations.descriptive": "/foundations/quant/descriptive",
  "physics.foundations.uncertainty": "/foundations/physics/uncertainty",
  "physics.foundations.graphing": "/foundations/physics/graphing",
};

/** Link that reopens a run on its page, or null for a model SimForge no longer has. */
export function reopenLink(modelId: string, runId: string): string | null {
  const page = PAGES[modelId];
  return page ? `${page}?run=${encodeURIComponent(runId)}` : null;
}
