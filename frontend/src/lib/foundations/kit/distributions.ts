/** IB Foundations Q3: the binomial and normal distributions, met by chance (Maths AA 4.8-4.9). */
import type { Data } from "plotly.js";

import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { count, num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, distinct, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.distributions"];
const S = "DistributionsRequest";
export const OUTSIDE = "#93a3b8";
const binomial = (v: FormValues) => v.kind === "binomial";
const normal = (v: FormValues) => v.kind === "normal";

/** "4 to 6 successes", "exactly 5 successes" or "between 162 and 178". */
export function range({ parameters: p }: R): string {
  if (p.kind === "normal") {
    const [low, high] = distinct([p.low!, p.high!]);
    return `between ${low} and ${high}`;
  }
  return p.least === p.most
    ? `on exactly ${count(p.least!, "success", "successes")}`
    : `on ${p.least} to ${p.most} successes`;
}

/** The most tries the page allows. */
const MOST_TRIES = 1e5;
/** Tries needed for about ten hits and ten misses, from which on the share settles steadily. */
const ENOUGH = 10;

function asPercent(v: number, sig: number): string {
  if (v > 0 && v < 1e-6) return "less than 0.0001%";
  if (v < 1 && v > 1 - 1e-6) return "more than 99.9999%";
  return `${num(100 * v, sig)}%`;
}

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const [share, exact] = distinct([r.share, r.probability], asPercent);
  const start = `After ${p.tries!.toLocaleString("en")} tries, ${share} landed ${range(run)}`;
  const rarer = Math.min(r.probability, 1 - r.probability);
  if (rarer < 1e-12)
    return `${start}. The formula says that is ${rarer === 0 ? "" : "practically "}${r.probability > 0.5 ? "certain" : "impossible"} (${exact}), so luck has nothing to even out here.`;
  if (rarer * p.tries! < ENOUGH) {
    const need = ENOUGH / rarer;
    const unit = 10 ** Math.floor(Math.log10(need));
    const when =
      need > MOST_TRIES
        ? "It would take more tries than this page allows."
        : `Luck starts to even out after about ${(Math.ceil(need / unit) * unit).toLocaleString("en")} tries.`;
    return `${start}, and the exact chance is ${exact}. Luck still rules here: ${p.tries!.toLocaleString("en")} tries are too few to show a chance like that well. ${when}`;
  }
  const off = Math.max(r.probability - r.band_low, r.band_high - r.probability);
  return `${start}, and the exact chance is ${exact}. Luck never evens out completely, but with this many tries the share is within ${num(100 * off, 2)} percentage points of the exact chance at least 95% of the time. To halve that gap you need about four times as many tries.`;
}

/** Bars of the tries, with what was expected drawn over them. */
function bars(run: R): Data[] {
  const { parameters: p, result: r, lines } = run;
  const line = (id: string) => lines.find((l) => l.id === id)!;
  const [tries, exact] = [line("tries"), line("exact")];
  const width = r.bar_edges.slice(1).map((e, i) => e - r.bar_edges[i]!);
  const drawn: Data[] = [
    {
      type: "bar",
      name: tries.label,
      x: tries.x,
      y: tries.y,
      width: width.map((w) => w * (p.kind === "normal" ? 1 : 0.8)),
      marker: {
        color: r.in_range ? r.in_range.map((is) => (is ? COLOURS.blue : OUTSIDE)) : OUTSIDE,
      },
    },
  ];
  // On a phone more than a few dozen dots would run together.
  if (p.kind === "normal" || exact.x.length > 40)
    drawn.push({
      x: exact.x,
      y: exact.y,
      name: exact.label,
      mode: "lines",
      line: { color: COLOURS.orange },
    });
  else
    drawn.push({
      x: exact.x,
      y: exact.y,
      name: exact.label,
      mode: "markers",
      marker: { color: COLOURS.orange, size: 9 },
    });
  return drawn;
}

/** The exact curve's height at x, between two of its points. */
function heightAt(x: readonly number[], y: readonly number[], at: number): number {
  const i = x.findIndex((v) => v >= at);
  if (i < 0 || (i === 0 && x[0] !== at)) return 0;
  if (i === 0) return y[0]!;
  return y[i - 1]! + ((y[i]! - y[i - 1]!) * (at - x[i - 1]!)) / (x[i]! - x[i - 1]!);
}

/** The area under the exact curve over the chosen range. */
function area({ parameters: p, lines }: R): Data[] {
  const { x, y } = lines.find((l) => l.id === "exact")!;
  const low = Math.max(p.low!, x[0]!);
  const high = Math.min(p.high!, x.at(-1)!);
  if (low >= high) return [];
  const inside = x.flatMap((v, i) => (v > low && v < high ? [[v, y[i]!] as const] : []));
  const top = [[low, heightAt(x, y, low)], ...inside, [high, heightAt(x, y, high)]];
  return [
    {
      x: [low, ...top.map((q) => q[0]!), high],
      y: [0, ...top.map((q) => q[1]!), 0],
      name: "Your range",
      mode: "lines",
      fill: "toself",
      fillcolor: "rgba(37, 99, 235, 0.35)",
      line: { width: 0 },
      hoverinfo: "skip",
    },
  ];
}

export const distributions: KitModule<R> = {
  groups: [
    {
      legend: "What you repeat",
      fields: [
        choice(
          S,
          "kind",
          "One try",
          {
            binomial: "Binomial: count successes",
            normal: "Normal: measure",
          },
          "Count how often something happens, or measure something.",
        ),
        {
          field: spec(S, "trials", "Trials in each try, n", "", {
            slider: { min: 1, max: 50, step: 1 },
            letter: "n",
            plain: "How many times you do it before you count, such as 10 coin flips.",
          }),
          when: binomial,
        },
        {
          field: spec(S, "chance", "Chance of success, p", "", {
            slider: { min: 0, max: 1, step: 0.05 },
            choices: [
              { label: "Coin", value: 0.5 },
              { label: "Guess 1 in 4", value: 0.25 },
            ],
            letter: "p",
            plain: "How likely one trial is to succeed. 0 is never, 1 is always.",
          }),
          when: binomial,
        },
        {
          field: spec(S, "mean", "Mean, μ", "", {
            slider: { min: 100, max: 220, step: 1 },
            letter: "μ",
            plain: "The middle: where most values are.",
          }),
          when: normal,
        },
        {
          field: spec(S, "spread", "Standard deviation, σ", "", {
            slider: { min: 1, max: 30, step: 0.5 },
            letter: "σ",
            plain: "How far values usually are from the middle.",
          }),
          when: normal,
        },
      ],
    },
    {
      legend: "The range you count",
      fields: [
        {
          field: spec(S, "least", "From", "successes", {
            slider: { min: 0, max: 50, step: 1 },
            plain: "The smallest count you are interested in.",
          }),
          when: binomial,
        },
        {
          field: spec(S, "most", "To", "successes", {
            slider: { min: 0, max: 50, step: 1 },
            plain: "The largest count you are interested in.",
          }),
          when: binomial,
        },
        {
          field: spec(S, "low", "From", "", {
            slider: null,
            plain: "The smallest value you are interested in.",
          }),
          when: normal,
        },
        {
          field: spec(S, "high", "To", "", {
            slider: null,
            plain: "The largest value you are interested in.",
          }),
          when: normal,
        },
      ],
    },
    {
      legend: "Luck",
      fields: [
        spec(S, "tries", "Number of tries", "", {
          slider: null,
          plain: "How many times you repeat the whole thing.",
        }),
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        spec(S, "seed", "Which luck (any whole number)", "", { slider: null }),
        {
          field: spec(S, "share_below", "Find the value with this share below it", "", {
            slider: null,
          }),
          when: normal,
        },
      ],
    },
  ],
  tryThis: (v) =>
    v.kind === "normal"
      ? [
          "Count one standard deviation either side of the mean. Then two, then three.",
          "Double σ, and make the range twice as wide around the same middle. What happens to the exact chance?",
          "Try 10 tries, then 100, then 10,000. When does the shape become clear?",
        ]
      : [
          "Try 10 tries, then 100, then 10,000. How far from the exact chance do you land?",
          "Change the luck and keep everything else. Which numbers move?",
          "Guess 10 questions with 1 chance in 4. How likely are 5 or more right?",
          "Keep p at 0.5 and raise n. What shape do the bars take?",
        ],
  before: "Choose what to repeat and run. The results of your tries pile up here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      { label: "Tries in the range", value: 100 * r.share, unit: "%" },
      { label: "Exact chance", value: 100 * r.probability, unit: "%" },
      { label: "Mean of the tries", value: r.sample_mean },
      { label: "Their standard deviation", value: r.sample_standard_deviation },
    ],
    how: "The tries are random. The exact chance comes from the formula",
    about: { share_below: "Value found" },
    spoken: p.kind === "normal" ? [{ label: "Value found", value: r.value_below }] : [],
  }),
  answer,
  marks: [
    {
      chart: "The share in your range",
      phrase: /^After [\d,]+ tries, [\d.,]+(?:e[−-]\d+)?%/,
      trace: "Share in the range so far",
      at: ({ x }) => x.length - 1,
    },
  ],
  charts: (run) => {
    const { parameters: p, result: r, lines } = run;
    const isNormal = p.kind === "normal";
    return [
      {
        tab: "What came up",
        title: "How often each result came up",
        data: [...bars(run), ...(isNormal ? area(run) : [])],
        layout: {
          xaxis: { title: { text: isNormal ? "Value" : "Successes in one try" } },
          yaxis: { title: { text: "Share of the tries" }, rangemode: "tozero" },
        },
        note: isNormal
          ? `Each bar is a quarter of a standard deviation wide. ${area(run).length ? "The shaded part is your range." : "Your range is too far out to fit on this graph."}`
          : "Blue bars are in your range." +
            (r.in_range!.includes(true) ? "" : " It is too rare to show here."),
      },
      {
        tab: "Luck evening out",
        title: "The share in your range as the tries add up",
        data: traces(lines, {
          band_high: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          band_low: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          chance: { kind: "line", colour: INK, dash: "dash" },
          share: { kind: "line", colour: COLOURS.blue },
        }),
        layout: {
          xaxis: { title: { text: "Number of tries so far" }, type: "log" },
          yaxis: { title: { text: "Share in the range" } },
        },
        names: {
          "Share in the range so far": "your tries",
          "Exact chance of the range": "exact",
          "Top of the 95% band": "95% band",
        },
        note: "Each step along the axis is ten times as many tries. For any one number of tries, the share is between the dotted lines at least 95% of the time.",
      },
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: "Your tries and the exact values",
      columns: ["Your tries", "Exact"],
      rows: [
        ["Chance of the range", r.share, r.probability],
        ["Tries in the range", r.landed, r.probability * p.tries!],
        ["Mean", r.sample_mean, r.mean],
        ["Standard deviation", r.sample_standard_deviation, r.standard_deviation],
        ["Variance", r.sample_standard_deviation ** 2, r.variance],
      ],
    },
    ...(p.kind === "normal"
      ? [
          {
            title: "In standard deviations",
            columns: ["Value", "z"],
            rows: [
              ["Start of the range", p.low!, r.z_low!],
              ["End of the range", p.high!, r.z_high!],
              [
                `Value with ${whole(100 * p.share_below!, 6)}% below it`,
                r.value_below!,
                (r.value_below! - p.mean!) / p.spread!,
              ],
            ] as [string, number, number][],
          },
        ]
      : []),
  ],
};
