import { expect, test } from "@playwright/test";

import type { ModelResponse } from "@/lib/api/client";
import { inputFields, summaryFields } from "@/lib/reference/compare";

// The comparison table rebuilds, in the browser, the inputs and summary a run record stores
// (`inputs=` and `summary=` in backend/src/simforge/api/routes/). This guards that copy
// against drift: for each model, one real run is saved through the real API, and the fields
// the browser derives from the response must equal the stored record's, flattened with dots
// as backend/src/simforge/api/replay.py `flatten` does. Both sides come from the same run on
// the same machine, so equality is exact (JSON numbers round-trip doubles exactly). The
// inputs are values no other test uses, and each record is read back by its own run id.
const API = "http://127.0.0.1:8000/api/v1";

/** Python's `flatten` in api/replay.py: nested objects become dotted names, lists stay. */
function flatten(d: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(d)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(out, flatten(value as Record<string, unknown>, `${prefix}${key}.`));
    } else {
      out[`${prefix}${key}`] = value;
    }
  }
  return out;
}

const upload = Buffer.from("id,score,note\n1,3.5,a\n2,,b\n2,,b\nx,4,=c\n").toString("base64");

const CASES: [string, string, Record<string, unknown>][] = [
  [
    "physics.projectile",
    "/physics/projectile/simulate",
    {
      parameters: { drag_coefficient: 0.37, launch_angle_deg: 33, wind_speed: -3.3 },
      n_samples: 57,
    },
  ],
  [
    "physics.projectile.quadratic_drag",
    "/physics/projectile/quadratic-drag/simulate",
    {
      parameters: {
        drag_constant: 0.0173,
        launch_angle_deg: 29,
        launch_height: 1.7,
        wind_speed: 4.1,
      },
      solver: { method: "RK45", rtol: 1e-9, atol: 1e-9 },
      n_samples: 61,
    },
  ],
  [
    "physics.projectile.quadratic_drag (vertical, vacuum: nulls)",
    "/physics/projectile/quadratic-drag/simulate",
    { parameters: { drag_constant: 0, launch_angle_deg: 90, initial_speed: 11.3 }, n_samples: 19 },
  ],
  [
    "physics.projectile.integrators",
    "/physics/projectile/integrators",
    { dt_values: [0.08, 0.04, 0.02], methods: ["euler", "rk4"] },
  ],
  [
    "physics.projectile.angle_sweep",
    "/physics/projectile/angle-sweep",
    { parameters: { drag_coefficient: 0.23, launch_angle_deg: 17 }, n_angles: 23 },
  ],
  [
    "physics.projectile.quadratic_angle_sweep",
    "/physics/projectile/quadratic-drag/angle-sweep",
    {
      parameters: { drag_constant: 0.0191, launch_angle_deg: 21, launch_height: 2.3 },
      solver: { method: "RK45", rtol: 1e-9, atol: 1e-9 },
      n_angles: 15,
    },
  ],
  [
    "physics.projectile.quadratic_angle_sweep (vacuum: nulls)",
    "/physics/projectile/quadratic-drag/angle-sweep",
    { parameters: { drag_constant: 0, initial_speed: 9.7 }, n_angles: 10 },
  ],
  [
    "physics.pendulum",
    "/physics/pendulum/simulate",
    { theta0_deg: 133, length: 0.83, g: 9.79, mass: 0.31 },
  ],
  [
    "physics.charged_particle",
    "/physics/charged-particle/simulate",
    { charge: -2, mass: 3.7, speed: 412000, field: 0.77 },
  ],
  [
    "physics.three_body.figure_eight",
    "/physics/three-body/figure-eight/simulate",
    { star_mass: 1.7, size: 2.3, nudge: 0.8, mass_ratio: 1.02, loops: 3 },
  ],
  ["physics.collisions.pi", "/physics/collisions/pi/simulate", { digits: 2, speed: 1.37 }],
  [
    "physics.projectile.drag_comparison",
    "/physics/projectile/drag-comparison/simulate",
    { initial_speed: 23.7, launch_angle_deg: 39, launch_height: 1.9, drag_share: 0.63 },
  ],
  [
    "economy.solow",
    "/economy/solow/simulate",
    { policy: { policy_year: 7, new_savings_rate: 0.27 }, horizon_years: 33 },
  ],
  [
    "quant.dataset_profile (sample)",
    "/quant/datasets/profile",
    { source: { kind: "sample", sample_id: "messy_survey" }, options: { missing_markers: ["?"] } },
  ],
  [
    // Roadmap 5.1: the recipe is stored by its hash and length only.
    "quant.data.clean",
    "/quant/data/clean",
    {
      source: { kind: "sample", sample_id: "messy_survey" },
      recipe: { steps: [{ op: "drop_duplicates" }, { op: "sort", column: "age" }] },
    },
  ],
  [
    // Roadmap 5.2: columns are stored as positions in the cleaned table, never names.
    "quant.data.explore",
    "/quant/data/explore",
    {
      source: { kind: "sample", sample_id: "lab_measurements" },
      recipe: { steps: [{ op: "sort", column: "period_s" }] },
      columns: ["period_s", "length_cm"],
      time_column: "date",
    },
  ],
  [
    // Roadmap 5.3: columns are stored as positions in the cleaned table, never names.
    "quant.stats.correlation",
    "/quant/stats/correlation",
    {
      source: { kind: "sample", sample_id: "lab_measurements" },
      recipe: { steps: [{ op: "sort", column: "period_s" }] },
      columns: ["period_s", "length_cm"],
      confidence: 0.9,
    },
  ],
  [
    // Roadmap 5.3: the coverage simulation stores its settings (no dataset).
    "quant.stats.correlation.coverage",
    "/quant/stats/correlation/coverage",
    { rho: 0.37, n: 13, replications: 137, confidence: 0.99, scenario: "t3", seed: 4242 },
  ],
  [
    // Roadmap 5.4: response, predictors and date column are stored as positions, never names.
    "quant.stats.ols",
    "/quant/stats/ols",
    {
      source: { kind: "sample", sample_id: "lab_measurements" },
      recipe: { steps: [{ op: "sort", column: "length_cm" }] },
      response: "period_s",
      predictors: ["length_cm"],
      intercept: true,
      confidence: 0.9,
      robust: ["HC1", "HC3"],
      time_column: "date",
    },
  ],
  [
    // Roadmap 5.4: the coverage simulation stores its settings (no dataset).
    "quant.stats.ols.coverage",
    "/quant/stats/ols/coverage",
    { n: 17, replications: 137, confidence: 0.99, scenario: "equal", seed: 4242 },
  ],
  [
    // Roadmap 5.5: column and date column as positions, the settings as sent.
    "quant.series.analyse",
    "/quant/series/analyse",
    {
      source: { kind: "sample", sample_id: "monthly_season" },
      column: "value",
      time_column: "month",
      transform: "difference",
      window: 7,
      lags: 13,
      period: 12,
      stl_robust: true,
      deterministic: "ct",
    },
  ],
  [
    // Roadmap 5.6: column and date column as positions, the settings as sent.
    "quant.series.forecast",
    "/quant/series/forecast",
    {
      source: { kind: "sample", sample_id: "monthly_season" },
      column: "value",
      time_column: "month",
      log: true,
      horizon: 7,
      period: 12,
      methods: ["naive", "seasonal_naive", "ar"],
      ar_order: 2,
      origins: 9,
      initial: 80,
    },
  ],
  [
    // Roadmap 5.6: the coverage simulation stores its settings (no dataset).
    "quant.series.forecast.coverage",
    "/quant/series/forecast/coverage",
    { scenario: "ar1", n: 33, horizon: 3, replications: 211, level: 0.8, seed: 99 },
  ],
  [
    // Roadmap 6.1: a strategy object and the settings as sent, column positions only.
    "quant.backtest.run",
    "/quant/backtest/run",
    {
      source: { kind: "sample", sample_id: "mean_reverting_prices" },
      column: "price",
      time_column: "date",
      strategy: { kind: "mean_reversion", window: 15, entry: 1.25 },
      direction: "long_short",
      cost_bps: 7.5,
      periods_per_year: 250,
    },
  ],
  [
    // Roadmap 6.2: a grid, a split and the bootstrap settings as sent, column positions only.
    "quant.backtest.walk_forward",
    "/quant/backtest/walk-forward",
    {
      source: { kind: "sample", sample_id: "momentum_prices" },
      column: "price",
      time_column: "date",
      grid: { kind: "ma_crossover", fast: [5, 10], slow: [20, 40] },
      split: { kind: "walk_forward", train: 200, test: 150, anchored: true },
      direction: "long_short",
      cost_bps: 3.5,
      periods_per_year: 250,
      bootstrap_reps: 300,
      block: 6,
      seed: 7,
    },
  ],
  [
    // Roadmap 6.3-6.4: a grid, the holdout share and the shuffle settings as sent.
    "quant.backtest.overfit",
    "/quant/backtest/overfit",
    {
      source: { kind: "sample", sample_id: "momentum_prices" },
      column: "price",
      time_column: "date",
      grid: { kind: "ma_crossover", fast: [5, 10], slow: [20, 40] },
      train_share: 0.65,
      direction: "long_only",
      cost_bps: 4.5,
      periods_per_year: 250,
      null_reps: 100,
      seed: 9,
    },
  ],
  [
    // Roadmap 6.2: the Sharpe-interval coverage simulation stores its settings (no dataset).
    "quant.backtest.walk_forward.coverage",
    "/quant/backtest/walk-forward/coverage",
    {
      scenario: "iid_t5",
      sharpe: 0.15,
      n: 120,
      replications: 150,
      bootstrap: true,
      bootstrap_reps: 100,
      seed: 3,
    },
  ],
  [
    "quant.dataset_profile (upload)",
    "/quant/datasets/profile",
    {
      source: { kind: "upload", content_base64: upload },
      options: { column_types: [{ column: 0, type: "categorical" }] },
    },
  ],
  [
    // Roadmap 2.4: the oscillator workbench; list fields (dt_values, methods) stay lists.
    "physics.oscillator.integrators",
    "/physics/oscillator/integrators",
    {
      parameters: { mass: 1.3, spring_constant: 31.7, initial_displacement: 0.07 },
      dt_values: [0.06, 0.03, 0.015],
      methods: ["velocity_verlet", "rk4"],
      energy_dt: 0.07,
      periods: 13,
    },
  ],
  [
    // Roadmap 2.3: b = 0 and F0 = 0, so Q, the steady state and the free-decay residuals are null.
    "physics.oscillator (undriven, undamped: nulls)",
    "/physics/oscillator/simulate",
    {
      parameters: {
        mass: 1.3,
        spring_constant: 31.7,
        damping_coefficient: 0,
        drive_amplitude: 0,
        initial_displacement: 0.07,
        initial_velocity: 0,
        duration: 11,
      },
      n_samples: 53,
    },
  ],
  [
    // Overdamped (gamma = 6.45 > w0 = 4.19 rad/s): wd and T_d are null, beta is not.
    "physics.oscillator (driven, overdamped, Radau)",
    "/physics/oscillator/simulate",
    {
      parameters: {
        mass: 1.1,
        spring_constant: 19.3,
        damping_coefficient: 14.2,
        drive_amplitude: 1.7,
        drive_angular_frequency: 3.1,
        initial_displacement: 0.04,
        initial_velocity: 0.2,
        duration: 9,
      },
      solver: { method: "Radau", rtol: 1e-9, atol: 1e-9 },
      n_samples: 61,
    },
  ],
  [
    // Roadmap 2.5: the simulated resonance curve. Underdamped (zeta = 0.83/(2 sqrt(1.3 x 31.7))
    // = 0.065): the peak, its uncertainty u and the exact w_r are all present. The summary is
    // the refined peak and the worst C1 ratio (peak.* and worst_amplitude_error_ratio).
    "physics.oscillator.resonance_sweep",
    "/physics/oscillator/resonance-sweep",
    {
      parameters: {
        mass: 1.3,
        spring_constant: 31.7,
        damping_coefficient: 0.83,
        drive_amplitude: 1.9,
        omega_min: 2.3,
        omega_max: 8.1,
        settle_tolerance: 0.00001,
      },
      solver: { method: "RK45", rtol: 1e-9, atol: 1e-9 },
      n_frequencies: 9,
    },
  ],
  [
    // zeta = 8/(2 x 5) = 0.8 >= 1/sqrt(2): A(w) falls from w = 0, so the best grid point is the
    // lowest frequency (an edge) and the stored peak has uncertainty null.
    "physics.oscillator.resonance_sweep (no interior peak: null uncertainty)",
    "/physics/oscillator/resonance-sweep",
    {
      parameters: {
        damping_coefficient: 8,
        drive_amplitude: 1.9,
        omega_min: 1.3,
        omega_max: 11,
      },
      n_frequencies: 7,
    },
  ],
  [
    // Roadmap 3.1: the multiplier. b = c(1 - tau) - m = 0.77 x 0.77 - 0.09 = 0.5029 >= 0, and a
    // lump-sum tax shock is present, so the cumulative multiplier (spending shocks only) is null.
    // The shocks stay a list (flatten keeps lists) and the long-run deviation is a number.
    "economy.multiplier (spending and tax shocks: null cumulative multiplier)",
    "/economy/multiplier/simulate",
    {
      parameters: {
        mpc: 0.77,
        tax_rate: 0.23,
        import_propensity: 0.09,
        autonomous_consumption: 53,
        investment: 141,
        government_spending: 187,
        exports: 6,
        lump_sum_tax: 4,
      },
      shocks: [
        {
          kind: "government_spending",
          profile: { size: 7.3, start_period: 4, persistence: 1 },
        },
        { kind: "lump_sum_tax", profile: { size: -2.1, start_period: 9, persistence: 0.6 } },
      ],
      horizon: 37,
    },
  ],
  [
    // Roadmap 3.2: AD-AS. A permanent monetary and a temporary cost-push shock (rho = 0.4 is
    // under the 0.9 cap); the shocks stay a list, and the summary holds seven numbers
    // (convergence factor, half-life, long-run price change, impact gap and price, final gap and
    // price). eta = 1.3, kappa = 0.35 and horizon 29 are values no other test uses.
    "economy.ad_as (monetary and cost-push shocks)",
    "/economy/ad-as/simulate",
    {
      parameters: { eta: 1.3, kappa: 0.35 },
      shocks: [
        { kind: "monetary", profile: { size: 4.3, start_period: 3, persistence: 1 } },
        { kind: "cost_push", profile: { size: 1.7, start_period: 8, persistence: 0.4 } },
      ],
      horizon: 29,
    },
  ],
  [
    // Roadmap 3.3: the NK model. A permanent demand shock and a temporary cost-push shock
    // (rho = 0.5 is under the 0.9 cap); the summary holds a list (the two eigenvalues), a boolean
    // and numbers, and the shocks stay a list. a = 1.2, kappa = 0.4, phi_pi = 0.7, phi_x = 0.3,
    // beta = 2.5 and horizon 31 are values no other test uses; kappa a phi_pi = 0.336 is below
    // 2 (1 - a phi_x) = 1.28, so the model accepts them (plan D4).
    "economy.nk3 (demand and cost-push shocks)",
    "/economy/nk3/simulate",
    {
      parameters: { a: 1.2, kappa: 0.4, phi_pi: 0.7, phi_x: 0.3, beta: 2.5 },
      shocks: [
        { kind: "demand", profile: { size: 2.3, start_period: 4, persistence: 1 } },
        { kind: "cost_push", profile: { size: 1.1, start_period: 9, persistence: 0.5 } },
      ],
      horizon: 31,
    },
  ],
  [
    // Roadmap 3.4: the NK impulse responses. Persistent cost-push (persistence 0.35 is under the
    // 0.9 cap), so the summary holds numbers, nulls and nested per-series metrics: the stored
    // record flattens them with dots (output_gap.peak_lag, ...). The parameters are those of the
    // NK case above (accepted: kappa a phi_pi = 0.336 < 2 (1 - a phi_x) = 1.28); the preset,
    // persistence 0.35 and horizon 27 are values no other test uses.
    "economy.nk3.impulse_responses (persistent cost-push)",
    "/economy/nk3/impulse-responses/simulate",
    {
      parameters: { a: 1.2, kappa: 0.4, phi_pi: 0.7, phi_x: 0.3, beta: 2.5 },
      preset: "cost_push.persistent",
      persistence: 0.35,
      horizon: 27,
    },
  ],
  [
    // Roadmap 3.5: schools of thought. A persistent monetary shock (persistence 0.45 is under the
    // 0.95 cap) run under three fixed sets: the stored inputs are only {preset, persistence,
    // horizon} (the sets supply the parameters, plan D6), and the stored summary is the 3.4
    // summary per set id, flattened with dots (keynesian.output_gap.peak_lag, ...), which the
    // browser rebuilds from the list of sets. The preset with persistence 0.45 and horizon 23 is
    // a combination no other test uses.
    "economy.nk3.schools (persistent monetary)",
    "/economy/nk3/schools/simulate",
    { preset: "monetary.persistent", persistence: 0.45, horizon: 23 },
  ],
  [
    // Roadmap 3.6: the NK Monte Carlo. Two random shocks (persistence 0.55 and 0.35 are under the
    // 0.95 cap, sigma 1.35 and 0.45 inside (0, 10]) from a recorded seed: the stored inputs are the
    // NK parameters, the shocks (a list of {kind, persistence, sigma}), horizon, n_paths and seed;
    // the stored summary is the final-period statistics per gap (mc_mean, mc_sd, mc_q05, mc_q50,
    // mc_q95, exact_sd, coverage_90_count) and n_paths, flattened with dots. The parameters
    // (stable: kappa a phi_pi = 0.2616 < 2 (1 - a phi_x) = 1.425), horizon 19, 150 paths and seed
    // 20261202 are values no other test uses.
    "economy.nk3.monte_carlo (fiscal and monetary random shocks)",
    "/economy/nk3/monte-carlo/simulate",
    {
      parameters: { a: 1.15, kappa: 0.35, phi_pi: 0.65, phi_x: 0.25, beta: 2.4 },
      shocks: [
        { kind: "fiscal", persistence: 0.55, sigma: 1.35 },
        { kind: "monetary", persistence: 0.35, sigma: 0.45 },
      ],
      horizon: 19,
      n_paths: 150,
      seed: 20261202,
    },
  ],
  [
    // Roadmap 3.7: the NK sensitivity study. The stored inputs are the NK parameters, outcome,
    // preset, persistence, horizon, delta and the sweep (parameter, range, points); the stored
    // summary is base_value, tornado.<p>.low/high/swing, minimum/maximum .at/.value,
    // undefined_points and interior_peaks, flattened with dots. The base is stable (kappa a phi_pi
    // = 0.2616 < 2 (1 - a phi_x) = 1.425); phi_x is swept from 0.05 to 2.5, where kappa a phi_pi <
    // 2 (1 - a phi_x) fails above phi_x ≈ 0.756, so the summary has gaps. The values (fiscal.persistent
    // with persistence 0.55, horizon 23, delta 0.15, 17 points) are used by no other test.
    "economy.nk3.sensitivity (cumulative unemployment, fiscal shock, phi_x sweep with gaps)",
    "/economy/nk3/sensitivity/simulate",
    {
      parameters: { a: 1.15, kappa: 0.35, phi_pi: 0.65, phi_x: 0.25, beta: 2.4 },
      outcome: "cumulative_unemployment",
      preset: "fiscal.persistent",
      persistence: 0.55,
      horizon: 23,
      delta: 0.15,
      sweep_parameter: "phi_x",
      lower: 0.05,
      upper: 2.5,
      n_points: 17,
    },
  ],
  [
    // Roadmap 3.7, the null path: a is swept from 3 to 5, where kappa a phi_pi = 0.2275 a exceeds
    // 2 (1 - 0.25 a) for every a >= 3 (0.6825 > 0.5), so no grid point is defined and the stored
    // extremes are null (the base a = 1.15 is stable).
    "economy.nk3.sensitivity (no defined grid point: nulls)",
    "/economy/nk3/sensitivity/simulate",
    {
      parameters: { a: 1.15, kappa: 0.35, phi_pi: 0.65, phi_x: 0.25, beta: 2.4 },
      outcome: "spectral_radius",
      preset: "demand.one_off",
      horizon: 17,
      delta: 0.12,
      sweep_parameter: "a",
      lower: 3,
      upper: 5,
      n_points: 9,
    },
  ],
  [
    // Roadmap 4.1: collisions on a line. Three blocks between two walls, with e = 0.62 and
    // e_w = 0.83: the stored inputs are the blocks (a list of {mass, width, x0, v0}, kept whole
    // by flatten), both walls, the two restitutions, duration, max_events and n_samples; the
    // stored summary is the counts, stop reason, t_end, v_end (a list), p_end, ke_end, the wall
    // impulse, dke_total and the collapse flag. Gaps: 3.4 - (1.1 + 0.9) = 1.4 m and
    // 5.2 - (3.4 + 0.7) = 1.1 m are positive; the left wall (-0.5) is left of 1.1 and the right
    // wall (8.3) right of 5.2 + 0.5 = 5.7. The values are used by no other test.
    "physics.collisions.line (three blocks, both walls)",
    "/physics/collisions/line/simulate",
    {
      blocks: [
        { mass: 1.3, width: 0.9, x0: 1.1, v0: 1.7 },
        { mass: 2.1, width: 0.7, x0: 3.4, v0: -0.6 },
        { mass: 0.8, width: 0.5, x0: 5.2, v0: -1.9 },
      ],
      left_wall: -0.5,
      right_wall: 8.3,
      restitution: 0.62,
      wall_restitution: 0.83,
      duration: 7,
      max_events: 300,
      n_samples: 53,
    },
  ],
  [
    // Roadmap 4.1, the null path: no walls, so the stored inputs hold left_wall and right_wall
    // as null, and the blocks drift apart after one collision (m1 = 1.9 at 2.3 m/s meets
    // m2 = 0.7 at rest; gap 2.6 - (0.2 + 0.6) = 1.8 m), stopping with "no_more_events".
    "physics.collisions.line (no walls: null walls)",
    "/physics/collisions/line/simulate",
    {
      blocks: [
        { mass: 1.9, width: 0.6, x0: 0.2, v0: 2.3 },
        { mass: 0.7, width: 0.4, x0: 2.6, v0: 0 },
      ],
      restitution: 0.71,
      duration: 5,
      n_samples: 41,
    },
  ],
  [
    // Roadmap 4.2: discs in a box. Three discs with e = 0.64 and e_w = 0.87 in a 9.1 x 6.3 box:
    // the stored inputs are the discs (a list of {mass, radius, x0, y0, vx0, vy0}, kept whole by
    // flatten), the box, both restitutions, duration, max_events and n_samples; the stored summary
    // is the counts, stop reason, t_end, v_end, p_end and wall_impulse_total (lists of vectors),
    // ke_end, dke_total and the collapse flag. Starts are apart and inside the box: discs 1 and 2
    // are sqrt(2.9^2 + 0.4^2) = 2.93 m apart (radii sum 1.1), discs 2 and 3 sqrt(2.1^2 + 1.7^2) =
    // 2.70 m (radii sum 0.9); every centre is more than its radius from each wall. The values are
    // used by no other test.
    "physics.collisions.discs (three discs, e and e_w below 1)",
    "/physics/collisions/discs/simulate",
    {
      discs: [
        { mass: 1.3, radius: 0.6, x0: 1.5, y0: 2.1, vx0: 2.3, vy0: 0.4 },
        { mass: 2.1, radius: 0.5, x0: 4.4, y0: 2.5, vx0: -0.7, vy0: 0.2 },
        { mass: 0.8, radius: 0.4, x0: 6.5, y0: 4.2, vx0: -1.1, vy0: -0.9 },
      ],
      box_width: 9.1,
      box_height: 6.3,
      restitution: 0.64,
      wall_restitution: 0.87,
      duration: 6,
      max_events: 300,
      n_samples: 47,
    },
  ],
  [
    // The resting-contact rule (discs v1.1.0): a soft disc driven at another beside the left wall,
    // so the stored summary's jam_events is 1.
    "physics.collisions.discs (a jam at the wall)",
    "/physics/collisions/discs/simulate",
    {
      discs: [
        { mass: 1.4, radius: 0.5, x0: 2.1, y0: 2.6, vx0: -1.7, vy0: 0 },
        { mass: 0.9, radius: 0.5, x0: 4.3, y0: 2.7, vx0: -3.1, vy0: 0 },
      ],
      box_width: 8.3,
      box_height: 5.2,
      restitution: 0.02,
      wall_restitution: 0,
      duration: 3,
      max_events: 200,
      n_samples: 31,
      jam_rule: "resting_contact",
    },
  ],
  [
    // Roadmap 4.3: two-body orbits. A bound orbit that no preset uses: mu = G (7.1e24 + 3.3e22)
    // = 4.76e14 m^3/s^2, r0 = sqrt(3.7^2 + 1.1^2) e8 = 3.86e8 m, v0^2 = 180^2 + 880^2 = 8.07e5
    // (m/s)^2, so the energy is 4.03e5 - 4.76e14 / 3.86e8 = -8.3e5 J/kg < 0 (bound), a = 2.87e8 m
    // and T = 1.4e6 s, so 2.5e6 s is about 1.8 periods. The stored inputs are the eight request
    // fields; the stored summary is a, e, period, energy, h, the final relative state and the two
    // passage counts (omega is not stored).
    "physics.orbits.two_body (a bound orbit of 1.8 periods)",
    "/physics/orbits/two-body/simulate",
    {
      m1: 7.1e24,
      m2: 3.3e22,
      x0: 3.7e8,
      y0: 1.1e8,
      vx0: -180,
      vy0: 880,
      duration: 2.5e6,
      n_samples: 83,
    },
  ],
  [
    // Roadmap 4.5: a hard-disc gas of two species. 12 helium-like (6.6464e-27 kg) and 8
    // argon-like (6.6335e-26 kg) discs, R = 1.9e-10 m, a 4e-9 m square box, T0 = 350 K, seed 17.
    // The request is valid: N = 20 (2 to 200 in all); the reachable side is 4e-9 - 2R = 3.62e-9,
    // so the packing fraction eta' = N pi R^2 / A' = 20 pi (1.9e-10)^2 / (3.62e-9)^2 = 0.173,
    // inside [0.001, 0.4]; the box side 4e-9 is at least 20 R = 3.8e-9; the mass ratio
    // 6.6335e-26 / 6.6464e-27 = 9.98 is at most 100; max_events 10000 is the contract's minimum.
    // The stored inputs keep the species list whole (flatten keeps lists); the stored summary has
    // the counts, the headline values and species.0.* and species.1.* (the species keyed by
    // their index as text, flattened with dots).
    "physics.kinetic.gas (two species, helium-like and argon-like)",
    "/physics/kinetic/gas/simulate",
    {
      species: [
        { count: 12, mass: 6.6464e-27 },
        { count: 8, mass: 6.6335e-26 },
      ],
      radius: 1.9e-10,
      box_width: 4e-9,
      box_height: 4e-9,
      temperature: 350,
      start: "maxwell_boltzmann",
      seed: 17,
      max_events: 10000,
    },
  ],
  [
    // Roadmap 4.4: the long-run integrator comparison. The 4.3 orbit again (mu = 4.76e14, r0 =
    // 3.86e8 m, e = 0.355, T = 1.4e6 s) with a step list and orbit count no other test uses.
    // The stored inputs are the nine request fields (lists whole); the stored summary is e,
    // period and, per run keyed "<method>@<steps>", seven values. With 8 steps per orbit Euler
    // and RK4 escape early, so a null and a text stop reason are both compared.
    "physics.orbits.integrators (an orbit of e = 0.355, 8 and 61 steps per orbit)",
    "/physics/orbits/integrators/simulate",
    {
      m1: 7.1e24,
      m2: 3.3e22,
      x0: 3.7e8,
      y0: 1.1e8,
      vx0: -180,
      vy0: 880,
      orbits: 6,
      steps_per_orbit: [8, 61],
      methods: ["euler", "rk4", "symplectic_euler", "velocity_verlet"],
    },
  ],
  [
    // IB Foundations P3 (Track A2): a 1-D inelastic collision no preset or other test uses.
    // The stored inputs are the setup (flattened to setup.kind, setup.m1, ...) and contact_time;
    // the summary is the velocities after, the energies, the impulse and the outcome.
    "physics.foundations.collisions (an inelastic collision on a line)",
    "/foundations/physics/collisions/simulate",
    {
      setup: { kind: "collision_1d", m1: 1.3, m2: 0.45, u1: 2.6, u2: -0.8, e: 0.55 },
      contact_time: 0.07,
    },
  ],
  [
    // IB Foundations Q1: the values are stored in the order sent (a list stays a list).
    "quant.foundations.descriptive (decimals, a tie and an outlier, a < 0)",
    "/foundations/quant/descriptive/run",
    { values: [2.6, -0.4, 2.6, 1.15, 18.25, 0.9, 3.3], scale: -1.5, shift: 0.75 },
  ],
  [
    // The same lab with a class width of its own, which is then stored too.
    "quant.foundations.descriptive (a chosen class width)",
    "/foundations/quant/descriptive/run",
    { values: [3.5, 7.25, 11, 4.5, 6], scale: 1, shift: 0, class_width: 2.5 },
  ],
  [
    // Track A, A1: the market lab. Values no other test uses: Qd = 640 - 12.5P, Qs = -35 + 27P,
    // demand -22, supply +15, so P* = (618 + 20)/39.5 = 16.15 > 0 and Q* > 0; a price 2.4 below
    // it (a shortage) and an inferior good. The stored inputs are the eleven request fields;
    // the stored summary is the twelve summary fields.
    "economy.foundations.market (a shortage, an inferior good)",
    "/foundations/economy/market/simulate",
    {
      demand_intercept: 640,
      demand_slope: 12.5,
      supply_intercept: -35,
      supply_slope: 27,
      demand_shift: -22,
      supply_shift: 15,
      price_gap: -2.4,
      price_change_pct: 6.5,
      income: 910,
      income_effect: -0.04,
      income_change_pct: 15,
    },
  ],
  [
    // IB Foundations P10: values no other test uses; the estimates can be null, which must
    // match too.
    "physics.foundations.decay (few nuclei, coarse steps)",
    "/foundations/physics/decay/simulate",
    { n0: 37, half_life: 2.9, half_lives: 4, steps_per_half_life: 3, runs: 11, seed: 917 },
  ],
  [
    // Track A, E8: the inequality lab. Unsorted shares with a zero group and a partial transfer,
    // values no other test uses; the stored inputs keep the order sent (sorting happens inside
    // the model), the stored summary is the nine summary fields.
    "economy.foundations.inequality (unsorted, a zero group, a partial transfer)",
    "/foundations/economy/inequality/simulate",
    { income_shares: [14.5, 0, 41, 8.25, 22], tax_rate: 0.45, transfer_share: 0.35 },
  ],
  [
    // The same lab with tax bands: the stored inputs gain the three nested band fields.
    "economy.foundations.inequality (tax bands)",
    "/foundations/economy/inequality/simulate",
    {
      income_shares: [5, 9.5, 17, 24.5, 44],
      tax_rate: 0.15,
      transfer_share: 0.6,
      bands: { allowance: 7, higher_from: 21, higher_rate: 0.35 },
    },
  ],
  [
    // Track A, E4-E7 and E9: the later economics modules, on values no other test uses. Their
    // stored inputs and summary are the response's own, nested names joined by dots.
    "economy.foundations.externalities (a subsidy for a helpful good)",
    "/foundations/economy/externalities/simulate",
    {
      demand_intercept: 913,
      supply_slope: 87.5,
      externality: "positive_consumption",
      external_amount: 2.25,
      policy: "subsidy",
      policy_rate: 1.75,
    },
  ],
  [
    "economy.foundations.ad_as (neoclassical, demand and supply both change)",
    "/foundations/economy/ad-as/simulate",
    { supply_model: "neoclassical", investment_change: -37, cost_shock: 3.5, potential_change: 21 },
  ],
  [
    "economy.foundations.exchange_rate (a fixed rate)",
    "/foundations/economy/exchange-rate/simulate",
    { system: "fixed", demand_shift: 61, supply_shift: 143, export_price: 17.5 },
  ],
  [
    "economy.foundations.trade (a quota)",
    "/foundations/economy/trade/simulate",
    { world_price: 4.25, policy: "quota", quota: 210 },
  ],
  [
    "economy.foundations.gdp (shrinking population)",
    "/foundations/economy/gdp/simulate",
    { nominal_gdp_2: 547, deflator_2: 107.5, population_2: 49.3, food_rise: -2.5 },
  ],
  [
    "physics.foundations.slope (held by a push)",
    "/foundations/physics/slope/simulate",
    { mass: 7.3, slope_angle: 33, push: 21.5, push_angle: 12 },
  ],
  [
    "physics.foundations.energy (a motor)",
    "/foundations/physics/energy/simulate",
    { situation: "motor", mass: 13, height: 3.7, time: 5.1, input_power: 140 },
  ],
  [
    "physics.foundations.energy (stops on the hill)",
    "/foundations/physics/energy/simulate",
    { mass: 3.1, resistance: 11, start_speed: 1.7 },
  ],
  [
    "physics.foundations.standing_waves (closed pipe)",
    "/foundations/physics/standing-waves/simulate",
    { medium: "closed_pipe", length: 0.47, wave_speed: 343, harmonic: 5 },
  ],
  [
    "physics.foundations.doppler (a galaxy)",
    "/foundations/physics/doppler/simulate",
    { case: "light", direction: "away", light_speed: 12345, wavelength: 486.1 },
  ],
  [
    "physics.foundations.heating (steam)",
    "/foundations/physics/heating/simulate",
    { mass: 0.21, time: 777, power: 1230 },
  ],
  [
    "physics.foundations.gas_laws (warmed at one volume)",
    "/foundations/physics/gas-laws/simulate",
    { keep: "volume", pressure: 137, new_temperature: 512 },
  ],
  [
    "physics.foundations.circuits (parallel)",
    "/foundations/physics/circuits/simulate",
    { layout: "parallel", resistance_1: 7.7, internal_resistance: 0.3 },
  ],
  [
    "physics.foundations.waves (longitudinal)",
    "/foundations/physics/waves/simulate",
    { kind: "longitudinal", amplitude: 3.3, frequency: 7.7, wave_speed: 2.9, place: 1.31 },
  ],
  [
    "physics.foundations.interference (wide slits)",
    "/foundations/physics/interference/simulate",
    { wavelength: 487, slit_gap: 0.31, screen: 1.7, screen_place: -4.3, slit_width: 0.07 },
  ],
  [
    "physics.foundations.interference (speakers)",
    "/foundations/physics/interference/simulate",
    { waves: "sound", frequency: 910, speaker_gap: 1.3, line_distance: 3.7, listener: 0.83 },
  ],
  [
    "physics.foundations.springs (launch)",
    "/foundations/physics/springs/simulate",
    { situation: "launch", spring_constant: 73, mass: 0.37, squeeze: 6.1 },
  ],
  [
    "physics.foundations.charges (opposite)",
    "/foundations/physics/charges/simulate",
    { charge_1: 3.7, charge_2: -1.3, distance: 7.1, point_x: 2.9, point_y: -3.3 },
  ],
  [
    "economy.foundations.fiscal_policy (every round)",
    "/foundations/economy/fiscal-policy/simulate",
    {
      rounds: "all",
      government_change: -37,
      tax_change: 13,
      saved: 7,
      taxed: 23,
      imported: 19,
      crowding_out: 31,
    },
  ],
  [
    "economy.foundations.market_power (long run)",
    "/foundations/economy/market-power/simulate",
    {
      market: "monopolistic",
      horizon: "long",
      top_price: 23.1,
      demand_slope: 0.17,
      first_cost: 3.7,
      cost_rise: 0.053,
      fixed_cost: 230,
    },
  ],
  [
    "quant.foundations.inverse_normal (two values)",
    "/foundations/quant/inverse-normal/simulate",
    { find: "both", value_1: 13.7, probability_1: 0.23, value_2: 29.3, probability_2: 0.87 },
  ],
  [
    "physics.foundations.refraction (out of glass)",
    "/foundations/physics/refraction/simulate",
    { index_1: 1.61, index_2: 1.07, angle: 31.7, wavelength: 470 },
  ],
  [
    "physics.foundations.greenhouse (hot start)",
    "/foundations/physics/greenhouse/simulate",
    { solar_constant: 590, albedo: 0.17, absorbed: 83, start_temperature: 311, water_depth: 73 },
  ],
  [
    "physics.foundations.levels (absorption)",
    "/foundations/physics/energy-levels/simulate",
    { start_level: 2, end_level: 6 },
  ],
  [
    "physics.foundations.gold_foil (silver)",
    "/foundations/physics/gold-foil/simulate",
    { energy: 5.3, offset: 17, protons: 47, nucleons: 108 },
  ],
  [
    "physics.foundations.fission (fast neutrons)",
    "/foundations/physics/fission/simulate",
    { rods: 13, moderator: "none", released: 2.7, escaped: 11, captured: 17, seed: 5 },
  ],
  [
    "physics.foundations.stars (Vega)",
    "/foundations/physics/stars/simulate",
    { temperature: 9600, luminosity: 47, parallax: 0.13 },
  ],
  [
    "physics.foundations.rotation (on an axle)",
    "/foundations/physics/rotation/simulate",
    {
      motion: "axle",
      shape: "cylinder",
      mass: 3,
      radius: 0.7,
      force: 4.3,
      force_angle: 63,
      push_time: 1.7,
      added_mass: 0.9,
    },
  ],
  [
    "physics.foundations.relativity (muon)",
    "/foundations/physics/relativity/simulate",
    { journey: "muon", speed: 0.987, height: 7.3 },
  ],
  [
    "physics.foundations.thermodynamics (adiabatic)",
    "/foundations/physics/thermodynamics/simulate",
    { process: "adiabatic", pressure: 170, volume: 13, temperature: 290, expansion: 0.4 },
  ],
  [
    "physics.foundations.induction (generator)",
    "/foundations/physics/induction/simulate",
    { setup: "coil", turns: 130, area: 70, field: 0.23, frequency: 3.1, resistance: 7 },
  ],
  [
    "physics.foundations.quantum (electrons)",
    "/foundations/physics/quantum/simulate",
    { experiment: "electrons", voltage: 87, spacing: 0.31 },
  ],
  [
    "physics.foundations.deflection (alpha)",
    "/foundations/physics/deflection/simulate",
    { particle: "alpha", speed: 1.7, voltage: 730, gap: 3.1, length: 8.3, magnetic: 13 },
  ],
  [
    "physics.foundations.fluid (rises)",
    "/foundations/physics/fluid/simulate",
    { radius: 0.7, ball_density: 710, fluid_density: 1310, viscosity: 2.3 },
  ],
  [
    "physics.foundations.resistance (light sensor)",
    "/foundations/physics/resistance/simulate",
    { kind: "light", voltage: 8.3, brightness: 230, fixed_resistance: 1700, ldr_gamma: 0.61 },
  ],
  [
    "physics.foundations.background (chain)",
    "/foundations/physics/background/simulate",
    { kind: "chain", time: 7.3, half_life: 3.7, daughter_half_life: 11.9, nuclei: 830 },
  ],
  [
    "economy.foundations.monetary_policy (more money)",
    "/foundations/economy/monetary-policy/simulate",
    { policy: "money", money_change: 33, supply_model: "neoclassical", confidence: 71 },
  ],
  [
    "economy.foundations.commons (tax)",
    "/foundations/economy/commons/simulate",
    { policy: "tax", tax: 3700, price: 1730, boat_cost: 9100, growth: 37, catch_share: 1.3 },
  ],
  [
    "economy.foundations.phillips (cost)",
    "/foundations/economy/phillips/simulate",
    { event: "cost", cost_push: 3.3, unemployment_cost: 6.7, natural: 5.3, slope: 0.7 },
  ],
  [
    "quant.foundations.expected_value",
    "/foundations/quant/expected-value/simulate",
    { price: 2.7, chance_1: 0.43, prize_3: 7.5, games: 370, seed: 11 },
  ],
  [
    "quant.foundations.sampling (quota)",
    "/foundations/quant/sampling/simulate",
    { method: "quota", sample_size: 30, difference: 0.7, repeats: 60, seed: 5 },
  ],
  [
    "quant.foundations.probability (three sources)",
    "/foundations/quant/probability/simulate",
    { kind: "three", share_1: 0.37, share_2: 0.41, chance_1: 0.013, chance_3: 0.057 },
  ],
  [
    "quant.foundations.regression (x from y)",
    "/foundations/quant/correlation/simulate",
    { x: [1.7, 2.9, 4.1, 6.3], y: [9.1, 7.7, 8.2, 3.4], predict: "x", known: 6.6 },
  ],
  [
    "quant.foundations.distributions (binomial)",
    "/foundations/quant/distributions/simulate",
    { trials: 37, chance: 0.41, least: 12, most: 19, tries: 613, seed: 5 },
  ],
  [
    "quant.foundations.distributions (normal)",
    "/foundations/quant/distributions/simulate",
    { kind: "normal", mean: 12.3, spread: 0.9, low: 11.1, high: 13.7, tries: 419 },
  ],
  [
    // Track A, A3: a subsidy paid to buyers on a market no other test uses:
    // Qd = 812 - 31.5P, Qs = -44 + 57.25P, so P* = 856/88.75 > 0. The stored inputs nest the
    // policy (intervention.kind, intervention.per_unit, intervention.levied_on).
    "economy.foundations.intervention (a subsidy paid to buyers)",
    "/foundations/economy/intervention/simulate",
    {
      demand_intercept: 812,
      demand_slope: 31.5,
      supply_intercept: -44,
      supply_slope: 57.25,
      intervention: { kind: "subsidy", per_unit: 2.35, levied_on: "buyers" },
    },
  ],
  [
    "economy.foundations.intervention (a percentage tax)",
    "/foundations/economy/intervention/simulate",
    { demand_intercept: 777, intervention: { kind: "percentage_tax", percent: 17.5 } },
  ],
  [
    "economy.foundations.intervention (a minimum wage)",
    "/foundations/economy/intervention/simulate",
    { demand_intercept: 823, intervention: { kind: "minimum_wage", wage: 9.25 } },
  ],
  [
    // IB Foundations P9: a Mars-like circular orbit no preset uses (summary: speed, period,
    // energies, escape speed and the 4.3 engine's eccentricity and period).
    "physics.foundations.gravity (a circular orbit round a Mars-like planet)",
    "/foundations/physics/gravity/simulate",
    {
      setup: {
        kind: "circular_orbit",
        big_m: 6.42e23,
        radius: 3.39e6,
        m: 1200,
        r: 9.4e6,
        r_new: 2.05e7,
      },
    },
  ],
  [
    // IB Foundations P9: the field on the line between two unequal bodies no preset uses.
    "physics.foundations.gravity (the field on the line between two bodies)",
    "/foundations/physics/gravity/simulate",
    {
      setup: { kind: "field_on_line", m1: 4.1e24, r1: 5.2e6, m2: 9.3e22, r2: 1.4e6, d: 2.6e8 },
    },
  ],
  [
    // IB Foundations P5: a spring with a phase angle no preset uses.
    "physics.foundations.shm (a spring started with a phase angle)",
    "/foundations/physics/shm/simulate",
    { setup: { kind: "spring", m: 1.7, k: 230, x0: 0.035, phi: -1.2 } },
  ],
  [
    // IB Foundations P5: a pendulum (its summary adds the exact period).
    "physics.foundations.shm (a pendulum on a low-gravity world)",
    "/foundations/physics/shm/simulate",
    { setup: { kind: "pendulum", m: 0.8, length: 3.2, g: 1.62, theta0_deg: 35, phi: 0.5 } },
  ],
  [
    // IB Foundations P1: motion on a line that turns back.
    "physics.foundations.kinematics (motion on a line that turns back)",
    "/foundations/physics/kinematics/simulate",
    { setup: { kind: "line", u: -7.5, a: 3.2, duration: 6.4 } },
  ],
  [
    // IB Foundations P1: a projectile with the drag comparison (its summary adds drag_range).
    "physics.foundations.kinematics (a projectile with the drag comparison)",
    "/foundations/physics/kinematics/simulate",
    {
      setup: {
        kind: "projectile",
        speed: 26,
        angle_deg: 31,
        height: 1.8,
        g: 9.81,
        mass: 0.6,
        drag_coefficient: 0.08,
      },
    },
  ],
  [
    // IB Foundations P11 propagation: a power no preset uses (uniform, 12,000 draws).
    "physics.foundations.uncertainty (a fractional power)",
    "/foundations/physics/uncertainty/simulate",
    {
      operation: "power",
      a: 3.7,
      delta_a: 0.6,
      exponent: -1.5,
      error_shape: "uniform",
      samples: 12000,
      seed: 4242,
    },
  ],
  [
    // IB Foundations P11 graphing: no line fits, so the summary's gradients are the fallback.
    "physics.foundations.graphing (no line fits)",
    "/foundations/physics/graphing/simulate",
    {
      points: [
        { x: 2, y: 3, delta_y: 0.05 },
        { x: 4, y: 7.9, delta_y: 0.05 },
        { x: 1, y: 1.2, delta_y: 0.05 },
        { x: 3, y: 4.0, delta_y: 0.05 },
      ],
    },
  ],
];

for (const [name, path, body] of CASES) {
  test(`${name}: the comparison's fields equal the stored record's`, async ({ request }) => {
    const run = await request.post(`${API}${path}`, { data: { ...body, save_experiment: true } });
    expect(run.ok(), await run.text()).toBe(true);
    const response = (await run.json()) as ModelResponse;
    expect(response.metadata.experiment_saved).toBe(true);

    const stored = await request.get(`${API}/experiments/${response.metadata.run_id}`);
    expect(stored.ok()).toBe(true);
    const record = (await stored.json()) as {
      inputs: Record<string, unknown>;
      summary: Record<string, unknown>;
    };

    const summary = flatten(record.summary);
    expect(Object.keys(summary).length).toBeGreaterThan(0);
    expect(summaryFields(response)).toEqual(summary);
    expect(inputFields(response)).toEqual(flatten(record.inputs));
  });
}
