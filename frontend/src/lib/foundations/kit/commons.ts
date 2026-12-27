/** IB Foundations E11: common pool resources, a shared fishing ground (Economics 2.8). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, money, near, traces, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.commons"];
const S = "CommonsRequest";
const boats = (v: number) => `${whole(v)} boat${whole(v) === "1" ? "" : "s"}`;

/** Whether the 60 years of the picture end before the fish or the boats have settled. */
export function unsettled({
  parameters: p,
  result: r,
  lines,
}: Pick<R, "parameters" | "result" | "lines">) {
  const end = (id: string) => lines.find((l) => l.id === id)!.y.at(-1)!;
  return (
    Math.abs(end("fish") - r.settled.fish) > 0.05 * p.fish_at_first! ||
    Math.abs(end("boats") - r.settled.boats) > Math.max(0.5, 0.1 * r.settled.boats)
  );
}

function answer({ parameters: p, result: r }: R): string {
  const { free, best, settled: s } = r;
  if (free.boats === 0)
    return `Fishing doesn't pay here, so nobody keeps at it. Even with all ${whole(p.fish_at_first!)} t of fish in the sea, a boat would catch less than the ${money(p.boat_cost!)} a year it costs.`;
  const most = `${boats(best.boats)} there would be ${whole(best.fish)} t, and fishing would earn ${money(best.surplus)} a year more than it costs.`;
  const [left, before] = apart(s.fish, free.fish);
  const low = free.fish < 0.6 * p.fish_at_first!;
  const come = low
    ? `Shared fish run low because no boat pays for the fish it takes from the others. Boats keep coming until one more would earn nothing: that is at ${boats(free.boats)}, with ${left} t of fish left.`
    : `Shared fish hardly run low here, because boats are too dear for many to come. They stop coming when one more would earn nothing: that is at ${boats(free.boats)}, with ${left} t of fish left.`;
  if (p.policy === "none") return `${come} With only ${most}`;
  const rule =
    p.policy === "limit" ? `A limit of ${boats(p.licences!)}` : `A tax of ${money(p.tax!)} a boat`;
  if (!r.policy_bites)
    return p.policy === "limit"
      ? `${rule} changes nothing, because only ${boats(free.boats)} would come anyway. ${left} t of fish are left. With only ${most}`
      : `${come} With only ${most}`;
  if (s.boats === 0)
    return `${rule} keeps every boat away, so all ${left} t of fish stay in the sea and nobody gains from them. With ${most}`;
  const keeps = `${rule} leaves more fish in the sea: ${boats(s.boats)} ${whole(s.boats) === "1" ? "fishes" : "fish"} instead of ${whole(free.boats)}, and ${left} t are left instead of ${before} t.`;
  if (near(s.boats, best.boats))
    return `${keeps} The catch then sells for ${money(s.surplus)} a year more than the boats cost, the most this sea can give.`;
  const now = `The catch then sells for ${money(s.surplus)} a year more than the boats cost.`;
  return `${keeps} ${now} ${s.boats > best.boats ? "Fewer boats would give more" : "More boats would give more"}: up to ${money(best.surplus)}, with ${whole(best.boats)}.`;
}

const is = (policy: string) => (v: FormValues) => v.policy === policy;

export const commons: KitModule<R> = {
  groups: [
    {
      legend: "The rule",
      fields: [
        choice(
          S,
          "policy",
          "Who may fish",
          {
            none: "Anyone",
            limit: "Only boats with a licence",
            tax: "Anyone who pays a tax",
          },
          "Nobody owns the fish. A rule can keep some boats away.",
        ),
        {
          field: spec(S, "licences", "Licences", "boats", {
            slider: { min: 0, max: 30, step: 1 },
            plain: "How many boats are allowed out.",
          }),
          when: is("limit"),
        },
        {
          field: spec(S, "tax", "Tax on each boat", "$ a year", {
            slider: { min: 0, max: 15000, step: 500 },
            plain: "What each boat pays the government for fishing.",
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
          plain: "What a boat gets for the fish it catches.",
        }),
        spec(S, "boat_cost", "Cost of a boat", "$ a year", {
          slider: { min: 1000, max: 25000, step: 500 },
          plain: "Fuel, repairs, and what the owner could earn elsewhere.",
        }),
      ],
    },
    {
      legend: "The sea",
      more: true,
      fields: [
        spec(S, "fish_at_first", "Fish when nobody fishes", "t", {
          slider: { min: 200, max: 3000, step: 100 },
          plain: "The most fish this sea can feed.",
        }),
        spec(S, "growth", "Growth of a small stock", "% a year", {
          slider: { min: 5, max: 100, step: 5 },
          plain: "How fast the fish multiply when there are only a few.",
        }),
        spec(S, "catch_share", "Fish that one boat catches", "% a year", {
          slider: { min: 0.2, max: 3, step: 0.1 },
          plain: "The part of all the fish that one boat takes in a year.",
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
    {
      chart: "Revenue",
      phrase: /because only [\d.,]+ boats?/,
      trace: "Anyone may fish",
      at: () => 0,
    },
    {
      chart: "Revenue",
      phrase: /in the sea: [\d.,]+ boats?/,
      trace: "With your rule",
      at: () => 0,
    },
    {
      chart: "Revenue",
      phrase: /instead of [\d.,]*\d(?=, and)/,
      trace: "Anyone may fish",
      at: () => 0,
    },
    {
      chart: "Revenue",
      phrase: /With (?:only )?[\d.,]+ boats?/,
      trace: "Best number",
      at: () => 0,
    },
    {
      chart: "Revenue",
      phrase: /up to \$[\d.,]+, with [\d.,]*\d/,
      trace: "Best number",
      at: () => 0,
    },
  ],
  charts: ({ parameters: p, result: r, lines }) => {
    const stock = lines.find((l) => l.id === "fish")!.y;
    const dips =
      r.settled.boats >= 2 && Math.min(...stock) < r.settled.fish - 0.02 * p.fish_at_first!;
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
        note: `Fishing starts with 2 boats or fewer.${dips ? " Many boats come while there are still plenty of fish, so the stock first falls too far." : ""}${unsettled({ parameters: p, result: r, lines }) ? ` After these 60 years it still hasn't settled at ${whole(r.settled.fish)} t.` : ""}`,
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
