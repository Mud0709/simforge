/** IB Foundations E11: common pool resources, a shared fishing ground (Economics 2.8). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, money, near, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.commons"];
const S = "CommonsRequest";
const boats = (v: number) => `${whole(v)} boat${whole(v) === "1" ? "" : "s"}`;

function answer({ parameters: p, result: r }: R): string {
  const { free, best, settled: s } = r;
  if (free.boats === 0)
    return `Nobody fishes here. Even with all ${whole(p.fish_at_first!)} t of fish in the sea, a boat would catch less than the ${money(p.boat_cost!)} a year it costs.`;
  const most = `${boats(best.boats)} would leave ${whole(best.fish)} t and earn ${money(best.surplus)} a year more than ${best.boats === 1 ? "it costs" : "they cost"}.`;
  const [left, before] = apart(s.fish, free.fish);
  if (p.policy === "none")
    return `Shared fish run low because no boat pays for the fish it takes from the others. Boats keep coming until one more would earn nothing: that is at ${boats(free.boats)}, with ${left} t of fish left. Only ${most}`;
  const rule =
    p.policy === "limit" ? `A limit of ${boats(p.licences!)}` : `A tax of ${money(p.tax!)} a boat`;
  if (!r.policy_bites)
    return p.policy === "limit"
      ? `${rule} changes nothing, because only ${boats(free.boats)} would come anyway. Fish still run low, with ${left} t left. Only ${most}`
      : `Without a tax, boats keep coming until one more would earn nothing: that is at ${boats(free.boats)}, with ${left} t of fish left. Only ${most}`;
  if (s.boats === 0)
    return `${rule} keeps every boat away, so all ${left} t of fish stay in the sea and nobody gains from them. A few boats would be better: ${most}`;
  const keeps = `${rule} stops the fish from running low: ${boats(s.boats)} fish instead of ${whole(free.boats)}, and ${left} t are left instead of ${before} t.`;
  if (near(s.boats, best.boats))
    return `${keeps} The catch then sells for ${money(s.surplus)} a year more than the boats cost, the most this sea can give.`;
  const now = `The catch then sells for ${money(s.surplus)} a year more than the boats cost.`;
  return `${keeps} ${now} ${s.boats > best.boats ? "Fewer boats would give more" : "A few more boats would give more"}: up to ${money(best.surplus)}, with ${whole(best.boats)}.`;
}

const is = (policy: string) => (v: FormValues) => v.policy === policy;

export const commons: KitModule<R> = {
  groups: [
    {
      legend: "The rule",
      fields: [
        choice(S, "policy", "Who may fish", {
          none: "Anyone",
          limit: "Only boats with a licence",
          tax: "Anyone who pays a tax",
        }),
        {
          field: spec(S, "licences", "Licences", "boats", { slider: { min: 0, max: 30, step: 1 } }),
          when: is("limit"),
        },
        {
          field: spec(S, "tax", "Tax on each boat", "$ a year", {
            slider: { min: 0, max: 15000, step: 500 },
          }),
          when: is("tax"),
        },
      ],
    },
    {
      legend: "Fishing",
      fields: [
        spec(S, "price", "Price of fish", "$ per tonne", {
          slider: { min: 500, max: 8000, step: 100 },
        }),
        spec(S, "boat_cost", "Cost of a boat", "$ a year", {
          slider: { min: 1000, max: 25000, step: 500 },
        }),
      ],
    },
    {
      legend: "The sea",
      more: true,
      fields: [
        spec(S, "fish_at_first", "Fish when nobody fishes", "t", {
          slider: { min: 200, max: 3000, step: 100 },
        }),
        spec(S, "growth", "Growth of a small stock", "% a year", {
          slider: { min: 5, max: 100, step: 5 },
        }),
        spec(S, "catch_share", "Fish that one boat catches", "% a year", {
          slider: { min: 0.2, max: 3, step: 0.1 },
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.policy === "limit"
      ? [
          "Allow 30 boats. Why does nothing change?",
          "Try 12, then 5. Fewer boats leave more fish, but is the sea worth more?",
          "What would you need to know to choose the right number of licences?",
        ]
      : v.policy === "tax"
        ? [
            "Raise the tax until all the boats stay away. How high is that?",
            "Compare a tax of 6000 with 12 licences. What is the same, and who gets the money?",
            "The price of fish doubles to 4000. Does the same tax still work?",
          ]
        : [
            "Fish becomes dearer: raise the price to 4000. Do more fish survive, or fewer?",
            "Now limit the boats to 12. Which gives more money to share out?",
            "Make boats cheaper. Why does that leave the fishers no better off in the end?",
          ],
  before: "Choose a rule and run. How many boats come, and how many fish are left, appears here.",
  readings: ({ result: { settled: s, best } }) => ({
    items: [
      { label: "Boats", value: s.boats, unit: "" },
      { label: "Fish left", value: s.fish, unit: "t" },
      { label: "Catch", value: s.catch, unit: "t a year" },
      {
        label: "Revenue less the cost of the boats",
        value: near(s.surplus + best.surplus, best.surplus) ? 0 : s.surplus,
        unit: "$ a year",
      },
    ],
    how: "Exact formulas for where it settles",
  }),
  answer,
  marks: [
    {
      chart: "Revenue",
      phrase: /that is at [\d.,]+ boats?/,
      trace: "Anyone may fish",
      at: () => 0,
    },
    { chart: "Revenue", phrase: /only [\d.,]+ boats?/, trace: "Anyone may fish", at: () => 0 },
    { chart: "Revenue", phrase: /low: [\d.,]+ boats?/, trace: "With your rule", at: () => 0 },
    {
      chart: "Revenue",
      phrase: /instead of [\d.,]*\d(?=, and)/,
      trace: "Anyone may fish",
      at: () => 0,
    },
    { chart: "Revenue", phrase: /Only [\d.,]+ boats?/, trace: "Best number", at: () => 0 },
    { chart: "Revenue", phrase: /better: [\d.,]+ boats?/, trace: "Best number", at: () => 0 },
    {
      chart: "Revenue",
      phrase: /up to \$[\d.,]+, with [\d.,]*\d/,
      trace: "Best number",
      at: () => 0,
    },
  ],
  charts: ({ parameters: p, result: r, lines }) => {
    const free = r.free.boats > 0;
    return [
      {
        tab: "Money",
        title: "Revenue and cost for every number of boats",
        data: traces(lines, {
          revenue: { kind: "line", colour: COLOURS.blue },
          cost: { kind: "line", colour: COLOURS.orange },
          ...(free && { best: { kind: "dots", colour: COLOURS.green } }),
          free: { kind: "dots", colour: INK },
          ...(r.policy_bites && { here: { kind: "dots", colour: COLOURS.purple } }),
        }),
        layout: {
          xaxis: { title: { text: "Boats" }, rangemode: "tozero" },
          yaxis: { title: { text: "Money ($ a year)" }, rangemode: "tozero" },
        },
        names: { "Revenue of all boats": "Revenue", "Cost of all boats": "Cost" },
        note: "Each point of the revenue line gives the fish time to settle. The gap above the cost line is what the sea gives.",
      },
      {
        tab: "Fish",
        title: "Fish in the sea, year by year",
        data: traces(lines, {
          fish: { kind: "line", colour: COLOURS.blue },
          ...(free && { fish_best: { kind: "line", colour: COLOURS.green, dash: "dash" } }),
        }),
        layout: {
          xaxis: { title: { text: "Time (years)" } },
          yaxis: { title: { text: "Fish (tonnes)" }, range: [0, 1.05 * p.fish_at_first!] },
        },
        note: "Fishing starts in year 0. Too many boats come while there are still plenty of fish, so the stock first falls too far.",
      },
      {
        tab: "Boats",
        title: "Boats, year by year",
        data: traces(lines, { boats: { kind: "line", colour: COLOURS.purple } }),
        layout: {
          xaxis: { title: { text: "Time (years)" } },
          yaxis: { title: { text: "Boats" }, rangemode: "tozero" },
        },
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "Where it settles",
      columns: ["Anyone may fish", "With your rule", "Best number"],
      rows: (
        [
          ["Boats", "boats"],
          ["Fish left (t)", "fish"],
          ["Catch (t a year)", "catch"],
          ["Revenue less the cost of the boats ($ a year)", "surplus"],
        ] as const
      ).map(([name, key]) => [name, r.free[key], r.settled[key], r.best[key]] as const),
    },
    {
      title: "The tax that leads to the best number",
      columns: ["Value"],
      rows: [["Tax on each boat ($ a year)", r.best_tax]],
    },
  ],
};
