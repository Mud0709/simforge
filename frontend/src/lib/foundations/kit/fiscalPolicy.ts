/** IB Foundations E13: fiscal policy (Econ 3.6). */
import { spec } from "@/lib/fields";
import { num, percent } from "@/lib/workspace/answers/words";
import { billion, diagram, diagramMarks } from "./adAs";
import { apart, choice, COLOURS, near, traces } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.fiscal_policy"];
const S = "FiscalPolicyRequest";
const allRounds = (v: FormValues) => v.rounds === "all";
/** In one round these shares matter only for taxes: part of a tax cut is saved or spent abroad. */
const shares = (v: FormValues) => allRounds(v) || Number(v.tax_change) !== 0;
const nothing = (v: number) => Math.abs(v) < 1e-9;

/** "a surplus of $5 billion", "a deficit of $45 billion", "no deficit". */
export const balance = (v: number) =>
  nothing(v)
    ? "a balanced budget"
    : `a ${v > 0 ? "surplus" : "deficit"} of ${billion(Math.abs(v))}`;

function cause({ parameters: p }: R): string {
  const [g, t] = [p.government_change!, p.tax_change!];
  const spend = `${g > 0 ? "spends" : "cuts its spending by"} ${billion(Math.abs(g))}${g > 0 ? " more" : ""}`;
  const tax = `${t > 0 ? "raises" : "cuts"} taxes by ${billion(Math.abs(t))}`;
  return `The government ${g === 0 ? tax : t === 0 ? spend : `${spend} and ${tax}`}`;
}

/**
 * The first round in words, where firms change their plans too: without them "cuts taxes, so total
 * spending falls" would read as a rule.
 */
function firstRound({ parameters: p, result: r }: R): string {
  const firms = r.investment_change;
  if (nothing(firms)) return "";
  const amount = (v: number) => `${billion(Math.abs(v))} ${v > 0 ? "more" : "less"}`;
  const others = p.government_change! + r.from_taxes;
  const link = others > 0 === firms > 0 ? "and" : "but";
  return p.tax_change === 0 || nothing(r.from_taxes)
    ? `, ${link} firms invest ${amount(firms)}`
    : `. Households spend ${amount(r.from_taxes)}, ${link} firms invest ${amount(firms)}`;
}

/** What it would take to bring output to potential. */
function gap({ parameters: p, result: r }: R): string {
  const [a, closing] = [r.after, r.closing_spending];
  if (nothing(a.output_gap)) return " That closes the gap.";
  if (closing === null) return "";
  const kind = a.output_gap > 0 ? "inflationary" : "recessionary";
  if (p.government! + closing < 0)
    return ` Even spending nothing at all would not close the ${kind} gap.`;
  const g = p.government_change!;
  if (nothing(closing)) {
    const what = g > 0 ? "extra spending" : g < 0 ? "cut in spending" : "tax change";
    return ` Without the ${what} there would be no gap.`;
  }
  const [now, need] = apart(Math.abs(g), Math.abs(closing), billion);
  const more = closing > 0;
  const to = more ? `spend ${need} more` : `cut its spending by ${need}`;
  if (g === 0) return ` To close the ${kind} gap it would also have to ${to}.`;
  const instead = g > 0 === more ? now : more ? `cut it by ${now}` : `spend ${now} more`;
  return ` To close the ${kind} gap it would have to ${to}, not ${instead}.`;
}

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const { before: b, after: a } = r;
  if (p.government_change === 0 && p.tax_change === 0)
    return `The government changes nothing, so output stays at ${billion(a.output)}. Change its spending or its taxes to see which curve moves.`;
  if (nothing(r.spending_change))
    return p.crowding_out! > 0 && !nothing(r.investment_change)
      ? `${cause(run)}, but total spending doesn't change: firms invest ${billion(Math.abs(r.investment_change))} ${r.investment_change < 0 ? "less" : "more"}. ${r.investment_change < 0 ? "The policy is completely crowded out, and" : "That makes up for all of it, so"} output stays at ${billion(a.output)}.`
      : `${cause(run)}, but total spending at home doesn't change, so output stays at ${billion(a.output)}.`;
  const more = r.spending_change > 0;
  const [y0, y1] = apart(b.output, a.output, billion);
  const [p0, p1] = apart(b.price_level, a.price_level);
  const way = (x: number, y: number) => (y > x ? "up" : "down");
  const output = near(b.output, a.output)
    ? `Output stays at ${y1}`
    : `Output goes ${way(b.output, a.output)} from ${y0} to ${y1}`;
  const prices = near(b.price_level, a.price_level)
    ? `the price level stays at ${p1}`
    : `the price level goes ${way(b.price_level, a.price_level)} from ${p0} to ${p1}`;
  return (
    `${cause(run)}${firstRound(run)}, so total spending ${more ? "rises" : "falls"} by ${billion(Math.abs(r.spending_change))}. ` +
    `${output}, and ${prices}. The government now has ${balance(r.budget_after)}.${gap(run)}`
  );
}

export const fiscalPolicy: KitModule<R> = {
  groups: [
    {
      legend: "What the government does",
      fields: [
        spec(S, "government_change", "Change in government spending", "$ billion", {
          slider: { min: -150, max: 150, step: 5 },
          letter: "ΔG",
          plain: "Extra money for things like roads, schools and nurses. A minus sign is a cut.",
        }),
        spec(S, "tax_change", "Change in taxes", "$ billion", {
          slider: { min: -150, max: 150, step: 5 },
          letter: "ΔT",
          plain: "What households pay on top of today’s taxes. A minus sign is a tax cut.",
        }),
      ],
    },
    {
      legend: "How the money travels",
      fields: [
        choice(
          S,
          "rounds",
          "Count",
          { first: "Only the first round", all: "Every round: the multiplier (HL)" },
          "Money that one person spends is what another person earns, and part of it is spent again.",
        ),
        {
          field: spec(S, "saved", "Saved of each extra $100", "$ (MPS × 100)", {
            slider: { min: 0, max: 40, step: 1 },
            plain: "The more people save, the sooner the rounds fade.",
          }),
          when: shares,
        },
        spec(S, "taxed", "Taxed of each extra $100", "$ (MPT × 100)", {
          slider: { min: 0, max: 50, step: 1 },
          plain: "Tax on extra income goes back to the government.",
        }),
        {
          field: spec(S, "imported", "Spent on imports of each extra $100", "$ (MPM × 100)", {
            slider: { min: 0, max: 40, step: 1 },
            plain: "Money for foreign goods leaves the country.",
          }),
          when: shares,
        },
        spec(S, "crowding_out", "Investment lost per $100 borrowed (HL)", "$", {
          slider: { min: 0, max: 100, step: 5 },
          plain: "When the government borrows more, loans get dearer and firms invest less.",
        }),
      ],
    },
    {
      legend: "The economy",
      fields: [
        choice(
          S,
          "supply_model",
          "Supply curve",
          { keynesian: "Keynesian", neoclassical: "Neoclassical" },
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
        spec(S, "government", "Government spending before", "$ billion"),
        spec(S, "revenue", "Tax revenue before", "$ billion"),
        spec(S, "potential_output", "Potential output", "$ billion"),
        spec(S, "ad_slope", "Demand slope α", "$ billion per point"),
        spec(S, "sras_slope", "Short-run supply slope β", "$ billion per point"),
      ],
    },
  ],
  tryThis: (v) => [
    "Cut taxes by 40 instead of spending 40 more. Which one moves demand further?",
    allRounds(v)
      ? "Double what people save. What happens to the multiplier?"
      : "Count every round. How much further does demand move?",
    "Set the investment lost to $100. What is left of the policy?",
    "Set total spending to 1100. Which way should fiscal policy go now?",
  ],
  before:
    "Change what the government spends or taxes and run. What happens to output, prices and the budget appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Output", value: billion(r.after.output) },
      { label: "Price level", value: r.after.price_level },
      { label: "Multiplier", value: r.multiplier },
      { label: "Budget balance", value: billion(r.budget_after) },
    ],
    how: "From exact formulas for made-up curves",
    about: {
      government: "Budget balance",
      revenue: "Budget balance",
      saved: ["Multiplier", "Output"],
      taxed: ["Multiplier", "Output", "Budget balance"],
      imported: ["Multiplier", "Output"],
    },
  }),
  answer,
  marks: diagramMarks,
  charts: (r) => [
    diagram(r.lines.filter((l) => l.id !== "rounds" && l.id !== "total")),
    {
      tab: "Rounds of spending (HL)",
      title: "How the first round grows",
      data: [
        ...r.lines
          .filter((l) => l.id === "rounds")
          .map((l) => ({
            type: "bar" as const,
            name: l.label,
            x: l.x,
            y: l.y,
            marker: { color: COLOURS.blue },
          })),
        ...traces(r.lines, { total: { kind: "dots", colour: COLOURS.orange } }),
      ],
      layout: {
        xaxis: { title: { text: "Round" }, dtick: 1 },
        yaxis: { title: { text: "Extra spending ($ billion)" } },
      },
      note:
        r.parameters.rounds === "all"
          ? `The first ${r.lines.find((l) => l.id === "rounds")!.x.length} rounds. All of them together come to ${billion(r.result.spending_change)}.`
          : "Only the first round is counted. Choose “Every round” to see the others.",
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "Before and after",
      columns: ["Before", "After"],
      rows: [
        ["Spending at a price level of 100 ($ billion)", r.before.spending, r.after.spending],
        ["Output ($ billion)", r.before.output, r.after.output],
        ["Price level (index)", r.before.price_level, r.after.price_level],
        [
          "Output gap; at full employment, demand it can't meet ($ billion)",
          r.before.output_gap,
          r.after.output_gap,
        ],
        ["Budget balance ($ billion)", r.budget_before, r.budget_after],
      ],
    },
    {
      title: "Where the change comes from",
      columns: ["Value"],
      rows: [
        ["First round, from taxes ($ billion)", r.from_taxes],
        ["First round, from investment ($ billion)", r.investment_change],
        ["First round in total ($ billion)", r.first_round],
        ["Multiplier", num(r.multiplier, 4)],
        ["All spending ($ billion)", r.spending_change],
        ["Tax on the change in output ($ billion)", r.extra_tax],
        ["Price level", percent(r.inflation, 3)],
        [
          "Change in government spending that would close the gap ($ billion)",
          r.closing_spending ?? "none",
        ],
      ],
    },
  ],
};
