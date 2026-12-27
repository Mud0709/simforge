/** IB Foundations E4: externalities (Econ 2.8). */
import { guides } from "@/lib/charts/guides";
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { choice, COLOURS, distinct, money, near, traces } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.externalities"];
const S = "ExternalitiesRequest";
const POLICIES = {
  none: "None",
  tax: "Tax",
  subsidy: "Subsidy",
  permits: "Permits or a limit",
};

const first = () => 0;

function answer({ parameters: p, result: s }: R): string {
  const harm = p.externality!.startsWith("negative");
  const [best, market, after] = distinct([
    s.best.quantity,
    s.market.quantity,
    s.after.quantity,
  ]) as [string, string, string];
  const each = money(p.external_amount!);
  const lost = (v: number) => money(v);
  const start = `${best} units is best for everyone`;
  if (p.policy === "none" || !s.binding) {
    const nothing =
      p.policy === "none"
        ? ""
        : p.policy === "permits"
          ? ` The limit changes nothing, because the market makes no more than that anyway.`
          : ` A ${p.policy} of $0 changes nothing.`;
    return harm
      ? `${start}, but the market makes ${market}. Each unit does ${each} of harm to other people, ` +
          `and nobody in the market pays for it, so ${lost(s.market.welfare_loss)} of welfare is lost.${nothing}`
      : `${start}, but the market only makes ${market}. Each unit brings ${each} of good to other ` +
          `people, and nobody pays for that part, so ${lost(s.market.welfare_loss)} of welfare is missed.${nothing}`;
  }
  const name = { tax: `${money(p.policy_rate!)} tax`, subsidy: `${money(p.policy_rate!)} subsidy` };
  const what = p.policy === "permits" ? "limit" : name[p.policy as "tax" | "subsidy"];
  if (s.after.welfare_loss === 0)
    return (
      `${start}, and the ${what} moves the market there from ${market}. ` +
      (p.policy === "permits"
        ? `Each permit is worth ${money(s.permit_price)}, the same as the tax that would do this job.`
        : `The ${p.policy} equals the ${harm ? "harm" : "good"} each unit does to other people, so buyers and sellers now take it into account.`)
    );
  const same = near(s.after.welfare_loss, s.market.welfare_loss);
  const closer = s.after.welfare_loss < s.market.welfare_loss;
  const wrongWay = s.after.quantity < s.market.quantity !== harm;
  return (
    `${start}. The ${what} moves the market from ${market} to ${after}, which is ` +
    (wrongWay
      ? "the wrong way. "
      : `${s.after.quantity > s.best.quantity ? (harm ? "still too many" : "too many") : harm ? "too few" : "still too few"}. `) +
    (same
      ? `The welfare lost stays at ${lost(s.after.welfare_loss)}, because the market is now as far from the best on the other side.`
      : `The welfare lost ${closer ? "falls" : "grows"} from ${lost(s.market.welfare_loss)} to ${lost(s.after.welfare_loss)}.`)
  );
}

const rate = (v: FormValues) => v.policy === "tax" || v.policy === "subsidy";

/** What the policy adds to the diagram: a moved cost line, or a wall at the number of permits. */
function policyLine({ parameters: p, result: s, lines }: R): R["lines"] {
  const cost = lines.find((l) => l.id === "mpc");
  if (!cost) return [];
  if (p.policy === "permits") {
    const top = Math.max(...lines.flatMap((l) => l.y));
    return [
      {
        id: "policy",
        label: "Permits allowed",
        x: [p.permit_quantity!, p.permit_quantity!],
        y: [0, top],
      },
    ];
  }
  if ((p.policy !== "tax" && p.policy !== "subsidy") || !p.policy_rate) return [];
  const by = p.policy === "tax" ? p.policy_rate : -p.policy_rate;
  // The line where it is above 0: a subsidy can't make a price negative.
  const points = cost.x.map((x, i) => [x, cost.y[i]! + by] as const);
  const [a, b] = [points[0]!, points.at(-1)!];
  if (b[1] <= 0) return [];
  const start = a[1] >= 0 ? a : ([a[0] + ((0 - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), 0] as const);
  return [
    {
      id: "policy",
      label: `Cost with the ${p.policy}`,
      x: [start[0], b[0]],
      y: [start[1], b[1]],
    },
  ];
}

export const externalities: KitModule<R> = {
  groups: [
    {
      legend: "The side effect",
      fields: [
        choice(
          S,
          "externality",
          "Who causes it",
          {
            negative_production: "Making it harms others",
            negative_consumption: "Using it harms others",
            positive_production: "Making it helps others",
            positive_consumption: "Using it helps others",
          },
          "A side effect on people who neither make it nor buy it.",
        ),
        spec(S, "external_amount", "Harm or good per unit", "$", {
          slider: { min: 0.5, max: 12, step: 0.5 },
          plain: "What one unit costs other people, or is worth to them.",
        }),
      ],
    },
    {
      legend: "The policy",
      fields: [
        choice(
          S,
          "policy",
          "Government action",
          POLICIES,
          "What the government does about the side effect.",
        ),
        {
          field: spec(S, "policy_rate", "Size per unit", "$", {
            slider: { min: 0, max: 12, step: 0.5 },
            plain: "How big the tax or subsidy is on every unit.",
          }),
          when: rate,
        },
        {
          field: spec(S, "permit_quantity", "Units allowed", "units", {
            slider: { min: 50, max: 900, step: 10 },
            plain: "How many units may be made in total.",
          }),
          when: (v) => v.policy === "permits",
        },
      ],
    },
    {
      legend: "The market: Qd = a − bP and Qs = c + dP",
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
    "Add a tax. How big must it be to reach the best quantity?",
    "Set the tax to twice the harm. Is that better or worse than no tax at all?",
    "Switch to tradable permits. How many should the government allow?",
    "Change to a good that helps others. Which policy works now?",
  ],
  before:
    "Choose a side effect and run. The market's quantity and the best one for everyone appear here.",
  readings: ({ result: s }) => ({
    items: [
      { label: "Quantity made", value: s.after.quantity },
      { label: "Best quantity", value: s.best.quantity },
      { label: "Welfare lost", value: money(s.after.welfare_loss) },
      { label: "Tax or subsidy that fixes it", value: money(s.best_rate) },
    ],
    how: "From exact formulas",
  }),
  answer,
  marks: [
    { chart: "Costs", phrase: /^[\d.,]+ units is best/, trace: "Best", at: first },
    {
      chart: "Costs",
      phrase: /(?:makes|there from|market from) [\d.,]*\d/,
      trace: "Free market",
      at: first,
    },
    { chart: "Costs", phrase: /market from [\d.,]+ to [\d.,]*\d/, trace: "With the", at: first },
  ],
  charts: (r) => [
    {
      tab: "Market",
      title: "Costs and benefits",
      data: traces([...r.lines, ...policyLine(r)], {
        loss: { kind: "area", colour: COLOURS.loss },
        mpb: { kind: "line", colour: COLOURS.blue },
        msb: { kind: "line", colour: COLOURS.blue, dash: "dash" },
        mpc: { kind: "line", colour: COLOURS.orange },
        msc: { kind: "line", colour: COLOURS.brown, dash: "dash" },
        policy: { kind: "line", colour: COLOURS.purple, dash: "dot" },
        market: { kind: "dots", colour: INK },
        best: { kind: "dots", colour: COLOURS.green },
        after: { kind: "dots", colour: COLOURS.purple },
      }),
      layout: {
        xaxis: { title: { text: "Quantity (units)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Price, cost and benefit per unit ($)" }, rangemode: "tozero" },
        ...guides(
          [
            {
              x: r.result.best.quantity,
              y: r.result.best.buyers_pay,
              side: "P*",
              foot: "Q*",
            },
            {
              x: r.result.market.quantity,
              y: r.result.market.buyers_pay,
              side: "Pm",
              foot: "Qm",
            },
          ],
          [Math.max(...r.lines.flatMap((l) => l.x)), Math.max(...r.lines.flatMap((l) => l.y))],
        ),
      },
      names: {
        "Benefit (MPB = MSB)": "MPB = MSB",
        "Benefit to buyers (MPB)": "MPB",
        "Benefit to everyone (MSB)": "MSB",
        "Cost (MPC = MSC)": "MPC = MSC",
        "Cost to sellers (MPC)": "MPC",
        "Cost to everyone (MSC)": "MSC",
        "Cost with the tax": "MPC + tax",
        "Cost with the subsidy": "MPC − subsidy",
        "Permits allowed": "Permits",
      },
      note: "Q* is best for everyone and Qm is what the free market makes.",
    },
  ],
  tables: ({ result: s, parameters: p }) => [
    {
      title: "The market, the best outcome and the policy",
      columns: ["Free market", "Best for everyone", "With the policy"],
      rows: [
        ["Quantity (units)", s.market.quantity, s.best.quantity, s.after.quantity],
        [
          "Value to buyers of the last unit ($)",
          s.market.buyers_pay,
          s.best.buyers_pay,
          s.after.buyers_pay,
        ],
        [
          "Cost to sellers of the last unit ($)",
          s.market.sellers_get,
          s.best.sellers_get,
          s.after.sellers_get,
        ],
        [
          "Total effect on others ($)",
          s.market.external_total,
          s.best.external_total,
          s.after.external_total,
        ],
        ["Welfare lost ($, HL)", s.market.welfare_loss, s.best.welfare_loss, s.after.welfare_loss],
      ],
    },
    {
      title: "The policy",
      columns: ["Value"],
      rows: [
        ["Government revenue ($)", s.government_revenue],
        ...(p.policy === "permits"
          ? ([
              ["Price of a permit ($)", s.permit_price],
              ["Value of all permits, revenue only if they are sold ($)", s.permit_value],
            ] as const)
          : []),
      ],
    },
  ],
};
