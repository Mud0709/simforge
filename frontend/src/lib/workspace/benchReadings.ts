/**
 * The key numbers of the pages that answer with one study (`Bench`): the sweeps, the New
 * Keynesian studies and the Quant pages. As in `readings.ts`, the first is the number the page's
 * question is about, and all are read from the response.
 */
import type { ModelResponse } from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import { NK3_FIELDS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import type { Reading, Readings } from "./readings";

const WIDTH_R = "The width of the interval for r";
const WIDTH_SLOPE = "The width of the interval for the slope";
const WIDTH_ROBUST = "The width of the robust interval for the slope";
type Interval = { interval_low: number | null; interval_high: number | null };
const width = (i: Interval | undefined) =>
  i?.interval_low == null || i.interval_high == null ? "none" : i.interval_high - i.interval_low;

const share = (label: string, v: number | null | undefined): Reading => ({
  label,
  value: v == null ? null : 100 * v,
  unit: "%",
});

const peak = (series: readonly number[]) =>
  series.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);

/** A gap by its size and side, so "biggest" is compared by size and never by sign. */
const gap = (label: string, v: number, unit: string, from = "normal"): Reading => ({
  label,
  value: Math.abs(v),
  unit: v === 0 ? unit : `${unit} ${v > 0 ? "above" : "below"} ${from}`,
});

/** After a lasting shock a series heads for a new level, so its half-life is half the way there. */
const halfWay = (
  label: string,
  name: string,
  m: { steady_state: number; half_life: number | null },
) => ({
  id: label,
  label: m.steady_state === 0 ? label : `Time for ${name} to get halfway to its new level`,
  value: m.half_life,
  unit: "periods",
});

const SIMULATED = "Counted in the simulation";

/** Coverage pages: how often the interval on trial held the truth, against its promise. */
const coverage = (label: string, got: number | undefined, promised: number, n: number) => ({
  items: [
    share(label, got),
    share("What they promise", promised),
    { label: "Samples drawn", value: n.toLocaleString("en") },
  ],
  how: SIMULATED,
});

export function benchReadings(r: ModelResponse): Readings | null {
  if (
    isModelResponse(r, "physics.projectile.angle_sweep") ||
    isModelResponse(r, "physics.projectile.quadratic_angle_sweep")
  )
    return {
      items: [
        { label: "Best angle", value: r.best_angle_deg, unit: "°" },
        { label: "Range at that angle", value: r.best_range, unit: "m" },
        { label: "Best angle with no air", value: r.vacuum_best_angle_deg, unit: "°" },
        { label: "Range with no air", value: r.vacuum_best_range, unit: "m" },
      ],
      how: isModelResponse(r, "physics.projectile.angle_sweep")
        ? "From exact formulas; the best angle is found by searching them"
        : "From the numerical solver (no air: exact formula)",
    };
  if (isModelResponse(r, "physics.oscillator.resonance_sweep"))
    return {
      items: [
        { label: "Best push rate", value: r.peak.angular_frequency, unit: "rad/s" },
        { label: "Biggest swing", value: r.peak.amplitude, unit: "m" },
        { label: "Best push rate (formula)", value: r.peak.exact_angular_frequency, unit: "rad/s" },
        { label: "Biggest swing (formula)", value: r.peak.exact_amplitude, unit: "m" },
      ],
      how: "From the numerical solver, beside the exact formula",
    };
  if (isModelResponse(r, "economy.nk3.impulse_responses")) {
    const { output_gap: x, inflation_gap: pi } = r.summary;
    return {
      items: [
        halfWay("Time for output's gap to halve", "output", x),
        // From the series: the summary's peak is the furthest from the long-run level, which a
        // lasting shock moves away from zero.
        gap("Biggest output gap", peak(r.output_gap), "%"),
        halfWay("Time for inflation's gap to halve", "inflation", pi),
        gap("Biggest inflation gap", peak(r.inflation_gap), "points", "target"),
      ],
      how: "Computed step by step for a shock of size 1 (small gaps read as percent)",
    };
  }
  if (isModelResponse(r, "economy.nk3.schools"))
    return {
      items: r.schools.map((s) =>
        gap(`Biggest output gap, ${s.name.replace(/ \(.*$/, "")}`, peak(s.output_gap), "%"),
      ),
      how: "Computed step by step for a shock of size 1 (small gaps read as percent)",
    };
  if (isModelResponse(r, "economy.nk3.sensitivity")) {
    const top = r.tornado.find((t) => t.rank === 1);
    return {
      items: [
        { label: r.outcome_label, value: r.base_value ?? "undefined" },
        { label: "Setting that matters most", value: top ? NK3_NAME[top.parameter] : null },
        { label: "How far it moves the outcome", value: top?.swing },
      ],
      how: `Computed by moving each setting ${formatSig(100 * r.delta)}% down and up`,
    };
  }
  if (isModelResponse(r, "quant.data.clean"))
    return {
      items: [
        { label: "Rows left", value: String(r.n_rows) },
        { label: "Rows read", value: String(r.n_rows_in) },
        { label: "Cells still empty", value: String(r.missing_cells) },
      ],
      how: "Counted from the cleaned table",
    };
  if (isModelResponse(r, "quant.data.explore"))
    return {
      items: [
        ...r.columns.slice(0, 4).map((c) => ({
          label: `Link to the next row, ${short(c.name)}`,
          value: c.lag1 ?? "unknown",
        })),
      ],
      how: "Lag-1 autocorrelation: near 1, neighbours are alike; near 0, no straight-line link",
    };
  if (isModelResponse(r, "quant.stats.correlation")) {
    const best = [...r.pairs]
      .filter((p) => p.pearson.value !== null)
      .sort((a, b) => Math.abs(b.pearson.value!) - Math.abs(a.pearson.value!))[0];
    if (!best) return null;
    const name = (i: number) => short(r.columns[i]?.name ?? "");
    return {
      items: [
        { label: "r of the closest pair", value: best.pearson.value },
        { label: "Between", value: `${name(best.a)} and ${name(best.b)}` },
        { label: "Rows used", value: String(best.n) },
      ],
      how: "Calculated from your rows",
      about: { confidence: WIDTH_R },
      spoken: [{ label: WIDTH_R, value: width(best.pearson) }],
    };
  }
  if (isModelResponse(r, "quant.stats.correlation.coverage"))
    return coverage(
      "Intervals that held the true r",
      r.pearson.coverage,
      r.confidence,
      r.replications,
    );
  if (isModelResponse(r, "quant.stats.ols")) {
    const slope = r.coefficients[r.intercept ? 1 : 0];
    return {
      items: [
        share("Share of the ups and downs explained, R²", r.fit.r2),
        { label: `Slope for ${short(slope?.name ?? "")}`, value: slope?.estimate },
        ...(r.intercept ? [{ label: "Intercept", value: r.coefficients[0]?.estimate }] : []),
        { label: "Rows used", value: String(r.fit.n_used) },
      ],
      how: "Least-squares fit to your rows",
      about: { confidence: WIDTH_SLOPE, robust: WIDTH_ROBUST },
      spoken: [
        { label: WIDTH_SLOPE, value: width(slope) },
        { label: WIDTH_ROBUST, value: width(slope?.robust[0]) },
      ],
    };
  }
  if (isModelResponse(r, "quant.stats.ols.coverage"))
    return {
      items: [
        share(
          "Usual error bars that held the true slope",
          r.counts.find((c) => c.method === "classical")?.coverage,
        ),
        share("Robust ones (HC3) that held it", r.counts.find((c) => c.method === "HC3")?.coverage),
        share("What both promise", r.confidence),
        { label: "Samples drawn", value: r.replications.toLocaleString("en") },
      ],
      how: SIMULATED,
    };
  if (isModelResponse(r, "quant.series.analyse"))
    return {
      items: [
        { label: "Link to the next value", value: r.autocorrelation?.acf[0] ?? "unknown" },
        { label: "Mean", value: r.summary.mean },
        { label: "Standard deviation", value: r.summary.sd },
        { label: "Values", value: String(r.summary.n) },
      ],
      how: "Calculated from the series, after the change you chose",
    };
  if (isModelResponse(r, "quant.series.forecast")) {
    const scores = (r.evaluation?.scores ?? []).filter((s) => s.failed === 0 && s.mae !== null);
    const best = [...scores].sort((a, b) => a.mae! - b.mae!)[0];
    const bench = scores.find((s) => s.method === r.evaluation?.benchmark);
    return {
      items: [
        { label: "Average miss, best method", value: best?.mae ?? "not tested" },
        { label: "Best method", value: best ? METHOD[best.method] : null },
        { label: "Average miss, simple method", value: bench?.mae ?? "not tested" },
        { label: "Points in the past tested", value: String(r.evaluation?.origins.length ?? 0) },
      ],
      how: "Each method forecast past values it wasn't shown",
    };
  }
  if (isModelResponse(r, "quant.series.forecast.coverage"))
    return coverage(
      "Intervals that caught the future",
      r.rows.find((x) => x.row === (r.scenario === "random_walk" ? "naive" : "ar1_fitted"))
        ?.coverage,
      r.level,
      r.replications,
    );
  if (isModelResponse(r, "quant.backtest.run"))
    return {
      items: [
        share("The rule's total return", r.strategy.total_return),
        share("Return from simply holding", r.benchmark.total_return),
        share("Biggest fall from a peak (drawdown)", r.strategy.max_drawdown),
        { label: "Sharpe ratio (return for its ups and downs)", value: r.strategy.sharpe },
      ],
      how: "Calculated from one stretch of prices",
    };
  if (isModelResponse(r, "quant.backtest.walk_forward"))
    return {
      items: [
        share("Return on prices it never saw", r.out_of_sample.total_return),
        share("Return from simply holding", r.benchmark.total_return),
        { label: "Sharpe ratio (return for its ups and downs)", value: r.out_of_sample.sharpe },
        share("Biggest fall from a peak (drawdown)", r.out_of_sample.max_drawdown),
      ],
      how: "Calculated only from prices after each training stretch",
    };
  if (isModelResponse(r, "quant.backtest.walk_forward.coverage"))
    return coverage(
      "Intervals that held the true Sharpe ratio",
      r.rows.find((x) => x.row === "lo")?.coverage,
      0.95,
      r.replications,
    );
  if (isModelResponse(r, "quant.backtest.overfit"))
    return {
      items: [
        share(
          "Shuffled prices that did as well",
          r.null.p_value === null ? null : r.null.exceed / r.null.reps,
        ),
        { label: "Best Sharpe ratio when picked", value: r.best.in_sample_sharpe },
        { label: "Its Sharpe ratio on later prices", value: r.best.out_of_sample_sharpe },
        { label: "Settings tried", value: String(r.resolved.trials) },
      ],
      how: "Sharpe ratio: return divided by its ups and downs, scaled to a year",
    };
  return null;
}

/** A column's name from someone's file, cut to fit a label. */
const short = (name: string) => (name.length > 18 ? `${name.slice(0, 17)}…` : name || "no name");

/** A setting by the name its own field has. */
const NK3_NAME: Record<string, string> = {
  ...Object.fromEntries(NK3_FIELDS.map((f) => [f.name, f.label])),
  persistence: "Persistence ρ",
};

const METHOD: Record<string, string> = {
  mean: "the average",
  naive: "last value",
  seasonal_naive: "last season",
  drift: "straight line",
  ar: "AR model",
};
