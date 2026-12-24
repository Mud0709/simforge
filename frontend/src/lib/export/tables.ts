/**
 * What each model exports as CSV: one table per chart or table on screen, built from the
 * response already in the page (roadmap 1.6, D3). Values are copied as they are: nothing is
 * recomputed or rounded here. Units come from the response's own `units` map.
 */

import type {
  AdAsResponse,
  AngleSweepResponse,
  DescriptiveResponse,
  IntegratorStudyResponse,
  DiscsResponse,
  GasResponse,
  LineResponse,
  MultiplierResponse,
  ImpulseResponse,
  Nk3Response,
  OscillatorIntegratorResponse,
  OscillatorResponse,
  CleanResponse,
  ExploreResponse,
  CorrelationResponse,
  CoverageResponse,
  OlsCoverageResponse,
  OlsResponse,
  ProfileResponse,
  SeriesResponse,
  ForecastResponse,
  ForecastCoverageResponse,
  BacktestResponse,
  SharpeCoverageResponse,
  WalkForwardResponse,
  OverfitResponse,
  ProjectileResponse,
  QuadraticAngleSweepResponse,
  QuadraticDragResponse,
  ResonanceSweepResponse,
  SchoolsResponse,
  MonteCarloResponse,
  SensitivityResponse,
  SolowResponse,
  OrbitIntegratorResponse,
  PendulumResponse,
  ChargedResponse,
  FigureEightResponse,
  PiResponse,
  DragComparisonResponse,
  TwoBodyResponse,
  FoundationsCollisionsResponse,
  InterventionResponse,
  MarketResponse,
  InequalityResponse,
  FoundationsGravityResponse,
  FoundationsShmResponse,
  FoundationsDecayResponse,
  FoundationsUncertaintyResponse,
  FoundationsGraphingResponse,
  FoundationsKinematicsResponse,
} from "@/lib/api/client";
import { kitTables } from "@/lib/foundations/kit";
import { isKit } from "@/lib/foundations/kit/ids";
import type { KitResponse } from "@/lib/foundations/kit/types";
import type { Cell, Column, Table } from "./csv";

type Units = Record<string, string> | undefined;

/** A column whose unit is looked up in the response's units map under `unitKey`. */
function col(name: string, values: readonly Cell[], units: Units, unitKey: string): Column {
  const unit = units?.[unitKey];
  return unit ? { name, unit, values } : { name, values };
}

export function projectileTables(r: ProjectileResponse): Table[] {
  const { series: s, units: u } = r;
  return [
    {
      name: "trajectory",
      label: "trajectory",
      columns: [
        col("t", s.t, u, "t"),
        col("x_analytical", s.x_analytical, u, "x"),
        col("y_analytical", s.y_analytical, u, "y"),
        col("x_numerical", s.x_numerical, u, "x"),
        col("y_numerical", s.y_numerical, u, "y"),
        col("speed_numerical", s.speed_numerical, u, "speed"),
      ],
    },
    {
      name: "energy",
      label: "energy budget",
      columns: [
        col("t", s.t, u, "t"),
        col("kinetic_energy", s.kinetic_energy, u, "energy"),
        col("potential_energy", s.potential_energy, u, "energy"),
        col("drag_work", s.drag_work, u, "energy"),
      ],
    },
  ];
}

/** One table per chart. The drag-free trajectory has its own time grid (as many points,
 *  over its longer flight), so it keeps its own time column, vacuum_t, beside the drag run's. */
export function quadraticDragTables(r: QuadraticDragResponse): Table[] {
  const { series: s, units: u } = r;
  const t = col("t", s.t, u, "t");
  return [
    {
      name: "trajectory",
      label: "trajectory",
      columns: [
        t,
        col("x", s.x, u, "x"),
        col("y", s.y, u, "y"),
        col("vacuum_t", s.vacuum_t, u, "t"),
        col("vacuum_x", s.vacuum_x, u, "x"),
        col("vacuum_y", s.vacuum_y, u, "y"),
      ],
    },
    { name: "speed", label: "speed", columns: [t, col("speed", s.speed, u, "speed")] },
    {
      name: "energy",
      label: "energy budget",
      columns: [
        t,
        col("kinetic_energy", s.kinetic_energy, u, "energy"),
        col("potential_energy", s.potential_energy, u, "energy"),
        col("drag_work", s.drag_work, u, "energy"),
      ],
    },
  ];
}

/** The time series (the envelope column only when the backend sends one), and the resonance
 *  curve when the run is driven. */
export function oscillatorTables(r: OscillatorResponse): Table[] {
  const { series: s, units: u, resonance } = r;
  const tables: Table[] = [
    {
      name: "time_series",
      label: "time series",
      columns: [
        col("t", s.t, u, "t"),
        col("x", s.x, u, "x"),
        col("v", s.v, u, "v"),
        col("x_exact", s.x_exact, u, "x"),
        col("v_exact", s.v_exact, u, "v"),
        ...(s.envelope ? [col("envelope", s.envelope, u, "x")] : []),
        col("kinetic_energy", s.kinetic_energy, u, "energy"),
        col("potential_energy", s.potential_energy, u, "energy"),
        col("damping_work", s.damping_work, u, "energy"),
        col("drive_work", s.drive_work, u, "energy"),
      ],
    },
  ];
  if (resonance) {
    tables.push({
      name: "resonance",
      label: "resonance curve",
      columns: [
        col("angular_frequency", resonance.angular_frequency, u, "drive_angular_frequency"),
        col("amplitude", resonance.amplitude, u, "amplitude"),
        col("phase_lag", resonance.phase_lag, u, "phase_lag"),
      ],
    });
  }
  return tables;
}

/** The simulated points, and the exact curve on its own fine grid (the chart's dashed line). */
export function resonanceSweepTables(r: ResonanceSweepResponse): Table[] {
  const u = r.units;
  return [
    {
      name: "resonance",
      label: "simulated resonance curve",
      columns: [
        col("angular_frequency", r.angular_frequencies, u, "angular_frequency"),
        col("amplitude", r.amplitudes, u, "amplitude"),
        col("exact_amplitude", r.exact_amplitudes, u, "amplitude"),
        col("amplitude_bound", r.amplitude_bounds, u, "amplitude_bound"),
        col("phase_lag", r.phase_lags, u, "phase_lag"),
        col("exact_phase_lag", r.exact_phase_lags, u, "phase_lag"),
        col("settle_time", r.settle_times, u, "settle_time"),
      ],
    },
    {
      name: "exact_curve",
      label: "exact resonance curve",
      columns: [
        col("angular_frequency", r.resonance.angular_frequency, u, "angular_frequency"),
        col("amplitude", r.resonance.amplitude, u, "amplitude"),
        col("phase_lag", r.resonance.phase_lag, u, "phase_lag"),
      ],
    },
  ];
}

export function angleSweepTables(r: AngleSweepResponse): Table[] {
  const u = r.units;
  return [
    {
      name: "range_vs_angle",
      label: "range against angle",
      columns: [
        col("angle", r.angles_deg, u, "angle"),
        col("range", r.ranges, u, "range"),
        col("flight_time", r.flight_times, u, "flight_time"),
        col("max_height", r.max_heights, u, "max_height"),
      ],
    },
  ];
}

/** As the linear sweep, plus the exact drag-free range at the same angles. */
export function quadraticAngleSweepTables(r: QuadraticAngleSweepResponse): Table[] {
  const u = r.units;
  return [
    {
      name: "range_vs_angle",
      label: "range against angle",
      columns: [
        col("angle", r.angles_deg, u, "angle"),
        col("range", r.ranges, u, "range"),
        col("flight_time", r.flight_times, u, "flight_time"),
        col("max_height", r.max_heights, u, "max_height"),
        col("vacuum_range", r.vacuum_ranges, u, "vacuum_range"),
      ],
    },
  ];
}

export function integratorTables(r: IntegratorStudyResponse): Table[] {
  const u = r.units;
  const runs: Table[] = r.results.map((m) => {
    const of = <K extends keyof (typeof m.runs)[number]>(k: K) => m.runs.map((run) => run[k]);
    return {
      name: `runs_${m.method}`,
      label: `${m.method} runs`,
      columns: [
        col("h", of("h"), u, "h"),
        col("n_steps", of("n_steps"), u, "n_steps"),
        col("kh", of("kh"), u, "kh"),
        col("stability", of("stability"), u, "stability"),
        col("diverged", of("diverged"), u, "diverged"),
        col("max_position_error", of("max_position_error"), u, "position_error"),
        col("max_velocity_error", of("max_velocity_error"), u, "velocity_error"),
        col("final_position_error", of("final_position_error"), u, "position_error"),
        col("final_velocity_error", of("final_velocity_error"), u, "velocity_error"),
        col("in_position_fit", of("in_position_fit"), u, "in_position_fit"),
        col("in_velocity_fit", of("in_velocity_fit"), u, "in_velocity_fit"),
        col("exclusion_reason", of("exclusion_reason"), u, "exclusion_reason"),
      ],
    };
  });
  // The trajectories share no x: each is an (x, y) pair, sampled at its own step.
  const pairs: Column[] = [
    col("exact_x", r.exact_trajectory.x, u, "x"),
    col("exact_y", r.exact_trajectory.y, u, "y"),
  ];
  for (const m of r.results) {
    if (!m.trajectory) continue;
    const step = `(h = ${String(m.trajectory.h)}${u?.h ? ` ${u.h}` : ""})`;
    pairs.push(col(`${m.method}_x ${step}`, m.trajectory.x, u, "x"));
    pairs.push(col(`${m.method}_y ${step}`, m.trajectory.y, u, "y"));
  }
  return [...runs, { name: "trajectories", label: "trajectories", columns: pairs }];
}

export function oscillatorIntegratorTables(r: OscillatorIntegratorResponse): Table[] {
  const u = r.units;
  return r.results.map((m) => {
    const of = <K extends keyof (typeof m.runs)[number]>(k: K) => m.runs.map((run) => run[k]);
    return {
      name: `runs_${m.method}`,
      label: `${m.method} runs`,
      columns: [
        col("h", of("h"), u, "h"),
        col("n_steps", of("n_steps"), u, "n_steps"),
        col("theta", of("theta"), u, "theta"),
        col("diverged", of("diverged"), u, "diverged"),
        col("max_scaled_error", of("max_scaled_error"), u, "scaled_error"),
        col("max_position_error", of("max_position_error"), u, "position_error"),
        col("max_velocity_error", of("max_velocity_error"), u, "velocity_error"),
        col("in_fit", of("in_fit"), u, "in_fit"),
        col("exclusion_reason", of("exclusion_reason"), u, "exclusion_reason"),
      ],
    };
  });
}

const SOLOW_SERIES = [
  "capital",
  "output",
  "consumption",
  "investment",
  "savings_rate",
  "output_per_worker_index",
  "output_per_worker_growth",
] as const;

export function solowTables(r: SolowResponse): Table[] {
  const u = r.units;
  const columns: Column[] = [col("year", r.years, u, "years")];
  for (const path of ["baseline", "scenario"] as const) {
    for (const key of SOLOW_SERIES) columns.push(col(`${path}_${key}`, r[path][key], u, key));
  }
  return [{ name: "paths", label: "baseline and scenario paths", columns }];
}

const MULTIPLIER_SERIES = [
  "output",
  "consumption",
  "investment",
  "government_spending",
  "net_exports",
  "tax_revenue",
  "budget_balance",
] as const;

export function multiplierTables(r: MultiplierResponse): Table[] {
  const u = r.units;
  const columns: Column[] = [col("period", r.periods, u, "start_period")];
  for (const path of ["baseline", "scenario"] as const) {
    for (const key of MULTIPLIER_SERIES) columns.push(col(`${path}_${key}`, r[path][key], u, key));
  }
  columns.push(col("deviation", r.deviation, u, "output"));
  columns.push(col("budget_deviation", r.budget_deviation, u, "budget_balance"));
  const tables: Table[] = [{ name: "paths", label: "baseline and scenario paths", columns }];
  if (r.rounds.length > 0) {
    tables.push({
      name: "rounds",
      label: "rounds of spending",
      columns: [
        { name: "round", values: r.rounds.map((_, j) => j) },
        col("amount", r.rounds, u, "output"),
      ],
    });
  }
  return tables;
}

/** The baseline is identically 0 and not sent (plan D9), so no baseline columns exist. */
export function adAsTables(r: AdAsResponse): Table[] {
  const u = r.units;
  return [
    {
      name: "paths",
      label: "AD-AS paths",
      columns: [
        col("period", r.periods, u, "start_period"),
        col("output_gap", r.output_gap, u, "output_gap"),
        col("price", r.price, u, "price"),
        col("inflation", r.inflation, u, "inflation"),
        col("ad_position", r.ad_position, u, "ad_position"),
        col("sras_position", r.sras_position, u, "sras_position"),
      ],
    },
  ];
}

/** As AD-AS: the zero baselines are not sent, and the summary is not a series. */
export function nk3Tables(r: Nk3Response): Table[] {
  const u = r.units;
  return [
    {
      name: "paths",
      label: "NK paths",
      columns: [
        col("period", r.periods, u, "start_period"),
        col("output_gap", r.output_gap, u, "output_gap"),
        col("inflation_gap", r.inflation_gap, u, "inflation_gap"),
        col("rate_gap", r.rate_gap, u, "rate_gap"),
        col("unemployment_gap", r.unemployment_gap, u, "unemployment_gap"),
      ],
    },
  ];
}

/** Roadmap 3.4: the four gap responses at lags 0..H-1; the zero baselines are not sent. */
export function impulseTables(r: ImpulseResponse): Table[] {
  const u = r.units;
  return [
    {
      name: "paths",
      label: "impulse responses",
      columns: [
        col("lag", r.lags, u, "lag"),
        col("output_gap", r.output_gap, u, "output_gap"),
        col("inflation_gap", r.inflation_gap, u, "inflation_gap"),
        col("rate_gap", r.rate_gap, u, "rate_gap"),
        col("unemployment_gap", r.unemployment_gap, u, "unemployment_gap"),
      ],
    },
  ];
}

/** Roadmap 3.5: each set's four gap responses at lags 0..H-1, one column per set and gap. */
export function schoolsTables(r: SchoolsResponse): Table[] {
  const u = r.units;
  const gaps = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
  return [
    {
      name: "paths",
      label: "responses by school set",
      columns: [
        col("lag", r.lags, u, "lag"),
        ...r.schools.flatMap((s) => gaps.map((g) => col(`${s.id}.${g}`, s[g], u, g))),
      ],
    },
  ];
}

/** Roadmap 3.6: per period, each gap's estimates and exact band (no individual paths). */
export function monteCarloTables(r: MonteCarloResponse): Table[] {
  const u = r.units;
  const gaps = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
  const fields = [
    "mean",
    "sd",
    "q05",
    "q25",
    "q50",
    "q75",
    "q95",
    "exact_sd",
    "exact_lower_90",
    "exact_upper_90",
    "coverage_90",
  ] as const;
  return [
    {
      name: "bands",
      label: `Monte Carlo bands (N ${r.n_paths}, seed ${r.seed})`,
      columns: [
        col("period", r.periods, u, "period"),
        ...gaps.flatMap((g) =>
          fields.map((f) =>
            col(`${g}.${f}`, r.series[g]?.[f] ?? [], u, f === "coverage_90" ? "" : g),
          ),
        ),
      ],
    },
  ];
}

/** Roadmap 3.7: the tornado (display order) and the sweep (null where undefined). */
export function sensitivityTables(r: SensitivityResponse): Table[] {
  const t = r.tornado;
  const out = `${r.outcome} (${r.outcome_unit})`;
  return [
    {
      name: "tornado",
      label: `Tornado of ${r.outcome_label}: each parameter at (1 ± ${r.delta}) × base`,
      columns: [
        { name: "parameter", values: t.map((x) => x.parameter) },
        { name: "rank", values: t.map((x) => x.rank) },
        { name: "base_parameter_value", values: t.map((x) => x.base_parameter_value) },
        { name: "low_parameter_value", values: t.map((x) => x.low_parameter_value) },
        { name: "high_parameter_value", values: t.map((x) => x.high_parameter_value) },
        { name: `low ${out}`, values: t.map((x) => x.low ?? null) },
        { name: `high ${out}`, values: t.map((x) => x.high ?? null) },
        { name: "swing", values: t.map((x) => x.swing ?? null) },
        { name: "tied", values: t.map((x) => (x.tied ? "yes" : "no")) },
        { name: "note", values: t.map((x) => x.note ?? x.low_reason ?? x.high_reason ?? "") },
      ],
    },
    {
      name: "sweep",
      label: `Sweep of ${r.sweep_parameter} from ${r.lower} to ${r.upper}`,
      columns: [
        { name: r.sweep_parameter, values: r.sweep.values },
        { name: `computed ${out}`, values: r.sweep.outcome.map((v) => v ?? null) },
        ...(r.sweep.exact
          ? [{ name: `exact ${out}`, values: r.sweep.exact.map((v) => v ?? null) }]
          : []),
        { name: "reason", values: r.sweep.reasons.map((v) => v ?? "") },
      ],
    },
  ];
}

/** Roadmap 4.1: the event table (first rows) and the exact samples of every block. */
export function collisionsLineTables(r: LineResponse): Table[] {
  const ev = r.events;
  const u = r.units;
  const n = r.blocks.length;
  const idx = Array.from({ length: n }, (_, j) => j);
  return [
    {
      name: "events",
      label: `collisions (first ${ev.length} of ${r.events_total})`,
      columns: [
        col(
          "t",
          ev.map((e) => e.t),
          u,
          "time",
        ),
        { name: "kind", values: ev.map((e) => e.kind) },
        { name: "block", values: ev.map((e) => e.i + 1) },
        col(
          "impulse",
          ev.map((e) => e.impulse),
          u,
          "impulse",
        ),
        col(
          "dKE",
          ev.map((e) => e.dke),
          u,
          "energy",
        ),
        ...idx.map((j) =>
          col(
            `v${j + 1}_after`,
            ev.map((e) => e.v_after[j] ?? null),
            u,
            "velocity",
          ),
        ),
        col(
          "momentum",
          ev.map((e) => e.momentum),
          u,
          "momentum",
        ),
        { name: "simultaneous", values: ev.map((e) => (e.simultaneous ? "yes" : "no")) },
      ],
    },
    {
      name: "samples",
      label: "positions and velocities (exact samples)",
      columns: [
        col("t", r.samples.t, u, "time"),
        ...idx.map((j) => col(`x${j + 1}`, r.samples.x[j] ?? [], u, "position")),
        ...idx.map((j) => col(`v${j + 1}`, r.samples.v[j] ?? [], u, "velocity")),
      ],
    },
  ];
}

/** Roadmap 4.2: the event table (first rows) and the exact samples of every disc. */
export function collisionsDiscsTables(r: DiscsResponse): Table[] {
  const ev = r.events;
  const u = r.units;
  const idx = Array.from({ length: r.discs.length }, (_, j) => j);
  const comp = ["x", "y"] as const;
  return [
    {
      name: "events",
      label: `collisions (first ${ev.length} of ${r.events_total})`,
      columns: [
        col(
          "t",
          ev.map((e) => e.t),
          u,
          "time",
        ),
        { name: "kind", values: ev.map((e) => e.kind) },
        { name: "disc_i", values: ev.map((e) => e.i + 1) },
        { name: "disc_j", values: ev.map((e) => (e.j == null ? "" : e.j + 1)) },
        ...comp.map((c, a) =>
          col(
            `impulse_${c}`,
            ev.map((e) => e.impulse[a] ?? null),
            u,
            "impulse",
          ),
        ),
        col(
          "dKE",
          ev.map((e) => e.dke),
          u,
          "energy",
        ),
        ...idx.flatMap((j) =>
          comp.map((c, a) =>
            col(
              `v${c}${j + 1}_after`,
              ev.map((e) => e.v_after[j]?.[a] ?? null),
              u,
              "velocity",
            ),
          ),
        ),
        ...comp.map((c, a) =>
          col(
            `p${c}`,
            ev.map((e) => e.momentum[a] ?? null),
            u,
            "momentum",
          ),
        ),
        { name: "simultaneous", values: ev.map((e) => (e.simultaneous ? "yes" : "no")) },
      ],
    },
    {
      name: "samples",
      label: "centres and velocities (exact samples)",
      columns: [
        col("t", r.samples.t, u, "time"),
        ...idx.flatMap((j) => [
          col(`x${j + 1}`, r.samples.x[j] ?? [], u, "position"),
          col(`y${j + 1}`, r.samples.y[j] ?? [], u, "position"),
        ]),
        ...idx.flatMap((j) => [
          col(`vx${j + 1}`, r.samples.vx[j] ?? [], u, "velocity"),
          col(`vy${j + 1}`, r.samples.vy[j] ?? [], u, "velocity"),
        ]),
      ],
    },
  ];
}

/** IB Foundations P9: the field, potential and period curves, the orbit samples, or the line. */
export function foundationsGravityTables(r: FoundationsGravityResponse): Table[] {
  const u = r.units;
  const tables: Table[] = [];
  if (r.orbit_curves) {
    const c = r.orbit_curves;
    tables.push({
      name: "curves",
      label: "field, potential and period against radius (formulas)",
      columns: [
        col("r", c.r, u, "distance"),
        col("g", c.g, u, "field"),
        col("potential", c.potential, u, "potential"),
        col("period", c.period, u, "time"),
      ],
    });
  }
  if (r.samples) {
    const s = r.samples;
    tables.push({
      name: "orbit",
      label: "both bodies about the barycentre (4.3 engine: Kepler's equation at each time)",
      columns: [
        col("t", s.t, u, "time"),
        col("x1", s.x1, u, "distance"),
        col("y1", s.y1, u, "distance"),
        col("x2", s.x2, u, "distance"),
        col("y2", s.y2, u, "distance"),
      ],
    });
  }
  if (r.line_curves) {
    const l = r.line_curves;
    tables.push({
      name: "line",
      label: "resultant field (+ towards body 2) and potential on the line (formulas)",
      columns: [
        col("x", l.x, u, "distance"),
        col("g", l.g, u, "field"),
        col("potential", l.potential, u, "potential"),
      ],
    });
  }
  return tables;
}

/** IB Foundations P1: the s-t, v-t and a-t series, or the projectile's path. */
export function foundationsKinematicsTables(r: FoundationsKinematicsResponse): Table[] {
  const u = r.units;
  const tables: Table[] = [];
  if (r.line_curves) {
    const c = r.line_curves;
    tables.push({
      name: "motion",
      label: "displacement, velocity and acceleration against time (suvat formulas)",
      columns: [
        col("t", c.t, u, "time"),
        col("s", c.s, u, "displacement"),
        col("v", c.v, u, "velocity"),
        col("a", c.a, u, "acceleration"),
      ],
    });
  }
  if (r.projectile_curves) {
    const c = r.projectile_curves;
    tables.push({
      name: "path",
      label: "projectile without fluid resistance (suvat formulas)",
      columns: [
        col("t", c.t, u, "time"),
        col("x", c.x, u, "displacement"),
        col("y", c.y, u, "displacement"),
        col("vx", c.vx, u, "velocity"),
        col("vy", c.vy, u, "velocity"),
      ],
    });
    if (c.drag_t && c.drag_x && c.drag_y) {
      tables.push({
        name: "drag_path",
        label: "with linear drag (main lab's exact solution; beyond IB)",
        columns: [
          col("t", c.drag_t, u, "time"),
          col("x", c.drag_x, u, "displacement"),
          col("y", c.drag_y, u, "displacement"),
        ],
      });
    }
  }
  return tables;
}

/** IB Foundations P11 (propagation): the results as one row each, and the sample histogram. */
export function foundationsUncertaintyTables(r: FoundationsUncertaintyResponse): Table[] {
  const u = r.result;
  const rows: [string, number | null][] = [
    ["value", u.value],
    ["fractional_a", u.fractional_a ?? null],
    ["fractional_b", u.fractional_b ?? null],
    ["ib_absolute", u.ib_absolute],
    ["ib_fractional", u.ib_fractional ?? null],
    ["exact_min", u.exact_min],
    ["exact_max", u.exact_max],
    ["exact_deviation", u.exact_deviation],
    ["ib_gap", u.ib_gap],
    ["sigma_a", u.sigma_a],
    ["sigma_b", u.sigma_b],
    ["quadrature_sd", u.quadrature_sd],
    ["exact_mean", u.exact_mean],
    ["exact_sd", u.exact_sd],
    ["mc_mean", u.mc_mean],
    ["mc_sd", u.mc_sd],
    ["mc_min", u.mc_min],
    ["mc_max", u.mc_max],
  ];
  const none: Units = {};
  return [
    {
      name: "results",
      label: "IB rule and exact worst case (formulas); quadrature and exact moments; sample",
      columns: [
        col(
          "quantity",
          rows.map(([k]) => k),
          none,
          "",
        ),
        col(
          "value",
          rows.map(([, v]) => v),
          none,
          "",
        ),
      ],
    },
    {
      name: "histogram",
      label: "Monte Carlo sample histogram (random, seeded)",
      columns: [
        col("bin_low", u.histogram.edges.slice(0, -1), none, ""),
        col("bin_high", u.histogram.edges.slice(1), none, ""),
        col("count", u.histogram.counts, none, ""),
      ],
    },
  ];
}

/** IB Foundations P11 (graphing): the points and the lines. */
export function foundationsGraphingTables(r: FoundationsGraphingResponse): Table[] {
  const g = r.result;
  const p = r.parameters.points ?? [];
  const none: Units = {};
  const lines: [string, { gradient: number; intercept: number } | null | undefined][] = [
    ["least_squares", g.least_squares],
    ["max_gradient", g.max_line],
    ["min_gradient", g.min_line],
    ["fallback_max", g.fallback_max],
    ["fallback_min", g.fallback_min],
  ];
  const shown = lines.filter(([, l]) => l != null);
  return [
    {
      name: "points",
      label: "data points with y uncertainty",
      columns: [
        col(
          "x",
          p.map((q) => q.x),
          none,
          "",
        ),
        col(
          "y",
          p.map((q) => q.y),
          none,
          "",
        ),
        col(
          "delta_y",
          p.map((q) => q.delta_y),
          none,
          "",
        ),
      ],
    },
    {
      name: "lines",
      label: "straight lines y = mx + c (max/min exact through every bar, or the by-eye fallback)",
      columns: [
        col(
          "line",
          shown.map(([k]) => k),
          none,
          "",
        ),
        col(
          "gradient",
          shown.map(([, l]) => l!.gradient),
          none,
          "",
        ),
        col(
          "intercept",
          shown.map(([, l]) => l!.intercept),
          none,
          "",
        ),
      ],
    },
  ];
}

/** IB Foundations P5: x, v, a and the energies over two periods, and the engine's x. */
export function foundationsShmTables(r: FoundationsShmResponse): Table[] {
  const u = r.units;
  const c = r.curves;
  return [
    {
      name: "motion",
      label: "x, v, a and energies over two periods (formulas); x from the 2.3 engine (numerical)",
      columns: [
        col("t", c.t, u, "time"),
        col("x", c.x, u, "displacement"),
        col("v", c.v, u, "velocity"),
        col("a", c.a, u, "acceleration"),
        col("kinetic_energy", c.ek, u, "energy"),
        col("potential_energy", c.ep, u, "energy"),
        col("x_engine", c.x_engine, u, "displacement"),
      ],
    },
  ];
}

/** IB Foundations P10: the counts (display grid), the runs drawn, and the step activity. */
export function foundationsDecayTables(r: FoundationsDecayResponse): Table[] {
  const u = r.units;
  const c = r.curves;
  return [
    {
      name: "counts",
      label: "expected N (formula), pointwise 95 % band (exact binomial), mean and runs (random)",
      columns: [
        col("t", c.t, u, "time"),
        col("expected", c.expected, u, "count"),
        col("band_low", c.band_low, u, "count"),
        col("band_high", c.band_high, u, "count"),
        col("mean", c.mean, u, "count"),
        ...c.runs.map((run, i) => col(`run_${i + 1}`, run, u, "count")),
      ],
    },
    {
      name: "activity",
      label: "mean activity over each step: run 1 (random) and its expectation (formula)",
      columns: [
        col("t_mid_step", c.activity_t, u, "time"),
        col("activity_run_1", c.activity_first_run, u, "activity"),
        col("activity_expected", c.activity_expected, u, "activity"),
      ],
    },
  ];
}

/** IB Foundations P3: each body before and after, the force pulse and the 1-D frames. */
export function foundationsCollisionsTables(r: FoundationsCollisionsResponse): Table[] {
  const u = r.units;
  const b = r.bodies;
  const tables: Table[] = [
    {
      name: "bodies",
      label: "each body before and after (formulas: momentum conservation)",
      columns: [
        { name: "body", values: b.map((_, i) => i + 1) },
        col(
          "mass",
          b.map((x) => x.mass),
          u,
          "mass",
        ),
        col(
          "ux",
          b.map((x) => x.u[0] ?? 0),
          u,
          "velocity",
        ),
        col(
          "uy",
          b.map((x) => x.u[1] ?? 0),
          u,
          "velocity",
        ),
        col(
          "vx",
          b.map((x) => x.v[0] ?? 0),
          u,
          "velocity",
        ),
        col(
          "vy",
          b.map((x) => x.v[1] ?? 0),
          u,
          "velocity",
        ),
        col(
          "ke_before",
          b.map((x) => x.ke_before),
          u,
          "energy",
        ),
        col(
          "ke_after",
          b.map((x) => x.ke_after),
          u,
          "energy",
        ),
        col(
          "impulse_x",
          b.map((x) => x.impulse[0] ?? 0),
          u,
          "impulse",
        ),
        col(
          "impulse_y",
          b.map((x) => x.impulse[1] ?? 0),
          u,
          "impulse",
        ),
      ],
    },
    {
      name: "force_pulse",
      label: "force on body 2 (half-sine pulse: a modelling choice; its area is the impulse)",
      columns: [col("t", r.pulse.t, u, "time"), col("force", r.pulse.force, u, "force")],
    },
  ];
  if (r.frames) {
    tables.push({
      name: "frames",
      label: "facing edges of the two bodies (exact straight-line motion; contact at t = 0)",
      columns: [
        col("t", r.frames.t, u, "time"),
        col("x1_front", r.frames.x1, u, "position"),
        col("x2_back", r.frames.x2, u, "position"),
      ],
    });
  }
  return tables;
}

/** The pendulum: the swing, and the exact period at every release angle. */
export function pendulumTables(r: PendulumResponse): Table[] {
  const { curves: c, period_curve: p, units: u } = r;
  return [
    {
      name: "swing",
      label: "swing (exact, integrated and small-angle)",
      columns: [
        col("t", c.t, u, "time"),
        col("angle", c.theta, u, "angle"),
        col("angle_integrated", c.theta_numerical, u, "angle"),
        col("angle_small_swing_formula", c.theta_small, u, "angle"),
        col("speed", c.speed, u, "speed"),
        col("kinetic", c.kinetic, u, "energy"),
        col("potential", c.potential, u, "energy"),
      ],
    },
    {
      name: "period",
      label: "period against release angle",
      columns: [col("release_angle", p.theta0_deg, u, "angle"), col("period", p.period, u, "time")],
    },
  ];
}

/** The charged particle: its path (integrated and exact), and the same at twice the speed. */
export function chargedTables(r: ChargedResponse): Table[] {
  const { curves: c, speed_curve: s, units: u } = r;
  return [
    {
      name: "path",
      label: "path (integrated and exact)",
      columns: [
        col("t", c.t, u, "time"),
        col("x", c.x, u, "position"),
        col("y", c.y, u, "position"),
        col("vx", c.vx, u, "speed"),
        col("vy", c.vy, u, "speed"),
        col("x_exact", c.x_exact, u, "position"),
        col("y_exact", c.y_exact, u, "position"),
        col("x_twice_the_speed", c.x_fast, u, "position"),
        col("y_twice_the_speed", c.y_fast, u, "position"),
      ],
    },
    {
      name: "speeds",
      label: "radius and period against speed",
      columns: [
        col("speed", s.speed, u, "speed"),
        col("radius", s.radius, u, "position"),
        col("period", s.period, u, "time"),
      ],
    },
  ];
}

/** Three stars on one path: where each was, their energy, and the shape loop by loop. */
export function figureEightTables(r: FigureEightResponse): Table[] {
  const { curves: c, units: u } = r;
  const place = (key: "x1" | "y1" | "x2" | "y2" | "x3" | "y3") => col(key, c[key], u, "distance");
  return [
    {
      name: "stars",
      label: "stars (numerical solution)",
      columns: [
        col("t", c.t, u, "time"),
        ...(["x1", "y1", "x2", "y2", "x3", "y3"] as const).map(place),
        col("closest", c.closest, u, "distance"),
        col("kinetic", c.kinetic, u, "energy"),
        col("potential", c.potential, u, "energy"),
      ],
    },
    {
      name: "loops",
      label: "turn and shape of the eight, loop by loop",
      columns: [
        col("loop", c.loop, u, ""),
        col("turn", c.turn, u, "turn"),
        col("misfit", c.misfit, u, "misfit"),
      ],
    },
    {
      name: "perfect_eight",
      label: "the perfect figure eight",
      columns: [col("x", c.eight_x, u, "distance"), col("y", c.eight_y, u, "distance")],
    },
  ];
}

/** The two blocks: the moments on screen, with the count so far. */
export function piTables(r: PiResponse): Table[] {
  const { frames: f, units: u } = r;
  return [
    {
      name: "blocks",
      label: "blocks (exact between collisions)",
      columns: [
        col("t", f.t, u, "time"),
        col("x_small", f.x_small, u, "position"),
        col("x_big", f.x_big, u, "position"),
        col("v_small", f.v_small, u, "speed"),
        col("v_big", f.v_big, u, "speed"),
        col("collisions", f.count, u, ""),
      ],
    },
  ];
}

/** One throw in three kinds of air: the paths, the range at every angle, and the drag itself. */
export function dragComparisonTables(r: DragComparisonResponse): Table[] {
  const { flights, angles, force_curve: f, units: u } = r;
  return [
    ...flights.map((p) => ({
      name: `path_${p.air}`,
      label: `path, ${p.air === "none" ? "no air" : `${p.air} drag`} (${p.method})`,
      columns: [
        col("t", p.t, u, "time"),
        col("x", p.x, u, "distance"),
        col("y", p.y, u, "distance"),
        col("speed", p.speed, u, "speed"),
      ],
    })),
    {
      name: "range_by_angle",
      label: "range against launch angle",
      columns: [
        col("launch_angle", angles, u, "angle"),
        ...flights.map((p) => col(`range_${p.air}`, p.range_by_angle, u, "distance")),
      ],
    },
    {
      name: "drag",
      label: "drag against speed",
      columns: [
        col("speed", f.speed, u, "speed"),
        col("linear", f.linear, u, "drag"),
        col("quadratic", f.quadratic, u, "drag"),
      ],
    },
  ];
}

/** Roadmap 4.3: the exact samples of both bodies about the barycentre, and the energy split. */
export function orbitsTwoBodyTables(r: TwoBodyResponse): Table[] {
  const { samples: s, units: u } = r;
  return [
    {
      name: "samples",
      label: "orbit samples (exact: Kepler's equation solved at each time)",
      columns: [
        col("t", s.t, u, "time"),
        col("x1", s.x1, u, "position"),
        col("y1", s.y1, u, "position"),
        col("x2", s.x2, u, "position"),
        col("y2", s.y2, u, "position"),
        col("x_rel", s.x, u, "position"),
        col("y_rel", s.y, u, "position"),
        col("vx_rel", s.vx, u, "velocity"),
        col("vy_rel", s.vy, u, "velocity"),
        col("r", s.r, u, "position"),
        col("kinetic", s.kinetic, u, "energy"),
        col("potential", s.potential, u, "energy"),
        col("total_energy", s.total, u, "energy"),
        col("areal_velocity", s.areal_velocity, u, "areal_velocity"),
      ],
    },
  ];
}

/** Roadmap 4.5: the run's summary, the time blocks, and each species' speed histogram. */
export function kineticGasTables(r: GasResponse): Table[] {
  const u = r.units;
  const unit = (k: string) => u?.[k] ?? "";
  const summary: [string, Cell, string][] = [
    ["discs", r.n, ""],
    ["packing_fraction_eta", r.eta, unit("eta")],
    ["events", r.events, ""],
    ["pair_events", r.pair_events, ""],
    ["simultaneous_events", r.simultaneous_events, ""],
    ["equilibrated", r.equilibrated, ""],
    ["t_equilibrated", r.t_equilibrated ?? null, unit("time")],
    ["t_end", r.t_end, unit("time")],
    ["ke0", r.ke0, unit("energy")],
    ["ke_end", r.ke_end, unit("energy")],
    ["temperature_measured", r.temperature_measured, unit("temperature")],
    ["pair_collisions_per_disc", r.pair_collisions_per_disc, ""],
    ["z", r.z ?? null, unit("z")],
    ["z_standard_error", r.z_se ?? null, unit("z")],
    ["z_virial", r.z_virial, unit("z")],
    ["z_henderson", r.z_henderson, unit("z")],
    ...r.species_results.flatMap((sp, k): [string, Cell, string][] => [
      [`species${k + 1}_temperature`, sp.temperature ?? null, unit("temperature")],
      [`species${k + 1}_speed_samples`, sp.speed_samples, ""],
      [`species${k + 1}_ks_statistic`, sp.ks_statistic ?? null, ""],
      [`species${k + 1}_ks_pvalue`, sp.ks_pvalue ?? null, ""],
    ]),
  ];
  const b = r.blocks;
  const tables: Table[] = [
    {
      name: "summary",
      label: "run summary (time averages after equilibration; empty if not equilibrated)",
      columns: [
        { name: "quantity", values: summary.map((row) => row[0]) },
        { name: "value", values: summary.map((row) => row[1]) },
        { name: "unit", values: summary.map((row) => row[2]) },
      ],
    },
  ];
  if (b.z.length > 0) {
    tables.push({
      name: "blocks",
      label: "time blocks (Z and each species' temperature per block)",
      columns: [
        col("t_start", b.t_start, u, "time"),
        col("t_end", b.t_end, u, "time"),
        col("z", b.z, u, "z"),
        ...r.species_results.map((_, k) =>
          col(`temperature_species${k + 1}`, b.temperature[k] ?? [], u, "temperature"),
        ),
      ],
    });
  }
  r.histograms.forEach((h, k) => {
    tables.push({
      name: `speeds_species${k + 1}`,
      label: `speed histogram, species ${k + 1} (counts and expected counts per bin)`,
      columns: [
        col("speed_low", h.edges.slice(0, -1), u, "speed"),
        col("speed_high", h.edges.slice(1), u, "speed"),
        { name: "count", values: h.counts },
        { name: "expected_finite_n", values: h.finite_n },
        { name: "expected_maxwell_boltzmann", values: h.maxwell_boltzmann },
      ],
    });
  });
  return tables;
}
/** Roadmap 4.4: one summary row per (method, steps per orbit) run; errors are numerical. */
export function orbitIntegratorTables(r: OrbitIntegratorResponse): Table[] {
  const u = r.units;
  const runs = r.runs;
  return [
    {
      name: "node_summaries",
      label: "node summaries (numerical: errors against the exact orbit at the nodes)",
      columns: [
        col(
          "method",
          runs.map((o) => o.method),
          u,
          "method",
        ),
        col(
          "steps_per_orbit",
          runs.map((o) => o.steps_per_orbit),
          u,
          "steps_per_orbit",
        ),
        col(
          "orbits_completed",
          runs.map((o) => o.orbits_completed),
          u,
          "orbits_completed",
        ),
        col(
          "stop_reason",
          runs.map((o) => o.stop_reason),
          u,
          "stop_reason",
        ),
        col(
          "max_position_error",
          runs.map((o) => o.max_position_error),
          u,
          "position",
        ),
        col(
          "max_abs_energy_error",
          runs.map((o) => o.max_abs_energy_error),
          u,
          "steps_per_orbit",
        ),
        col(
          "max_abs_angular_momentum_error",
          runs.map((o) => o.max_abs_angular_momentum_error),
          u,
          "steps_per_orbit",
        ),
        col(
          "max_lrl_error",
          runs.map((o) => o.max_lrl_error),
          u,
          "lrl_error",
        ),
      ],
    },
  ];
}

/** Track A, A1: the market diagram's curves (exact closed forms on a price grid). */
export function marketTables(r: MarketResponse): Table[] {
  const { diagram: g, units: u } = r;
  return [
    {
      name: "curves",
      label: "demand, supply and revenue curves (exact: straight lines on a price grid)",
      columns: [
        col("price", g.price, u, "price"),
        col("demand_before", g.demand_before, u, "quantity"),
        col("supply_before", g.supply_before, u, "quantity"),
        col("demand_after", g.demand_after, u, "quantity"),
        col("supply_after", g.supply_after, u, "quantity"),
        col("revenue_after", g.revenue_after, u, "revenue"),
      ],
    },
  ];
}

/** Track A, E8: each group before and after the policy, and the Lorenz points (closed forms). */
export function inequalityTables(r: InequalityResponse): Table[] {
  const { groups: g, lorenz: l, units: u } = r;
  return [
    {
      name: "groups",
      label: "groups, poorest first (a rate with no income is left empty: undefined)",
      columns: [
        { name: "rank", values: g.map((x) => x.rank) },
        col(
          "income_before",
          g.map((x) => x.income_before),
          u,
          "income",
        ),
        col(
          "income_after",
          g.map((x) => x.income_after),
          u,
          "income",
        ),
        col(
          "share_before",
          g.map((x) => x.share_before),
          u,
          "share",
        ),
        col(
          "share_after",
          g.map((x) => x.share_after),
          u,
          "share",
        ),
        col(
          "tax_paid",
          g.map((x) => x.tax_paid),
          u,
          "income",
        ),
        col(
          "transfer_received",
          g.map((x) => x.transfer_received),
          u,
          "income",
        ),
        col(
          "average_tax_rate",
          g.map((x) => x.average_tax_rate ?? null),
          u,
          "rate",
        ),
        col(
          "net_rate",
          g.map((x) => x.net_rate ?? null),
          u,
          "rate",
        ),
        col(
          "marginal_tax_rate",
          g.map((x) => x.marginal_tax_rate),
          u,
          "rate",
        ),
      ],
    },
    {
      name: "lorenz",
      label: "Lorenz curve points before and after taxes and transfers",
      columns: [
        col("population", l.population, u, "population"),
        col("income_before", l.income_before, u, "share"),
        col("income_after", l.income_after, u, "share"),
      ],
    },
  ];
}

/** Track A, A3: the curves on the quantity grid, and the before and after states. */
export function interventionTables(r: InterventionResponse): Table[] {
  const { diagram: g, units: u } = r;
  const rows = Object.keys(r.before) as (keyof InterventionResponse["before"])[];
  return [
    {
      name: "curves",
      label: "demand, supply and shifted supply as prices (exact: straight lines on a grid)",
      columns: [
        col("quantity", g.quantity, u, "quantity"),
        col("demand_price", g.demand_price, u, "price"),
        col("supply_price", g.supply_price, u, "price"),
        ...(g.shifted_price ? [col("shifted_price", g.shifted_price, u, "price")] : []),
      ],
    },
    {
      name: "before_after",
      label: "free market and with the policy (exact closed forms)",
      columns: [
        { name: "variable", values: rows },
        { name: "free_market", values: rows.map((k) => r.before[k]) },
        { name: "with_policy", values: rows.map((k) => r.after[k]) },
      ],
    },
  ];
}

/** Per-column statistics only. Never the file's rows: no preview, examples or top values. */
export function profileTables(r: Pick<ProfileResponse, "columns">): Table[] {
  const cs = r.columns;
  const c = (name: string, pick: (x: (typeof cs)[number]) => Cell): Column => ({
    name,
    values: cs.map(pick),
  });
  return [
    {
      name: "column_statistics",
      label: "column statistics",
      columns: [
        c("index", (x) => x.index),
        c("name", (x) => x.name),
        c("type", (x) => x.type),
        c("inferred_type", (x) => x.inferred_type),
        c("overridden", (x) => x.overridden),
        c("missing_count", (x) => x.missing_count),
        c("missing_percent", (x) => x.missing_percent),
        c("invalid_count", (x) => x.invalid_count),
        c("invalid_percent", (x) => x.invalid_percent),
        c("valid_count", (x) => x.valid_count),
        c("numeric_count", (x) => x.numeric?.count),
        c("mean", (x) => x.numeric?.mean),
        c("std", (x) => x.numeric?.std),
        c("min", (x) => x.numeric?.min),
        c("q1", (x) => x.numeric?.q1),
        c("median", (x) => x.numeric?.median),
        c("q3", (x) => x.numeric?.q3),
        c("max", (x) => x.numeric?.max),
        c("categorical_count", (x) => x.categorical?.count),
        c("categorical_unique", (x) => x.categorical?.unique),
        c("categorical_other_count", (x) => x.categorical?.other_count),
        c("date_count", (x) => x.date?.count),
        c("date_unique", (x) => x.date?.unique),
        c("date_min", (x) => x.date?.min),
        c("date_max", (x) => x.date?.max),
        c("date_span_days", (x) => x.date?.span_days),
      ],
    },
  ];
}

/** Roadmap 5.1: what every recipe step did, then the cleaned table's column statistics. */
export function cleanTables(r: CleanResponse): Table[] {
  const log = r.recipe_log;
  return [
    {
      name: "recipe_log",
      label: "recipe log",
      columns: [
        { name: "step", values: log.map((s) => s.step) },
        { name: "op", values: log.map((s) => s.op) },
        { name: "rows_before", values: log.map((s) => s.rows_before) },
        { name: "rows_after", values: log.map((s) => s.rows_after) },
        { name: "cells_changed", values: log.map((s) => s.cells_changed) },
        { name: "note", values: log.map((s) => s.note) },
      ],
    },
    ...profileTables(r),
  ];
}

/** Roadmap 5.2: per-column statistics, the shown scatter rows and the time-plot gaps. */
export function exploreTables(r: ExploreResponse): Table[] {
  const cols = r.columns;
  const tables: Table[] = [
    {
      name: "columns",
      label: "column statistics",
      columns: [
        { name: "column", values: cols.map((c) => c.name) },
        { name: "count", values: cols.map((c) => c.summary?.count ?? 0) },
        { name: "mean", values: cols.map((c) => c.summary?.mean ?? null) },
        { name: "std", values: cols.map((c) => c.summary?.std ?? null) },
        { name: "lag1_autocorrelation", values: cols.map((c) => c.lag1) },
        { name: "lag1_pairs", values: cols.map((c) => c.lag1_pairs) },
        { name: "lag1_order", values: cols.map((c) => c.lag1_order) },
      ],
    },
    {
      name: "scatter_rows",
      label: `shown scatter rows (every k-th complete row, k = ${r.scatter.k})`,
      columns: [
        { name: "source_row", values: r.scatter.source_rows },
        ...cols.map((c, i) => ({ name: c.name, values: r.scatter.values[i] ?? [] })),
      ],
    },
  ];
  if (r.time) {
    const gaps = r.time.gaps;
    tables.push({
      name: "time_gaps",
      label: "time gaps",
      columns: [
        { name: "start", values: gaps.map((g) => g.start) },
        { name: "end", values: gaps.map((g) => g.end) },
        { name: "days", values: gaps.map((g) => g.days) },
      ],
    });
  }
  return tables;
}

/** Roadmap 5.3: one row per pair of columns, Pearson and Spearman side by side. */
export function correlationTables(r: CorrelationResponse): Table[] {
  const ps = r.pairs;
  const name = (i: number) => r.columns[i]?.name ?? String(i);
  return [
    {
      name: "pairs",
      label: "correlation by pair",
      columns: [
        { name: "column_a", values: ps.map((p) => name(p.a)) },
        { name: "column_b", values: ps.map((p) => name(p.b)) },
        { name: "n", values: ps.map((p) => p.n) },
        { name: "pearson_r", values: ps.map((p) => p.pearson.value) },
        { name: "pearson_low", values: ps.map((p) => p.pearson.interval_low) },
        { name: "pearson_high", values: ps.map((p) => p.pearson.interval_high) },
        { name: "pearson_p", values: ps.map((p) => p.pearson.p_value) },
        { name: "pearson_p_below", values: ps.map((p) => p.pearson.p_below ?? null) },
        { name: "pearson_p_label", values: ps.map((p) => p.pearson.p_label) },
        { name: "spearman_r_s", values: ps.map((p) => p.spearman.value) },
        { name: "spearman_low", values: ps.map((p) => p.spearman.interval_low) },
        { name: "spearman_high", values: ps.map((p) => p.spearman.interval_high) },
        { name: "spearman_p", values: ps.map((p) => p.spearman.p_value) },
        { name: "spearman_p_below", values: ps.map((p) => p.spearman.p_below ?? null) },
        { name: "spearman_p_label", values: ps.map((p) => p.spearman.p_label) },
      ],
    },
  ];
}

/** Roadmap 5.3: the coverage counts of each interval. */
export function coverageTables(r: CoverageResponse): Table[] {
  const rows = [
    { m: "pearson", c: r.pearson },
    ...(r.spearman ? [{ m: "spearman", c: r.spearman }] : []),
  ];
  return [
    {
      name: "coverage",
      label: "interval coverage",
      columns: [
        { name: "method", values: rows.map((x) => x.m) },
        { name: "target", values: rows.map((x) => x.c.target) },
        { name: "hits", values: rows.map((x) => x.c.hits) },
        { name: "coverage", values: rows.map((x) => x.c.coverage) },
        { name: "nominal_band_low", values: rows.map((x) => x.c.nominal_band_low) },
        { name: "nominal_band_high", values: rows.map((x) => x.c.nominal_band_high) },
        { name: "mean_estimate", values: rows.map((x) => x.c.mean_estimate) },
      ],
    },
  ];
}

/** Roadmap 5.4: coefficients (classical and each chosen HC type), the fit, Cook's and tests. */
export function olsTables(r: OlsResponse): Table[] {
  const cs = r.coefficients;
  const robust = r.robust.flatMap((hc, i) => [
    { name: `${hc}_se`, values: cs.map((c) => c.robust[i]?.se ?? null) },
    { name: `${hc}_low`, values: cs.map((c) => c.robust[i]?.interval_low ?? null) },
    { name: `${hc}_high`, values: cs.map((c) => c.robust[i]?.interval_high ?? null) },
    { name: `${hc}_p`, values: cs.map((c) => c.robust[i]?.p_value ?? null) },
    { name: `${hc}_p_below`, values: cs.map((c) => c.robust[i]?.p_below ?? null) },
  ]);
  const fit: [string, Cell][] = [
    ["n_used", r.fit.n_used],
    ["n_dropped", r.fit.n_dropped],
    ["coefficients", r.fit.p],
    ["df", r.fit.df],
    ["r2", r.fit.r2],
    ["r2_kind", r.fit.r2_kind],
    ["adj_r2", r.fit.adj_r2],
    ["f", r.fit.f],
    ["f_p", r.fit.f_p],
    ["f_p_below", r.fit.f_p_below ?? null],
    ["s", r.fit.s],
    ["condition_number", r.fit.kappa],
    ["durbin_watson", r.durbin_watson?.statistic ?? null],
    ...r.tests.flatMap((t): [string, Cell][] => [
      [t.id, t.statistic],
      [`${t.id}_p`, t.p_value],
      [`${t.id}_p_below`, t.p_below ?? null],
    ]),
  ];
  return [
    {
      name: "coefficients",
      label: "coefficients",
      columns: [
        { name: "term", values: cs.map((c) => c.name) },
        { name: "estimate", values: cs.map((c) => c.estimate) },
        { name: "se", values: cs.map((c) => c.se) },
        { name: "low", values: cs.map((c) => c.interval_low) },
        { name: "high", values: cs.map((c) => c.interval_high) },
        { name: "p", values: cs.map((c) => c.p_value) },
        { name: "p_below", values: cs.map((c) => c.p_below ?? null) },
        ...robust,
      ],
    },
    {
      name: "fit",
      label: "fit and tests",
      columns: [
        { name: "quantity", values: fit.map((f) => f[0]) },
        { name: "value", values: fit.map((f) => f[1]) },
      ],
    },
    {
      name: "cooks",
      label: "largest Cook's distances",
      columns: [
        { name: "row", values: r.cooks.map((c) => c.row) },
        { name: "cooks_distance", values: r.cooks.map((c) => c.distance) },
        { name: "leverage", values: r.cooks.map((c) => c.leverage) },
      ],
    },
  ];
}

/** Roadmap 5.5: the plotted series, the autocorrelations and the tests. */
export function seriesTables(r: SeriesResponse): Table[] {
  const p = r.plot;
  const a = r.autocorrelation;
  const lags = a.acf.map((_, i) => i + 1);
  const adf = r.stationarity.adf;
  const kpss = r.stationarity.kpss;
  const tests: [string, Cell][] = [
    ["n", r.summary.n],
    // The rolling_sd column is annualised (× √annualise) when annualise is set.
    ["window", r.summary.window],
    ["annualise", r.summary.annualise],
    ["mean", r.summary.mean],
    ["sd", r.summary.sd],
    ["ljung_box_h", r.ljung_box.h],
    ["ljung_box_q", r.ljung_box.statistic],
    ["ljung_box_df", r.ljung_box.df],
    ["ljung_box_p", r.ljung_box.p_value],
    ["ljung_box_p_below", r.ljung_box.p_below ?? null],
    ["deterministic", r.stationarity.deterministic],
    ["adf_statistic", adf?.statistic ?? null],
    ["adf_p", adf?.p_value ?? null],
    ["adf_p_below", adf?.p_below ?? null],
    ["adf_p_above", adf?.p_above ?? null],
    ["adf_lags", adf?.lags ?? null],
    ["kpss_statistic", kpss?.statistic ?? null],
    ["kpss_p", kpss?.p_value ?? null],
    ["kpss_p_bound", kpss?.p_bound ?? null],
    ["kpss_bandwidth", kpss?.bandwidth ?? null],
    ["reading", r.stationarity.reading],
  ];
  const series: Column[] = [
    { name: "position", values: p.positions },
    { name: "source_row", values: p.source_rows },
    ...(p.dates ? [{ name: "date", values: p.dates }] : []),
    { name: "value", values: p.values },
    ...(p.transformed ? [{ name: r.transform, values: p.transformed }] : []),
    { name: "rolling_sd", values: p.rolling_sd },
    ...(p.trend ? [{ name: "trend", values: p.trend }] : []),
    ...(p.seasonal ? [{ name: "seasonal", values: p.seasonal }] : []),
    ...(p.remainder ? [{ name: "remainder", values: p.remainder }] : []),
  ];
  return [
    { name: "series", label: "plotted series", columns: series },
    {
      name: "autocorrelation",
      label: "ACF and PACF",
      columns: [
        { name: "lag", values: lags },
        { name: "acf", values: a.acf },
        { name: "pacf", values: a.pacf },
        { name: "bartlett_band", values: a.bartlett_band },
        { name: "white_noise_band", values: lags.map(() => a.white_noise_band) },
      ],
    },
    {
      name: "tests",
      label: "summary and tests",
      columns: [
        { name: "quantity", values: tests.map((t) => t[0]) },
        { name: "value", values: tests.map((t) => t[1]) },
      ],
    },
  ];
}

/** Roadmap 5.4: how often each slope interval contained the true slope. */
export function olsCoverageTables(r: OlsCoverageResponse): Table[] {
  return [
    {
      name: "coverage",
      label: "slope interval coverage",
      columns: [
        { name: "method", values: r.counts.map((c) => c.method) },
        { name: "hits", values: r.counts.map((c) => c.hits) },
        { name: "coverage", values: r.counts.map((c) => c.coverage) },
        { name: "nominal_band_low", values: r.counts.map(() => r.nominal_band_low) },
        { name: "nominal_band_high", values: r.counts.map(() => r.nominal_band_high) },
      ],
    },
  ];
}

/** Roadmap 6.1: the metrics of the strategy and the benchmark, and the plotted curves. */
export function backtestTables(r: BacktestResponse): Table[] {
  const rows = [r.strategy, r.benchmark];
  const p = r.plot;
  return [
    {
      name: "metrics",
      label: "strategy and buy-and-hold metrics",
      columns: [
        { name: "series", values: ["strategy", "buy_and_hold"] },
        { name: "periods", values: rows.map((m) => m.periods) },
        { name: "total_return", values: rows.map((m) => m.total_return) },
        { name: "annual_return", values: rows.map((m) => m.annual_return) },
        { name: "volatility", values: rows.map((m) => m.volatility) },
        { name: "sharpe", values: rows.map((m) => m.sharpe) },
        { name: "max_drawdown", values: rows.map((m) => m.max_drawdown) },
        { name: "turnover_per_year", values: rows.map((m) => m.turnover) },
        { name: "exposure", values: rows.map((m) => m.exposure) },
        { name: "hit_rate", values: rows.map((m) => m.hit_rate) },
        { name: "trades", values: rows.map((m) => m.trades) },
        { name: "break_even_bps", values: rows.map((m) => m.break_even_bps) },
        { name: "break_even_status", values: rows.map((m) => m.break_even_status) },
      ],
    },
    {
      name: "curves",
      label: "plotted equity, drawdown and position",
      columns: [
        { name: "position_in_series", values: p.positions },
        { name: "source_row", values: p.source_rows },
        ...(p.dates ? [{ name: "date", values: p.dates }] : []),
        { name: "price", values: p.price },
        { name: "equity", values: p.equity },
        { name: "buy_and_hold_equity", values: p.benchmark },
        { name: "drawdown", values: p.drawdown },
        { name: "position", values: p.position },
      ],
    },
  ];
}

/** Roadmap 6.2: the folds, the out-of-sample metrics with intervals, and the joined curve. */
export function walkForwardTables(r: WalkForwardResponse): Table[] {
  const u = r.uncertainty;
  const b = u.bootstrap;
  const iv = (x: [number, number] | null | undefined, i: 0 | 1) => (x ? x[i] : null);
  const [metrics, curves] = backtestTables({
    ...r,
    strategy: r.out_of_sample,
  } as unknown as BacktestResponse) as [Table, Table];
  return [
    {
      name: "folds",
      label: "each fold: train and test periods, chosen setting, in- and out-of-sample Sharpe",
      columns: [
        { name: "fold", values: r.folds.map((f) => f.index + 1) },
        { name: "train_start", values: r.folds.map((f) => f.train_start) },
        { name: "train_end", values: r.folds.map((f) => f.train_end) },
        { name: "test_start", values: r.folds.map((f) => f.test_start) },
        { name: "test_end", values: r.folds.map((f) => f.test_end) },
        {
          name: "chosen_setting",
          values: r.folds.map((f) => JSON.stringify(r.configurations[f.chosen])),
        },
        { name: "in_sample_sharpe", values: r.folds.map((f) => f.train_sharpe) },
        { name: "out_of_sample_sharpe", values: r.folds.map((f) => f.test_sharpe) },
      ],
    },
    { ...metrics, label: "out-of-sample and buy-and-hold metrics" },
    {
      name: "sharpe_intervals",
      label: "out-of-sample Sharpe ratio: standard errors and 95% intervals",
      columns: [
        {
          name: "quantity",
          values: ["sharpe", "sharpe", "sharpe", "mean_return_x_q", "max_drawdown"],
        },
        { name: "method", values: ["lo", "mertens", "bootstrap", "bootstrap", "bootstrap"] },
        {
          name: "kind",
          values: ["asymptotic", "asymptotic", "approximate", "approximate", "illustrative"],
        },
        {
          name: "estimate",
          values: [u.sharpe, u.sharpe, u.sharpe, u.mean_return, r.out_of_sample.max_drawdown],
        },
        { name: "se", values: [u.lo_se, u.mertens_se, null, null, null] },
        {
          name: "low",
          values: [
            iv(u.lo_interval, 0),
            iv(u.mertens_interval, 0),
            iv(b.sharpe, 0),
            iv(b.mean_return, 0),
            iv(b.max_drawdown, 0),
          ],
        },
        {
          name: "high",
          values: [
            iv(u.lo_interval, 1),
            iv(u.mertens_interval, 1),
            iv(b.sharpe, 1),
            iv(b.mean_return, 1),
            iv(b.max_drawdown, 1),
          ],
        },
      ],
    },
    curves,
  ];
}

/** Roadmap 6.2: coverage of the Sharpe-ratio intervals in a simulation. */
export function sharpeCoverageTables(r: SharpeCoverageResponse): Table[] {
  return [
    {
      name: "coverage",
      label: "coverage of 95% Sharpe-ratio intervals (observed)",
      columns: [
        { name: "interval", values: r.rows.map((x) => x.row) },
        { name: "label", values: r.rows.map((x) => x.label) },
        { name: "hits", values: r.rows.map((x) => x.hits) },
        { name: "replications", values: r.rows.map(() => r.replications) },
        { name: "coverage", values: r.rows.map((x) => x.coverage) },
        { name: "limit_is_95", values: r.rows.map((x) => x.limit_is_nominal) },
        { name: "limit", values: r.rows.map((x) => x.limit ?? null) },
        { name: "band_low", values: r.rows.map((x) => x.band_low) },
        { name: "band_high", values: r.rows.map((x) => x.band_high) },
      ],
    },
  ];
}

/** Roadmap 5.6: each method's forecasts and intervals, the accuracy table and the AR. */
export function forecastTables(r: ForecastResponse): Table[] {
  const h = r.resolved.horizon;
  const steps = Array.from({ length: h }, (_, j) => j + 1);
  const forecastCols: Column[] = [{ name: "step", values: steps }];
  for (const f of r.forecasts) {
    forecastCols.push({ name: `${f.method}_point_${f.point_label}`, values: f.point });
    for (const iv of f.intervals) {
      const pct = Math.round(iv.level * 100);
      forecastCols.push({ name: `${f.method}_lower_${pct}`, values: iv.lower });
      forecastCols.push({ name: `${f.method}_upper_${pct}`, values: iv.upper });
    }
  }
  const tables: Table[] = [
    {
      name: "history",
      label: "plotted history",
      columns: [
        { name: "position", values: r.plot.positions },
        { name: "source_row", values: r.plot.source_rows },
        ...(r.plot.dates ? [{ name: "date", values: r.plot.dates }] : []),
        { name: "value", values: r.plot.values },
      ],
    },
    { name: "forecasts", label: "forecasts and intervals", columns: forecastCols },
  ];
  const ev = r.evaluation;
  if (ev) {
    const sc = ev.scores;
    tables.push({
      name: "accuracy",
      label: "rolling-origin accuracy",
      columns: [
        { name: "method", values: sc.map((s) => s.method) },
        { name: "mae", values: sc.map((s) => s.mae) },
        { name: "rmse", values: sc.map((s) => s.rmse) },
        { name: "mase", values: sc.map((s) => s.mase) },
        { name: "forecasts", values: sc.map((s) => s.forecasts) },
        { name: "failed", values: sc.map((s) => s.failed) },
        { name: "mase_dropped", values: sc.map((s) => s.mase_dropped) },
        { name: "worse_than_benchmark", values: sc.map((s) => s.worse_than_benchmark) },
      ],
    });
    tables.push({
      name: "step_mae",
      label: "MAE by steps ahead",
      columns: [
        { name: "step", values: steps },
        ...sc.map((s) => ({ name: `${s.method}_mae`, values: s.step_mae })),
      ],
    });
  }
  if (r.ar) {
    const c = r.ar.coefficients;
    tables.push({
      name: "ar",
      label: "AR coefficients",
      columns: [
        { name: "term", values: c.map((x) => x.name) },
        { name: "estimate", values: c.map((x) => x.estimate) },
        { name: "se_conditional_asymptotic", values: c.map((x) => x.se) },
      ],
    });
  }
  return tables;
}

export function forecastCoverageTables(r: ForecastCoverageResponse): Table[] {
  return [
    {
      name: "coverage",
      label: "forecast interval coverage",
      columns: [
        { name: "interval", values: r.rows.map((x) => x.row) },
        { name: "hits", values: r.rows.map((x) => x.hits) },
        { name: "coverage", values: r.rows.map((x) => x.coverage) },
        { name: "exact", values: r.rows.map((x) => x.exact) },
        { name: "band_low", values: r.rows.map((x) => x.band_low) },
        { name: "band_high", values: r.rows.map((x) => x.band_high) },
        { name: "label", values: r.rows.map((x) => x.label) },
      ],
    },
  ];
}

/** IB Foundations Q1: the data (as sent and sorted) and every statistic under both conventions. */
export function descriptiveTables(r: DescriptiveResponse): Table[] {
  const stats: [string, Cell, Cell][] = [
    ["n", r.n, r.n],
    ["mean", r.mean, r.mean],
    ["median", r.median, r.median],
    ["q1", r.ib.q1, r.interpolated.q1],
    ["q3", r.ib.q3, r.interpolated.q3],
    ["iqr", r.ib.iqr, r.interpolated.iqr],
    ["variance", r.ib.variance, r.interpolated.variance],
    ["standard_deviation", r.ib.standard_deviation, r.interpolated.standard_deviation],
    ["min", r.min, r.min],
    ["max", r.max, r.max],
    ["range", r.range, r.range],
    ["lower_fence", r.ib.lower_fence, null],
    ["upper_fence", r.ib.upper_fence, null],
  ];
  return [
    {
      name: "data",
      label: "data",
      columns: [
        { name: "value_as_sent", values: r.values },
        { name: "value_sorted", values: r.sorted_values },
      ],
    },
    {
      name: "grouped",
      label: "grouped table (lower boundary included, upper boundary not)",
      columns: [
        { name: "from", values: r.grouped.boundaries.slice(0, -1) },
        { name: "to", values: r.grouped.boundaries.slice(1) },
        { name: "midpoint", values: r.grouped.midpoints },
        { name: "frequency", values: r.grouped.frequencies },
        { name: "cumulative_frequency", values: r.grouped.cumulative.slice(1) },
      ],
    },
    {
      name: "statistics",
      label: "statistics",
      columns: [
        { name: "statistic", values: stats.map((s) => s[0]) },
        { name: "ib_convention", values: stats.map((s) => s[1]) },
        { name: "interpolated_and_sample", values: stats.map((s) => s[2]) },
      ],
    },
  ];
}

/** Roadmap 6.3-6.4: every setting's two Sharpe ratios and ranks, the shuffle null, the DSR card. */
export function overfitTables(r: OverfitResponse): Table[] {
  const rows = r.rows;
  const d = r.deflated;
  return [
    {
      name: "settings",
      label: "every setting: in- and out-of-sample Sharpe ratio (annualised) and ranks",
      columns: [
        { name: "setting", values: rows.map((x) => JSON.stringify(r.configurations[x.index])) },
        { name: "in_sample_sharpe", values: rows.map((x) => x.in_sample_sharpe) },
        { name: "out_of_sample_sharpe", values: rows.map((x) => x.out_of_sample_sharpe) },
        { name: "in_sample_rank", values: rows.map((x) => x.in_sample_rank) },
        { name: "out_of_sample_rank", values: rows.map((x) => x.out_of_sample_rank) },
      ],
    },
    {
      name: "shuffle_null",
      label: "best in-sample Sharpe ratio (annualised) of each shuffle of the in-sample returns",
      columns: [
        { name: "shuffle", values: r.null.values.map((_, i) => i + 1) },
        { name: "best_in_sample_sharpe", values: r.null.values },
      ],
    },
    {
      name: "deflated_sharpe",
      label: "PSR and DSR of the in-sample best (asymptotic, i.i.d. returns; per-period Sharpe)",
      columns: [
        {
          name: "quantity",
          values: [
            "periods",
            "sharpe_per_period",
            "skew",
            "kurtosis",
            "psr_0",
            "trials",
            "variance_of_trial_sharpes",
            "expected_max_quadrature",
            "expected_max_approx",
            "benchmark_sr0_per_period",
            "benchmark_sr0_annual",
            "dsr",
          ],
        },
        {
          name: "value",
          values: [
            d.periods,
            d.sharpe,
            d.skew,
            d.kurtosis,
            d.psr,
            d.trials,
            d.variance,
            d.expected_max,
            d.expected_max_approx,
            d.benchmark,
            d.benchmark_annual,
            d.dsr,
          ],
        },
      ],
    },
  ];
}

export type ExportableResponse =
  | KitResponse
  | OverfitResponse
  | WalkForwardResponse
  | SharpeCoverageResponse
  | ProjectileResponse
  | QuadraticDragResponse
  | OscillatorResponse
  | AngleSweepResponse
  | QuadraticAngleSweepResponse
  | IntegratorStudyResponse
  | OscillatorIntegratorResponse
  | ResonanceSweepResponse
  | LineResponse
  | DiscsResponse
  | GasResponse
  | TwoBodyResponse
  | PendulumResponse
  | ChargedResponse
  | FigureEightResponse
  | PiResponse
  | DragComparisonResponse
  | OrbitIntegratorResponse
  | FoundationsCollisionsResponse
  | MarketResponse
  | InequalityResponse
  | InterventionResponse
  | FoundationsGravityResponse
  | FoundationsShmResponse
  | FoundationsDecayResponse
  | FoundationsUncertaintyResponse
  | FoundationsGraphingResponse
  | FoundationsKinematicsResponse
  | SolowResponse
  | MultiplierResponse
  | AdAsResponse
  | Nk3Response
  | ImpulseResponse
  | SchoolsResponse
  | MonteCarloResponse
  | SensitivityResponse
  | ProfileResponse
  | CleanResponse
  | ExploreResponse
  | CorrelationResponse
  | CoverageResponse
  | OlsResponse
  | OlsCoverageResponse
  | SeriesResponse
  | ForecastResponse
  | ForecastCoverageResponse
  | BacktestResponse
  | DescriptiveResponse;

/** The CSV tables for any model's response, chosen by its model id ([] if unknown). */
export function exportTables(response: ExportableResponse): Table[] {
  switch (response.model.id) {
    case "physics.projectile":
      return projectileTables(response as ProjectileResponse);
    case "physics.projectile.quadratic_drag":
      return quadraticDragTables(response as QuadraticDragResponse);
    case "physics.oscillator":
      return oscillatorTables(response as OscillatorResponse);
    case "physics.projectile.angle_sweep":
      return angleSweepTables(response as AngleSweepResponse);
    case "physics.projectile.quadratic_angle_sweep":
      return quadraticAngleSweepTables(response as QuadraticAngleSweepResponse);
    case "physics.projectile.integrators":
      return integratorTables(response as IntegratorStudyResponse);
    case "physics.oscillator.integrators":
      return oscillatorIntegratorTables(response as OscillatorIntegratorResponse);
    case "physics.oscillator.resonance_sweep":
      return resonanceSweepTables(response as ResonanceSweepResponse);
    case "physics.collisions.line":
      return collisionsLineTables(response as LineResponse);
    case "physics.collisions.discs":
      return collisionsDiscsTables(response as DiscsResponse);
    case "physics.kinetic.gas":
      return kineticGasTables(response as GasResponse);
    case "physics.pendulum":
      return pendulumTables(response as PendulumResponse);
    case "physics.charged_particle":
      return chargedTables(response as ChargedResponse);
    case "physics.three_body.figure_eight":
      return figureEightTables(response as FigureEightResponse);
    case "physics.collisions.pi":
      return piTables(response as PiResponse);
    case "physics.projectile.drag_comparison":
      return dragComparisonTables(response as DragComparisonResponse);
    case "physics.orbits.two_body":
      return orbitsTwoBodyTables(response as TwoBodyResponse);
    case "physics.orbits.integrators":
      return orbitIntegratorTables(response as OrbitIntegratorResponse);
    case "physics.foundations.collisions":
      return foundationsCollisionsTables(response as FoundationsCollisionsResponse);
    case "physics.foundations.gravity":
      return foundationsGravityTables(response as FoundationsGravityResponse);
    case "physics.foundations.shm":
      return foundationsShmTables(response as FoundationsShmResponse);
    case "physics.foundations.decay":
      return foundationsDecayTables(response as FoundationsDecayResponse);
    case "physics.foundations.uncertainty":
      return foundationsUncertaintyTables(response as FoundationsUncertaintyResponse);
    case "physics.foundations.graphing":
      return foundationsGraphingTables(response as FoundationsGraphingResponse);
    case "physics.foundations.kinematics":
      return foundationsKinematicsTables(response as FoundationsKinematicsResponse);
    case "economy.solow":
      return solowTables(response as SolowResponse);
    case "economy.multiplier":
      return multiplierTables(response as MultiplierResponse);
    case "economy.ad_as":
      return adAsTables(response as AdAsResponse);
    case "economy.nk3":
      return nk3Tables(response as Nk3Response);
    case "economy.nk3.impulse_responses":
      return impulseTables(response as ImpulseResponse);
    case "economy.nk3.schools":
      return schoolsTables(response as SchoolsResponse);
    case "economy.nk3.monte_carlo":
      return monteCarloTables(response as MonteCarloResponse);
    case "economy.nk3.sensitivity":
      return sensitivityTables(response as SensitivityResponse);
    case "economy.foundations.market":
      return marketTables(response as MarketResponse);
    case "economy.foundations.inequality":
      return inequalityTables(response as InequalityResponse);
    case "economy.foundations.intervention":
      return interventionTables(response as InterventionResponse);
    case "quant.dataset_profile":
      return profileTables(response as ProfileResponse);
    case "quant.data.clean":
      return cleanTables(response as CleanResponse);
    case "quant.data.explore":
      return exploreTables(response as ExploreResponse);
    case "quant.stats.correlation":
      return correlationTables(response as CorrelationResponse);
    case "quant.stats.correlation.coverage":
      return coverageTables(response as CoverageResponse);
    case "quant.stats.ols":
      return olsTables(response as OlsResponse);
    case "quant.stats.ols.coverage":
      return olsCoverageTables(response as OlsCoverageResponse);
    case "quant.series.analyse":
      return seriesTables(response as SeriesResponse);
    case "quant.series.forecast":
      return forecastTables(response as ForecastResponse);
    case "quant.series.forecast.coverage":
      return forecastCoverageTables(response as ForecastCoverageResponse);
    case "quant.backtest.run":
      return backtestTables(response as BacktestResponse);
    case "quant.backtest.walk_forward":
      return walkForwardTables(response as WalkForwardResponse);
    case "quant.backtest.overfit":
      return overfitTables(response as OverfitResponse);
    case "quant.backtest.walk_forward.coverage":
      return sharpeCoverageTables(response as SharpeCoverageResponse);
    case "quant.foundations.descriptive":
      return descriptiveTables(response as DescriptiveResponse);
    default:
      return isKit(response) ? kitTables(response) : [];
  }
}
