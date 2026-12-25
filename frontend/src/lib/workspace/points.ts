/**
 * The places on a graph that an answer talks about. Each entry ties a phrase of the answer to a
 * point of a line already drawn, so the mark is always on the data and a number in the sentence
 * ("in year 42") is the number that is marked. A phrase the answer doesn't use, or a line the
 * graph doesn't have, gives no mark.
 */
import type { Data } from "plotly.js";

import type { ModelId } from "@/lib/api/models";
import { KIT } from "@/lib/foundations/kit";
import type { KitId } from "@/lib/foundations/kit/types";

type Value = number | string;
interface Line {
  /** The number (or name) caught by the phrase's first group. */
  said: number;
  words: RegExpExecArray;
  x: readonly Value[];
  y: readonly Value[];
  data: readonly Data[];
}
export interface Rule {
  /** How the graph's title starts. */
  chart: string;
  phrase: RegExp;
  /** How the line's name starts; "$1" is the phrase's first group. */
  trace: string;
  /** Which point of the line, by index; a fraction lies between two samples. */
  at: (line: Line) => number;
}

/** A place on a graph that the answer mentions. */
export interface Mark {
  /** Where the phrase ends in the answer: marks are lettered in reading order. */
  after: number;
  /** Tells apart two marks of one phrase. */
  nth: number;
  x: Value;
  y: Value;
  /** The line's own axis, on a graph that stacks several. */
  yaxis: string;
  /** On a bar: the side its end is on. The letter goes there and the bar needs no dot. */
  bar?: "left" | "right" | "up" | "down";
  /** The graph draws this point as a dot already, in the colour its legend gives. */
  drawn?: boolean;
}

const extreme = (y: readonly Value[], score: (v: number) => number) =>
  y.reduce<number>((best, v, i) => (score(Number(v)) > score(Number(y[best])) ? i : best), 0);
const nearest = (x: readonly Value[], to: number) => extreme(x, (v) => -Math.abs(v - to));
/** The value at an index, or part of the way to the next one. */
const read = (vs: readonly Value[], i: number): Value | undefined => {
  const [a, b] = [vs[Math.floor(i)], vs[Math.ceil(i)]];
  return typeof a === "number" && typeof b === "number" ? a + (b - a) * (i % 1) : a;
};

const first = () => 0;
const last = ({ x }: Line) => x.length - 1;
const highest = ({ y }: Line) => extreme(y, (v) => v);
const lowest = ({ y }: Line) => extreme(y, (v) => -v);
/** Furthest from zero, for a gap. */
const furthest = ({ y }: Line) => extreme(y, Math.abs);
/** Where the sentence says: "in year 42". */
const said = ({ x, said: v }: Line) => nearest(x, v);
/** The same, between two samples of a smooth line. */
const between = ({ x, said: v }: Line) => {
  const i = Math.max(
    1,
    x.map(Number).findIndex((at) => at >= v),
  );
  const [a, b] = [Number(x[i - 1]), Number(x[i])];
  return i - 1 + (v - a) / (b - a);
};
/** The sentence's number of periods after the furthest point. */
const saidAfterPeak = (l: Line) => nearest(l.x, Number(l.x[furthest(l)]) + l.said);
/** The nth top of a wave. */
const top =
  (n: number) =>
  ({ y }: Line) => {
    const tops = y.flatMap((v, i) =>
      (i === 0 || v > y[i - 1]!) && i < y.length - 1 && v >= y[i + 1]! ? [i] : [],
    );
    return tops[n] ?? -1;
  };
/** The highest point of another line, read at the same x. */
const bestOf = (name: string) => (l: Line) => {
  const other = l.data.find((t) => named(t).startsWith(name));
  return other ? extreme(values(other).y, (v) => v) : -1;
};

/** The total, in a bar graph of each body and the two together. */
const total = ({ x }: Line) => x.indexOf("Total");
/** The bar of the setting whose symbol the sentence gives. */
const setting = ({ y, words }: Line) =>
  y.findIndex((name) => String(name).replace(" (tied)", "").endsWith(` ${words[1]}`));
/** The end of a band drawn as its upper edge out and its lower edge back. */
const bandEnd = ({ x }: Line) => x.length / 2 - 1;

const SHOCK = "With the shock";
const GAP = "Output gap x";
const INFLATION = "Inflation gap";
const TRUTH = "How often each interval contained the truth";
const SEEN = "Observed in the simulation";
const EQUITY = "Equity";
const RANGE = "Range against launch angle";
const PATH = "Trajectory";
const equity: Rule[] = [
  { chart: EQUITY, phrase: /it (?:made|lost) [\d.,]+%/, trace: "The rule", at: last },
  {
    chart: EQUITY,
    phrase: /holding (?:made|lost) [\d.,]+%/,
    trace: "Simply holding",
    at: last,
  },
];
const angles: Rule[] = [
  { chart: RANGE, phrase: /^About [\d.]+°/, trace: "Best angle", at: first },
  {
    chart: RANGE,
    phrase: /With no air [^.]*?be [\d.]+°/,
    trace: "Best angle, no air",
    at: first,
  },
];

const RULES: { [K in ModelId]?: readonly Rule[] } = {
  "economy.solow": [
    // The first year in which the two lines differ.
    {
      chart: "Consumption per effective worker",
      phrase: /straight away|consume more at first/,
      trace: "Saves",
      at: ({ y, data }) => {
        const same = values(data.find((t) => named(t).startsWith("Saving stays"))!).y;
        return y.findIndex((v, i) => Math.abs(Number(v) / Number(same[i]) - 1) > 1e-9);
      },
    },
    {
      chart: "Consumption per effective worker",
      phrase: /(?:ahead in|from|In) year (\d+)/,
      trace: "Saves",
      at: said,
    },
    {
      chart: "Consumption per effective worker",
      phrase: /the gain levels off/,
      trace: "Saves",
      at: last,
    },
  ],
  "economy.multiplier": [
    { chart: "Output Y", phrase: /in period (\d+)/, trace: "With the change", at: said },
    { chart: "Output Y", phrase: /[Bb]y period (\d+)/, trace: "With the change", at: said },
    {
      chart: "Output Y",
      phrase: /adds up to about .*? a period/,
      trace: "With the change",
      at: last,
    },
    {
      chart: "Change in output",
      phrase: /adds up to about .*? a period/,
      trace: "Change in output",
      at: last,
    },
  ],
  "economy.ad_as": [
    { chart: GAP, phrase: /in period (\d+)/, trace: SHOCK, at: said },
    { chart: GAP, phrase: /by period (\d+)/, trace: SHOCK, at: said },
    {
      chart: "Price level",
      phrase: /in prices, which end up about [^.]*?[\d.]*\d%? \w+/,
      trace: SHOCK,
      at: last,
    },
  ],
  "economy.nk3": [
    { chart: GAP, phrase: /normal by period (\d+)/, trace: SHOCK, at: said },
    { chart: GAP, phrase: /Output got to about .*? in period (\d+)/, trace: SHOCK, at: said },
    { chart: INFLATION, phrase: /normal by period (\d+)/, trace: SHOCK, at: said },
    {
      chart: INFLATION,
      phrase: /inflation to about [\d.]+ .*? target(?: in period \d+)?/,
      trace: SHOCK,
      at: furthest,
    },
    { chart: INFLATION, phrase: /Inflation settles at about .*? target/, trace: SHOCK, at: last },
    {
      chart: "Real-rate gap",
      phrase: /real interest rate by up to [\d.]+ percentage points?/,
      trace: SHOCK,
      at: furthest,
    },
  ],
  "economy.nk3.impulse_responses": [
    {
      chart: "Output gap response",
      phrase: /Output gets to about .*? (?:above|below) normal/,
      trace: SHOCK,
      at: furthest,
    },
    {
      chart: "Output gap response",
      phrase: /Output gets to about .*? takes (\d+) periods?/,
      trace: SHOCK,
      at: saidAfterPeak,
    },
    {
      chart: "Inflation gap response",
      phrase: /Inflation gets to about .*? target/,
      trace: SHOCK,
      at: furthest,
    },
    {
      chart: "Inflation gap response",
      phrase: /Inflation gets to about .*? takes (\d+) periods? to fall to half that/,
      trace: SHOCK,
      at: saidAfterPeak,
    },
  ],
  "economy.nk3.schools": [
    {
      chart: GAP,
      phrase: /Output gets to about .*? with the (.+?) assumptions/,
      trace: "$1",
      at: furthest,
    },
    {
      chart: GAP,
      phrase: /Output gets to about .*? against about \S+ with the (.+?) ones/,
      trace: "$1",
      at: furthest,
    },
    {
      chart: GAP,
      phrase: /have output getting to about \S+ (?:above|below) normal/,
      trace: "New Classical",
      at: furthest,
    },
    {
      chart: INFLATION,
      phrase: /Inflation gets to about .*? with the (.+?) assumptions/,
      trace: "$1",
      at: furthest,
    },
    {
      chart: INFLATION,
      phrase: /Inflation gets to about .*? against about \S+ with the (.+?) ones/,
      trace: "$1",
      at: furthest,
    },
  ],
  "economy.nk3.sensitivity": [
    {
      chart: "Tornado",
      phrase: /Moving (\S+) from \S+ to \S+ takes .*? from \S*\d/,
      trace: "Setting lowered",
      at: setting,
    },
    {
      chart: "Tornado",
      phrase: /Moving (\S+) from \S+ to \S+ takes .*? from \S+ to \S*\d[^.]*/,
      trace: "Setting raised",
      at: setting,
    },
  ],
  "economy.nk3.monte_carlo": [
    { chart: GAP, phrase: /either way/, trace: "9 in 10 futures (exact)", at: last },
    { chart: GAP, phrase: /either way/, trace: "9 in 10 futures (exact, lower)", at: last },
  ],
  "economy.foundations.inequality": [
    {
      chart: "Lorenz curve",
      phrase: /share of income goes from [\d.]+%/,
      trace: "Before",
      at: () => 1,
    },
    {
      chart: "Lorenz curve",
      phrase: /share of income goes from [\d.]+% to [\d.]+%/,
      trace: "After",
      at: () => 1,
    },
  ],
  "economy.foundations.intervention": [
    {
      chart: "Demand and supply",
      phrase: /Buyers pay \$?[\d.,]+ (?:more|less)/,
      trace: "Price buyers pay",
      at: (l) => (/more/.test(l.words[0]) ? highest(l) : lowest(l)),
    },
    {
      chart: "Demand and supply",
      phrase: /sellers (?:keep|get) \$?[\d.,]+ (?:more|less)/,
      trace: "Price buyers pay",
      at: (l) => (/less/.test(l.words[0]) ? lowest(l) : highest(l)),
    },
  ],
  "economy.foundations.market": [
    { chart: "Demand and supply", phrase: /from \$?[\d.,]*\d/, trace: "Equilibrium", at: first },
    {
      chart: "Demand and supply",
      phrase: /from \$?[\d.,]+ to \$?[\d.,]*\d/,
      trace: "Equilibrium",
      at: () => 1,
    },
  ],
  "physics.foundations.collisions": [
    { chart: "Kinetic energy", phrase: /[\d.,]+ J before/, trace: "Before", at: total },
    { chart: "Kinetic energy", phrase: /[\d.,]+ J after/, trace: "After", at: total },
  ],
  "physics.foundations.decay": [
    {
      chart: "Nuclei left",
      phrase: /true value is ([\d.]*\d)/,
      trace: "Expected number",
      at: between,
    },
  ],
  "physics.foundations.graphing": [
    { chart: "Data, error bars", phrase: /between [\d.]+/, trace: "Minimum-gradient", at: last },
    {
      chart: "Data, error bars",
      phrase: /between [\d.]+ and [\d.]*\d/,
      trace: "Maximum-gradient",
      at: last,
    },
  ],
  "physics.foundations.gravity": [
    { chart: "Field strength", phrase: /At this orbit/, trace: "This orbit", at: first },
    { chart: "Kepler", phrase: /once round every [\d.,]+ \w+/, trace: "This orbit", at: first },
  ],
  "physics.foundations.kinematics": [
    {
      chart: "Displacement, velocity",
      phrase: /for an instant at ([\d.]*\d) s/,
      trace: "v (m/s)",
      at: between,
    },
    {
      chart: "Displacement, velocity",
      phrase: /the displacement, [^ ]+ m/,
      trace: "s (m)",
      at: last,
    },
  ],
  "physics.foundations.shm": [
    {
      chart: "Displacement, velocity",
      phrase: /set the period, ([\d.]*\d) s/,
      trace: "x (m)",
      at: between,
    },
  ],
  "physics.foundations.uncertainty": [
    {
      chart: "Where the results land",
      phrase: /either way/,
      trace: "Range from the IB",
      at: first,
    },
    { chart: "Where the results land", phrase: /either way/, trace: "Range from the IB", at: last },
  ],
  "physics.pendulum": [
    {
      chart: "Time for one swing",
      phrase: /one swing takes [\d.]+ s/,
      trace: "This swing",
      at: first,
    },
  ],
  "physics.charged_particle": [
    {
      chart: "Radius against speed",
      phrase: /radius [\d.]+ \S+/,
      trace: "This particle",
      at: first,
    },
    {
      chart: "Time for one circle",
      phrase: / in [\d.]+ \S*s\b/,
      trace: "This particle",
      at: first,
    },
  ],
  "physics.three_body.figure_eight": [
    {
      chart: "Distance from a figure eight",
      phrase: /for (\d+) loops?, then left it/,
      trace: "Furthest star",
      at: said,
    },
    {
      chart: "How far the figure eight has turned",
      phrase: /turned [\d.]+° \w+/,
      trace: "Turn of the eight",
      at: last,
    },
  ],
  "physics.collisions.pi": [
    { chart: "Collisions so far", phrase: /collide [\d,]+ times/, trace: "Collisions", at: last },
  ],
  "physics.projectile.drag_comparison": [
    {
      chart: RANGE,
      phrase: /[\d.]+ m away if drag grows with speed/,
      trace: "This throw, drag grows with speed",
      at: first,
    },
    {
      chart: RANGE,
      phrase: /[\d.]+ m away if it grows with speed squared/,
      trace: "This throw, drag grows with speed squared",
      at: first,
    },
  ],
  "physics.orbits.two_body": [
    { chart: "Separation r", phrase: /the farthest point/, trace: "Distance apart", at: highest },
    { chart: "Separation r", phrase: /than the closest/, trace: "Distance apart", at: lowest },
  ],
  "physics.oscillator": [
    {
      chart: "Displacement against time",
      phrase: /as big as the one before/,
      trace: "Displacement",
      at: top(0),
    },
    {
      chart: "Displacement against time",
      phrase: /as big as the one before/,
      trace: "Displacement",
      at: top(1),
    },
  ],
  "physics.oscillator.integrators": [
    {
      chart: "Energy drift",
      phrase: /RK4 (?:lost .*? of its energy|ended closer, .*? off)/,
      trace: "RK4",
      at: bandEnd,
    },
    {
      chart: "Energy drift",
      phrase: /ended with .*? its starting energy/,
      trace: "Euler",
      at: bandEnd,
    },
  ],
  "physics.oscillator.resonance_sweep": [
    {
      chart: "Simulated resonance curve",
      phrase: /swings most when you push .*?(?: each side)/,
      trace: "Biggest swing",
      at: first,
    },
    {
      chart: "Simulated resonance curve",
      phrase: /only move it [^ ]+ m/,
      trace: "From the formula",
      at: first,
    },
  ],
  "physics.projectile.quadratic_drag": [
    { chart: PATH, phrase: /it landed [\d.,]+ m away/, trace: "With air", at: last },
    { chart: PATH, phrase: /instead of [\d.,]+ m/, trace: "With no air", at: last },
  ],
  "physics.projectile.angle_sweep": angles,
  "physics.projectile.quadratic_angle_sweep": angles,
  "quant.backtest.run": equity,
  "quant.backtest.walk_forward": equity,
  "quant.backtest.overfit": [
    {
      chart: "Sharpe ratio",
      phrase: /^The best rule/,
      trace: "Prices used to pick it",
      at: highest,
    },
    {
      chart: "Sharpe ratio",
      phrase: /On the later prices it .*? on average/,
      trace: "Later prices",
      at: bestOf("Prices used to pick it"),
    },
  ],
  "quant.backtest.walk_forward.coverage": [
    { chart: TRUTH, phrase: /true value in ([\d.]*\d)%/, trace: SEEN, at: said },
  ],
  "quant.stats.correlation.coverage": [
    { chart: TRUTH, phrase: /true correlation in ([\d.]*\d)%/, trace: SEEN, at: said },
    { chart: TRUTH, phrase: /, with ([\d.]*\d)%/, trace: SEEN, at: said },
  ],
  "quant.series.forecast.coverage": [
    { chart: TRUTH, phrase: /the future in ([\d.]*\d)%/, trace: SEEN, at: said },
    { chart: TRUTH, phrase: /it caught ([\d.]*\d)%/, trace: SEEN, at: said },
  ],
  "quant.stats.ols.coverage": [
    { chart: TRUTH, phrase: /true slope in ([\d.]*\d)%/, trace: SEEN, at: said },
    { chart: TRUTH, phrase: /, with ([\d.]*\d)%/, trace: SEEN, at: said },
  ],
  "quant.foundations.descriptive": [
    {
      chart: "Box plot",
      phrase: /([\d.−-]*\d) stands out/,
      trace: "outliers",
      at: said,
    },
  ],
};

const named = (t: Data) => (t as { name?: string }).name ?? "";
const values = (t: Data) => t as unknown as { x: readonly Value[]; y: readonly Value[] };

/**
 * A landing worked out as −1e-15 m is on the ground. Plotly would leave it out, as being outside
 * an axis that starts at 0.
 */
const atZero = (v: Value | undefined, line: readonly Value[]) =>
  typeof v === "number" && Math.abs(v) < 1e-9 * Math.max(...line.map((w) => Math.abs(Number(w))))
    ? 0
    : v;

/** Where a bar of a grouped bar graph ends. Its place among the names is given by number. */
function barEnd(line: Data, data: readonly Data[], i: number): Partial<Mark> {
  const isBar = (t: Data) => (t as { type?: string }).type === "bar";
  if (!isBar(line)) return {};
  const { x, y } = values(line);
  const { orientation, base = 0 } = line as { orientation?: string; base?: number };
  const group = data.filter(isBar);
  // Plotly gives a group 0.8 of the space between two names.
  const place = i + (0.8 / group.length) * (group.indexOf(line) - (group.length - 1) / 2);
  const [long, across] = orientation === "h" ? [Number(x[i]), true] : [Number(y[i]), false];
  return across
    ? { x: base + long, y: place, bar: long < 0 ? "left" : "right" }
    : { x: place, y: base + long, bar: long < 0 ? "down" : "up" };
}

/** The marks for one graph: the answer's phrases that this graph can show. */
export function marksFor(
  model: string,
  answer: string,
  title: string,
  data: readonly Data[],
): Mark[] {
  const marks: Mark[] = [];
  for (const rule of RULES[model as ModelId] ?? KIT[model as KitId]?.marks ?? []) {
    if (!title.startsWith(rule.chart)) continue;
    const words = rule.phrase.exec(answer);
    if (!words) continue;
    const name = rule.trace.replace("$1", words[1] ?? "");
    const line = data.find((t) => named(t).startsWith(name));
    const { x, y } = line ? values(line) : { x: undefined, y: undefined };
    const { yaxis = "y" } = (line ?? {}) as { yaxis?: string };
    if (!Array.isArray(x) || !Array.isArray(y) || x.length === 0) continue;
    const i = rule.at({ said: Number(words[1]?.replace("−", "-")), words, x, y, data });
    const [px, py] = [atZero(read(x, i), x), atZero(read(y, i), y)];
    if (px === undefined || py === undefined || i < 0) continue;
    const after = words.index + words[0].length;
    const mark = { after, nth: marks.filter((m) => m.after === after).length, yaxis };
    const drawn = (line as { mode?: string }).mode === "markers" && { drawn: true };
    marks.push({ ...mark, x: px, y: py, ...drawn, ...barEnd(line!, data, i) });
  }
  return marks;
}
