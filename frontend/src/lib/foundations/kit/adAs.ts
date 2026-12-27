/** IB Foundations E5: the AD-AS diagram (Econ 3.2). */
import { guides } from "@/lib/charts/guides";
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import type { Rule } from "@/lib/workspace/points";
import { percent } from "@/lib/workspace/answers/words";
import { apart, choice, COLOURS, near, traces, whole, hasLine } from "./build";
import type { ChartSpec, KitModule, KitResponse, KitResponses } from "./types";

type R = KitResponses["economy.foundations.ad_as"];
const S = "FoundationsAdAsRequest";
const change = { slider: { min: -200, max: 200, step: 10 } };

export const billion = (v: number, sig = 3) =>
  `${v < 0 ? "−" : ""}$${whole(Math.abs(v), sig)} billion`;

function answer({ parameters: p, result: r }: R): string {
  const { before: b, after: a } = r;
  const spent = a.spending - b.spending;
  const supply = p.cost_shock !== 0 || p.potential_change !== 0;
  const up = a.output > b.output;
  const outputMoved = !near(a.output, b.output);
  const pricesMoved = !near(a.price_level, b.price_level);
  const [y0, y1] = apart(b.output, a.output, billion);
  const [p0, p1] = apart(b.price_level, a.price_level);
  const output = outputMoved
    ? `output goes ${up ? "up" : "down"} from ${y0} to ${y1}`
    : `output stays at ${y1}`;
  const prices = pricesMoved
    ? `the price level goes ${a.price_level > b.price_level ? "up" : "down"} from ${p0} to ${p1}`
    : `the price level stays at ${p1}`;

  if (spent === 0 && !supply)
    return `Spending didn't change, so ${output} and ${prices}. Change one of the parts of demand to see which one moves.`;
  if (spent === 0) {
    const nothing = !outputMoved && !pricesMoved;
    const why = nothing
      ? p.potential_change === 0
        ? "At full employment it is spending that sets prices, so a change in costs does nothing."
        : "The economy wasn't using everything it could make before either."
      : p.potential_change === 0
        ? p.cost_shock! > 0
          ? "Higher costs make firms charge more for the same output."
          : "Lower costs let firms charge less for the same output."
        : p.cost_shock === 0
          ? `The economy can now make ${p.potential_change! > 0 ? "more" : "less"} at full employment.`
          : "Costs and potential output both changed.";
    return `Spending didn't change here, but supply did: ${output}, and ${prices}. ${why}`;
  }
  const more = spent > 0 ? "More" : "Less";
  if (supply)
    return `${more} spending came together with a change in supply, so both curves moved: ${output}, and ${prices}.`;
  if (a.region === "short_run") {
    const [l0, l1] = apart(b.long_run_price_level!, a.long_run_price_level!);
    const start = `${more} spending changes both at first: ${output}, and ${prices}. `;
    const end = `the price level ends at ${l1} instead of ${l0}.`;
    if (near(a.output, a.potential_output))
      return `${start}That is just what the economy can keep making, so wages have no reason to change: ${end}`;
    const over = a.output > a.potential_output;
    return (
      `${start}That is ${over ? "more than the economy can keep making" : "less than the economy can make"}, so in the long run wages ` +
      `${over ? "rise" : "fall"} until output is ${billion(a.potential_output)}: ${end}`
    );
  }
  if (outputMoved && !pricesMoved)
    return (
      `${more} spending means ${spent > 0 ? "more" : "less"} output here, not ${spent > 0 ? "higher" : "lower"} prices: ` +
      `${output}, and ${prices}. There are idle workers and machines, so firms can ` +
      `${spent > 0 ? "make more" : "make less"} without changing their prices.`
    );
  if (!outputMoved)
    return (
      `${more} spending only means ${spent > 0 ? "higher" : "lower"} prices here: ${prices}, and ${output}. ` +
      "The economy is at full employment, so firms can't make more than this."
    );
  return (
    `${more} spending changes both here: ${output}, and ${prices}. ` +
    {
      spare: "There are idle workers and machines again, so prices stop falling.",
      bottleneck: "The economy is close to full employment, where making more gets more expensive.",
      full:
        "The economy is now at full employment" +
        (near(a.output_gap, 0)
          ? ", so any more spending would only raise prices."
          : `. People want ${billion(a.output_gap)} more than it can make, so prices rise instead.`),
    }[a.region]
  );
}

type Lines = KitResponse["lines"];

/** The outputs on the graph, with room on both sides so an upright supply line isn't the edge. */
function outputs(lines: Lines): [number, number] {
  const x = lines.flatMap((l) => l.x);
  const [low, high] = [Math.min(...x), Math.max(...x)];
  return [low - 0.05 * (high - low), high + 0.05 * (high - low)];
}

/**
 * Where short-run supply ends up once wages have changed: through the long-run point, with the slope
 * it had. The model gives only that point.
 */
function settled(lines: Lines): Lines {
  const now = lines.find((l) => l.id === "as_after") ?? lines.find((l) => l.id === "as");
  const end = lines.find((l) => l.id === "long_run");
  if (!now || !end) return [];
  const [x, y] = [end.x.at(-1)!, end.y.at(-1)!];
  const [x0, x1, y0, y1] = [now.x[0]!, now.x.at(-1)!, now.y[0]!, now.y.at(-1)!];
  const by = y - (y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));
  if (Math.abs(by) < 1e-6 * Math.abs(y)) return [];
  return [
    {
      id: "as_settled",
      label: "Short-run supply in the long run",
      x: now.x,
      y: now.y.map((v) => v + by),
    },
  ];
}

/** The AD-AS diagram, also drawn by the monetary policy page. */
export function diagram(given: Lines): ChartSpec {
  const lines = [...given, ...settled(given)];
  const long = hasLine(lines, "as_settled");
  const moved = hasLine(lines, "as_after");
  const at = lines.find((l) => l.id === "points");
  const heights = given.flatMap((l) => l.y);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const x = outputs(lines);
  const y: [number, number] = [low - 0.05 * (high - low), high + 0.05 * (high - low)];
  return {
    tab: "Diagram",
    title: "Demand and supply in the whole economy",
    data: traces(lines, {
      ad: {
        kind: "line",
        colour: COLOURS.blue,
        dash: hasLine(lines, "ad_after") ? "dash" : undefined,
      },
      ad_after: { kind: "line", colour: COLOURS.blue },
      as: {
        kind: "line",
        colour: COLOURS.orange,
        dash: hasLine(lines, "as_after") ? "dash" : undefined,
      },
      as_after: { kind: "line", colour: COLOURS.orange },
      as_settled: { kind: "line", colour: COLOURS.orange, dash: "dot" },
      lras: {
        kind: "line",
        colour: COLOURS.grey,
        dash: hasLine(lines, "lras_after") ? "dash" : undefined,
      },
      lras_after: { kind: "line", colour: COLOURS.grey },
      points: { kind: "dots", colour: INK },
      long_run: { kind: "dots", colour: COLOURS.green },
    }),
    layout: {
      xaxis: { title: { text: "Real output ($ billion)" }, range: x },
      yaxis: { title: { text: "Price level (index)" }, range: y },
      ...guides(
        [1, 0].flatMap((k) =>
          at ? [{ x: at.x[k]!, y: at.y[k]!, side: `PL${"₁₂"[k]}`, foot: `Y${"₁₂"[k]}` }] : [],
        ),
        [x[1], y[1]],
        [x[0], y[0]],
      ),
    },
    names: {
      "Demand before": hasLine(lines, "ad_after") ? "AD₁" : "AD",
      "Demand after": "AD₂",
      Supply: "AS",
      "Supply before": "AS₁",
      "Supply after": "AS₂",
      "Short-run supply": long ? "SRAS₁" : "SRAS",
      "Short-run supply in the long run": moved ? "SRAS₃" : "SRAS₂",
      "Short-run supply before": "SRAS₁",
      "Short-run supply after": "SRAS₂",
      "Long-run supply": "LRAS",
      "Long-run supply before": "LRAS₁",
      "Long-run supply after": "LRAS₂",
    },
    note: long
      ? "The dotted line is short-run supply once wages have changed, back at full employment."
      : undefined,
  };
}
/** Where an answer's "from ... to ..." is on that diagram. */
export const diagramMarks: readonly Rule[] = [
  { chart: "Demand and supply", phrase: /from \$[\d.,]+ billion/, trace: "Equil", at: () => 0 },
  {
    chart: "Demand and supply",
    phrase: /from \$[\d.,]+ billion to \$[\d.,]+ billion/,
    trace: "Equil",
    at: () => 1,
  },
  {
    chart: "Demand and supply",
    phrase: /price level ends at [\d.,]*\d/,
    trace: "In the long run",
    at: () => 1,
  },
  // When output doesn't move, the letters go with the price level.
  {
    chart: "Demand and supply",
    phrase: /: the price level goes \w+ from [\d.,]*\d/,
    trace: "Equil",
    at: () => 0,
  },
  {
    chart: "Demand and supply",
    phrase: /: the price level goes \w+ from [\d.,]+ to [\d.,]*\d/,
    trace: "Equil",
    at: () => 1,
  },
];

export const adAs: KitModule<R> = {
  groups: [
    {
      legend: "Supply curve",
      fields: [
        choice(
          S,
          "supply_model",
          "Model",
          {
            keynesian: "Keynesian",
            neoclassical: "Neoclassical",
          },
          "Two views of how a country’s supply works. The IB teaches both.",
        ),
      ],
    },
    {
      legend: "What changes",
      fields: [
        spec(S, "government_change", "Government spending", "$ billion", {
          ...change,
          plain: "How much more, or less, the government spends.",
        }),
        spec(S, "consumption_change", "Consumption", "$ billion", {
          ...change,
          plain: "How much more, or less, households spend.",
        }),
        spec(S, "investment_change", "Investment", "$ billion", {
          ...change,
          plain: "How much more, or less, firms spend on machines and buildings.",
        }),
        spec(S, "net_exports_change", "Exports minus imports", "$ billion", {
          ...change,
          plain: "How much more, or less, the rest of the world buys from here.",
        }),
        spec(S, "cost_shock", "Rise in firms' costs", "index points", {
          slider: { min: -20, max: 30, step: 1 },
          plain: "How much dearer it gets to make things, because of wages or oil.",
        }),
        spec(S, "potential_change", "Potential output", "$ billion", {
          ...change,
          plain: "How much more the country can make at full employment.",
        }),
      ],
    },
    {
      legend: "The starting economy",
      more: true,
      fields: [
        spec(S, "consumption", "Starting consumption", "$ billion"),
        spec(S, "investment", "Starting investment", "$ billion"),
        spec(S, "government", "Starting government spending", "$ billion"),
        spec(S, "net_exports", "Starting exports minus imports", "$ billion"),
        spec(S, "potential_output", "Starting potential output", "$ billion"),
        spec(S, "ad_slope", "Demand slope α", "$ billion per point"),
        spec(S, "sras_slope", "Short-run supply slope β", "$ billion per point"),
      ],
    },
  ],
  tryThis: [
    "Raise government spending to 150. Do prices still stay put?",
    "Keep the same spending and switch to the neoclassical model. What changes?",
    "Set all spending changes to 0 and raise firms' costs by 10. What happens to output and prices?",
    "Can you raise output without raising prices when the economy is at full employment?",
  ],
  before: "Change one part of demand or supply and run. The diagram before and after appears here.",
  readings: ({ result: { before: b, after: a } }) => ({
    items: [
      { label: "Output", value: billion(a.output) },
      { label: "Price level", value: a.price_level },
      { label: "Output before", value: billion(b.output) },
      // At full employment output can't pass what the economy can make: the gap is the extra demand.
      a.region === "full"
        ? { label: "Demand it can't meet", value: billion(a.output_gap) }
        : { label: "Output gap", value: billion(a.output_gap) },
    ],
    how: "From exact formulas for made-up curves",
  }),
  answer,
  marks: diagramMarks,
  charts: (r) => [diagram(r.lines)],
  tables: ({ result: { before: b, after: a, inflation, output_change } }) => [
    {
      title: "Before and after",
      columns: ["Before", "After"],
      rows: [
        ["Spending at a price level of 100 ($ billion)", b.spending, a.spending],
        ["Output ($ billion)", b.output, a.output],
        ["Price level (index)", b.price_level, a.price_level],
        ["Potential output ($ billion)", b.potential_output, a.potential_output],
        [
          "Output gap; at full employment, demand it can't meet ($ billion)",
          b.output_gap,
          a.output_gap,
        ],
        ...(a.long_run_price_level === null
          ? []
          : [
              [
                "Long-run price level (index)",
                b.long_run_price_level,
                a.long_run_price_level,
              ] as const,
            ]),
      ],
    },
    {
      title: "The change",
      columns: ["Value"],
      rows: [
        ["Output ($ billion)", output_change],
        ["Price level", percent(inflation, 3)],
      ],
    },
  ],
};
