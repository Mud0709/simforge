/** IB Foundations Q4: conditional probability and Bayes' theorem (Maths AA 4.6, 4.11, 4.13). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { count, num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, distinct, traces } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.probability"];
const S = "ProbabilityRequest";
const is = (kind: string) => (v: FormValues) => v.kind === kind;
const unit = { slider: { min: 0, max: 1, step: 0.01 } };
const small = { slider: { min: 0, max: 0.2, step: 0.005 } };

/** What A, not A (or the sources) and B are called in each story. */
export const NAMES = {
  test: { branches: ["Ill", "Healthy"], clue: "test positive", without: "test negative" },
  table: { branches: ["In A", "Not in A"], clue: "are in B", without: "are not in B" },
  three: {
    branches: ["Source 1", "Source 2", "Source 3"],
    clue: "are faulty",
    without: "are not faulty",
  },
} as const;
export const things = ({ parameters: p }: R, n: number) =>
  p.kind === "three" ? count(n, "item") : count(n, "person", "people");

const share = (v: number, sig: number) =>
  v > 0 && v < 1e-6
    ? "less than 0.0001%"
    : v < 1 && v > 1 - 1e-6
      ? "more than 99.9999%"
      : `${num(100 * v, sig)}%`;

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const [before, after] = distinct([r.p_a, r.a_given_b], share);
  const clue = {
    test: "A positive test",
    table: "Knowing that someone is in B",
    three: "Finding a fault",
  }[p.kind!];
  const what = {
    test: "of being ill",
    table: "of A",
    three: "that the item came from source 1",
  }[p.kind!];
  if (r.independent)
    return `${clue} changes nothing: the chance ${what} is ${before} with or without the clue. That makes the two independent, and P(A and B) is exactly P(A) × P(B).`;
  const start = `${clue} moves the chance ${what} from ${before} to ${after}. `;
  if (p.kind === "three") {
    const top = r.branches.reduce(
      (best, b, i) => (b.after > r.branches[best]!.after ? i : best),
      0,
    );
    const b = r.branches[top]!;
    return `${start}Now the most likely source is ${top + 1}: it makes ${share(b.chance, 3)} of all items and ${share(b.after, 3)} of the faulty ones.`;
  }
  const [hits, others] = r.people.map((pair) => pair[0]!) as [number, number];
  const positives = hits + others;
  if (p.kind === "table")
    return `${start}${count(positives, "person is", "people are")} in B, and ${hits} of them ${hits === 1 ? "is" : "are"} also in A. The clue changed the chance, so A and B are not independent.`;
  const why =
    r.branches[1]!.with_clue > r.branches[0]!.with_clue
      ? "Healthy people are so common that their false alarms outnumber the real cases."
      : "Real cases outnumber the false alarms.";
  return `${start}Of ${r.crowd.toLocaleString("en")} people, about ${positives.toLocaleString("en")} test positive, and ${hits} of those ${hits === 1 ? "is" : "are"} ill. ${why}`;
}

export const probability: KitModule<R> = {
  groups: [
    {
      legend: "What you know",
      fields: [
        choice(S, "kind", "Situation", {
          test: "A test for an illness",
          table: "A group, counted",
          three: "Three sources (HL)",
        }),
        { field: spec(S, "base", "Share of people who are ill, P(A)", "", unit), when: is("test") },
        {
          field: spec(S, "hit", "Ill people who test positive, P(B|A)", "", unit),
          when: is("test"),
        },
        {
          field: spec(S, "false_alarm", "Healthy people who test positive, P(B|A′)", "", unit),
          when: is("test"),
        },
        ...(
          [
            ["both", "In A and in B"],
            ["only_a", "Only in A"],
            ["only_b", "Only in B"],
            ["neither", "In neither"],
          ] as const
        ).map(([name, label]) => ({
          field: spec(S, name, label, "people", { slider: { min: 0, max: 50, step: 1 } }),
          when: is("table"),
        })),
        {
          field: spec(S, "share_1", "Share of items from source 1", "", unit),
          when: is("three"),
        },
        {
          field: spec(S, "share_2", "Share of items from source 2", "", unit),
          when: is("three"),
        },
        ...([1, 2, 3] as const).map((i) => ({
          field: spec(S, `chance_${i}`, `Chance of a fault from source ${i}`, "", small),
          when: is("three"),
        })),
      ],
    },
  ],
  tryThis: (v) =>
    v.kind === "table"
      ? [
          "Set the four counts to 15, 15, 25 and 25. Does being in B still tell you anything?",
          "Nobody is in both: set that count to 0. What does being in B tell you now?",
          "Compare P(A|B) with P(B|A) in the full results. Why are they different?",
        ]
      : v.kind === "three"
        ? [
            "Which source would you blame for a faulty item? Is it the one that makes the most?",
            "Halve source 3's chance of a fault. Who is the most likely source now?",
            "Give all three the same chance of a fault. What does a fault tell you?",
          ]
        : [
            "Guess first: a test catches 90% of ill people. If yours is positive, how likely are you to be ill?",
            "Make the illness common: set its share to 0.5. What does a positive test mean now?",
            "Cut the false alarms to 0.01. Does that help more than catching every ill person?",
            "Make healthy people test positive as often as ill ones. What is the test worth?",
          ],
  before: "Choose a situation and run. The chance before and after the clue appears here.",
  readings: ({ parameters: p, result: r }) => {
    const a = p.kind === "three" ? "source 1" : "A";
    return {
      items: [
        { label: `Chance of ${a} after the clue, P(A|B)`, value: 100 * r.a_given_b, unit: "%" },
        { label: "Before the clue, P(A)", value: 100 * r.p_a, unit: "%" },
        { label: "Chance of the clue, P(B)", value: 100 * r.p_b, unit: "%" },
        { label: "Both together, P(A and B)", value: 100 * r.p_both, unit: "%" },
      ],
      how: "Exact fractions, rounded once",
    };
  },
  answer,
  marks: [
    {
      chart: "The answer for every",
      phrase: /from (?:less than )?[\d.]+% to (?:less than |more than )?[\d.]+%/,
      trace: "Your setting",
      at: () => 0,
    },
  ],
  charts: ({ parameters: p, result: r, lines }) => {
    const names = [...NAMES[p.kind!].branches];
    const bar = (name: string, y: number[], color: string) => ({
      type: "bar" as const,
      name,
      x: names,
      y: y.map((v) => 100 * v),
      marker: { color },
    });
    return [
      {
        tab: "Before and after",
        title: "The chances before and after the clue",
        data: [
          bar(
            "Before the clue",
            r.branches.map((b) => b.chance),
            COLOURS.grey,
          ),
          bar(
            "After the clue",
            r.branches.map((b) => b.after),
            COLOURS.blue,
          ),
        ],
        layout: {
          barmode: "group",
          yaxis: { title: { text: "Chance (%)" }, range: [0, 100] },
        },
      },
      ...(lines.some((l) => l.id === "curve")
        ? [
            {
              tab: "If A were rarer",
              title: "The answer for every P(A)",
              data: traces(lines, {
                unchanged: { kind: "line", colour: COLOURS.grey, dash: "dot" },
                curve: { kind: "line", colour: COLOURS.blue },
                here: { kind: "dots", colour: INK },
              }),
              layout: {
                xaxis: { title: { text: "Chance before the clue, P(A)" }, range: [0, 1] },
                yaxis: { title: { text: "Chance after it, P(A|B)" }, range: [0, 1.02] },
              },
              note: "The same clue moves a rare thing and a common thing by different amounts. On the dotted line a clue would tell you nothing.",
            },
          ]
        : []),
    ];
  },
  tables: ({ parameters: p, result: r }) => {
    const names = NAMES[p.kind!].branches;
    return [
      {
        title: "Along each branch",
        columns: ["Before", "Chance of the clue", "Both", "After the clue"],
        rows: r.branches.map(
          (b, i) => [names[i]!, b.chance, b.clue_chance, b.with_clue, b.after] as const,
        ),
      },
      {
        title: p.kind === "three" ? "A is source 1, B is a fault" : "All the chances",
        columns: ["Value"],
        rows: [
          ["P(A)", r.p_a],
          ["P(B)", r.p_b],
          ["P(A and B)", r.p_both],
          ["P(A or B)", r.p_either],
          ["P(A) × P(B)", r.product],
          ["P(A|B)", r.a_given_b],
          ["P(B|A)", r.branches[0]!.clue_chance],
          ["Independent", r.independent ? "yes" : "no"],
        ],
      },
    ];
  },
};
