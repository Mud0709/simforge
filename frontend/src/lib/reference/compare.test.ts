/**
 * The reference run's comparison table (roadmap 1.6, D8 option b): which inputs differ, and
 * how each headline summary value moved. Every expected value below is worked by hand from
 * the small fixtures here, never taken from the code under test. The summary field names are
 * those the backend stores in a run record (`summary=` in backend/src/simforge/api/routes/),
 * flattened with dots the way `flatten` in backend/src/simforge/api/replay.py does.
 */
import type { ModelResponse } from "@/lib/api/client";
import PROFILE from "@/components/fixtures/messySurveyProfile.json";
import {
  allNumbersEqual,
  compareRuns,
  inputDiff,
  inputFields,
  summaryDiff,
  summaryFields,
} from "./compare";

const as = (r: unknown) => r as ModelResponse;
const meta = (run_id: string) => ({ run_id, experiment_saved: true });

function solow(o: {
  k0?: number;
  k1?: number;
  golden?: number;
  halfLife?: number;
  finalK?: number;
  newSavings?: number;
}) {
  return as({
    model: { id: "economy.solow", version: "1.0.0", name: "Solow" },
    parameters: { capital_share: 0.3, savings_rate: 0.2 },
    policy: { new_savings_rate: o.newSavings ?? 0.3, policy_year: 10 },
    horizon_years: 100,
    baseline_steady_state: { capital: o.k0 ?? 2 },
    scenario_steady_state: { capital: o.k1 ?? 5 },
    golden_rule: { savings_rate: o.golden ?? 0.3 },
    convergence: { half_life_years: o.halfLife ?? 12 },
    scenario: { capital: [1, 2, o.finalK ?? 4] },
    metadata: meta("solow"),
  });
}

describe("summary diff: absolute and relative change", () => {
  it("works out current − reference and (current − reference)/|reference|", () => {
    // Hand-worked: 2 → 3 is +1 and +1/2 = +50%; -4 → -2 is +2 and +2/|-4| = +50%;
    // 5 → 4 is -1 and -1/5 = -20%; 4 → 4 is 0 and 0%.
    const rows = summaryDiff(
      solow({ k0: 2, k1: 5, halfLife: -4, finalK: 4 }),
      solow({ k0: 3, k1: 4, halfLife: -2, finalK: 4 }),
    );
    const by = Object.fromEntries(rows.map((r) => [r.field, r]));
    expect(by.baseline_steady_state_capital).toEqual({
      field: "baseline_steady_state_capital",
      kind: "number",
      reference: 2,
      current: 3,
      absolute: 1,
      relative: 0.5,
    });
    expect(by.scenario_steady_state_capital).toMatchObject({ absolute: -1, relative: -0.2 });
    expect(by.half_life_years).toMatchObject({ reference: -4, current: -2, absolute: 2 });
    expect(by.half_life_years).toMatchObject({ relative: 0.5 });
    expect(by.final_capital).toMatchObject({ absolute: 0, relative: 0 });
  });

  it("leaves the relative change undefined (null) when the reference is 0, never Infinity", () => {
    const [row] = summaryDiff(solow({ golden: 0 }), solow({ golden: 0.3 })).filter(
      (r) => r.field === "golden_rule_savings_rate",
    );
    expect(row).toEqual({
      field: "golden_rule_savings_rate",
      kind: "number",
      reference: 0,
      current: 0.3,
      absolute: 0.3,
      relative: null,
    });
    // 0 → 0 is no change at all, but the ratio 0/0 is still undefined.
    const [same] = summaryDiff(solow({ golden: 0 }), solow({ golden: 0 })).filter(
      (r) => r.field === "golden_rule_savings_rate",
    );
    expect(same).toMatchObject({ absolute: 0, relative: null });
  });

  it("lists the Solow summary fields the run record stores, in its order", () => {
    expect(summaryFields(solow({}))).toEqual({
      baseline_steady_state_capital: 2,
      scenario_steady_state_capital: 5,
      golden_rule_savings_rate: 0.3,
      half_life_years: 12,
      final_capital: 4,
    });
  });
});

describe("summary diff: values that are not numbers", () => {
  const profile = (o: { sampleId?: string | null; source?: string; rows?: number } = {}) =>
    as({
      ...PROFILE,
      dataset: { ...PROFILE.dataset, source: o.source ?? "sample", sample_id: o.sampleId ?? "x" },
      n_rows: o.rows ?? PROFILE.n_rows,
    });

  it("shows text, booleans and nulls as equal or changed, with no arithmetic", () => {
    const rows = summaryDiff(profile({ sampleId: "a" }), profile({ sampleId: "b" }));
    const by = Object.fromEntries(rows.map((r) => [r.field, r]));
    expect(by.source).toEqual({
      field: "source",
      kind: "other",
      reference: "sample",
      current: "sample",
      equal: true,
    });
    expect(by.sample_id).toEqual({
      field: "sample_id",
      kind: "other",
      reference: "a",
      current: "b",
      equal: false,
    });
  });

  it("treats null against a number as changed, not as zero", () => {
    const study = (order: number | null) =>
      as({
        model: { id: "physics.projectile.integrators", version: "1.0.0", name: "Study" },
        parameters: {},
        dt_values: [0.1],
        methods: ["euler"],
        horizon: 2,
        results: [
          {
            method: "euler",
            theoretical_order: 1,
            position_fit: order === null ? null : { order, n_points: 3 },
            velocity_fit: null,
            runs: [{ max_position_error: 0.5 }],
          },
        ],
        metadata: meta("s"),
      });
    const row = summaryDiff(study(null), study(1)).find(
      (r) => r.field === "methods.euler.position_order",
    );
    expect(row).toEqual({
      field: "methods.euler.position_order",
      kind: "other",
      reference: null,
      current: 1,
      equal: false,
    });
  });

  it("counts the dataset profile's summary by hand from the fixture", () => {
    // messy_survey: 10 rows, 6 columns, 7 missing cells, 1 duplicate row, and 2 mixed
    // columns (income_gbp: 6 numbers + 3 text; rating: 9 numbers + 1 text). The same counts
    // are derived by hand in backend/tests/quant/test_samples.py.
    expect(summaryFields(as(PROFILE))).toEqual({
      source: "sample",
      sample_id: "messy_survey",
      rows: 10,
      columns: 6,
      missing_cells: 7,
      duplicate_rows: 1,
      mixed_columns: 2,
    });
    const rows = summaryDiff(profile({ rows: 10 }), profile({ rows: 12 }));
    expect(rows.find((r) => r.field === "rows")).toMatchObject({ absolute: 2, relative: 0.2 });
  });

  it("marks a field present in only one run as changed", () => {
    const study = (methods: string[]) =>
      as({
        model: { id: "physics.projectile.integrators", version: "1.0.0", name: "Study" },
        parameters: {},
        dt_values: [0.1],
        methods,
        horizon: 2,
        results: methods.map((method) => ({
          method,
          theoretical_order: 1,
          position_fit: null,
          velocity_fit: null,
          runs: [{ max_position_error: null }],
        })),
        metadata: meta("s"),
      });
    const rows = summaryDiff(study(["euler"]), study(["euler", "rk4"]));
    expect(rows.find((r) => r.field === "methods.rk4.theoretical_order")).toEqual({
      field: "methods.rk4.theoretical_order",
      kind: "other",
      reference: undefined,
      current: 1,
      equal: false,
    });
  });
});

describe("the info note's condition: every number exactly equal", () => {
  it("is true only when every numeric change is exactly 0", () => {
    expect(allNumbersEqual(summaryDiff(solow({}), solow({})))).toBe(true);
    expect(allNumbersEqual(summaryDiff(solow({}), solow({ k0: 2.000000001 })))).toBe(false);
  });

  it("is false when there is no number to compare", () => {
    expect(allNumbersEqual([])).toBe(false);
  });

  it("is false when a value is a number in one run and missing or null in the other", () => {
    // Hand-built rows: the horizon is exactly equal, but the position order went from no fit
    // (null) to 1.2, so not every numeric value is equal.
    const rows = [
      { field: "horizon", kind: "number", reference: 2, current: 2, absolute: 0, relative: 0 },
      {
        field: "methods.euler.position_order",
        kind: "other",
        reference: null,
        current: 1.2,
        equal: false,
      },
    ] as const;
    expect(allNumbersEqual(rows)).toBe(false);
    // Text that changed is not a numeric value: the note may still be shown.
    const text = [
      rows[0],
      { field: "sample_id", kind: "other", reference: "a", current: "b", equal: false },
    ] as const;
    expect(allNumbersEqual(text)).toBe(true);
  });
});

describe("input diff", () => {
  it("lists only the inputs that differ, with both values", () => {
    expect(inputDiff(solow({ newSavings: 0.3 }), solow({ newSavings: 0.35 }))).toEqual([
      { field: "policy.new_savings_rate", reference: 0.3, current: 0.35 },
    ]);
    expect(inputDiff(solow({}), solow({}))).toEqual([]);
  });

  const parameters = { initial_speed: 20, launch_angle_deg: 45, mass: 1 };

  it("reads a projectile's inputs as stored, n_samples being the number of samples", () => {
    const r = as({
      model: { id: "physics.projectile", version: "1.0.0", name: "P" },
      parameters,
      solver: { method: "DOP853", rtol: 1e-10, atol: 1e-10 },
      series: { t: [0, 0.5, 1, 1.5, 2] },
      metadata: meta("p"),
    });
    expect(inputFields(r)).toEqual({
      "parameters.initial_speed": 20,
      "parameters.launch_angle_deg": 45,
      "parameters.mass": 1,
      "solver.method": "DOP853",
      "solver.rtol": 1e-10,
      "solver.atol": 1e-10,
      n_samples: 5,
    });
  });

  it("leaves the launch angle out of an angle sweep's inputs (a sweep does not use it)", () => {
    const sweep = (angle: number, n: number) =>
      as({
        model: { id: "physics.projectile.angle_sweep", version: "1.0.0", name: "S" },
        parameters: { ...parameters, launch_angle_deg: angle },
        angles_deg: Array.from({ length: n }, (_, i) => (90 * i) / (n - 1)),
        best_angle_deg: 40,
        best_range: 9,
        vacuum_best_angle_deg: 45,
        vacuum_best_range: 40,
        metadata: meta("s"),
      });
    expect(inputFields(sweep(30, 4))).toEqual({
      "parameters.initial_speed": 20,
      "parameters.mass": 1,
      n_angles: 4,
    });
    expect(inputDiff(sweep(30, 4), sweep(60, 4))).toEqual([]);
    expect(inputDiff(sweep(30, 4), sweep(30, 7))).toEqual([
      { field: "n_angles", reference: 4, current: 7 },
    ]);
  });

  it("quadratic angle sweep: parameters without the launch angle, the solver and n_angles", () => {
    // As the backend's QUADRATIC_ANGLE_SWEEP entry stores them (api/routes/physics.py).
    const sweep = (angle: number, n: number) =>
      as({
        model: { id: "physics.projectile.quadratic_angle_sweep", version: "1.0.0", name: "S" },
        parameters: { initial_speed: 20, launch_angle_deg: angle, drag_constant: 0.01 },
        solver: { method: "Radau", rtol: 1e-8, atol: 1e-9 },
        angles_deg: Array.from({ length: n }, (_, i) => (90 * i) / (n - 1)),
        metadata: meta("s"),
      });
    expect(inputFields(sweep(30, 11))).toEqual({
      "parameters.initial_speed": 20,
      "parameters.drag_constant": 0.01,
      "solver.method": "Radau",
      "solver.rtol": 1e-8,
      "solver.atol": 1e-9,
      n_angles: 11,
    });
    expect(inputDiff(sweep(30, 11), sweep(60, 11))).toEqual([]);
  });

  it("compares list inputs (step sizes, methods) as whole values", () => {
    const study = (dt: number[]) =>
      as({
        model: { id: "physics.projectile.integrators", version: "1.0.0", name: "Study" },
        parameters: { mass: 1 },
        dt_values: dt,
        methods: ["euler", "rk4"],
        horizon: 2,
        results: [],
        metadata: meta("s"),
      });
    expect(inputDiff(study([0.1, 0.05]), study([0.1, 0.05]))).toEqual([]);
    expect(inputDiff(study([0.1, 0.05]), study([0.1, 0.025]))).toEqual([
      { field: "dt_values", reference: [0.1, 0.05], current: [0.1, 0.025] },
    ]);
  });

  it("identifies a dataset profile's input by the file's hash and the parse options", () => {
    const changed = as({
      ...PROFILE,
      options: { ...PROFILE.options, delimiter: "semicolon" },
    });
    expect(inputDiff(as(PROFILE), changed)).toEqual([
      { field: "options.delimiter", reference: "comma", current: "semicolon" },
    ]);
    expect(Object.keys(inputFields(as(PROFILE)))).toEqual([
      "dataset.sha256",
      "dataset.byte_size",
      "options.delimiter",
      "options.missing_markers",
      "options.column_types",
    ]);
  });
});

describe("compareRuns", () => {
  it("compares only two runs of the same model", () => {
    expect(compareRuns(solow({}), as(PROFILE))).toBeNull();
    const c = compareRuns(solow({ newSavings: 0.3 }), solow({ newSavings: 0.4 }));
    expect(c?.inputs).toEqual([{ field: "policy.new_savings_rate", reference: 0.3, current: 0.4 }]);
    expect(c?.summary).toHaveLength(5);
  });
});

describe("summary fields of the physics models, as their run records store them", () => {
  it("projectile: analytical (without its note), numerical and comparison, flattened", () => {
    const metric = { absolute: 1e-12, relative: null };
    const r = as({
      model: { id: "physics.projectile", version: "1.0.0", name: "P" },
      analytical: { range: 20, flight_time: 2, method_note: "Exact." },
      numerical: { range: 20.5, method: "DOP853", n_steps: 7 },
      comparison: { range: metric, max_position_error: 2e-11 },
      metadata: meta("p"),
    });
    expect(summaryFields(r)).toEqual({
      "analytical.range": 20,
      "analytical.flight_time": 2,
      "numerical.range": 20.5,
      "numerical.method": "DOP853",
      "numerical.n_steps": 7,
      "comparison.range.absolute": 1e-12,
      "comparison.range.relative": null,
      "comparison.max_position_error": 2e-11,
    });
  });

  it("quadratic drag: numerical, terminal speed, vacuum (without its note), diagnostics", () => {
    // As _quadratic_summary in backend/src/simforge/api/routes/physics.py stores it: the
    // invariant's note and the vertical reference are shown, not stored.
    const r = as({
      model: { id: "physics.projectile.quadratic_drag", version: "1.0.0", name: "Q" },
      numerical: { range: 30.5, method: "DOP853", n_steps: 31 },
      numerical_note: "numerical: ...",
      terminal_speed: null,
      vacuum: { range: 40.79, flight_time: 2.88, method_note: "exact: ..." },
      vertical_reference: { exact: { flight_time: 4 } },
      diagnostics: {
        max_energy_balance_residual: 3e-13,
        max_invariant_residual: null,
        invariant_note: "Undefined.",
        drag_time_bound: 0.4,
        flight_time_bound: 7.5,
      },
      metadata: meta("q"),
    });
    expect(summaryFields(r)).toEqual({
      "numerical.range": 30.5,
      "numerical.method": "DOP853",
      "numerical.n_steps": 31,
      terminal_speed: null,
      "vacuum.range": 40.79,
      "vacuum.flight_time": 2.88,
      "diagnostics.max_energy_balance_residual": 3e-13,
      "diagnostics.max_invariant_residual": null,
      "diagnostics.drag_time_bound": 0.4,
      "diagnostics.flight_time_bound": 7.5,
    });
  });

  it("quadratic drag inputs: parameters, solver and n_samples (the number of samples)", () => {
    const r = as({
      model: { id: "physics.projectile.quadratic_drag", version: "1.0.0", name: "Q" },
      parameters: { initial_speed: 20, drag_constant: 0.01 },
      solver: { method: "RK45", rtol: 1e-8, atol: 1e-9 },
      series: { t: [0, 1, 2], vacuum_t: [0, 1, 2] },
      metadata: meta("q"),
    });
    expect(inputFields(r)).toEqual({
      "parameters.initial_speed": 20,
      "parameters.drag_constant": 0.01,
      "solver.method": "RK45",
      "solver.rtol": 1e-8,
      "solver.atol": 1e-9,
      n_samples: 3,
    });
  });

  it("quadratic angle sweep: the stored headline values, nulls kept in a vacuum", () => {
    const sweep = (u: number | null, vT: number | null) =>
      as({
        model: { id: "physics.projectile.quadratic_angle_sweep", version: "1.0.0", name: "S" },
        parameters: {},
        solver: { method: "DOP853", rtol: 1e-10, atol: 1e-10 },
        angles_deg: [0, 90],
        best_angle_deg: 42.98,
        best_range: 31.4,
        best_angle_uncertainty_deg: u,
        best_angle_note: "not stored",
        vacuum_best_angle_deg: 45,
        vacuum_best_range: 40.79,
        terminal_speed: vT,
        n_runs: 18,
        n_rhs_evaluations: 3024,
        metadata: meta("s"),
      });
    expect(summaryFields(sweep(0.002, 31.3))).toEqual({
      best_angle_deg: 42.98,
      best_range: 31.4,
      best_angle_uncertainty_deg: 0.002,
      vacuum_best_angle_deg: 45,
      vacuum_best_range: 40.79,
      terminal_speed: 31.3,
      n_rhs_evaluations: 3024,
    });
    const vacuum = summaryFields(sweep(null, null));
    expect(vacuum.best_angle_uncertainty_deg).toBeNull();
    expect(vacuum.terminal_speed).toBeNull();
  });

  it("angle sweep: the best angle and range, with and without drag", () => {
    const r = as({
      model: { id: "physics.projectile.angle_sweep", version: "1.0.0", name: "S" },
      parameters: {},
      angles_deg: [0, 90],
      best_angle_deg: 40,
      best_range: 9,
      vacuum_best_angle_deg: 45,
      vacuum_best_range: 40.79,
      metadata: meta("s"),
    });
    expect(summaryFields(r)).toEqual({
      best_angle_deg: 40,
      best_range: 9,
      vacuum_best_angle_deg: 45,
      vacuum_best_range: 40.79,
    });
  });

  it("integrator study: the horizon, then per method its orders and finest-step error", () => {
    const r = as({
      model: { id: "physics.projectile.integrators", version: "1.0.0", name: "Study" },
      horizon: 2,
      results: [
        {
          method: "euler",
          theoretical_order: 1,
          position_fit: { order: 0.98, n_points: 3 },
          velocity_fit: { order: 1.01, n_points: 3 },
          // The finest step is the last run.
          runs: [{ max_position_error: 0.4 }, { max_position_error: 0.2 }],
        },
        {
          method: "rk4",
          theoretical_order: 4,
          position_fit: null,
          velocity_fit: null,
          runs: [{ max_position_error: null }],
        },
      ],
      metadata: meta("s"),
    });
    expect(summaryFields(r)).toEqual({
      horizon: 2,
      "methods.euler.theoretical_order": 1,
      "methods.euler.position_order": 0.98,
      "methods.euler.position_fit_points": 3,
      "methods.euler.velocity_order": 1.01,
      "methods.euler.finest_max_position_error": 0.2,
      "methods.rk4.theoretical_order": 4,
      "methods.rk4.position_order": null,
      "methods.rk4.position_fit_points": 0,
      "methods.rk4.velocity_order": null,
      "methods.rk4.finest_max_position_error": null,
    });
  });
});

describe("oscillator (roadmap 2.3, D12 and D15)", () => {
  // The stored record is `_summary` in backend/src/simforge/api/routes/oscillator.py:72-86 and
  // the hashed inputs are `parameters`, `solver`, `n_samples` (same file, `inputs=`), flattened
  // with dots as replay.py `flatten` does. Hand-made values.
  const derived = {
    natural_angular_frequency: 5,
    damping_rate: 0,
    damping_ratio: 0,
    quality_factor: null,
    regime: "undamped",
    damped_angular_frequency: 5,
    overdamped_rate: null,
    damped_period: 1.2566,
    scale: 0.1,
  };
  const osc = (over: Record<string, unknown> = {}) =>
    as({
      model: { id: "physics.oscillator", version: "1.0.0", name: "O" },
      parameters: {
        mass: 1,
        spring_constant: 25,
        damping_coefficient: 0,
        initial_displacement: 0.1,
      },
      solver: { method: "Radau", rtol: 1e-8, atol: 1e-9 },
      derived,
      steady_state: null,
      numerical: {
        final_displacement: 0.02,
        final_velocity: -0.2,
        n_steps: 120,
        n_rhs_evaluations: 1600,
        method: "Radau",
        rtol: 1e-8,
        atol: 1e-9,
      },
      diagnostics: {
        max_displacement_error: 2e-11,
        max_velocity_error: 3e-11,
        max_energy_balance_residual: 4e-12,
        free_decay_period_residual: null,
        free_decay_ratio_residual: null,
        remaining_transient: 0.5,
        cycles: 3.18,
        stiffness_number: 100,
      },
      series: { t: [0, 1, 2] },
      metadata: meta("o"),
      ...over,
    });

  it("inputs: parameters, solver and n_samples (the number of samples)", () => {
    expect(inputFields(osc())).toEqual({
      "parameters.mass": 1,
      "parameters.spring_constant": 25,
      "parameters.damping_coefficient": 0,
      "parameters.initial_displacement": 0.1,
      "solver.method": "Radau",
      "solver.rtol": 1e-8,
      "solver.atol": 1e-9,
      n_samples: 3,
    });
  });

  it("summary: the initial displacement, derived, steady state, five errors and two counts", () => {
    // Undriven and undamped: steady_state is null and stays one field (nulls kept); the two
    // free-decay residuals are null; remaining_transient, cycles, stiffness, the final state,
    // method and tolerances are shown, not stored.
    expect(summaryFields(osc())).toEqual({
      initial_displacement: 0.1,
      "derived.natural_angular_frequency": 5,
      "derived.damping_rate": 0,
      "derived.damping_ratio": 0,
      "derived.quality_factor": null,
      "derived.regime": "undamped",
      "derived.damped_angular_frequency": 5,
      "derived.overdamped_rate": null,
      "derived.damped_period": 1.2566,
      "derived.scale": 0.1,
      steady_state: null,
      "diagnostics.max_displacement_error": 2e-11,
      "diagnostics.max_velocity_error": 3e-11,
      "diagnostics.max_energy_balance_residual": 4e-12,
      "diagnostics.free_decay_period_residual": null,
      "diagnostics.free_decay_ratio_residual": null,
      "numerical.n_steps": 120,
      "numerical.n_rhs_evaluations": 1600,
    });
  });

  it("summary of a driven run flattens the steady state's four fields", () => {
    const f = summaryFields(
      osc({
        steady_state: {
          amplitude: 0.8,
          phase_lag: 1.57,
          peak_angular_frequency: null,
          peak_amplitude: null,
        },
      }),
    );
    expect(f["steady_state.amplitude"]).toBe(0.8);
    expect(f["steady_state.phase_lag"]).toBe(1.57);
    expect(f["steady_state.peak_angular_frequency"]).toBeNull();
    expect(f["steady_state.peak_amplitude"]).toBeNull();
    expect("steady_state" in f).toBe(false);
  });
});

describe("discs in a box (roadmap 4.2): inputs and summary as the run record stores them", () => {
  // The field names are those of `inputs=` (the request without save_experiment) and of the
  // `summary` dict in backend/src/simforge/physics/collisions/discs_model.py; the response also
  // echoes the events, samples, p0, ke0, notes and flags, which the record does not store as
  // summary, so none of them may appear in these fields.
  const DISCS = [
    { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
    { mass: 2, radius: 0.5, x0: 4, y0: 2.5, vx0: -1, vy0: 0 },
  ];
  const discs = (o: { ke?: number; dke?: number; n?: number; v?: number[][]; e?: number } = {}) =>
    as({
      model: { id: "physics.collisions.discs", version: "1.0.0", name: "D" },
      discs: DISCS.map((d) => ({ ...d, extra: "not an input" })),
      box_width: 8,
      box_height: 5,
      restitution: o.e ?? 0.8,
      wall_restitution: 1,
      duration: 6,
      max_events: 1000,
      n_samples: 401,
      events: [{ t: 0.5 }],
      events_total: o.n ?? 4,
      wall_events: 1,
      simultaneous_events: 0,
      stopped_reason: "duration",
      t_end: 6,
      collapse_flag: false,
      frames_skip_collisions: false,
      samples: { t: [0, 6] },
      p0: [0, 0],
      p_end: [0, 0],
      v_end: o.v ?? [
        [-1, 0],
        [0.5, 0],
      ],
      ke0: 3,
      ke_end: o.ke ?? 1.5,
      angular_momentum0: 0,
      wall_impulse_total: [0, 0],
      dke_total: o.dke ?? -1.5,
      notes: ["n"],
      metadata: meta("d"),
    });

  it("inputs: the discs kept whole (six fields each), the box, both restitutions and the run", () => {
    expect(inputFields(discs())).toEqual({
      discs: DISCS,
      box_width: 8,
      box_height: 5,
      restitution: 0.8,
      wall_restitution: 1,
      duration: 6,
      max_events: 1000,
      n_samples: 401,
    });
  });

  it("summary: the counts, reason, end time, vectors, energies and the flag, and nothing else", () => {
    expect(summaryFields(discs())).toEqual({
      events_total: 4,
      wall_events: 1,
      simultaneous_events: 0,
      stopped_reason: "duration",
      t_end: 6,
      v_end: [
        [-1, 0],
        [0.5, 0],
      ],
      p_end: [0, 0],
      ke_end: 1.5,
      wall_impulse_total: [0, 0],
      dke_total: -1.5,
      collapse_flag: false,
    });
  });

  it("compares two disc runs: the changed input, the change of a number, a list as equal or changed", () => {
    const c = compareRuns(
      discs({ e: 0.8, ke: 1.5, dke: -1.5, n: 4 }),
      discs({
        e: 0.6,
        ke: 1.2,
        dke: -1.8,
        n: 5,
        v: [
          [-1, 0],
          [0.25, 0],
        ],
      }),
    );
    expect(c?.inputs).toEqual([{ field: "restitution", reference: 0.8, current: 0.6 }]);
    const by = Object.fromEntries((c?.summary ?? []).map((r) => [r.field, r]));
    // Hand-worked: 1.5 -> 1.2 is -0.3 (-20%); 4 -> 5 is +1 (+25%); -1.5 -> -1.8 is -0.3 and
    // -0.3 / |-1.5| = -20%. The velocity list [[-1,0],[0.5,0]] -> [[-1,0],[0.25,0]] has changed.
    expect(by.ke_end).toMatchObject({ kind: "number", reference: 1.5, current: 1.2 });
    expect((by.ke_end as { relative: number }).relative).toBeCloseTo(-0.2, 12);
    expect(by.events_total).toMatchObject({ absolute: 1, relative: 0.25 });
    expect((by.dke_total as { relative: number }).relative).toBeCloseTo(-0.2, 12);
    expect(by.v_end).toMatchObject({ kind: "other", equal: false });
    expect(by.p_end).toMatchObject({ kind: "other", equal: true });
  });
});

describe("hard-disc gas (roadmap 4.5): inputs and summary as the run record stores them", () => {
  // inputs= is request.model_dump(exclude={"save_experiment"}) in
  // backend/src/simforge/api/routes/kinetic.py; summary() in
  // backend/src/simforge/physics/kinetic/gas_model.py has the keys n, eta, events, pair_events,
  // simultaneous_events, equilibrated, t_end, ke0, ke_end, temperature, z, z_se,
  // pair_collisions_per_disc and species: {"0": {temperature, ks_statistic, ks_pvalue,
  // samples}, ...}. The record flattens nested dicts with dots, so a species is "species.0.x".
  const gas = (over: Record<string, unknown> = {}) =>
    as({
      model: { id: "physics.kinetic.gas", version: "1.0.0", name: "G" },
      n: 4,
      species: [
        { count: 2, mass: 6.6e-27, extra: "not an input" },
        { count: 2, mass: 6.6e-26 },
      ],
      radius: 1.88e-10,
      box_width: 2e-9,
      box_height: 2e-9,
      temperature: 300,
      start: "maxwell_boltzmann",
      seed: 1,
      max_events: 10000,
      area: 1,
      perimeter: 1,
      eta: 0.25,
      temperature_measured: 299.5,
      events: 100,
      pair_events: 60,
      simultaneous_events: 0,
      pair_collisions_per_disc: 30,
      equilibrated: true,
      t_equilibrated: 2,
      t_end: 10,
      ke0: 8,
      ke_end: 8,
      z: 1.5,
      z_se: 0.25,
      z_virial: 1.4,
      z_henderson: 1.6,
      species_results: [
        {
          count: 2,
          mass: 6.6e-27,
          temperature: 301,
          speed_samples: 5,
          ks_statistic: 0.5,
          ks_pvalue: 0.75,
        },
        {
          count: 2,
          mass: 6.6e-26,
          temperature: 299,
          speed_samples: 6,
          ks_statistic: 0.25,
          ks_pvalue: 0.5,
        },
      ],
      notes: ["n"],
      metadata: meta("g"),
      ...over,
    });

  it("inputs: the species list whole, the box, temperature, start, seed and events, nothing else", () => {
    expect(inputFields(gas())).toEqual({
      species: [
        { count: 2, mass: 6.6e-27 },
        { count: 2, mass: 6.6e-26 },
      ],
      radius: 1.88e-10,
      box_width: 2e-9,
      box_height: 2e-9,
      temperature: 300,
      start: "maxwell_boltzmann",
      seed: 1,
      max_events: 10000,
    });
  });

  it("summary: exactly the backend's keys, with species flattened as species.<k>.<name>", () => {
    expect(summaryFields(gas())).toEqual({
      n: 4,
      eta: 0.25,
      events: 100,
      pair_events: 60,
      simultaneous_events: 0,
      equilibrated: true,
      t_end: 10,
      ke0: 8,
      ke_end: 8,
      temperature: 299.5, // the backend's "temperature" is the response's temperature_measured
      z: 1.5,
      z_se: 0.25,
      pair_collisions_per_disc: 30,
      "species.0.temperature": 301,
      "species.0.ks_statistic": 0.5,
      "species.0.ks_pvalue": 0.75,
      "species.0.samples": 5,
      "species.1.temperature": 299,
      "species.1.ks_statistic": 0.25,
      "species.1.ks_pvalue": 0.5,
      "species.1.samples": 6,
    });
  });

  it("not equilibrated: the null statistics stay null (the backend stores None)", () => {
    const f = summaryFields(
      gas({
        equilibrated: false,
        z: null,
        z_se: null,
        species_results: [
          { speed_samples: 0, temperature: null, ks_statistic: null, ks_pvalue: null },
        ],
      }),
    );
    expect(f.z).toBeNull();
    expect(f.z_se).toBeNull();
    expect(f["species.0.temperature"]).toBeNull();
    expect(f["species.0.ks_pvalue"]).toBeNull();
    expect(f["species.0.samples"]).toBe(0);
    expect(f.equilibrated).toBe(false);
  });
});
describe("long-run orbit integrators (roadmap 4.4, slice 3): inputs and summary as stored", () => {
  // The stored inputs are `req.model_dump(exclude={"save_experiment"})` and the stored summary is
  // `summary()` in backend/src/simforge/physics/orbits/integrator_model.py:373-390: e, period and
  // `runs`, a dict keyed "<method>@<steps per orbit>" holding seven values per run (flattened with
  // dots: "runs.euler@50.n_completed"). The response also echoes the orbit's other elements, the
  // series, the paths and the checks, which are shown, not stored: none may appear here.
  const RUN = (
    method: string,
    n: number,
    o: { stop: string | null; done: number; en: number; pos?: number },
  ) => ({
    method,
    steps_per_orbit: n,
    h: 1e6 / n,
    n_steps: 3 * n,
    n_completed: o.done * n,
    stop_reason: o.stop,
    orbits_completed: o.done,
    max_position_error: o.pos ?? 1e3,
    max_abs_energy_error: o.en,
    max_abs_angular_momentum_error: 2e-9,
    max_lrl_error: 3e-7,
    orbit_ends: { orbit: [0] },
    energy_envelope: { lo: [] },
    last_orbit_path: { x: [] },
    growth: [],
  });
  const orb = (o: { en?: number; steps?: number[]; stop?: string | null } = {}) =>
    as({
      model: { id: "physics.orbits.integrators", version: "1.0.0", name: "I" },
      m1: 7.1e24,
      m2: 3.3e22,
      x0: 3.7e8,
      y0: 1.1e8,
      vx0: -180,
      vy0: 880,
      orbits: 3,
      steps_per_orbit: o.steps ?? [50, 200],
      methods: ["euler", "rk4"],
      units: { mass: "kg" },
      orbit: { mu: 4.76e14, a: 2.87e8, e: 0.355, period: 1.4e6, energy: -8.3e5, h: 1e13 },
      exact_path: { x: [1], y: [1] },
      runs: [
        RUN("euler", 50, { stop: o.stop ?? null, done: 3, en: o.en ?? 0.5 }),
        RUN("euler", 200, { stop: null, done: 3, en: 0.125 }),
        RUN("rk4", 50, { stop: "escape", done: 1, en: 1e-6, pos: 2e5 }),
        RUN("rk4", 200, { stop: null, done: 3, en: 2e-9 }),
      ],
      checks: [],
      metadata: meta("orb"),
    });

  it("inputs: the six orbit fields, orbits, and both lists kept whole (no save_experiment)", () => {
    expect(inputFields(orb())).toEqual({
      m1: 7.1e24,
      m2: 3.3e22,
      x0: 3.7e8,
      y0: 1.1e8,
      vx0: -180,
      vy0: 880,
      orbits: 3,
      steps_per_orbit: [50, 200],
      methods: ["euler", "rk4"],
    });
  });

  it("summary: e and period, then seven values per run under 'method@steps', nothing else", () => {
    const s = summaryFields(orb());
    expect(s.e).toBe(0.355);
    expect(s.period).toBe(1.4e6);
    expect(Object.keys(s).filter((k) => !k.startsWith("runs."))).toEqual(["e", "period"]);
    expect(Object.keys(s).filter((k) => k.startsWith("runs."))).toHaveLength(4 * 7);
    expect(s["runs.euler@50.n_completed"]).toBe(150); // 3 orbits x 50 steps
    expect(s["runs.euler@50.orbits_completed"]).toBe(3);
    expect(s["runs.euler@50.stop_reason"]).toBeNull();
    expect(s["runs.euler@50.max_abs_energy_error"]).toBe(0.5);
    expect(s["runs.euler@200.max_abs_energy_error"]).toBe(0.125);
    expect(s["runs.rk4@50.stop_reason"]).toBe("escape");
    expect(s["runs.rk4@50.orbits_completed"]).toBe(1);
    expect(s["runs.rk4@50.n_completed"]).toBe(50);
    expect(s["runs.rk4@50.max_position_error"]).toBe(2e5);
    expect(s["runs.rk4@200.max_abs_angular_momentum_error"]).toBe(2e-9);
    expect(s["runs.rk4@200.max_lrl_error"]).toBe(3e-7);
    expect(s["runs.rk4@200.max_abs_energy_error"]).toBe(2e-9);
  });

  it("compares two runs: a changed step list is an input change, a changed energy a number change", () => {
    const c = compareRuns(orb({ en: 0.5 }), orb({ en: 0.25, steps: [50, 100] }));
    expect(c?.inputs).toEqual([
      { field: "steps_per_orbit", reference: [50, 200], current: [50, 100] },
    ]);
    const by = Object.fromEntries((c?.summary ?? []).map((r) => [r.field, r]));
    // Hand-worked: 0.5 -> 0.25 is -0.25 and -0.25 / 0.5 = -50%.
    expect(by["runs.euler@50.max_abs_energy_error"]).toMatchObject({
      kind: "number",
      reference: 0.5,
      current: 0.25,
      absolute: -0.25,
      relative: -0.5,
    });
    expect(by["runs.rk4@50.stop_reason"]).toMatchObject({ kind: "other", equal: true });
  });
});
