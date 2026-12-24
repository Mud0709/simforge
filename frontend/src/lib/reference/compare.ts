/**
 * The reference run's comparison table (roadmap 1.6, D8 option b): which inputs differ, and
 * how each headline summary value moved from the reference run to this run.
 *
 * Both lists are read from the two responses on screen. Their field names are those a run
 * record stores (`inputs=` and `summary=` in backend/src/simforge/api/routes/), flattened with
 * dots as `flatten` in backend/src/simforge/api/replay.py does, so a row here names the same
 * field as the experiment log and a replay. The changes are plain arithmetic on the values
 * as computed: no verdict. Replay tolerances say whether a *recomputation* reproduced a run;
 * they say nothing about whether a change between two different scenarios matters.
 */

import type { ModelResponse } from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import { flatten } from "@/lib/export/flatten";
import { isKit } from "@/lib/foundations/kit/ids";

/** A flattened record: dotted field name → value (numbers, text, booleans, null or a list). */
export type Fields = Record<string, unknown>;

/**
 * Categorical and mixed: the non-missing values come from at least two of three groups
 * (number-like, date, other text). The backend's `is_mixed` in quant/profiling/model.py.
 */
function isMixed(c: {
  inferred_type: string;
  kind_counts: {
    number: number;
    leading_zero_number: number;
    non_finite_number: number;
    date: number;
    ambiguous_date: number;
    text: number;
  };
}): boolean {
  const k = c.kind_counts;
  const groups = [
    k.number + k.leading_zero_number,
    k.date,
    k.non_finite_number + k.ambiguous_date + k.text,
  ];
  return c.inferred_type === "categorical" && groups.filter((g) => g > 0).length >= 2;
}

/** A copy of `d` without the field `key`. */
function without<T extends object>(d: T, key: keyof T): Partial<T> {
  return Object.fromEntries(Object.entries(d).filter(([k]) => k !== key)) as Partial<T>;
}

/** The inputs a run record stores for this response's model, read from what it echoes. */
export function inputFields(r: ModelResponse): Fields {
  if (isModelResponse(r, "physics.projectile")) {
    // The time grid is linspace(0, flight_time, n_samples), so it has n_samples points.
    return flatten({ parameters: r.parameters, solver: r.solver, n_samples: r.series.t.length });
  }
  if (isModelResponse(r, "physics.projectile.quadratic_drag")) {
    // As for the linear model: the time grid has n_samples points.
    return flatten({ parameters: r.parameters, solver: r.solver, n_samples: r.series.t.length });
  }
  if (isModelResponse(r, "physics.projectile.angle_sweep")) {
    // A sweep does not use the launch angle; angles_deg is linspace(0, 90, n_angles).
    return flatten({
      parameters: without(r.parameters, "launch_angle_deg"),
      n_angles: r.angles_deg.length,
    });
  }
  if (isModelResponse(r, "physics.projectile.quadratic_angle_sweep")) {
    // As the linear sweep, plus the solver: each point is a numerical run.
    return flatten({
      parameters: without(r.parameters, "launch_angle_deg"),
      solver: r.solver,
      n_angles: r.angles_deg.length,
    });
  }
  if (isModelResponse(r, "physics.oscillator")) {
    // As the projectile models: the time grid has n_samples points.
    return flatten({ parameters: r.parameters, solver: r.solver, n_samples: r.series.t.length });
  }
  if (isModelResponse(r, "physics.projectile.integrators")) {
    return flatten({ parameters: r.parameters, dt_values: r.dt_values, methods: r.methods });
  }
  if (isModelResponse(r, "physics.oscillator.integrators")) {
    return flatten({
      parameters: r.parameters,
      dt_values: r.dt_values,
      methods: r.methods,
      energy_dt: r.energy_dt,
      periods: r.periods,
    });
  }
  if (isModelResponse(r, "physics.oscillator.resonance_sweep")) {
    // The frequency grid is linspace(omega_min, omega_max, n_frequencies).
    return flatten({
      parameters: r.parameters,
      solver: r.solver,
      n_frequencies: r.angular_frequencies.length,
    });
  }
  if (isModelResponse(r, "economy.solow")) {
    return flatten({ parameters: r.parameters, policy: r.policy, horizon_years: r.horizon_years });
  }
  if (isModelResponse(r, "economy.multiplier")) {
    return flatten({ parameters: r.parameters, shocks: r.shocks, horizon: r.horizon });
  }
  if (isModelResponse(r, "economy.ad_as")) {
    return flatten({ parameters: r.parameters, shocks: r.shocks, horizon: r.horizon });
  }
  if (isModelResponse(r, "economy.nk3")) {
    return flatten({ parameters: r.parameters, shocks: r.shocks, horizon: r.horizon });
  }
  if (isModelResponse(r, "economy.nk3.monte_carlo")) {
    return flatten({
      parameters: r.parameters,
      shocks: r.shocks,
      horizon: r.horizon,
      n_paths: r.n_paths,
      seed: r.seed,
    });
  }
  if (isModelResponse(r, "physics.foundations.kinematics")) {
    // As inputs= in backend/.../routes/foundations_physics.py (KINEMATICS).
    return flatten({ setup: { ...r.setup } });
  }
  if (isModelResponse(r, "physics.foundations.decay")) {
    // As inputs= in backend/.../routes/foundations_physics.py (DECAY): the request without
    // save_experiment, which the response echoes as `parameters`.
    return flatten({ ...r.parameters });
  }
  if (
    isModelResponse(r, "physics.foundations.uncertainty") ||
    isModelResponse(r, "physics.foundations.graphing")
  ) {
    // As inputs= in backend/.../routes/foundations_physics.py (UNCERTAINTY, GRAPHING): the
    // request without save_experiment, echoed as `parameters` (graph points stay one cell).
    return flatten({ ...r.parameters });
  }
  if (isModelResponse(r, "physics.foundations.shm")) {
    // As inputs= in backend/.../routes/foundations_physics.py (SHM).
    return flatten({ setup: { ...r.setup } });
  }
  if (isModelResponse(r, "physics.foundations.gravity")) {
    // As inputs= in backend/.../routes/foundations_physics.py (GRAVITY).
    return flatten({ setup: { ...r.setup } });
  }
  if (isModelResponse(r, "physics.foundations.collisions")) {
    // As inputs= in backend/.../routes/foundations_physics.py: the request without
    // save_experiment; the setup flattens to setup.kind, setup.m1, ...
    return flatten({ setup: { ...r.setup }, contact_time: r.contact_time });
  }
  if (isModelResponse(r, "economy.foundations.market")) {
    // As inputs= in backend/.../routes/foundations_economy.py: the request without
    // save_experiment, which the response echoes as `parameters`.
    return flatten({ ...r.parameters });
  }
  if (isModelResponse(r, "economy.foundations.inequality")) {
    // As inputs= in backend/.../routes/foundations_economy.py (INEQUALITY): the request
    // without save_experiment, echoed as `parameters` (the shares as given, unsorted). Bands are
    // stored only when they are used.
    const { bands, ...rest } = r.parameters;
    return flatten({ ...rest, ...(bands && { bands }) });
  }
  if (isModelResponse(r, "economy.foundations.intervention")) {
    // As inputs= in backend/.../routes/foundations_economy.py (INTERVENTION): the request
    // without save_experiment; the policy flattens to intervention.kind, intervention.per_unit...
    return flatten({ ...r.parameters });
  }
  if (isModelResponse(r, "physics.orbits.integrators")) {
    // As inputs= in backend/.../routes/orbit_integrators.py: the request without
    // save_experiment; the lists stay whole.
    return flatten({
      m1: r.m1,
      m2: r.m2,
      x0: r.x0,
      y0: r.y0,
      vx0: r.vx0,
      vy0: r.vy0,
      orbits: r.orbits,
      steps_per_orbit: r.steps_per_orbit,
      methods: r.methods,
    });
  }
  if (isModelResponse(r, "physics.pendulum")) {
    // As _inputs in backend/.../routes/physics_more.py: the request without save_experiment.
    return flatten({ theta0_deg: r.theta0_deg, length: r.length, g: r.g, mass: r.mass });
  }
  if (isModelResponse(r, "physics.charged_particle")) {
    return flatten({ charge: r.charge, mass: r.mass, speed: r.speed, field: r.field });
  }
  if (isModelResponse(r, "physics.three_body.figure_eight")) {
    return flatten({
      star_mass: r.star_mass,
      size: r.size,
      nudge: r.nudge,
      mass_ratio: r.mass_ratio,
      loops: r.loops,
    });
  }
  if (isModelResponse(r, "physics.collisions.pi")) {
    return flatten({ digits: r.digits, speed: r.speed });
  }
  if (isModelResponse(r, "physics.projectile.drag_comparison")) {
    return flatten({
      initial_speed: r.initial_speed,
      launch_angle_deg: r.launch_angle_deg,
      launch_height: r.launch_height,
      drag_share: r.drag_share,
      gravity: r.gravity,
    });
  }
  if (isModelResponse(r, "physics.orbits.two_body")) {
    // As inputs= in backend/.../routes/orbits.py: the request without save_experiment.
    return flatten({
      m1: r.m1,
      m2: r.m2,
      x0: r.x0,
      y0: r.y0,
      vx0: r.vx0,
      vy0: r.vy0,
      duration: r.duration,
      n_samples: r.n_samples,
    });
  }
  if (isModelResponse(r, "physics.kinetic.gas")) {
    // As inputs= in backend/.../routes/kinetic.py (GAS): the request without save_experiment.
    // The species list is kept whole, as `flatten` keeps lists.
    return flatten({
      species: r.species.map((sp) => ({ count: sp.count, mass: sp.mass })),
      radius: r.radius,
      box_width: r.box_width,
      box_height: r.box_height,
      temperature: r.temperature,
      start: r.start,
      seed: r.seed,
      max_events: r.max_events,
    });
  }
  if (isModelResponse(r, "physics.collisions.discs")) {
    // As inputs= in backend/.../routes/collisions.py (DISCS): the request without
    // save_experiment. The disc list is kept whole, as `flatten` keeps lists.
    return flatten({
      discs: r.discs.map((d) => ({
        mass: d.mass,
        radius: d.radius,
        x0: d.x0,
        y0: d.y0,
        vx0: d.vx0,
        vy0: d.vy0,
      })),
      box_width: r.box_width,
      box_height: r.box_height,
      restitution: r.restitution,
      wall_restitution: r.wall_restitution,
      duration: r.duration,
      max_events: r.max_events,
      n_samples: r.n_samples,
      jam_rule: r.jam_rule,
    });
  }
  if (isModelResponse(r, "physics.collisions.line")) {
    // As inputs= in backend/.../routes/collisions.py (LINE): the request without
    // save_experiment. The block list is kept whole, as `flatten` keeps lists.
    return flatten({
      blocks: r.blocks.map((b) => ({ mass: b.mass, width: b.width, x0: b.x0, v0: b.v0 })),
      left_wall: r.left_wall ?? null,
      right_wall: r.right_wall ?? null,
      restitution: r.restitution,
      wall_restitution: r.wall_restitution,
      duration: r.duration,
      max_events: r.max_events,
      n_samples: r.n_samples,
    });
  }
  if (isModelResponse(r, "economy.nk3.sensitivity")) {
    // As inputs= in backend/.../routes/economy.py (SENSITIVITY): the request without
    // save_experiment.
    return flatten({
      parameters: r.parameters,
      outcome: r.outcome,
      preset: r.preset,
      persistence: r.persistence ?? null,
      horizon: r.horizon,
      delta: r.delta,
      sweep_parameter: r.sweep_parameter,
      lower: r.lower,
      upper: r.upper,
      n_points: r.n_points,
    });
  }
  if (isModelResponse(r, "economy.nk3.schools")) {
    return flatten({ preset: r.preset, persistence: r.persistence ?? null, horizon: r.horizon });
  }
  if (isModelResponse(r, "economy.nk3.impulse_responses")) {
    return flatten({
      parameters: r.parameters,
      preset: r.preset,
      persistence: r.persistence ?? null,
      horizon: r.horizon,
    });
  }
  if (isModelResponse(r, "quant.dataset_profile")) {
    // The file is identified by its bytes (hash and size), never its name or rows.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
    });
  }
  if (isModelResponse(r, "quant.data.clean")) {
    // As inputs= in backend/.../routes/quant.py: the recipe by its hash and length only.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_log.length },
    });
  }
  if (isModelResponse(r, "quant.data.explore")) {
    // As inputs= in backend/.../routes/quant.py: columns by position, never by name.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      columns: r.columns.map((c) => c.index),
      time_column: r.time?.index ?? null,
    });
  }
  if (isModelResponse(r, "quant.stats.correlation")) {
    // As inputs= in backend/.../routes/quant.py: columns by position, never by name.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      columns: r.columns.map((c) => c.index),
      confidence: r.confidence,
    });
  }
  if (isModelResponse(r, "quant.stats.ols")) {
    // As inputs= in backend/.../routes/quant.py: columns by position, never by name.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      response: r.response.index,
      predictors: r.predictors.map((c) => c.index),
      intercept: r.intercept,
      confidence: r.confidence,
      robust: r.robust,
      time_column: r.durbin_watson?.time_column.index ?? null,
    });
  }
  if (isModelResponse(r, "quant.stats.ols.coverage")) {
    // The request as sent, without save_experiment.
    return flatten({
      n: r.n,
      replications: r.replications,
      confidence: r.confidence,
      scenario: r.scenario,
      seed: r.seed,
    });
  }
  if (isModelResponse(r, "quant.stats.correlation.coverage")) {
    // The request as sent, without save_experiment.
    return flatten({
      rho: r.rho,
      n: r.n,
      replications: r.replications,
      confidence: r.confidence,
      scenario: r.scenario,
      seed: r.seed,
    });
  }
  if (isModelResponse(r, "quant.series.analyse")) {
    // As inputs= in backend/.../routes/quant.py (_series_inputs): positions, settings as sent.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      column: r.column.index,
      time_column: r.time_column?.index ?? null,
      transform: r.transform,
      ...r.settings,
    });
  }
  if (isModelResponse(r, "quant.series.forecast")) {
    // As inputs= in backend/.../routes/quant.py (_forecast_inputs): positions, settings as sent.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      column: r.column.index,
      time_column: r.time_column?.index ?? null,
      ...r.settings,
    });
  }
  if (isModelResponse(r, "quant.backtest.run")) {
    // As inputs= in backend/.../routes/quant.py (_backtest_inputs): positions, settings as sent.
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      column: r.column.index,
      time_column: r.time_column?.index ?? null,
      ...r.settings,
    });
  }
  if (isModelResponse(r, "quant.backtest.walk_forward")) {
    // As inputs= in backend/.../routes/quant.py (_walk_forward_inputs).
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      column: r.column.index,
      time_column: r.time_column?.index ?? null,
      ...r.settings,
    });
  }
  if (isModelResponse(r, "quant.backtest.overfit")) {
    // As inputs= in backend/.../routes/quant.py (_overfit_inputs).
    return flatten({
      dataset: { sha256: r.dataset.sha256, byte_size: r.dataset.byte_size },
      options: r.options,
      recipe: { sha256: r.recipe_sha256, steps: r.recipe_steps },
      column: r.column.index,
      time_column: r.time_column?.index ?? null,
      ...r.settings,
    });
  }
  if (isModelResponse(r, "quant.backtest.walk_forward.coverage")) {
    // The request as sent, without save_experiment (BACKTEST_SHARPE_COVERAGE).
    return flatten({
      scenario: r.scenario,
      sharpe: r.sharpe,
      n: r.n,
      replications: r.replications,
      bootstrap: r.bootstrap,
      bootstrap_reps: r.bootstrap_reps,
      seed: r.seed,
    });
  }
  if (isModelResponse(r, "quant.series.forecast.coverage")) {
    // The request as sent, without save_experiment.
    return flatten({
      scenario: r.scenario,
      n: r.n,
      horizon: r.horizon,
      replications: r.replications,
      level: r.level,
      seed: r.seed,
    });
  }
  if (isModelResponse(r, "quant.foundations.descriptive")) {
    // As inputs= in backend/.../routes/foundations_quant.py: the values as sent, a and b, and the
    // class width when one was chosen.
    return flatten({
      values: r.values,
      scale: r.scale,
      shift: r.shift,
      ...(r.class_width != null && { class_width: r.class_width }),
    });
  }
  // As inputs= in backend/.../routes/foundations_kit.py: every kit module, as stored.
  if (isKit(r)) return flatten({ ...r.parameters });
  return {};
}

/** The headline summary a run record stores for this response's model, flattened. */
export function summaryFields(r: ModelResponse): Fields {
  if (isModelResponse(r, "physics.projectile")) {
    return flatten({
      analytical: without(r.analytical, "method_note"),
      numerical: r.numerical,
      comparison: r.comparison,
    });
  }
  if (isModelResponse(r, "physics.projectile.quadratic_drag")) {
    // The vertical comparison and the invariant's note are shown, not stored (plan D7).
    const d = r.diagnostics;
    return flatten({
      numerical: r.numerical,
      terminal_speed: r.terminal_speed,
      vacuum: without(r.vacuum, "method_note"),
      diagnostics: {
        max_energy_balance_residual: d.max_energy_balance_residual,
        max_invariant_residual: d.max_invariant_residual,
        drag_time_bound: d.drag_time_bound,
        flight_time_bound: d.flight_time_bound,
      },
    });
  }
  if (isModelResponse(r, "physics.projectile.angle_sweep")) {
    return {
      best_angle_deg: r.best_angle_deg,
      best_range: r.best_range,
      vacuum_best_angle_deg: r.vacuum_best_angle_deg,
      vacuum_best_range: r.vacuum_best_range,
    };
  }
  if (isModelResponse(r, "physics.projectile.quadratic_angle_sweep")) {
    // The curves, the checks and the best angle's note are shown, not stored (plan D10).
    return {
      best_angle_deg: r.best_angle_deg,
      best_range: r.best_range,
      best_angle_uncertainty_deg: r.best_angle_uncertainty_deg,
      vacuum_best_angle_deg: r.vacuum_best_angle_deg,
      vacuum_best_range: r.vacuum_best_range,
      terminal_speed: r.terminal_speed,
      n_rhs_evaluations: r.n_rhs_evaluations,
    };
  }
  if (isModelResponse(r, "physics.oscillator")) {
    // As _summary in backend/.../routes/oscillator.py; the curves, the final state, the checks
    // and the other diagnostics are shown, not stored. A null steady_state stays one field.
    const d = r.diagnostics;
    return flatten({
      initial_displacement: r.parameters.initial_displacement,
      derived: r.derived,
      steady_state: r.steady_state,
      diagnostics: {
        max_displacement_error: d.max_displacement_error,
        max_velocity_error: d.max_velocity_error,
        max_energy_balance_residual: d.max_energy_balance_residual,
        free_decay_period_residual: d.free_decay_period_residual,
        free_decay_ratio_residual: d.free_decay_ratio_residual,
      },
      numerical: { n_steps: r.numerical.n_steps, n_rhs_evaluations: r.numerical.n_rhs_evaluations },
    });
  }
  if (isModelResponse(r, "physics.projectile.integrators")) {
    const methods = Object.fromEntries(
      r.results.map((m) => [
        m.method,
        {
          theoretical_order: m.theoretical_order,
          position_order: m.position_fit ? m.position_fit.order : null,
          position_fit_points: m.position_fit ? m.position_fit.n_points : 0,
          velocity_order: m.velocity_fit ? m.velocity_fit.order : null,
          finest_max_position_error: m.runs.at(-1)?.max_position_error ?? null,
        },
      ]),
    );
    return flatten({ horizon: r.horizon, methods });
  }
  if (isModelResponse(r, "physics.oscillator.integrators")) {
    // As _study_summary in backend/.../routes/oscillator.py.
    const energy = Object.fromEntries(r.energy.map((e) => [e.method, e]));
    return flatten({
      methods: Object.fromEntries(
        r.results.map((m) => [
          m.method,
          {
            order: m.fit ? m.fit.order : null,
            fit_points: m.fit ? m.fit.n_points : 0,
            final_energy_ratio: energy[m.method]?.final_energy_ratio,
            max_relative_energy_error: energy[m.method]?.max_relative_energy_error,
          },
        ]),
      ),
    });
  }
  if (isModelResponse(r, "physics.oscillator.resonance_sweep")) {
    // As _sweep_summary in backend/.../routes/oscillator.py: the refined peak and the worst C1
    // ratio; the curves, the other checks and the notes are shown, not stored.
    const p = r.peak;
    const c1 = r.checks.find((c) => c.id === "lock_in_amplitude");
    return flatten({
      peak: {
        angular_frequency: p.angular_frequency,
        amplitude: p.amplitude,
        amplitude_bound: p.amplitude_bound,
        uncertainty: p.uncertainty,
      },
      worst_amplitude_error_ratio: c1 && c1.threshold ? c1.value / c1.threshold : null,
    });
  }
  if (isModelResponse(r, "economy.solow")) {
    return {
      baseline_steady_state_capital: r.baseline_steady_state.capital,
      scenario_steady_state_capital: r.scenario_steady_state.capital,
      golden_rule_savings_rate: r.golden_rule.savings_rate,
      half_life_years: r.convergence.half_life_years,
      final_capital: r.scenario.capital.at(-1),
    };
  }
  if (isModelResponse(r, "economy.multiplier")) {
    // As summary= in backend/.../routes/economy.py: the six summary fields, as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.foundations.intervention")) {
    // As summary= in backend/.../routes/foundations_economy.py (INTERVENTION), as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.ad_as")) {
    // As summary= in backend/.../routes/economy.py: the seven summary fields, as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.nk3")) {
    // As summary= in backend/.../routes/economy.py: the ten summary fields, as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.nk3.monte_carlo")) {
    // As summary= in backend/.../routes/economy.py (MONTE_CARLO), as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "physics.foundations.kinematics")) {
    // As summary= in backend/.../foundations/physics/kinematics/model.py, from the response.
    if (r.line) {
      const l = r.line;
      return flatten({
        kind: r.setup.kind,
        v_end: l.v_end,
        s_end: l.s_end,
        distance: l.distance,
        area_under_vt: l.area_under_vt,
      });
    }
    const p = r.projectile;
    if (!p) return {};
    return flatten({
      kind: r.setup.kind,
      time_of_flight: p.time_of_flight,
      range: p.range,
      max_height: p.max_height,
      impact_speed: p.impact_speed,
      ...(p.drag_range == null ? {} : { drag_range: p.drag_range }),
    });
  }
  if (isModelResponse(r, "physics.foundations.decay")) {
    // As summary in backend/.../foundations/physics/decay/model.py, rebuilt from the response.
    const d = r.decay;
    const est = (m: string) => d.estimates.find((e) => e.method === m)?.value ?? null;
    return flatten({
      decay_constant: d.decay_constant,
      mean_at_half_life: d.mean_at_half_life,
      mean_final: d.mean_final,
      first_run_final: d.first_run_final,
      half_life_first_run: est("first_run"),
      half_life_mean: est("mean"),
      half_life_fit: est("log_fit"),
    });
  }
  if (isModelResponse(r, "physics.foundations.uncertainty")) {
    // As summary in backend/.../foundations/physics/uncertainty/model.py, from the response.
    const u = r.result;
    return flatten({
      value: u.value,
      ib_absolute: u.ib_absolute,
      exact_deviation: u.exact_deviation,
      quadrature_sd: u.quadrature_sd,
      mc_mean: u.mc_mean,
      mc_sd: u.mc_sd,
    });
  }
  if (isModelResponse(r, "physics.foundations.graphing")) {
    // As summary in backend/.../foundations/physics/graphing/model.py, from the response.
    const g = r.result;
    const hi = g.max_line ?? g.fallback_max;
    const lo = g.min_line ?? g.fallback_min;
    return flatten({
      n_points: g.n_points,
      gradient: g.least_squares.gradient,
      intercept: g.least_squares.intercept,
      max_gradient: hi?.gradient ?? null,
      min_gradient: lo?.gradient ?? null,
      gradient_uncertainty: g.gradient_uncertainty,
      intercept_uncertainty: g.intercept_uncertainty,
      line_fits_all: g.line_fits_all,
    });
  }
  if (isModelResponse(r, "physics.foundations.shm")) {
    // As summary= in backend/.../foundations/physics/shm/model.py, from the response.
    const s = r.shm;
    return flatten({
      kind: r.setup.kind,
      omega: s.omega,
      period: s.period,
      max_speed: s.max_speed,
      max_acceleration: s.max_acceleration,
      total_energy: s.total_energy,
      ...(s.period_exact == null ? {} : { period_exact: s.period_exact }),
    });
  }
  if (isModelResponse(r, "physics.foundations.gravity")) {
    // As summary= in backend/.../foundations/physics/gravity/model.py, from the response.
    if (r.orbit) {
      const o = r.orbit;
      return flatten({
        kind: r.setup.kind,
        speed: o.speed,
        period: o.period,
        g_orbit: o.g_orbit,
        total_energy: o.total_energy,
        escape_speed: o.escape_speed,
        change_energy: o.change_energy,
        engine_e: o.engine_e,
        engine_period: o.engine_period,
      });
    }
    const l = r.line;
    return flatten({
      kind: r.setup.kind,
      null_point: l?.null_point,
      g_surface_1: l?.g_surface_1,
      g_surface_2: l?.g_surface_2,
      potential_at_null: l?.potential_at_null,
    });
  }
  if (isModelResponse(r, "physics.foundations.collisions")) {
    // As summary= in backend/.../foundations/physics/collisions/model.py (run), from the response.
    const [b1, b2] = r.bodies;
    return flatten({
      kind: r.setup.kind,
      v1x: b1?.v[0],
      v1y: b1?.v[1],
      v2x: b2?.v[0],
      v2y: b2?.v[1],
      ke_before: r.ke_before,
      ke_after: r.ke_after,
      ke_change: r.ke_change,
      impulse_magnitude: r.impulse_magnitude,
      outcome: r.outcome,
    });
  }
  if (isModelResponse(r, "economy.foundations.market")) {
    // As summary= in backend/.../routes/foundations_economy.py: the twelve fields, as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.foundations.inequality")) {
    // As summary= in backend/.../routes/foundations_economy.py (INEQUALITY), as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "physics.orbits.integrators")) {
    // As summary() in backend/.../physics/orbits/integrator_model.py, rebuilt from the response.
    return flatten({
      e: r.orbit.e,
      period: r.orbit.period,
      runs: Object.fromEntries(
        r.runs.map((o) => [
          `${o.method}@${o.steps_per_orbit}`,
          {
            n_completed: o.n_completed,
            orbits_completed: o.orbits_completed,
            stop_reason: o.stop_reason,
            max_position_error: o.max_position_error,
            max_abs_energy_error: o.max_abs_energy_error,
            max_abs_angular_momentum_error: o.max_abs_angular_momentum_error,
            max_lrl_error: o.max_lrl_error,
          },
        ]),
      ),
    });
  }
  if (isModelResponse(r, "physics.pendulum")) return flatten(r.pendulum);
  if (isModelResponse(r, "physics.charged_particle")) return flatten(r.motion);
  if (isModelResponse(r, "physics.three_body.figure_eight")) return flatten(r.motion);
  if (isModelResponse(r, "physics.collisions.pi")) {
    // As summary= in backend/.../physics/collisions/pi_model.py (run).
    return flatten({
      collisions: r.collisions,
      wall_collisions: r.wall_collisions,
      formula: r.formula,
      last_collision: r.last_collision,
      v_small_end: r.v_small_end,
      v_big_end: r.v_big_end,
    });
  }
  if (isModelResponse(r, "physics.projectile.drag_comparison")) {
    // As summary= in backend/.../physics/projectile/comparison.py (run): keyed by kind of air.
    return flatten(
      Object.fromEntries(
        r.flights.map((f) => [
          f.air,
          {
            range: f.range,
            flight_time: f.flight_time,
            max_height: f.max_height,
            impact_speed: f.impact_speed,
            best_angle_deg: f.best_angle_deg,
          },
        ]),
      ),
    );
  }
  if (isModelResponse(r, "physics.orbits.two_body")) {
    // As summary= in backend/.../physics/orbits/model.py (run), rebuilt from the response. The
    // final state is the last sample; omega is not stored (plan O9).
    const s = r.samples;
    const last = s.t.length - 1;
    return flatten({
      a: r.elements.a,
      e: r.elements.e,
      period: r.elements.period,
      energy: r.elements.energy,
      h: r.elements.h,
      x_end: s.x[last],
      y_end: s.y[last],
      vx_end: s.vx[last],
      vy_end: s.vy[last],
      periapsis_passages: r.periapsis_passages,
      apoapsis_passages: r.apoapsis_passages,
    });
  }
  if (isModelResponse(r, "physics.kinetic.gas")) {
    // As summary= in backend/.../physics/kinetic/gas_model.py (summary), rebuilt from the
    // response: species are keyed by their index as text.
    return flatten({
      n: r.n,
      eta: r.eta,
      events: r.events,
      pair_events: r.pair_events,
      simultaneous_events: r.simultaneous_events,
      equilibrated: r.equilibrated,
      t_end: r.t_end,
      ke0: r.ke0,
      ke_end: r.ke_end,
      temperature: r.temperature_measured,
      z: r.z ?? null,
      z_se: r.z_se ?? null,
      pair_collisions_per_disc: r.pair_collisions_per_disc,
      species: Object.fromEntries(
        r.species_results.map((sp, k) => [
          String(k),
          {
            temperature: sp.temperature ?? null,
            ks_statistic: sp.ks_statistic ?? null,
            ks_pvalue: sp.ks_pvalue ?? null,
            samples: sp.speed_samples,
          },
        ]),
      ),
    });
  }
  if (isModelResponse(r, "physics.collisions.discs")) {
    // As summary= in backend/.../physics/collisions/discs_model.py (run), rebuilt from the
    // response.
    return flatten({
      events_total: r.events_total,
      wall_events: r.wall_events,
      jam_events: r.jam_events,
      simultaneous_events: r.simultaneous_events,
      stopped_reason: r.stopped_reason,
      t_end: r.t_end,
      v_end: r.v_end,
      p_end: r.p_end,
      ke_end: r.ke_end,
      wall_impulse_total: r.wall_impulse_total,
      dke_total: r.dke_total,
      collapse_flag: r.collapse_flag,
    });
  }
  if (isModelResponse(r, "physics.collisions.line")) {
    // As summary= in backend/.../physics/collisions/model.py (run), rebuilt from the response.
    return flatten({
      events_total: r.events_total,
      wall_events: r.wall_events,
      simultaneous_events: r.simultaneous_events,
      stopped_reason: r.stopped_reason,
      t_end: r.t_end,
      v_end: r.v_end,
      p_end: r.p_end,
      ke_end: r.ke_end,
      wall_impulse_total: r.wall_impulse_total,
      dke_total: r.dke_total,
      collapse_flag: r.collapse_flag,
    });
  }
  if (isModelResponse(r, "economy.nk3.sensitivity")) {
    // As summary= in backend/.../routes/economy.py (SENSITIVITY), as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "economy.nk3.schools")) {
    // As summary= in backend/.../routes/economy.py (SCHOOLS): {set id: 3.4 summary}, rebuilt
    // from the response's list (plan D6).
    return flatten(Object.fromEntries(r.schools.map((s) => [s.id, { ...s.summary }])));
  }
  if (isModelResponse(r, "economy.nk3.impulse_responses")) {
    // As summary= in backend/.../routes/economy.py (_irf_response), as stored.
    return flatten({ ...r.summary });
  }
  if (isModelResponse(r, "quant.dataset_profile")) {
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      columns: r.n_columns,
      missing_cells: r.missing_cells,
      duplicate_rows: r.duplicates.duplicate_rows,
      mixed_columns: r.columns.filter(isMixed).length,
    };
  }
  if (isModelResponse(r, "quant.data.clean")) {
    // As summary= in backend/.../routes/quant.py (_clean_summary).
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows_in: r.n_rows_in,
      rows: r.n_rows,
      columns: r.n_columns,
      missing_cells: r.missing_cells,
      duplicate_rows: r.duplicates.duplicate_rows,
      cells_changed: r.recipe_log.reduce((sum, s) => sum + s.cells_changed, 0),
    };
  }
  if (isModelResponse(r, "quant.data.explore")) {
    // As summary= in backend/.../routes/quant.py (_explore_summary).
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      columns: r.columns.length,
      complete_rows: r.scatter.n_complete,
      shown_every_k: r.scatter.k,
      time_rows_left_out: r.time?.rows_left_out ?? null,
      gaps: r.time?.gaps_total ?? null,
    };
  }
  if (isModelResponse(r, "quant.stats.correlation")) {
    // As summary= in backend/.../routes/quant.py (_correlation_summary).
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      columns: r.columns.length,
      pairs: r.pairs.length,
      pairs_with_pearson: r.pairs.filter((p) => p.pearson.value !== null).length,
      clipped: r.pairs.reduce(
        (sum, p) => sum + Number(p.pearson.clipped) + Number(p.spearman.clipped),
        0,
      ),
    };
  }
  if (isModelResponse(r, "quant.stats.ols")) {
    // As summary= in backend/.../routes/quant.py (_ols_summary).
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      rows_used: r.fit.n_used,
      coefficients: r.fit.p,
      perfect: r.fit.perfect,
    };
  }
  if (isModelResponse(r, "quant.stats.ols.coverage")) {
    // As summary= in backend/.../routes/quant.py (_ols_coverage_summary).
    const hits = (m: string) => r.counts.find((c) => c.method === m)?.hits ?? null;
    return {
      classical_hits: hits("classical"),
      hc3_hits: hits("HC3"),
      replications: r.replications,
    };
  }
  if (isModelResponse(r, "quant.stats.correlation.coverage")) {
    // As summary= in backend/.../routes/quant.py (_coverage_summary).
    return {
      pearson_hits: r.pearson.hits,
      spearman_hits: r.spearman?.hits ?? null,
      replications: r.replications,
    };
  }
  if (isModelResponse(r, "quant.series.analyse")) {
    // As summary= in backend/.../routes/quant.py (_series_summary).
    const st = r.stationarity;
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      n: r.summary.n,
      lags: r.summary.lags,
      ljung_box_h: r.ljung_box.h,
      adf_ran: st.adf !== null && st.adf !== undefined && st.adf.statistic !== null,
      kpss_ran: st.kpss !== null && st.kpss !== undefined && st.kpss.statistic !== null,
      stl_ran: r.decomposed,
      statsmodels_version: r.statsmodels_version,
    };
  }
  if (isModelResponse(r, "quant.series.forecast")) {
    // As summary= in backend/.../routes/quant.py (_forecast_summary).
    const s = r.resolved;
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      t: s.t,
      horizon: s.horizon,
      methods: s.methods,
      origins_used: s.origins_used,
      initial: s.initial,
      ar_order: r.ar?.order ?? null,
    };
  }
  if (isModelResponse(r, "quant.backtest.run")) {
    // As summary= in backend/.../routes/quant.py (_backtest_summary).
    const s = r.strategy;
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      strategy: r.settings.strategy.kind,
      direction: r.settings.direction,
      periods: r.resolved.periods,
      periods_per_year: r.resolved.periods_per_year,
      trades: s.trades,
      total_return: s.total_return,
      sharpe: s.sharpe,
      max_drawdown: s.max_drawdown,
      break_even_status: s.break_even_status,
      benchmark_total_return: r.benchmark.total_return,
      ruined: r.ruined !== null && r.ruined !== undefined,
    };
  }
  if (isModelResponse(r, "quant.backtest.walk_forward")) {
    // As summary= in backend/.../routes/quant.py (_walk_forward_summary).
    const o = r.out_of_sample;
    const boot = r.uncertainty.bootstrap.sharpe;
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      rule: r.settings.grid.kind,
      split: r.settings.split.kind,
      direction: r.settings.direction,
      configurations: r.resolved.configurations,
      folds: r.resolved.folds,
      chosen: r.folds.map((f) => f.chosen),
      periods: r.resolved.periods,
      periods_per_year: r.resolved.periods_per_year,
      block: r.resolved.block,
      trades: o.trades,
      total_return: o.total_return,
      sharpe: o.sharpe,
      benchmark_total_return: r.benchmark.total_return,
      lo_se: r.uncertainty.lo_se,
      bootstrap_sharpe_low: boot ? boot[0] : null,
      bootstrap_sharpe_high: boot ? boot[1] : null,
      ruined: r.ruined !== null && r.ruined !== undefined,
    };
  }
  if (isModelResponse(r, "quant.backtest.overfit")) {
    // As summary= in backend/.../routes/quant.py (_overfit_summary).
    return {
      source: r.dataset.source,
      sample_id: r.dataset.sample_id,
      rows: r.n_rows,
      rule: r.settings.grid.kind,
      direction: r.settings.direction,
      train_share: r.settings.train_share,
      settings: r.resolved.trials,
      periods_per_year: r.resolved.periods_per_year,
      null_reps: r.null.reps,
      seed: r.null.seed,
      best: r.best.index,
      best_out_of_sample_rank: r.best.out_of_sample_rank,
      in_sample_sharpe: r.best.in_sample_sharpe,
      out_of_sample_sharpe: r.best.out_of_sample_sharpe,
      rank_correlation: r.degradation.rank_correlation,
      null_exceed: r.null.exceed,
      p_value: r.null.p_value,
      psr: r.deflated.psr,
      dsr: r.deflated.dsr,
    };
  }
  if (isModelResponse(r, "quant.backtest.walk_forward.coverage")) {
    // As summary= in backend/.../routes/quant.py (BACKTEST_SHARPE_COVERAGE): hits per row.
    return {
      ...Object.fromEntries(r.rows.map((x) => [`${x.row}_hits`, x.hits])),
      replications: r.replications,
    };
  }
  if (isModelResponse(r, "quant.series.forecast.coverage")) {
    // As summary= in backend/.../routes/quant.py (SERIES_FORECAST_COVERAGE): hits per row.
    return {
      ...Object.fromEntries(r.rows.map((x) => [`${x.row}_hits`, x.hits])),
      replications: r.replications,
    };
  }
  if (isModelResponse(r, "quant.foundations.descriptive")) {
    // As summary= in backend/.../routes/foundations_quant.py.
    return {
      n: r.n,
      mean: r.mean,
      median: r.median,
      ib_q1: r.ib.q1,
      ib_q3: r.ib.q3,
      ib_standard_deviation: r.ib.standard_deviation,
      outliers: r.ib.outliers.length,
    };
  }
  // As summary= in backend/.../routes/foundations_kit.py: every kit module, as stored.
  if (isKit(r)) return flatten({ ...r.summary });
  return {};
}

const isNumber = (x: unknown): x is number => typeof x === "number";
/** Equal as stored values: same type and value, lists element by element. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One input that differs between the reference run and this run. */
export interface InputChange {
  field: string;
  reference: unknown;
  current: unknown;
}

/** One summary value: arithmetic for two numbers, otherwise only equal or changed. */
export type SummaryRow =
  | {
      field: string;
      kind: "number";
      reference: number;
      current: number;
      /** current − reference. */
      absolute: number;
      /** (current − reference) / |reference|; null (undefined) when the reference is 0. */
      relative: number | null;
    }
  | {
      field: string;
      kind: "other";
      /** undefined when the field exists in only one of the two runs. */
      reference: unknown;
      current: unknown;
      equal: boolean;
    };

/** Fields of both runs: the reference's in order, then any only the current run has. */
function fieldNames(a: Fields, b: Fields): string[] {
  return [...Object.keys(a), ...Object.keys(b).filter((k) => !(k in a))];
}

/** The inputs that differ (only those), with both values. */
export function inputDiff(reference: ModelResponse, current: ModelResponse): InputChange[] {
  const [a, b] = [inputFields(reference), inputFields(current)];
  return fieldNames(a, b)
    .filter((f) => !(f in a && f in b && same(a[f], b[f])))
    .map((field) => ({ field, reference: a[field], current: b[field] }));
}

/** Every headline summary field, with its change from the reference run to this run. */
export function summaryDiff(reference: ModelResponse, current: ModelResponse): SummaryRow[] {
  const [a, b] = [summaryFields(reference), summaryFields(current)];
  return fieldNames(a, b).map((field): SummaryRow => {
    const [ref, cur] = [a[field], b[field]];
    if (isNumber(ref) && isNumber(cur)) {
      const absolute = cur - ref;
      return {
        field,
        kind: "number",
        reference: ref,
        current: cur,
        absolute,
        relative: ref === 0 ? null : absolute / Math.abs(ref),
      };
    }
    const equal = field in a && field in b && same(ref, cur);
    return { field, kind: "other", reference: ref, current: cur, equal };
  });
}

/**
 * True when there is at least one numeric field and every one is exactly unchanged: no
 * numeric change, and no field that is a number in one run but missing or null in the other.
 */
export function allNumbersEqual(rows: readonly SummaryRow[]): boolean {
  const numbers = rows.filter((r) => r.kind === "number");
  const halfNumeric = rows.some(
    (r) => r.kind === "other" && !r.equal && (isNumber(r.reference) || isNumber(r.current)),
  );
  return numbers.length > 0 && !halfNumeric && numbers.every((r) => r.absolute === 0);
}

/** The comparison of two runs of the same model, or null for two different models. */
export function compareRuns(
  reference: ModelResponse,
  current: ModelResponse,
): { inputs: InputChange[]; summary: SummaryRow[] } | null {
  if (reference.model.id !== current.model.id) return null;
  return { inputs: inputDiff(reference, current), summary: summaryDiff(reference, current) };
}
