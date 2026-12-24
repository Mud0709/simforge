/** IB Foundations E6: exchange rates (Econ 4.5). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { percent } from "@/lib/workspace/answers/words";
import { apart, choice, COLOURS, money, near, traces, whole, hasLine } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.exchange_rate"];
const S = "ExchangeRateRequest";
const shift = { slider: { min: -400, max: 400, step: 10 } };

function answer({ parameters: p, result: r }: R): string {
  const [d, s] = [p.demand_shift!, p.supply_shift!];
  if (p.system === "fixed") {
    const held = `Nothing makes this currency stronger or weaker, because the central bank holds the pound at ${money(r.rate_before)}.`;
    if (r.bank_buys === 0)
      return `${held} At that rate people want exactly as many pounds as are offered, so it has nothing to do.`;
    const n = `£${whole(Math.abs(r.bank_buys))} million`;
    const dollars = `$${whole(Math.abs(r.reserves_change))} million`;
    return r.bank_buys < 0
      ? `${held} People want ${n} more a day than is offered. The bank sells them those pounds, and its dollar reserves grow by ${dollars} a day.`
      : `${held} Each day ${n} more is offered than people want. The bank buys it with ${dollars} of its dollar reserves, which can run out.`;
  }
  if (d === 0 && s === 0)
    return `Nothing made the currency stronger or weaker: demand and supply didn't shift, so the pound stays at ${money(r.rate_before)}.`;
  if (near(r.rate_before, r.rate_after))
    return `The currency got neither stronger nor weaker: demand and supply shifted by the same amount, so the pound stays at ${money(r.rate_after)}.`;
  const up = r.rate_after > r.rate_before;
  const [r0, r1] = apart(r.rate_before, r.rate_after, money);
  const cause =
    s === 0
      ? `${up ? "More" : "Less"} demand makes`
      : d === 0
        ? `${up ? "Less" : "More"} supply makes`
        : "Demand and supply both shifted, and together they make";
  return (
    `${cause} the pound ${up ? "stronger" : "weaker"}: it goes from ${r0} to ${r1}, ` +
    `${up ? "up" : "down"} ${percent(Math.abs(r.pound_change))}. British goods now cost Americans ` +
    `${up ? "more" : "less"}, and American goods cost people in Britain ${up ? "less" : "more"}.`
  );
}

export const exchangeRate: KitModule<R> = {
  groups: [
    {
      legend: "What changes",
      fields: [
        spec(S, "demand_shift", "Extra pounds wanted", "£ million a day", {
          ...shift,
          plain: "How many more pounds people want to buy, such as tourists going to Britain.",
        }),
        spec(S, "supply_shift", "Extra pounds offered", "£ million a day", {
          ...shift,
          plain: "How many more pounds people sell, such as Britons buying from abroad.",
        }),
        choice(
          S,
          "system",
          "Exchange rate system",
          {
            floating: "Floating",
            fixed: "Fixed (HL)",
          },
          "Floating: the market sets the rate. Fixed: the central bank holds it.",
        ),
      ],
    },
    {
      legend: "Two goods to price",
      fields: [
        spec(S, "export_price", "British good", "£", {
          slider: null,
          plain: "Its price at home. You see what an American pays.",
        }),
        spec(S, "import_price", "American good", "$", {
          slider: null,
          plain: "Its price at home. You see what a Briton pays.",
        }),
      ],
    },
    {
      legend: "The market: Qd = a − bR and Qs = c + dR",
      more: true,
      fields: [
        spec(S, "demand_intercept", "Demand intercept a", "£ million"),
        spec(S, "demand_slope", "Demand slope b", "£ million per $"),
        spec(S, "supply_intercept", "Supply intercept c", "£ million"),
        spec(S, "supply_slope", "Supply slope d", "£ million per $"),
      ],
    },
  ],
  tryThis: [
    "People in Britain start buying more American goods. Which shift is that? Try it.",
    "UK interest rates rise, so savers abroad want pounds. What happens to the pound?",
    "Fix the rate and keep the shift. What does the central bank have to do every day?",
    "Does a stronger pound help a British exporter? Look at the price of the British good.",
  ],
  before: "Shift demand or supply and run. The market for pounds before and after appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Price of one pound", value: money(r.rate_after) },
      { label: "Rate before", value: money(r.rate_before) },
      { label: "British good in dollars", value: money(r.export_price_after) },
      { label: "American good in pounds", value: money(r.import_price_after).replace("$", "£") },
    ],
    how: "From exact formulas for a made-up market",
  }),
  answer,
  marks: [
    { chart: "The market for", phrase: /goes from \$[\d.,]*\d/, trace: "Rate before", at: () => 0 },
    {
      chart: "The market for",
      phrase: /goes from \$[\d.,]+ to \$[\d.,]*\d/,
      trace: "Rate before",
      at: () => 1,
    },
    { chart: "The market for", phrase: /pound at \$[\d.,]*\d/, trace: "Fixed rate", at: () => 0 },
  ],
  charts: (r) => [
    {
      tab: "Market",
      title: "The market for pounds",
      data: traces(r.lines, {
        demand: {
          kind: "line",
          colour: COLOURS.blue,
          dash: hasLine(r.lines, "demand_after") ? "dash" : undefined,
        },
        demand_after: { kind: "line", colour: COLOURS.blue },
        supply: {
          kind: "line",
          colour: COLOURS.orange,
          dash: hasLine(r.lines, "supply_after") ? "dash" : undefined,
        },
        supply_after: { kind: "line", colour: COLOURS.orange },
        points: { kind: "dots", colour: INK },
        bank: { kind: "dots", colour: COLOURS.green },
      }),
      layout: {
        xaxis: { title: { text: "Pounds traded (£ million a day)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Exchange rate (dollars per pound)" }, rangemode: "tozero" },
      },
      names: {
        "Demand for pounds": hasLine(r.lines, "demand_after") ? "D₁" : "D",
        "Demand after": "D₂",
        "Supply of pounds": hasLine(r.lines, "supply_after") ? "S₁" : "S",
        "Supply after": "S₂",
      },
    },
  ],
  tables: ({ result: r, parameters: p }) => [
    {
      title: "Before and after",
      columns: ["Before", "After"],
      rows: [
        ["Exchange rate ($ per £)", r.rate_before, r.rate_after],
        [`British good at £${p.export_price} (in $)`, r.export_price_before, r.export_price_after],
        [`American good at $${p.import_price} (in £)`, r.import_price_before, r.import_price_after],
        ["Pounds wanted (£ million a day)", r.quantity_before, r.demand_after],
        ["Pounds offered (£ million a day)", r.quantity_before, r.supply_after],
      ],
    },
    {
      title: "The change",
      columns: ["Value"],
      rows: [
        ["Value of the pound in dollars", percent(r.pound_change, 3)],
        ["Value of the dollar in pounds", percent(r.dollar_change, 3)],
        ...(p.system === "fixed"
          ? ([
              ["Pounds the central bank buys (£ million a day)", r.bank_buys],
              ["Change in its dollar reserves ($ million a day)", r.reserves_change],
              ["Where a floating rate would go ($ per £)", r.market_rate_after],
            ] as const)
          : []),
      ],
    },
  ],
};
