/** IB Foundations E14: monopoly, monopolistic and perfect competition (Econ 2.11, HL). */
import { guides } from "@/lib/charts/guides";
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { apart, choice, COLOURS, money, traces, whole } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.market_power"];
const S = "MarketPowerRequest";
const perfect = (v: FormValues) => v.market === "perfect";
const monopoly = (v: FormValues) => v.market === "monopoly";
const longRun = (v: FormValues) => v.horizon === "long";
const units = (v: number) => `${whole(v)} unit${whole(v) === "1" ? "" : "s"}`;

function profit({ result: r }: R): string {
  if (r.profit_kind === "normal") return "It makes a normal profit: it just covers all its costs";
  return r.profit > 0
    ? `Its abnormal profit is ${money(r.profit)} a day`
    : `It loses ${money(-r.profit)} a day`;
}

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const long = p.horizon === "long" && p.market !== "monopoly";
  if (r.quantity === 0)
    return `The firm makes nothing. At ${money(r.price)} not even the first unit pays for itself, so it only loses its fixed costs, ${money(-r.profit)} a day.`;
  const does = `${units(r.quantity)} a day at ${money(r.price)} each`;
  if (p.market === "perfect")
    return long
      ? `In the long run no firm has an advantage: each makes ${does}. Firms came or left until the price was the lowest average cost. ${profit(run)}, and the last unit costs exactly its price.`
      : `This firm can't set the price. It makes ${does}, the output where one more unit would cost just that. ${profit(run)}, so in the long run firms will ${r.profit > 0 ? "enter and push the price down" : r.profit < 0 ? "leave and the price will rise" : "neither enter nor leave"}.`;
  if (r.capped) {
    const start = `With the limit the monopoly sells ${does}. `;
    if (r.shortage > 1e-9 * r.quantity)
      return `${start}Buyers want ${units(r.shortage)} more, but the next one would cost more than the limit allows, so there is a shortage. ${profit(run)}${r.profit < 0 ? ", so it would close in the long run" : ""}.`;
    return `${start}${profit(run)}. The welfare loss is ${r.welfare_loss < 1e-6 * r.revenue ? "gone" : `${money(r.welfare_loss)} a day`}${r.profit < 0 ? ", but it would close in the long run" : ""}.`;
  }
  const [made, best] = apart(r.quantity, r.best_quantity!, units);
  const useless =
    p.market === "monopoly" && p.rule === "cap"
      ? ` The limit of ${money(p.price_cap!)} changes nothing, because its price is lower already.`
      : "";
  const lost = `The best for everyone would be ${best}, so ${money(r.welfare_loss)} of welfare is lost.`;
  if (p.market === "monopolistic" && long)
    return `Rivals ${r.top_price! < p.top_price! ? "took buyers away" : "left"} until the profit was normal: the firm makes ${made} a day at ${money(r.price)} each. It keeps a little market power, though. ${lost}`;
  return `${p.market === "monopoly" ? "The monopoly" : "The firm"} makes ${made} a day and charges ${money(r.price)}, though the last one costs only ${money(r.marginal_cost)}. ${profit(run)}. ${lost}${useless}`;
}

export const marketPower: KitModule<R> = {
  groups: [
    {
      legend: "The market",
      fields: [
        choice(
          S,
          "market",
          "Who sells",
          {
            monopoly: "Monopoly: one firm",
            monopolistic: "Monopolistic competition: many brands",
            perfect: "Perfect competition: many equal firms",
          },
          "The fewer rivals a firm has, the more it can choose its own price.",
        ),
        {
          field: choice(
            S,
            "horizon",
            "Time",
            { short: "Short run", long: "Long run" },
            "In the long run new firms can enter, and losing firms leave.",
          ),
          when: (v) => !monopoly(v),
        },
        {
          field: spec(S, "market_price", "Market price", "$", {
            slider: { min: 0, max: 25, step: 0.5 },
            letter: "P",
            plain: "Set by the whole market. One small firm can’t change it.",
          }),
          when: (v) => perfect(v) && !longRun(v),
        },
        {
          field: choice(
            S,
            "rule",
            "Government",
            { none: "Does nothing", cap: "Sets a highest price" },
            "One way to deal with a monopoly is to limit what it may charge.",
          ),
          when: monopoly,
        },
        {
          field: spec(S, "price_cap", "Highest price allowed", "$", {
            slider: { min: 0, max: 20, step: 0.1 },
            plain: "The monopoly may charge less, but not more.",
          }),
          when: (v) => monopoly(v) && v.rule === "cap",
        },
      ],
    },
    {
      legend: "The buyers",
      fields: [
        {
          field: spec(S, "top_price", "Price at which nobody buys", "$", {
            slider: { min: 5, max: 40, step: 0.5 },
            letter: "a",
            plain: "The most that the keenest buyer would pay.",
          }),
          when: (v) => !perfect(v) && (monopoly(v) || !longRun(v)),
        },
        {
          field: spec(S, "demand_slope", "Price cut to sell one more", "$ per unit", {
            slider: { min: 0.02, max: 0.5, step: 0.01 },
            letter: "b",
            plain: "A small number means buyers have good substitutes: demand is elastic.",
          }),
          when: (v) => !perfect(v),
        },
      ],
    },
    {
      legend: "The costs",
      fields: [
        spec(S, "fixed_cost", "Fixed costs", "$ a day", {
          slider: { min: 10, max: 600, step: 10 },
          letter: "F",
          plain: "Rent and machines: the same however much is made.",
        }),
        spec(S, "first_cost", "Cost of the first unit", "$", {
          slider: { min: 0, max: 15, step: 0.5 },
          letter: "c",
          plain: "Materials and work for one unit.",
        }),
        spec(S, "cost_rise", "How fast costs rise", "$ per unit", {
          slider: { min: 0.01, max: 0.2, step: 0.01 },
          letter: "d",
          plain: "Each unit costs twice this much more than the one before.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    perfect(v)
      ? [
          "Lower the market price to 9. Why does the firm keep going although it loses money?",
          "Lower it to 3. Why does it stop now?",
          "Choose the long run. Where does the profit go?",
        ]
      : v.market === "monopolistic"
        ? [
            "Choose the long run. What happens to the profit, and why?",
            "Set the price cut to 0.05: more substitutes. What happens to the price?",
            "Switch to a monopoly in the long run. Why does it keep its profit?",
          ]
        : [
            "Raise the fixed costs to 300. What happens to the price?",
            "Let the government set a highest price of 10.4. How much welfare is still lost?",
            "Now try a highest price of 9. Who gains and who loses?",
            "Raise the fixed costs to 500. Is a monopoly always profitable?",
          ],
  before: "Choose a market and run. The firm's best output, price and profit appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Price", value: money(r.price) },
      { label: "Units a day", value: r.quantity },
      { label: "Profit a day", value: money(r.profit) },
      r.best_quantity === null
        ? {
            label: "Average cost",
            value: r.average_cost === null ? "none made" : money(r.average_cost),
          }
        : { label: "Welfare lost a day", value: money(r.welfare_loss) },
    ],
    how: "From exact formulas for made-up curves",
    about: { fixed_cost: "Profit a day" },
  }),
  answer,
  marks: [
    {
      chart: "The firm's choice",
      phrase: /[\d.,]+ units? a day/,
      trace: "What the firm does",
      at: () => 0,
    },
    {
      chart: "The firm's choice",
      phrase: /everyone would be [\d.,]+ units?/,
      trace: "Best for society",
      at: () => 0,
    },
  ],
  charts: (r): ChartSpec[] => {
    const { quantity: q, best_quantity: best, price, top_price: top, average_cost: ac } = r.result;
    const high = Math.max(top ?? 0, price, ac ?? 0, r.result.marginal_cost);
    const wide = 1.25 * Math.max(q, best ?? 0, q === 0 ? 50 : 0);
    return [
      {
        tab: "Diagram",
        title: "The firm's choice",
        data: traces(r.lines, {
          profit: { kind: "area", colour: COLOURS.money },
          loss: { kind: "area", colour: "rgba(217, 119, 6, 0.28)" },
          welfare: { kind: "area", colour: COLOURS.loss },
          demand: { kind: "line", colour: COLOURS.blue },
          mr: { kind: "line", colour: COLOURS.purple },
          mc: { kind: "line", colour: COLOURS.orange },
          ac: { kind: "line", colour: COLOURS.green },
          cap: { kind: "line", colour: COLOURS.grey, dash: "dash" },
          choice: { kind: "dots", colour: INK },
          best: { kind: "dots", colour: COLOURS.brown },
        }),
        layout: {
          xaxis: { title: { text: "Units a day" }, range: [0, wide] },
          yaxis: { title: { text: "Price and cost ($)" }, range: [0, 1.12 * high] },
          ...guides(q > 0 ? [{ x: q, y: price, side: "P", foot: "Q" }] : [], [wide, 1.12 * high]),
        },
        names: {
          Demand: "D = AR",
          Price: "P = AR = MR",
          "Marginal revenue": "MR",
          "Marginal cost": "MC",
          "Average cost": "AC",
        },
      },
      {
        tab: "Profit",
        title: "Profit at every output",
        data: traces(r.lines, {
          revenues: { kind: "line", colour: COLOURS.blue },
          costs: { kind: "line", colour: COLOURS.orange },
          profits: { kind: "line", colour: COLOURS.green },
          most: { kind: "dots", colour: INK },
        }),
        layout: {
          xaxis: { title: { text: "Units a day" } },
          yaxis: { title: { text: "$ a day" } },
        },
        names: { Revenue: "TR", "Total cost": "TC", "Profit at each output": "Profit" },
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "The firm",
      columns: ["Value"],
      rows: [
        ["Units a day", r.quantity],
        ["Price ($)", r.price],
        [
          r.capped ? "Marginal revenue without the limit ($)" : "Marginal revenue ($)",
          r.marginal_revenue,
        ],
        ["Marginal cost ($)", r.marginal_cost],
        ["Average cost ($)", r.average_cost ?? "none made"],
        ["Revenue ($ a day)", r.revenue],
        ["Total cost ($ a day)", r.total_cost],
        ["Profit ($ a day)", r.profit],
        ["Price elasticity of demand (size)", r.elasticity ?? "not worked out"],
      ],
    },
    ...(r.best_quantity === null
      ? []
      : [
          {
            title: "Compared with the best for society",
            columns: ["Value"],
            rows: [
              ["Best number of units a day", r.best_quantity],
              ["Price there ($)", r.best_price],
              ["Welfare lost ($ a day)", r.welfare_loss],
              ["Consumer surplus ($ a day)", r.consumer_surplus],
              ["Shortage (units a day)", r.shortage],
            ] as const,
          },
        ]),
  ],
};
