/** IB Foundations Q7: from a probability back to a value, a mean or a spread (Maths AA 4.9, 4.12). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { apart, choice, COLOURS, distinct, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.inverse_normal"];
const S = "InverseNormalRequest";
const finding =
  (...what: string[]) =>
  (v: FormValues) =>
    what.includes(v.find!);
const one = (v: FormValues) => v.find !== "both";
export const share = (p: number) => `${num(100 * p, 4)}%`;

function answer({ parameters: p, result: r }: R): string {
  const z = num(Math.abs(r.z), 3);
  const where = `${z} standard deviation${z === "1" ? "" : "s"} ${r.z < 0 ? "below" : "above"} the mean`;
  if (p.find === "both") {
    const [z1, z2] = [num(r.z_1!, 3), num(r.z, 3)];
    return `The mean is ${whole(r.mean)} and the standard deviation is ${whole(r.spread)}. The two values are z = ${z1} and z = ${z2}, so the ${whole(Math.abs(p.value_2! - p.value_1!))} between them is ${num(Math.abs(r.z - r.z_1!), 3)} standard deviations.`;
  }
  const given = `${share(p.probability!)} of the values are ${p.side}`;
  if (p.find === "value") {
    if (p.side === "middle") {
      const [low, high] = apart(r.low!, r.high!);
      return `The middle ${share(p.probability!)} of the values lie between ${low} and ${high}. Both ends are ${num(r.z, 3)} standard deviations from the mean, and ${share((1 - p.probability!) / 2)} is left over on each side.`;
    }
    const x = distinct([r.low ?? r.high!, r.mean])[0]!;
    return Math.abs(r.z) < 1e-12
      ? `Half of the values are ${p.side} ${x}, the mean: the curve is the same on both sides.`
      : `${given} ${x}. That is ${where}, because x = μ + zσ.`;
  }
  const x = num(p.value!, 6);
  if (p.find === "mean")
    return Math.abs(r.z) < 1e-12
      ? `The mean is ${whole(r.mean)}: with half of the values ${p.side} ${x}, that is the middle.`
      : `The mean must be ${whole(r.mean)}. ${given} ${x}, so ${x} has to be ${where}.`;
  return `The standard deviation must be ${whole(r.spread)}. ${given} ${x}, so ${x} has to be ${where}, and it is ${whole(Math.abs(p.value! - p.mean!))} away.`;
}

/** With two unknowns every setting moves both. */
const BOTH = Object.fromEntries(
  ["value_1", "probability_1", "value_2", "probability_2"].map((name) => [
    name,
    ["Mean", "Standard deviation"],
  ]),
);

export const inverseNormal: KitModule<R> = {
  groups: [
    {
      legend: "What is missing?",
      fields: [
        choice(
          S,
          "find",
          "Find",
          {
            value: "The value x",
            mean: "The mean μ",
            spread: "The standard deviation σ",
            both: "μ and σ, from two values",
          },
          "You know a probability and want to work backwards from it.",
        ),
        {
          field: choice(
            S,
            "side",
            "The probability is for values",
            { below: "Below x", above: "Above x", middle: "In the middle, around μ" },
            "Which part of the curve you were told about.",
          ),
          when: one,
        },
        {
          field: spec(S, "probability", "Probability", "", {
            slider: { min: 0.01, max: 0.99, step: 0.01 },
            letter: "p",
            plain: "The shaded share of all values, from 0 to 1.",
          }),
          when: one,
        },
      ],
    },
    {
      legend: "What you know",
      fields: [
        {
          field: spec(S, "value", "The value x", "", {
            slider: { min: 140, max: 200, step: 0.5 },
            letter: "x",
            plain: "The value that the probability belongs to.",
          }),
          when: finding("mean", "spread"),
        },
        {
          field: spec(S, "mean", "Mean", "", {
            slider: { min: 150, max: 190, step: 0.5 },
            letter: "μ",
            plain: "The middle of the curve.",
          }),
          when: finding("value", "spread"),
        },
        {
          field: spec(S, "spread", "Standard deviation", "", {
            slider: { min: 1, max: 20, step: 0.5 },
            letter: "σ",
            plain: "How spread out the values are.",
          }),
          when: finding("value", "mean"),
        },
        {
          field: spec(S, "value_1", "First value", "", {
            slider: { min: 140, max: 200, step: 0.5 },
            letter: "x₁",
            plain: "One value you know something about.",
          }),
          when: finding("both"),
        },
        {
          field: spec(S, "probability_1", "Probability below it", "", {
            slider: { min: 0.01, max: 0.99, step: 0.01 },
            letter: "p₁",
            plain: "The share of all values that are smaller.",
          }),
          when: finding("both"),
        },
        {
          field: spec(S, "value_2", "Second value", "", {
            slider: { min: 140, max: 200, step: 0.5 },
            letter: "x₂",
            plain: "Another value. Two unknowns need two facts.",
          }),
          when: finding("both"),
        },
        {
          field: spec(S, "probability_2", "Probability below it", "", {
            slider: { min: 0.01, max: 0.99, step: 0.01 },
            letter: "p₂",
            plain: "The share of all values that are smaller.",
          }),
          when: finding("both"),
        },
      ],
    },
  ],
  // Only the value can be asked for the middle: another question goes back to "below".
  adjust: (v) => (v.side === "middle" && v.find !== "value" ? { side: "below" } : {}),
  tryThis: (v) =>
    v.find === "both"
      ? [
          "Move the second value to 175. What happens to the standard deviation?",
          "Make the two probabilities 0.16 and 0.84. Where is the mean now?",
        ]
      : v.find === "value"
        ? [
            "Set the probability to 0.5. Which value comes out, and why?",
            "Set it to 0.99, then 0.999. Why does x move so far for so little?",
            "Choose the middle and 0.95. How many standard deviations is that?",
            "Find the standard deviation instead, with 180 as the value.",
          ]
        : [
            "Set the probability to 0.7. Which way does the answer move?",
            "Choose “Above x” and 0.1. Why is nothing different?",
          ],
  before: "Choose what is missing and run. The curve and the answer appear here.",
  readings: ({ parameters: p, result: r }) => {
    const value =
      p.find === "value" && p.side === "middle"
        ? { label: "The range", value: apart(r.low!, r.high!).join(" to ") }
        : { label: "The value x", value: r.high ?? r.low! };
    const z = { label: "z", value: r.z };
    const mean = { label: "Mean", value: r.mean };
    const spread = { label: "Standard deviation", value: r.spread };
    return {
      // What was asked for comes first: the page guesses about it and reports its change.
      items:
        p.find === "value"
          ? [value, z, mean, spread]
          : p.find === "spread"
            ? [spread, z, mean, value]
            : [mean, z, spread, value],
      ...(p.find === "both" && { about: BOTH }),
      how: "From the exact normal distribution, by a library's inverse function",
    };
  },
  answer,
  marks: [
    {
      chart: "The curve",
      phrase: /values are (?:below|above) [\d.,−]*\d/,
      trace: "x",
      at: () => 0,
    },
    { chart: "The curve", phrase: /lie between [\d.,−]*\d/, trace: "x", at: () => 0 },
    { chart: "The curve", phrase: /lie between [\d.,−]+ and [\d.,−]*\d/, trace: "x", at: () => 1 },
    { chart: "The curve", phrase: /mean (?:must be|is) [\d.,−]*\d/, trace: "Mean", at: () => 0 },
  ],
  charts: (r) => [
    {
      tab: "The curve",
      title: "The curve",
      data: traces(r.lines, {
        share: { kind: "area", colour: "rgba(37, 99, 235, 0.3)" },
        curve: { kind: "line", colour: COLOURS.blue },
        centre: { kind: "dots", colour: COLOURS.orange },
        edge: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Value" } },
        yaxis: { title: { text: "How crowded the values are" }, rangemode: "tozero" },
      },
      note: "The shaded area is the probability. The whole area under the curve is 1.",
    },
    {
      tab: "Reading it off",
      title: "From a share to a value",
      data: traces(r.lines, {
        below: { kind: "line", colour: COLOURS.green },
        read: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Value" } },
        yaxis: { title: { text: "Share of the values below" }, range: [0, 1.02] },
      },
      note: "Start from the share on the left, go across to the curve, then down to the value.",
    },
  ],
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The distribution",
      columns: ["Value"],
      rows: [
        ["Mean μ", r.mean],
        ["Standard deviation σ", r.spread],
        ...(p.find === "both"
          ? ([
              ["z of the first value", r.z_1],
              ["z of the second value", r.z],
            ] as const)
          : ([
              ["z", r.z],
              ["Lower end of the range", r.low ?? "none"],
              ["Upper end of the range", r.high ?? "none"],
              ["Share below the upper edge", r.below],
            ] as const)),
      ],
    },
  ],
};
