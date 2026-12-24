/** IB Foundations P15: background count and decay chains (Physics E.3). */
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, compact, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.background"];
const S = "BackgroundRequest";
const counting = (v: FormValues) => v.kind === "background";
const chained = (v: FormValues) => v.kind === "chain";
/** Averages of whole things: "100", "4.32", "1.5 × 10¹²". */
const some = (v: number) => compact(v);

function answer({ parameters: p, result: { counting: c, chain: n } }: R): string {
  if (c) {
    if (p.background_rate === 0)
      return `Here nothing else is: with no background, all of the ${some(c.measured)} counts a minute after ${whole(p.time!)} min come from the source. The count halves every ${whole(p.half_life!)} min, its true half-life.`;
    const [seen, own] = apart(c.measured, c.source, compact);
    if (c.naive_half_life != null && whole(c.naive_half_life) === whole(p.half_life!))
      return `Hardly anything else is: the background adds only ${some(p.background_rate!)} counts a minute. After ${whole(p.time!)} min, ${own} a minute come from the source. The background is too small to change the half-life you would measure.`;
    const forgot =
      c.naive_half_life == null
        ? "Forget that, and the count never even halves."
        : `Forget that, and the half-life seems to be ${whole(c.naive_half_life)} min instead of ${whole(p.half_life!)} min.`;
    return `The surroundings are: ${some(p.background_rate!)} counts a minute come from rocks, air and space. After ${whole(p.time!)} min the detector counts ${seen} a minute, but only ${own} come from the source. ${forgot}`;
  }
  return `The daughter nuclei are. Their number grows at first, and is largest after ${whole(n!.peak_time)} min, at ${some(n!.peak)}. At that moment they decay exactly as fast as they are made. After ${whole(p.time!)} min there are on average ${some(n!.parent)} parents, ${some(n!.daughter)} daughters and ${some(n!.stable)} stable nuclei.`;
}

export const background: KitModule<R> = {
  groups: [
    {
      legend: "What you measure",
      fields: [
        choice(
          S,
          "kind",
          "Situation",
          {
            background: "A source and background",
            chain: "A daughter that decays too",
          },
          "Count the radiation, or follow what the source turns into.",
        ),
        spec(S, "half_life", "Half-life of the source", "min", {
          slider: { min: 1, max: 20, step: 0.5 },
          letter: "T½",
          plain: "The time in which half of the nuclei decay.",
        }),
        {
          field: spec(S, "source_rate", "Counts from the source at the start", "a minute", {
            slider: { min: 50, max: 1000, step: 10 },
            plain: "What the detector gets from the source alone.",
          }),
          when: counting,
        },
        {
          field: spec(S, "background_rate", "Background count", "a minute", {
            slider: { min: 0, max: 200, step: 5 },
            plain:
              "What the detector counts with no source: rocks, air and space give off a little.",
          }),
          when: counting,
        },
        {
          field: spec(S, "daughter_half_life", "Half-life of the daughter", "min", {
            slider: { min: 0.5, max: 40, step: 0.5 },
            plain: "The same for the nuclei the source turns into, called the daughter.",
          }),
          when: chained,
        },
        {
          field: spec(S, "nuclei", "Parent nuclei at the start", "", {
            slider: { min: 100, max: 5000, step: 100 },
            letter: "N₀",
            plain: "How many nuclei you begin with. The first kind is called the parent.",
          }),
          when: chained,
        },
      ],
    },
    {
      legend: "When you look",
      fields: [
        spec(S, "time", "Time", "min", {
          slider: { min: 0, max: 60, step: 1 },
          letter: "t",
          plain: "How long after the start you look.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    counting(v)
      ? [
          "Set the background to 0. What does the half-life seem to be now?",
          "Double the background. Does the source decay any slower?",
          "Look after 30 min. How much of the count is still from the source?",
        ]
      : [
          "Give the daughter a half-life of 0.5 min. Do many of them ever build up?",
          "Give the daughter a half-life of 40 min. When are there most of them?",
          "Look at the activity graph. What is special about the moment with most daughters?",
        ],
  before: "Choose a situation and run. The counts appear here.",
  readings: ({ parameters: p, result: { counting: c, chain: n } }) => ({
    items: c
      ? [
          { label: "Counted at that moment", value: c.measured, unit: "a minute" },
          { label: "From the source", value: c.source, unit: "a minute" },
          { label: "True half-life", value: p.half_life!, unit: "min" },
          {
            label: "Half-life if you forget the background",
            value: c.naive_half_life ?? "none",
            unit: c.naive_half_life == null ? undefined : "min",
          },
        ]
      : [
          { label: "Most daughters after", value: n!.peak_time, unit: "min" },
          { label: "Daughters then", value: n!.peak },
          { label: "Parents at your moment", value: n!.parent },
          { label: "Daughters at your moment", value: n!.daughter },
        ],
    how: "Averages from exact formulas; real decays scatter about them",
  }),
  answer,
  marks: [
    {
      chart: "Count rate",
      phrase: /detector counts [\d.,]+ a minute/,
      trace: "Your moment",
      at: () => 0,
    },
    {
      chart: "Number of nuclei",
      phrase: /largest after [\d.,]+ min/,
      trace: "Most daughters",
      at: () => 0,
    },
  ],
  charts: (r) => {
    const time = { title: { text: "Time (min)" }, rangemode: "tozero" as const };
    if (r.result.counting)
      return [
        {
          tab: "Count rate",
          title: "Count rate",
          data: traces(r.lines, {
            measured: { kind: "line", colour: COLOURS.blue },
            source: { kind: "line", colour: COLOURS.orange },
            background: { kind: "line", colour: COLOURS.grey, dash: "dash" },
            here: { kind: "dots", colour: COLOURS.purple },
          }),
          layout: {
            xaxis: time,
            yaxis: { title: { text: "Counts a minute" }, rangemode: "tozero" },
          },
          note: "The measured curve levels off at the background, not at 0.",
        },
      ];
    return [
      {
        tab: "Nuclei",
        title: "Number of nuclei",
        data: traces(r.lines, {
          parent: { kind: "line", colour: COLOURS.orange },
          daughter: { kind: "line", colour: COLOURS.blue },
          stable: { kind: "line", colour: COLOURS.grey },
          peak: { kind: "dots", colour: COLOURS.purple },
        }),
        layout: {
          xaxis: time,
          yaxis: { title: { text: "Number of nuclei" }, rangemode: "tozero" },
        },
        names: { Parent: "Parent", Daughter: "Daughter", Stable: "Stable" },
      },
      {
        tab: "Activity",
        title: "Activity",
        data: traces(r.lines, {
          parent_activity: { kind: "line", colour: COLOURS.orange },
          daughter_activity: { kind: "line", colour: COLOURS.blue },
          peak_activity: { kind: "dots", colour: COLOURS.purple },
        }),
        layout: {
          xaxis: time,
          yaxis: { title: { text: "Decays a minute" }, rangemode: "tozero" },
        },
        note: "Where the lines cross, daughters are made as fast as they decay.",
      },
    ];
  },
  tables: ({ parameters: p, result: { counting: c, chain: n } }) => [
    c
      ? {
          title: "Count rates",
          columns: ["At the start (per minute)", "At your moment (per minute)"],
          rows: [
            ["Detector", c.measured_start, c.measured],
            ["Background", p.background_rate!, p.background_rate!],
            ["Source", p.source_rate!, c.source],
          ],
        }
      : {
          title: "The chain at your moment",
          columns: ["Nuclei", "Decays a minute"],
          rows: [
            ["Parent", n!.parent, n!.parent_activity],
            ["Daughter", n!.daughter, n!.daughter_activity],
            ["Stable", n!.stable, 0],
          ],
        },
  ],
};
