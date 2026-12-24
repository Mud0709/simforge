/** IB Foundations Q6: sampling, and the bias of a sample that was easy to take (Maths AA 4.1). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.sampling"];
const S = "SamplingRequest";
const METHODS = {
  random: "Simple random",
  systematic: "Systematic",
  stratified: "Stratified",
  quota: "Quota",
  convenience: "Convenience",
} as const;
type Method = keyof typeof METHODS;
const HOW = {
  random: "asking students at random",
  systematic: "going down the list in even steps",
  stratified: "asking students at random, the right number from each year",
};

function answer({ parameters: p, result: r }: R): string {
  const [said, truth] = apart(r.sample_mean, r.true_mean);
  const n = p.sample_size!;
  const method = p.method as Method;
  if (p.difference === 0 && p.easy_extra === 0 && p.spread === 0)
    return `Any few students can speak for this school, because all of them sleep ${truth} hours. How you choose them can't matter.`;
  const result = `This survey of ${n} says ${said} hours, and the truth is ${truth}.`;
  if (method === "convenience" || method === "quota") {
    const who =
      method === "convenience"
        ? "It asks whoever is easiest to find, starting with the youngest"
        : "It asks the right number from each year, but only the ones who are easiest to find";
    if (p.easy_extra === 0 && (method === "quota" || p.difference === 0))
      return `${result} Nothing pulls the answer to one side here, because the students who are easy to find sleep like the others. In a real survey you couldn't know that, so let chance pick the students.`;
    if (Math.abs(r.chosen.lean) < 0.2 * p.easy_extra!)
      return `${result} It comes close here because so many are asked that those who are easy to find run out. With fewer students the answer leans to one side.`;
    return `A few students can speak badly for a school if you don't leave the choice to chance. ${result} ${who}. Asking again finds the same people and the same answer.`;
  }
  const misses = (m: string) => r.methods.find((x) => x.method === m)!.scatter;
  const other = method === "random" ? "stratified" : "random";
  const [mine, theirs] = apart(r.chosen.scatter, misses(other));
  const compare =
    Math.abs(misses(other) / r.chosen.scatter - 1) < 0.1
      ? ""
      : `; with ${other === "random" ? "a simple random" : "a stratified"} sample it would be ${theirs}`;
  // An hour is a lot of sleep: half of one is where a sample stops speaking clearly.
  const well =
    r.chosen.scatter < 0.5
      ? "can speak for a whole school"
      : "can speak only roughly for a school, even";
  return `A few students ${well} if chance picks them, here by ${HOW[method]}. ${result} Over ${p.repeats!.toLocaleString("en")} such surveys, the typical miss is ${mine} hours${compare}.`;
}

export const sampling: KitModule<R> = {
  groups: [
    {
      legend: "The survey",
      fields: [
        choice(
          S,
          "method",
          "How to choose the students",
          METHODS,
          "Who gets asked decides whether the answer can be trusted.",
        ),
        spec(S, "sample_size", "Students asked", "", {
          slider: { min: 10, max: 200, step: 10 },
          letter: "n",
          plain: "How many of the 1000 students you ask.",
        }),
      ],
    },
    {
      legend: "The school",
      fields: [
        spec(S, "difference", "Sleep lost with each year of age", "hours", {
          slider: { min: 0, max: 1.5, step: 0.1 },
          plain: "How much less each older year sleeps than the one below it.",
        }),
        spec(S, "spread", "Differences inside a year", "hours", {
          slider: { min: 0, max: 1.5, step: 0.1 },
          letter: "σ",
          plain: "How much students of the same year differ.",
        }),
        spec(S, "easy_extra", "Extra sleep of the easy to find", "hours", {
          slider: { min: 0, max: 2, step: 0.1 },
          plain: "How much longer they sleep than the others in their year.",
        }),
      ],
    },
    {
      legend: "Luck",
      more: true,
      fields: [
        spec(S, "repeats", "Times the survey is repeated", "", {
          plain: "To see how much the answer changes with luck.",
        }),
        spec(S, "seed", "Luck: another number, other results", "", {
          plain: "The same number always picks the same students.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.method === "convenience" || v.method === "quota"
      ? [
          "Ask 200 students instead of 40. Does a bigger sample repair this one?",
          "Set the extra sleep of the easy to find to 0. Which of quota and convenience is saved by that?",
          "Look at the tab All five ways. Which ones lean to one side, and which only wobble?",
        ]
      : [
          "Ask four times as many students. How much smaller is the typical miss?",
          "Switch to convenience sampling. Would you have noticed the mistake from the survey alone?",
          "Let every year sleep the same: set the hours lost to 0. Is stratified still better than random?",
        ],
  before: "Choose whom to ask and run. What the survey says, and the truth, appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "This survey's mean", value: r.sample_mean, unit: "hours" },
      { label: "True mean of the school", value: r.true_mean, unit: "hours" },
      {
        label: "Bias: average miss of many surveys",
        value: Math.abs(r.chosen.lean) < 1e-9 ? 0 : r.chosen.lean,
        unit: "hours",
      },
      { label: "Scatter between surveys", value: r.chosen.scatter, unit: "hours" },
    ],
    how: "Simulated, except the true mean",
  }),
  answer,
  marks: [
    { chart: "What", phrase: /says [\d.]+ hours/, trace: "Your survey", at: () => 0 },
    { chart: "What", phrase: /the truth is [\d.]*\d/, trace: "True mean", at: () => 1 },
  ],
  charts: ({ parameters: p, result: r, lines }) => {
    const names = r.methods.map((m) => METHODS[m.method]);
    const surveys = lines.find((l) => l.id === "surveys")!;
    const bar = (name: string, y: number[], color: string) => ({
      type: "bar" as const,
      name,
      x: names,
      y,
      marker: { color },
    });
    return [
      {
        tab: "Many surveys",
        title: `What ${p.repeats!.toLocaleString("en")} surveys like this one say`,
        data: [
          {
            type: "bar" as const,
            name: "Surveys",
            x: surveys.x,
            y: surveys.y,
            marker: { color: COLOURS.blue },
          },
          ...traces(lines, {
            true: { kind: "line", colour: COLOURS.green },
            this: { kind: "dots", colour: INK },
          }),
        ],
        layout: {
          bargap: 0.05,
          xaxis: { title: { text: "Mean sleep in the survey (hours)" } },
          yaxis: { title: { text: "Number of surveys" }, rangemode: "tozero" },
        },
        note:
          p.method === "quota" || p.method === "convenience"
            ? "One tall bar: every survey asks the same students and gets the same answer, so repeating it can't show how far off it is."
            : r.chosen.scatter === 0
              ? "One tall bar: every survey gives the same answer, because nothing sets one sample apart from another."
              : "Each survey asks other students and gets another mean. They gather around the truth.",
      },
      {
        tab: "All five ways",
        title: "Bias and scatter of all five ways, on the same school",
        data: [
          bar(
            "Bias",
            r.methods.map((m) => m.lean),
            COLOURS.orange,
          ),
          bar(
            "Scatter",
            r.methods.map((m) => m.scatter),
            COLOURS.blue,
          ),
        ],
        layout: { barmode: "group", yaxis: { title: { text: "Hours" } } },
        note: "Bias is a lean to one side, and asking more students in the same way is no sure cure. Scatter is luck, and it shrinks as more students are asked.",
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "All five ways",
      columns: ["Average of the means (hours)", "Bias (hours)", "Scatter (hours)"],
      rows: r.methods.map((m) => [METHODS[m.method], m.centre, m.lean, m.scatter] as const),
    },
    {
      title: "Who was asked in this survey",
      columns: ["In the school", "Asked"],
      rows: r.group_sizes.map((n, i) => [`Year ${i + 1}`, n, r.picked_groups[i]!] as const),
    },
  ],
};
