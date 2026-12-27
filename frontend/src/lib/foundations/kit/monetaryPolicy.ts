/** IB Foundations E10: monetary policy (Econ 3.5). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num, percent } from "@/lib/workspace/answers/words";
import { billion, diagram, diagramMarks } from "./adAs";
import { apart, choice, COLOURS, hasLine, near, traces } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.monetary_policy"];
const S = "MonetaryPolicyRequest";
const MONEY = ["money_demand", "money_supply", "money_supply_after", "money_points"];
const byRate = (v: FormValues) => v.policy === "rate";
const byMoney = (v: FormValues) => v.policy === "money";
const rate = (v: number, sig = 3) => `${num(v, sig)}%`;

/** What it would take to bring output to potential. */
function gap({ result: r }: R): string {
  const [now, closing] = [r.money_after.interest_rate, r.closing_rate];
  if (closing === null) return "";
  if (near(closing, now) || Math.abs(closing - now) < 1e-9)
    return " That is exactly what the economy can keep making, so the gap is closed.";
  if (closing < 0) return " Even a rate of 0% would not close the gap.";
  const kind = r.after.output_gap > 0 ? "inflationary" : "recessionary";
  return ` It would take a rate of ${rate(closing)} to close the ${near(r.after.output_gap, 0) ? "" : `${kind} `}gap.`;
}

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const [i0, i1] = [r.money_before.interest_rate, r.money_after.interest_rate];
  const { before: b, after: a } = r;
  if (i0 === i1)
    return r.at_floor
      ? `The bank can't steer any further: the interest rate is already ${rate(i1)} and can't go lower. So nobody spends more, and output stays at ${billion(a.output)}. This is where monetary policy runs out.`
      : `The interest rate stays at ${rate(i1)}, so nothing pushes spending up or down: output stays at ${billion(a.output)}.`;
  const cut = i1 < i0;
  const [r0, r1] = apart(i0, i1, rate);
  const cause =
    p.policy === "money"
      ? `${cut ? "More" : "Less"} money in the economy takes the interest rate from ${r0} to ${r1}, which makes loans ${cut ? "cheaper" : "dearer"}`
      : `${cut ? "Cutting" : "Raising"} the interest rate from ${r0} to ${r1} makes loans ${cut ? "cheaper" : "dearer"}`;
  const floor = r.at_floor ? " The rate can't go below 0%, so it stops there." : "";
  const spent = Math.abs(r.consumption_change + r.investment_change);
  if (spent === 0)
    return `${cause}, but nobody reacts, so output stays at ${billion(a.output)}.${floor} ${p.confidence === 0 ? (cut ? "When people are too worried to borrow, a cheap loan changes nothing." : "The interest rate only works through how much people react.") : "In this economy spending doesn't depend on the interest rate."}`;
  const [y0, y1] = apart(b.output, a.output, billion);
  const [p0, p1] = apart(b.price_level, a.price_level);
  const way = (x: number, y: number) => (y > x ? "up" : "down");
  const output = near(b.output, a.output)
    ? `Output stays at ${y1}`
    : `Output goes ${way(b.output, a.output)} from ${y0} to ${y1}`;
  const prices = near(b.price_level, a.price_level)
    ? `the price level stays at ${p1}`
    : `the price level goes ${way(b.price_level, a.price_level)} from ${p0} to ${p1}`;
  const name = `This is ${cut ? "expansionary" : "contractionary"} policy: `;
  return (
    `${name}${cause[0]!.toLowerCase()}${cause.slice(1)}, so households and firms want to spend ${billion(spent)} ${cut ? "more" : "less"}. ` +
    `${output}, and ${prices}.${floor || gap(run)}`
  );
}

export const monetaryPolicy: KitModule<R> = {
  groups: [
    {
      legend: "What the central bank does",
      fields: [
        choice(
          S,
          "policy",
          "Its tool",
          {
            rate: "Sets the interest rate",
            money: "Changes the supply of money (HL)",
          },
          "A central bank steers spending by making loans cheaper or dearer.",
        ),
        {
          field: spec(S, "rate_change", "Change in the interest rate", "percentage points", {
            slider: { min: -6, max: 6, step: 0.1 },
            letter: "Δi",
            plain:
              "How much the bank adds to the rate. A cut (minus) is expansionary, a rise contractionary.",
          }),
          when: byRate,
        },
        {
          field: spec(S, "money_change", "Change in the supply of money", "$ billion", {
            slider: { min: -120, max: 120, step: 5 },
            letter: "ΔM",
            plain: "How much money the bank adds. A minus sign takes money out.",
          }),
          when: byMoney,
        },
      ],
    },
    {
      legend: "The economy",
      fields: [
        spec(S, "starting_rate", "Interest rate before", "% a year", {
          slider: { min: 0, max: 10, step: 0.5 },
          letter: "i",
          plain: "What a loan costs a year before the bank does anything.",
        }),
        spec(S, "confidence", "How much people react", "% of usual", {
          slider: { min: 0, max: 100, step: 5 },
          plain: "100 is the usual reaction. 0 means nobody borrows more, however cheap it is.",
        }),
        choice(
          S,
          "supply_model",
          "Supply curve",
          {
            keynesian: "Keynesian",
            neoclassical: "Neoclassical",
          },
          "Two views of how a country’s supply works. The IB teaches both.",
        ),
        spec(S, "spending", "Total spending before", "$ billion", {
          slider: { min: 700, max: 1200, step: 10 },
          plain: "What households, firms, the government and foreign buyers spend together.",
        }),
      ],
    },
    {
      legend: "More about this economy",
      more: true,
      fields: [
        spec(S, "expected_inflation", "Expected inflation", "% a year"),
        spec(S, "consumption_response", "Extra consumption per point off the rate", "$ billion"),
        spec(S, "investment_response", "Extra investment per point off the rate", "$ billion"),
        spec(S, "money_supply", "Money before", "$ billion"),
        spec(S, "money_response", "Extra money held per point off the rate", "$ billion"),
        spec(S, "potential_output", "Potential output", "$ billion"),
        spec(S, "ad_slope", "Demand slope α", "$ billion per point"),
        spec(S, "sras_slope", "Short-run supply slope β", "$ billion per point"),
      ],
    },
  ],
  tryThis: (v) => [
    v.policy === "money"
      ? "Add 52 of money instead. Is the recessionary gap gone?"
      : "Cut the rate by 2.6 points instead. Is the recessionary gap gone?",
    v.policy === "money"
      ? "Add 200 of money. Why does the interest rate stop falling?"
      : "Cut the rate by 8 points. Why does it stop at 0?",
    "Halve how much people react. How much weaker is the policy?",
    "Set total spending to 1100. Which way should the interest rate go now?",
  ],
  before:
    "Change the interest rate and run. What happens to spending, output and prices appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Output", value: billion(r.after.output) },
      { label: "Price level", value: r.after.price_level },
      { label: "Interest rate", value: r.money_after.interest_rate, unit: "%" },
      { label: "Real interest rate", value: r.money_after.real_rate, unit: "%" },
    ],
    how: "From exact formulas for made-up curves",
    about: {
      expected_inflation: "Real interest rate",
      money_supply: "Interest rate",
      money_response: "Interest rate",
    },
  }),
  answer,
  marks: [
    ...diagramMarks,
    // When output doesn't move, the letters go with the price level.
    {
      chart: "Demand and supply",
      phrase: /stays at \$[\d.,]+ billion, and the price level goes \w+ from [\d.,]*\d/,
      trace: "Equil",
      at: () => 0,
    },
    {
      chart: "Demand and supply",
      phrase: /stays at \$[\d.,]+ billion, and the price level goes \w+ from [\d.,]+ to [\d.,]*\d/,
      trace: "Equil",
      at: () => 1,
    },
    {
      chart: "The market for money",
      phrase: /interest rate from [\d.]+%/,
      trace: "Interest rate",
      at: () => 0,
    },
    {
      chart: "The market for money",
      phrase: /interest rate from [\d.]+% to [\d.]+%/,
      trace: "Interest rate",
      at: () => 1,
    },
  ],
  charts: (r) => [
    diagram(r.lines.filter((l) => !MONEY.includes(l.id))),
    {
      tab: "Money market (HL)",
      title: "The market for money",
      data: traces(r.lines, {
        money_demand: { kind: "line", colour: COLOURS.blue },
        money_supply: {
          kind: "line",
          colour: COLOURS.orange,
          dash: hasLine(r.lines, "money_supply_after") ? "dash" : undefined,
        },
        money_supply_after: { kind: "line", colour: COLOURS.orange },
        money_points: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Money ($ billion)" } },
        yaxis: { title: { text: "Interest rate (% a year)" }, rangemode: "tozero" },
      },
      names: {
        "Money demand": "MD",
        "Money supply": "MS",
        "Money supply before": "MS₁",
        "Money supply after": "MS₂",
      },
      note: r.result.at_floor
        ? "The rate stops at 0. Any more money than people want there is just held."
        : undefined,
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "Before and after",
      columns: ["Before", "After"],
      rows: [
        ["Interest rate (% a year)", r.money_before.interest_rate, r.money_after.interest_rate],
        ["Real interest rate (% a year)", r.money_before.real_rate, r.money_after.real_rate],
        ["Money ($ billion)", r.money_before.money, r.money_after.money],
        ["Spending at a price level of 100 ($ billion)", r.before.spending, r.after.spending],
        ["Output ($ billion)", r.before.output, r.after.output],
        ["Price level (index)", r.before.price_level, r.after.price_level],
        [
          "Output gap; at full employment, demand it can't meet ($ billion)",
          r.before.output_gap,
          r.after.output_gap,
        ],
      ],
    },
    {
      title: "The change",
      columns: ["Value"],
      rows: [
        ["Consumption ($ billion)", r.consumption_change],
        ["Investment ($ billion)", r.investment_change],
        ["Output ($ billion)", r.output_change],
        ["Price level", percent(r.inflation, 3)],
        [
          "Interest rate that would close the gap (% a year)",
          r.closing_rate === null || r.closing_rate < 0 ? "none" : r.closing_rate,
        ],
      ],
    },
  ],
};
