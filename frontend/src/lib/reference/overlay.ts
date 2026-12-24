/**
 * What a reference run draws on each chart (roadmap 1.6, D7). Each model's curves are kept as
 * named series with units, taken from the response's own `units` map, so a later step could
 * match series across models by name and unit. For now a reference is drawn only over runs
 * of the same model (`overlayFor`). Values are copied as they are, never recomputed.
 */

import type { Data } from "plotly.js";

import type { ModelResponse } from "@/lib/api/client";
import { type ModelId, isModelResponse } from "@/lib/api/models";

/** The legend entry every reference curve shares. */
export const REFERENCE_TRACE_NAME = "reference run";
/** The same, when the curves are those of the run made just before this one. */
export const PREVIOUS_TRACE_NAME = "last run";

/** One axis of a curve: what it is, its unit (when the model gives one), its values. */
export interface Axis {
  name: string;
  unit?: string;
  values: number[];
}

/** One curve of the reference run. */
export interface NamedSeries {
  label: string;
  x: Axis;
  y: Axis;
  /** Set when the curve is from the previous run, not from a pinned reference. */
  previous?: true;
}

/** The reference's curves for each chart of its model, by chart id. */
export type ChartSeries = Partial<Record<string, NamedSeries[]>>;

type Units = Record<string, string> | undefined;

function axis(name: string, values: number[], units: Units, unitKey: string): Axis {
  const unit = units?.[unitKey];
  return unit ? { name, unit, values } : { name, values };
}

/** Pairs of (x, y) with a missing y (a diverged run, say) left out. */
function present(xs: number[], ys: (number | null)[]): [number[], number[]] {
  const keep = ys.map((y, i) => [xs[i], y] as const).filter(([, y]) => y !== null);
  return [keep.map(([x]) => x as number), keep.map(([, y]) => y as number)];
}

/** Every curve the reference can draw, by chart id; {} for a model without charts to overlay. */
export function referenceSeries(r: ModelResponse): ChartSeries {
  if (isModelResponse(r, "physics.projectile")) {
    const { series: s, units: u } = r;
    const t = axis("t", s.t, u, "t");
    return {
      // What the reference's solver computed, like its energies below (the exact curve depends
      // on the physical inputs alone, so it would hide a change of solver or tolerance).
      trajectory: [
        {
          label: "numerical trajectory",
          x: axis("x_numerical", s.x_numerical, u, "x"),
          y: axis("y_numerical", s.y_numerical, u, "y"),
        },
      ],
      energy: [
        { label: "kinetic energy", x: t, y: axis("kinetic_energy", s.kinetic_energy, u, "energy") },
        {
          label: "potential energy",
          x: t,
          y: axis("potential_energy", s.potential_energy, u, "energy"),
        },
        { label: "work against drag", x: t, y: axis("drag_work", s.drag_work, u, "energy") },
      ],
    };
  }
  if (isModelResponse(r, "physics.projectile.quadratic_drag")) {
    const { series: s, units: u } = r;
    const t = axis("t", s.t, u, "t");
    return {
      // The solver's curve, as for the linear model; the drag-free curve depends on the
      // physical inputs alone.
      trajectory: [
        { label: "numerical trajectory", x: axis("x", s.x, u, "x"), y: axis("y", s.y, u, "y") },
      ],
      speed: [{ label: "speed", x: t, y: axis("speed", s.speed, u, "speed") }],
      energy: [
        { label: "kinetic energy", x: t, y: axis("kinetic_energy", s.kinetic_energy, u, "energy") },
        {
          label: "potential energy",
          x: t,
          y: axis("potential_energy", s.potential_energy, u, "energy"),
        },
        { label: "work against drag", x: t, y: axis("drag_work", s.drag_work, u, "energy") },
      ],
    };
  }
  if (isModelResponse(r, "physics.oscillator")) {
    // The solver's curves; the exact curve and envelope depend on the physical inputs alone.
    const { series: s, units: u } = r;
    const t = axis("t", s.t, u, "t");
    const energy = (
      label: string,
      key: "kinetic_energy" | "potential_energy" | "damping_work" | "drive_work",
    ) => ({
      label,
      x: t,
      y: axis(key, s[key], u, "energy"),
    });
    return {
      displacement: [{ label: "numerical displacement", x: t, y: axis("x", s.x, u, "x") }],
      energy: [
        energy("kinetic energy", "kinetic_energy"),
        energy("potential energy", "potential_energy"),
        energy("work done against damping", "damping_work"),
        energy("work done by the drive", "drive_work"),
      ],
    };
  }
  if (isModelResponse(r, "physics.projectile.angle_sweep")) {
    const u = r.units;
    return {
      range: [
        {
          label: "range",
          x: axis("angle", r.angles_deg, u, "angle"),
          y: axis("range", r.ranges, u, "range"),
        },
      ],
    };
  }
  if (isModelResponse(r, "physics.projectile.quadratic_angle_sweep")) {
    // The computed curve only: the drag-free one depends on the physical inputs alone.
    const u = r.units;
    return {
      range: [
        {
          label: "range",
          x: axis("angle", r.angles_deg, u, "angle"),
          y: axis("range", r.ranges, u, "range"),
        },
      ],
    };
  }
  if (isModelResponse(r, "physics.projectile.integrators")) {
    const u = r.units;
    const errors = (q: "position" | "velocity"): NamedSeries[] =>
      r.results.map((m) => {
        const [h, e] = present(
          m.runs.map((run) => run.h),
          m.runs.map((run) => run[`max_${q}_error`]),
        );
        return {
          label: m.name,
          x: axis("h", h, u, "h"),
          y: axis(`max_${q}_error`, e, u, `${q}_error`),
        };
      });
    return {
      position_error: errors("position"),
      velocity_error: errors("velocity"),
      trajectories: [
        {
          label: "exact trajectory",
          x: axis("x", r.exact_trajectory.x, u, "x"),
          y: axis("y", r.exact_trajectory.y, u, "y"),
        },
      ],
    };
  }
  if (isModelResponse(r, "economy.solow")) {
    const u = r.units;
    const years = axis("year", r.years, u, "years");
    const paths = (key: "capital" | "consumption" | "output_per_worker_index"): NamedSeries[] =>
      (["baseline", "scenario"] as const).map((path) => ({
        label: path,
        x: years,
        y: axis(key, r[path][key], u, key),
      }));
    return {
      capital: paths("capital"),
      consumption: paths("consumption"),
      output_per_worker: paths("output_per_worker_index"),
    };
  }
  if (isModelResponse(r, "economy.multiplier")) {
    const u = r.units;
    const periods = axis("period", r.periods, u, "start_period");
    const paths = (key: "output" | "budget_balance"): NamedSeries[] =>
      (["baseline", "scenario"] as const).map((path) => ({
        label: path,
        x: periods,
        y: axis(key, r[path][key], u, key),
      }));
    return {
      output: paths("output"),
      deviation: [
        { label: "deviation", x: periods, y: axis("deviation", r.deviation, u, "output") },
      ],
      budget_balance: paths("budget_balance"),
    };
  }
  if (isModelResponse(r, "economy.ad_as")) {
    const u = r.units;
    const periods = axis("period", r.periods, u, "start_period");
    const one = (label: string, key: "output_gap" | "price" | "inflation"): NamedSeries[] => [
      { label, x: periods, y: axis(key, r[key], u, key) },
    ];
    return {
      output_gap: one("output gap", "output_gap"),
      price: one("price", "price"),
      inflation: one("inflation", "inflation"),
    };
  }
  if (isModelResponse(r, "economy.nk3")) {
    const u = r.units;
    const periods = axis("period", r.periods, u, "start_period");
    const key = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
    return Object.fromEntries(
      key.map((k) => [k, [{ label: k.replace("_", " "), x: periods, y: axis(k, r[k], u, k) }]]),
    );
  }
  // No overlay for the 1-D collisions (4.1, plan slice 3): a reference run's blocks need not
  // match this run's in number or order, so its position lines would not mean the same thing.
  // No overlay for the discs (4.2) for the same reason: a reference run's discs need not match
  // this run's, and 2-D runs are chaotic, so its paths would not mean the same thing.
  // No overlay for the IB market lab (Track A, A1): its diagram already draws the market before
  // the shifts as the baseline, and a reference run's curves would add a third pair of lines.
  // The same for the IB intervention lab (A3): its diagram already shows the free market beside
  // the policy, and every number is compared with a reference run in the table.
  // No overlay for the IB inequality lab (Track A, E8): its chart already draws the Lorenz curve
  // before and after the policy, and the Gini values are compared in the table.
  // No overlay for the pendulum, the charged particle, the π collisions or the drag comparison:
  // each already draws the prediction or the other kinds of air it is compared with.
  // None for the three stars: the picture already draws the perfect figure eight behind them.
  // No overlay for the two-body orbits (4.3): the run is itself the exact solution of the
  // model (Kepler's equation solved at each sample), so there is nothing to compare it with.
  // No overlay for the IB Foundations collisions (Track A2): each run is one exact collision,
  // compared with a reference run in the table, not as curves. The same for IB Foundations
  // gravity (P9) and SHM (P5): the curves are closed forms of the inputs (SHM's engine x is
  // already drawn beside its closed form in the animation). The same for kinematics (P1): the
  // graphs are the suvat formulas of the inputs. None for radioactive decay (P10) either: its
  // chart already draws the expected curve, the band and several runs, and another run's random
  // curves would add noise, not a comparison (the table compares the numbers). None for
  // uncertainties and graphing (P11): each run is a calculation on the inputs, compared with a
  // reference run in the table.
  // No overlay for the impulse responses, the schools, the Monte Carlo or the sensitivity study (3.4-3.7: panels beside the
  // Workspace, which has no reference run), the dataset profile (compared in a table) or the resonance sweep (plan D13,
  // decision 17: its panel sits beside the Workspace, which has no reference run).
  return {};
}

/**
 * The curves to compare with on a chart of `modelId`: the pinned reference's, or with none
 * pinned those of the run before this one, or {} if neither is from this model.
 */
export function overlayFor(
  reference: ModelResponse | null | undefined,
  modelId: ModelId,
  previous?: ModelResponse | null,
): ChartSeries {
  if (reference) return isModelResponse(reference, modelId) ? referenceSeries(reference) : {};
  if (!previous || !isModelResponse(previous, modelId)) return {};
  return Object.fromEntries(
    Object.entries(referenceSeries(previous)).map(([chart, curves]) => [
      chart,
      curves?.map((c) => ({ ...c, previous: true as const })),
    ]),
  );
}

const FADED = "#94a3b8";

/**
 * Plotly traces for a chart's reference curves: faded, dashed, one shared legend entry.
 * Put them first in the chart's data, so the current run's curves are drawn on top.
 */
export function referenceTraces(series: readonly NamedSeries[] | undefined): Data[] {
  return (series ?? []).map((s, i) => ({
    x: s.x.values,
    y: s.y.values,
    // The label goes through `text`, never into the template, so it is shown as plain text.
    text: s.x.values.map(() => s.label),
    hovertemplate: `%{text}<br>(%{x}, %{y})<extra>${s.previous ? PREVIOUS_TRACE_NAME : REFERENCE_TRACE_NAME}</extra>`,
    name: s.previous ? PREVIOUS_TRACE_NAME : REFERENCE_TRACE_NAME,
    legendgroup: "reference",
    showlegend: i === 0,
    mode: "lines",
    opacity: 0.55,
    line: { color: FADED, width: 2, dash: "dash" },
  }));
}
