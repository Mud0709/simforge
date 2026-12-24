/** IB Foundations E7: trade and protection (Econ 4.1 and 4.2). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, money, near, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.trade"];
const S = "TradeRequest";
const NAMES = { tariff: "tariff", quota: "quota", subsidy: "subsidy" } as const;

function answer({ parameters: p, result: r }: R): string {
  const { no_trade: home, free_trade: free, after: a } = r;
  if (p.policy === "none" || !r.binding) {
    if (near(p.world_price!, home.buyers_pay))
      return "Nobody wins or loses from trade here: the world price is the same as the price at home, so there is no reason to trade.";
    const cs = money(Math.abs(free.consumer_surplus - home.consumer_surplus));
    const ps = money(Math.abs(free.producer_surplus - home.producer_surplus));
    const [p0, p1] = apart(home.buyers_pay, free.buyers_pay, money);
    const idle = p.policy === "none" ? "" : ` The ${NAMES[p.policy!]} changes nothing here.`;
    return (
      (r.exporter
        ? `Home firms win from trade: they can sell at ${p1} instead of ${p0} and gain ${ps}. Buyers lose ${cs}, because they now pay the world price too. `
        : `Buyers win from trade: they pay ${p1} instead of ${p0} and gain ${cs}. Home firms lose ${ps}, because they sell less and for less. `) +
      `The country as a whole gains ${money(r.gain_from_trade)}.${idle}`
    );
  }
  const firms = money(a.producer_surplus - free.producer_surplus);
  const buyers = money(free.consumer_surplus - a.consumer_surplus);
  const worse = money(free.welfare - a.welfare);
  const nobody = near(a.producer_surplus, free.producer_surplus);
  const [p0, p1] = apart(free.buyers_pay, a.buyers_pay, money);
  const win = nobody
    ? `No one at home wins from this ${NAMES[p.policy!]}, because home firms still can't compete.`
    : `Home firms win from this ${NAMES[p.policy!]} and gain ${firms}.`;
  if (p.policy === "subsidy")
    return `${win} Buyers still pay ${p1}, so they neither win nor lose. Taxpayers lose the ${money(-a.government)} it costs, which leaves the country ${worse} worse off.`;
  const lose = `Buyers lose ${buyers}, because the price goes from ${p0} to ${p1}.`;
  if (a.imports === 0)
    return p.policy === "quota"
      ? `${win} ${lose} A quota of 0 lets nothing in, so all the gains from trade are gone and the country is ${worse} worse off.`
      : `${win} ${lose} The tariff is so high that nothing is imported, so the government collects nothing and the country is ${worse} worse off.`;
  if (p.policy === "tariff")
    return `${win} ${lose} The government collects ${money(a.government)}, which leaves the country ${worse} worse off.`;
  return `${win} ${lose} Foreign sellers get ${money(r.quota_rent)} of that, which leaves the country ${worse} worse off.`;
}

export const trade: KitModule<R> = {
  groups: [
    {
      legend: "Trade",
      fields: [
        spec(S, "world_price", "World price", "$", {
          slider: { min: 1, max: 15, step: 0.5 },
          plain: "What one unit costs in the rest of the world. At home it would be $8.",
        }),
        choice(
          S,
          "policy",
          "Protection",
          {
            none: "None",
            tariff: "Tariff on imports",
            quota: "Import quota",
            subsidy: "Subsidy to home firms",
          },
          "How the government protects firms at home from imports.",
        ),
        {
          field: spec(S, "tariff", "Tariff per unit", "$", {
            slider: { min: 0, max: 5, step: 0.25 },
            plain: "A tax on every unit that comes in.",
          }),
          when: (v) => v.policy === "tariff",
        },
        {
          field: spec(S, "quota", "Units allowed in", "units", {
            slider: { min: 0, max: 600, step: 10 },
            plain: "The most units that may come in.",
          }),
          when: (v) => v.policy === "quota",
        },
        {
          field: spec(S, "subsidy", "Subsidy per unit", "$", {
            slider: { min: 0, max: 5, step: 0.25 },
            plain: "What the government pays home firms for every unit they make.",
          }),
          when: (v) => v.policy === "subsidy",
        },
      ],
    },
    {
      legend: "The home market: Qd = a − bP and Qs = c + dP",
      more: true,
      fields: [
        spec(S, "demand_intercept", "Demand intercept a", "units"),
        spec(S, "demand_slope", "Demand slope b", "units per $"),
        spec(S, "supply_intercept", "Supply intercept c", "units"),
        spec(S, "supply_slope", "Supply slope d", "units per $"),
      ],
    },
  ],
  tryThis: [
    "Add a tariff of $1. Who pays for the gain of home firms?",
    "Find the quota that gives the same price as a $1 tariff. Who gets the money now?",
    "Compare a $1 tariff with a $1 subsidy. Which one costs the country less?",
    "Raise the world price to $10. Who wins from trade now?",
  ],
  before: "Set the world price and run. The home market with and without trade appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Price buyers pay", value: money(r.after.buyers_pay) },
      { label: "Price with no trade", value: money(r.no_trade.buyers_pay) },
      r.after.imports >= 0
        ? { label: "Units imported", value: r.after.imports }
        : { label: "Units exported", value: -r.after.imports },
      { label: "Welfare lost to protection", value: money(r.free_trade.welfare - r.after.welfare) },
    ],
    how: "From exact formulas",
  }),
  answer,
  marks: [
    {
      chart: "The home market",
      phrase: /at \$[\d.,]+ instead of \$[\d.,]*\d|pay \$[\d.,]+ instead of \$[\d.,]*\d/,
      trace: "With no trade",
      at: () => 0,
    },
    {
      chart: "The home market",
      phrase: /the price goes from \$[\d.,]+ to \$[\d.,]*\d/,
      trace: "Made and bought",
      at: () => 1,
    },
  ],
  charts: (r) => [
    {
      tab: "Market",
      title: "The home market",
      data: traces(r.lines, {
        government: { kind: "area", colour: COLOURS.money },
        rent: { kind: "area", colour: COLOURS.soft },
        loss_made: { kind: "area", colour: COLOURS.loss },
        loss_bought: { kind: "area", colour: COLOURS.loss },
        demand: { kind: "line", colour: COLOURS.blue },
        supply: { kind: "line", colour: COLOURS.orange },
        world: { kind: "line", colour: COLOURS.grey },
        price: { kind: "line", colour: COLOURS.green, dash: "dash" },
        no_trade: { kind: "dots", colour: COLOURS.purple },
        units: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Quantity (units)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Price per unit ($)" }, rangemode: "tozero" },
      },
      names: {
        "Home demand": "D",
        "Home supply": "S",
        "World price": "Pw",
        "World price + tariff": "Pw + tariff",
        "Price with the quota": "Price with quota",
        "Price with the tariff": "Price with tariff",
      },
      note: `Buyers take ${whole(r.result.after.bought)} units and home firms make ${whole(r.result.after.made)}. The gap between the two dots is ${r.result.after.imports >= 0 ? "imported" : "exported"}.`,
    },
  ],
  tables: ({ result: { no_trade: n, free_trade: f, after: a, ...r } }) => [
    {
      title: "Three situations",
      columns: ["No trade", "Free trade", "With the policy"],
      rows: [
        ["Price buyers pay ($)", n.buyers_pay, f.buyers_pay, a.buyers_pay],
        ["Home firms get ($)", n.firms_get, f.firms_get, a.firms_get],
        ["Bought at home (units)", n.bought, f.bought, a.bought],
        ["Made at home (units)", n.made, f.made, a.made],
        ["Imports, or exports below 0 (units)", n.imports, f.imports, a.imports],
        [
          "Spent on imports, or earned below 0 ($, HL)",
          n.trade_value,
          f.trade_value,
          a.trade_value,
        ],
        ["Consumer surplus ($)", n.consumer_surplus, f.consumer_surplus, a.consumer_surplus],
        ["Producer surplus ($)", n.producer_surplus, f.producer_surplus, a.producer_surplus],
        ["Government ($)", n.government, f.government, a.government],
        ["Total welfare ($)", n.welfare, f.welfare, a.welfare],
      ],
    },
    {
      title: "Where the welfare goes (HL)",
      columns: ["$"],
      rows: [
        ["Units no longer bought", r.consumption_loss],
        ["Units made at home at a higher cost", r.production_loss],
        ["Extra paid to foreign sellers under a quota", r.quota_rent],
      ],
    },
  ],
};
