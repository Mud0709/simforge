/** IB Foundations E12: the Phillips curve, short run and long run (Economics 3.3, HL). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, distinct, hasLine, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.phillips"];
const S = "PhillipsRequest";
const pc = (v: number, sig: number) => `${whole(v, sig)}%`;

/** "rises from 2% to 4%", "stays at 5%". */
function moves(from: number, to: number): string {
  const [a, b] = apart(from, to, pc);
  return a === b ? `stays at ${a}` : `${to > from ? "rises" : "falls"} from ${a} to ${b}`;
}

function answer({ parameters: p, result: { before: b, short: s, long: l } }: R): string {
  const jobs = `unemployment ${moves(b.unemployment, s.unemployment)}`;
  const prices = `inflation ${moves(b.inflation, s.inflation)}`;
  if (p.event === "cost") {
    if (p.cost_push === 0 && s.unemployment === b.unemployment)
      return `Nothing has changed yet. Unemployment stays at its natural rate, ${pc(b.unemployment, 3)}, and inflation at the ${pc(b.inflation, 3)} people expect.`;
    if (p.cost_push === 0)
      return `Costs haven't risen, so the curve stays where it is and the economy only moves along it: ${jobs} and ${prices}. Later both go back to where they were.`;
    const both = s.unemployment > b.unemployment && s.inflation > b.inflation;
    const start = both
      ? "Dearer production leaves no trade between inflation and jobs, because both get worse"
      : "Dearer production lifts the whole curve";
    return `${start}: ${jobs} and ${prices}.${both ? " That is called stagflation." : ""} Once costs stop rising, both go back to where they were.`;
  }
  const [now, then, later] = distinct([b.inflation, s.inflation, l.inflation], pc);
  if (s.unemployment === b.unemployment)
    return `There is nothing to trade yet. Unemployment stays at its natural rate, ${pc(b.unemployment, 3)}, and inflation at the ${now} people expect.`;
  if (now === then)
    return `With a flat curve more or less spending changes jobs but not inflation: ${jobs}, and inflation stays at ${now}. Later unemployment is back at ${pc(l.unemployment, 3)}.`;
  const back = `Once people expect ${then}, unemployment ends up back at ${pc(l.unemployment, 3)} with inflation of ${later}`;
  return s.unemployment < b.unemployment
    ? `You can trade inflation for jobs only for a while. More spending works at first: ${jobs}, but ${prices}. ${back}. The jobs are gone and the higher inflation stays.`
    : `Lower inflation costs jobs, but only for a while. With less spending ${jobs}, and ${prices}. ${back}. The jobs are back and the lower inflation stays.`;
}

const is = (event: string) => (v: FormValues) => v.event === event;
const percent = (min: number, max: number, step = 0.5) => ({ slider: { min, max, step } });

export const phillips: KitModule<R> = {
  groups: [
    {
      legend: "What happens",
      fields: [
        choice(
          S,
          "event",
          "Cause",
          {
            demand: "Spending changes",
            cost: "Production gets dearer",
          },
          "What pushes the economy away from where it was.",
        ),
        {
          field: spec(S, "unemployment_wanted", "Unemployment it leads to", "%", {
            ...percent(1, 12),
            plain: "How many people are out of work once spending has changed.",
          }),
          when: is("demand"),
        },
        {
          field: spec(S, "cost_push", "Inflation added by the costs", "points", {
            ...percent(0, 10),
            plain: "How much faster prices rise because oil or wages got dearer.",
          }),
          when: is("cost"),
        },
        {
          field: spec(S, "unemployment_cost", "Unemployment it leads to", "%", {
            ...percent(1, 12),
            plain: "How many people are out of work after costs rise.",
          }),
          when: is("cost"),
        },
      ],
    },
    {
      legend: "The economy",
      fields: [
        spec(S, "natural", "Natural rate of unemployment", "%", {
          ...percent(1, 12),
          plain: "Structural, seasonal and frictional: there even at full employment.",
        }),
        spec(S, "expected_inflation", "Inflation people expect", "% a year", {
          ...percent(0, 12),
          plain: "What people plan for when they agree on wages.",
        }),
        spec(S, "slope", "Inflation for one point less unemployment", "points", {
          ...percent(0, 3, 0.1),
          plain: "How steep the short-run curve is.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.event === "cost"
      ? [
          "Oil gets dearer. Could the government cut both unemployment and inflation with spending?",
          "Set the added inflation to 0. Which curve does the point move along now?",
          "What would happen if people started to expect the higher inflation? Try Spending changes.",
        ]
      : [
          "Open the tab Keep it there. What must happen to inflation if unemployment is held at 3%?",
          "Inflation is 8% and people expect it. Set unemployment to 7%: what does bringing it down cost?",
          "Lower the natural rate to 3%. Is there still a price to pay for 3% unemployment?",
        ],
  before: "Choose a cause and run. What happens to jobs and prices appears here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      { label: "Unemployment just after", value: r.short.unemployment, unit: "%" },
      { label: "Inflation just after", value: r.short.inflation, unit: "%" },
      { label: "Unemployment later", value: r.long.unemployment, unit: "%" },
      { label: "Inflation later", value: r.long.inflation, unit: "%" },
    ],
    how: p.event === "demand" ? "Later: once people expect it" : "Later: once costs stop rising",
  }),
  answer,
  marks: [
    {
      chart: "Phillips",
      phrase: /inflation (?:rises|falls) from [\d.−]+%/,
      trace: "Before",
      at: () => 0,
    },
    {
      chart: "Phillips",
      phrase: /inflation (?:rises|falls) from [\d.−]+% to [\d.−]+%/,
      trace: "Just after",
      at: () => 0,
    },
    { chart: "Phillips", phrase: /with inflation of [\d.−]+%/, trace: "Later", at: () => 0 },
  ],
  charts: ({ lines }) => [
    {
      tab: "Phillips curve",
      title: "Phillips curves: inflation against unemployment",
      data: traces(lines, {
        lrpc: { kind: "line", colour: COLOURS.grey },
        srpc: { kind: "line", colour: COLOURS.blue, dash: "dash" },
        srpc_after: { kind: "line", colour: COLOURS.blue },
        before: { kind: "dots", colour: INK },
        short: { kind: "dots", colour: COLOURS.orange },
        long: { kind: "dots", colour: COLOURS.green },
      }),
      layout: {
        xaxis: { title: { text: "Unemployment (%)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Inflation (% a year)" } },
      },
      names: {
        "Long run (LRPC)": "LRPC",
        "Short run before (SRPC₁)": "SRPC₁",
        "Short run after (SRPC₂)": "SRPC₂",
      },
    },
    ...(hasLine(lines, "held")
      ? [
          {
            tab: "Keep it there",
            title: "Inflation if unemployment is kept where the spending took it",
            data: traces(lines, {
              held: { kind: "line", colour: COLOURS.orange },
              let_go: { kind: "line", colour: COLOURS.green, dash: "dash" },
            }),
            layout: {
              xaxis: { title: { text: "Time (years)" }, dtick: 1 },
              yaxis: { title: { text: "Inflation (% a year)" } },
            },
            note: "Each year people expect the inflation they just had. Keeping unemployment away from its natural rate then takes a new surprise every year.",
          },
        ]
      : []),
  ],
  tables: ({ result: r }) => [
    {
      title: "Before, just after and later",
      columns: ["Before", "Just after", "Later"],
      rows: [
        ["Unemployment (%)", r.before.unemployment, r.short.unemployment, r.long.unemployment],
        ["Inflation (% a year)", r.before.inflation, r.short.inflation, r.long.inflation],
      ],
    },
    ...(r.held.length
      ? [
          {
            title: "Inflation if unemployment is kept there",
            columns: ["% a year"],
            rows: r.held.map((v, year) => [`Year ${year}`, v] as const),
          },
        ]
      : []),
  ],
};
