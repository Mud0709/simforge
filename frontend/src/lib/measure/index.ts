/**
 * "Measure it, then graph it": simulated readings of a run, as a student would take them in class.
 * The model gives the true value; a made-up random error, whose size the page states, is added to
 * each reading. The readings are never a model result and never real data, and the page says both.
 */
import type { ModelResponse } from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import { inputFields } from "@/lib/reference/compare";
import type { Fields } from "@/lib/reference/compare";
import { setupPath } from "@/lib/share/setup";

export interface Row {
  /** The setting changed between rows, and the readings taken there. */
  setting: number;
  readings: readonly number[];
}

export interface Measurement {
  /** Rows belong together only while this stays the same: every other setting of the run. */
  key: string;
  setting: { name: string; label: string; unit: string; value: number };
  /** The value being measured, and one reading's typical error (standard deviation). */
  truth: number;
  scatter: number;
  /** The smallest step the instrument shows. */
  step: number;
  reading: { label: string; unit: string };
  button: string;
  how: string;
  /** What goes on the axes, how the readings become it, and what the gradient then tells. */
  x: { label: string; of: (setting: number) => number };
  y: { label: string; of: (mean: number) => number; slope: (mean: number) => number };
  gradient: string;
}

export const REPEATS = 5;
/** The graph page needs 3 points; 5 make a line worth trusting. */
export const ENOUGH = 3;
/** The most points the graph page takes. */
export const MOST = 50;

const others = (f: Fields, name: string) =>
  JSON.stringify(Object.entries(f).filter(([key]) => key !== name));

function pendulum(r: ModelResponse, name: string, length: number, period: number): Measurement {
  return {
    key: r.model.id + others(inputFields(r), name),
    setting: { name, label: "Length", unit: "m", value: length },
    truth: 10 * period,
    scatter: 0.1,
    step: 0.01,
    reading: { label: "10 swings", unit: "s" },
    button: "Time 10 swings, five times",
    how: "Each time gets a made-up stopwatch error, typically 0.1 s.",
    x: { label: "Length L (m)", of: (l) => l },
    y: { label: "T² (s²)", of: (t) => (t / 10) ** 2, slope: (t) => (2 * t) / 100 },
    gradient:
      "T² = (4π² ÷ g) × L, so the gradient is 4π² ÷ g. Divide 4π² by it to get g. Big swings take " +
      "longer than this formula says, so keep the angle small.",
  };
}

/** What can be measured on this run, or null. */
export function measurementOf(r: ModelResponse): Measurement | null {
  if (isModelResponse(r, "physics.pendulum"))
    return pendulum(r, "length", r.length!, r.pendulum.period);
  if (isModelResponse(r, "physics.foundations.shm") && r.setup.kind === "pendulum")
    return pendulum(r, "setup.length", r.setup.length!, r.shm.period_exact ?? r.shm.period);
  if (isModelResponse(r, "physics.foundations.springs") && r.parameters.situation === "hang")
    return {
      key: r.model.id + others(inputFields(r), "mass"),
      setting: { name: "mass", label: "Mass", unit: "kg", value: r.parameters.mass! },
      truth: 100 * r.result.extension,
      scatter: 0.1,
      step: 0.1,
      reading: { label: "Stretch", unit: "cm" },
      button: "Measure the stretch, five times",
      how: "Each reading gets a made-up ruler error, typically 1 mm.",
      x: { label: "Weight mg (N)", of: (m) => m * r.parameters.gravity! },
      y: { label: "Stretch (m)", of: (cm) => cm / 100, slope: () => 0.01 },
      gradient:
        "Stretch = weight ÷ k, so the gradient is 1 ÷ k. Divide 1 by it to get the spring constant.",
    };
  return null;
}

/** A draw from the standard normal distribution (Box–Muller). */
function normal(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/** Five readings, rounded to what the instrument shows and never below zero. */
export function takeReadings(m: Measurement, random: () => number = Math.random): number[] {
  const digits = Math.round(-Math.log10(m.step));
  return Array.from({ length: REPEATS }, () =>
    Number(Math.max(0, m.truth + m.scatter * normal(random)).toFixed(digits)),
  );
}

export interface Point {
  x: number;
  y: number;
  delta_y: number;
}

/**
 * One row as a point on the graph. The uncertainty of the mean is half the range of the repeats,
 * the IB rule, and at least one step of the instrument. It is carried to y by the slope of y there,
 * which is an approximation for small uncertainties.
 */
export function pointOf(m: Measurement, { setting, readings }: Row): Point {
  const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
  const half = Math.max((Math.max(...readings) - Math.min(...readings)) / 2, m.step);
  const round = (v: number, sig: number) => Number(v.toPrecision(sig));
  return {
    x: round(m.x.of(setting), 4),
    y: round(m.y.of(mean), 4),
    delta_y: round(m.y.slope(mean) * half, 2),
  };
}

/** A new row at its place in the table; measuring the same setting again replaces it. */
export const withRow = (rows: readonly Row[], row: Row): Row[] =>
  [...rows.filter((r) => r.setting !== row.setting), row].sort((a, b) => a.setting - b.setting);

/** The graph page with these points filled in. */
export const graphPath = (m: Measurement, rows: readonly Row[]): string | null =>
  setupPath({
    model: "physics.foundations.graphing",
    inputs: { points: rows.map((row) => pointOf(m, row)) },
  });
