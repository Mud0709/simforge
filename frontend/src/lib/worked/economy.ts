/** The main formulas of the IB Economics pages, with the numbers of the run on screen. */
import type { Formula, Formulas, Print } from "./types";

/** Where Qd = a − bP meets Qs = c + dP. */
const crossing = (a: number, b: number, c: number, d: number, n: Print) =>
  `(${n(a)} − ${n(c)}) ÷ (${n(b)} + ${n(d)})`;
const MEETS = "a − bP = c + dP, so P = (a − c) ÷ (b + d)";
const LINES = "Demand is Qd = a − bP and supply is Qs = c + dP.";

export const economy: Formulas = {
  "economy.foundations.market": ({ parameters: p, after, demand_elasticity: e }) => [
    {
      finds: "New equilibrium price",
      formula: MEETS,
      numbers: (n) =>
        crossing(
          after.demand_intercept,
          p.demand_slope!,
          after.supply_intercept,
          p.supply_slope!,
          n,
        ),
      value: after.equilibrium_price,
      unit: "$",
      where: LINES,
    },
    ...(e
      ? [
          {
            finds: `Price elasticity of demand for a ${Math.abs(p.price_change_pct!)}% price ${p.price_change_pct! > 0 ? "rise" : "fall"}`,
            formula: "PED = % change in quantity ÷ % change in price",
            numbers: (n) =>
              `(${n(e.quantity_after)} − ${n(e.quantity_before)}) ÷ ${n(e.quantity_before)} × 100 ÷ ${n(p.price_change_pct!)}`,
            value: e.ped_ib,
          } satisfies Formula,
        ]
      : []),
  ],

  "economy.foundations.intervention": ({ parameters: p, before: b, after: a, binding }) => {
    const { kind } = p.intervention!;
    if (!binding) return [];
    if (kind === "price_ceiling" || kind === "price_floor" || kind === "minimum_wage") {
      const price = a.consumer_price;
      const short = kind === "price_ceiling";
      return [
        {
          finds: short
            ? "Shortage"
            : kind === "minimum_wage"
              ? "People without a job"
              : "Surplus the government buys",
          formula: short ? "Qd − Qs = (a − bP) − (c + dP)" : "Qs − Qd = (c + dP) − (a − bP)",
          numbers: (n) => {
            const demand = `(${n(p.demand_intercept!)} − ${n(p.demand_slope!)} × ${n(price)})`;
            const supply = `(${n(p.supply_intercept!)} + ${n(p.supply_slope!)} × ${n(price)})`;
            return short ? `${demand} − ${supply}` : `${supply} − ${demand}`;
          },
          value: Math.abs(a.excess_demand),
          where: LINES,
        },
      ];
    }
    const wedge = Math.abs(a.consumer_price - a.producer_price);
    return [
      {
        finds: "Price sellers keep",
        formula: kind === "subsidy" ? "Ps = Pc + subsidy" : "Ps = Pc − tax",
        numbers: (n) => `${n(a.consumer_price)} ${kind === "subsidy" ? "+" : "−"} ${n(wedge)}`,
        value: a.producer_price,
        unit: "$",
        where: "Pc is the price buyers pay.",
      },
      {
        finds: "Welfare lost",
        formula: `½ × ${kind === "subsidy" ? "subsidy" : "tax"} per unit × change in quantity`,
        numbers: (n) =>
          `0.5 × ${n(wedge)} × ` +
          (kind === "subsidy"
            ? `(${n(a.quantity_traded)} − ${n(b.quantity_traded)})`
            : `(${n(b.quantity_traded)} − ${n(a.quantity_traded)})`),
        value: a.deadweight_loss,
        unit: "$",
        where: "It is the area of the triangle between demand and supply.",
      },
    ];
  },

  "economy.foundations.inequality": (r) => [
    {
      finds: "Gini coefficient before tax",
      formula: "G = A ÷ (A + B)",
      numbers: (n) => `${n(r.area_a_before)} ÷ (${n(r.area_a_before)} + ${n(r.area_b_before)})`,
      value: r.gini_before,
      where:
        "A is the area between the line of equality and the Lorenz curve, and B is the area under the curve.",
    },
  ],

  "economy.foundations.ad_as": ({ parameters: p, result: { after: a } }) => [
    {
      finds: "Spending when the price level is 100, in $ billion",
      formula: "AD = C + I + G + (X − M)",
      numbers: (n) =>
        `${n(p.consumption! + p.consumption_change!)} + ${n(p.investment! + p.investment_change!)} + ` +
        `${n(p.government! + p.government_change!)} + ${n(p.net_exports! + p.net_exports_change!)}`,
      value: a.spending,
      where: "Each part includes the change you made to it.",
    },
    ...(a.region === "full"
      ? []
      : [
          {
            finds: "Output gap, in $ billion",
            formula: "gap = Y − Yp",
            numbers: (n: Print) => `${n(a.output)} − ${n(a.potential_output)}`,
            value: a.output_gap,
            where: "Y is output and Yp is potential output.",
          },
        ]),
  ],

  "economy.foundations.exchange_rate": ({ parameters: p, result: r }) => [
    {
      finds:
        p.system === "fixed" ? "The rate without the central bank, $ per £" : "New rate, $ per £",
      formula: "a − bR = c + dR, so R = (a − c) ÷ (b + d)",
      numbers: (n) =>
        crossing(
          p.demand_intercept! + p.demand_shift!,
          p.demand_slope!,
          p.supply_intercept! + p.supply_shift!,
          p.supply_slope!,
          n,
        ),
      value: r.market_rate_after,
      where: "Pounds wanted are a − bR and pounds offered are c + dR, with the shifts added.",
    },
    {
      finds: "British good in dollars",
      formula: "price in $ = price in £ × rate",
      numbers: (n) => `${n(p.export_price!)} × ${n(r.rate_after)}`,
      value: r.export_price_after,
      unit: "$",
    },
    {
      finds: "American good in pounds",
      formula: "price in £ = price in $ ÷ rate",
      numbers: (n) => `${n(p.import_price!)} ÷ ${n(r.rate_after)}`,
      value: r.import_price_after,
      unit: "£",
    },
  ],

  "economy.foundations.externalities": ({ parameters: p, result: r }) => [
    {
      finds: "Welfare lost with no policy",
      formula: "½ × (Q in the market, minus the best Q) × external amount per unit",
      numbers: (n) => {
        const [big, small] = [r.market.quantity, r.best.quantity].sort((x, y) => y - x) as [
          number,
          number,
        ];
        return `0.5 × (${n(big)} − ${n(small)}) × ${n(p.external_amount!)}`;
      },
      value: r.market.welfare_loss,
      unit: "$",
      where: "It is the area of the triangle between the social and private curves.",
    },
    ...(p.policy === "tax" || p.policy === "subsidy"
      ? [
          {
            finds: p.policy === "tax" ? "Tax collected" : "Cost of the subsidy",
            formula: `${p.policy} per unit × quantity`,
            numbers: (n: Print) => `${n(p.policy_rate!)} × ${n(r.after.quantity)}`,
            value: Math.abs(r.government_revenue),
            unit: "$",
          },
        ]
      : []),
  ],

  "economy.foundations.trade": ({ parameters: p, result: r }) => [
    {
      finds: r.exporter ? "Units exported" : "Units imported",
      formula: r.exporter ? "Qs − Qd = (c + dP) − (a − bP)" : "Qd − Qs = (a − bP) − (c + dP)",
      numbers: (n) => {
        const demand = `(${n(p.demand_intercept!)} − ${n(p.demand_slope!)} × ${n(r.after.buyers_pay)})`;
        const supply = `(${n(p.supply_intercept!)} + ${n(p.supply_slope!)} × ${n(r.after.firms_get)})`;
        return r.exporter ? `${supply} − ${demand}` : `${demand} − ${supply}`;
      },
      value: Math.abs(r.after.imports),
      where: LINES,
    },
    {
      finds: "Gain from free trade",
      formula: "½ × units traded × change in price",
      numbers: (n) => {
        const [high, low] = [r.no_trade.buyers_pay, r.free_trade.buyers_pay].sort(
          (x, y) => y - x,
        ) as [number, number];
        return `0.5 × ${n(Math.abs(r.free_trade.imports))} × (${n(high)} − ${n(low)})`;
      },
      value: r.gain_from_trade,
      unit: "$",
      where: "The price change is from no trade to free trade.",
    },
    ...(p.policy === "tariff" && r.after.imports > 0
      ? [
          {
            finds: "Tariff collected",
            formula: "tariff × units imported",
            numbers: (n: Print) => `${n(p.tariff!)} × ${n(r.after.imports)}`,
            value: r.after.government,
            unit: "$",
          },
        ]
      : []),
  ],

  "economy.foundations.gdp": ({ parameters: p, result: r }) => [
    {
      finds: "Real GDP in year 2, in $ billion",
      formula: "real GDP = nominal GDP ÷ deflator × 100",
      numbers: (n) => `${n(p.nominal_gdp_2!)} ÷ ${n(p.deflator_2!)} × 100`,
      value: r.year_2.real_gdp,
    },
    {
      finds: "Real GDP growth",
      formula: "(year 2 − year 1) ÷ year 1 × 100",
      numbers: (n) =>
        `(${n(r.year_2.real_gdp)} − ${n(r.year_1.real_gdp)}) ÷ ${n(r.year_1.real_gdp)} × 100`,
      value: r.growth.real_gdp * 100,
      unit: "%",
    },
    {
      finds: "Inflation from the price index",
      formula: "each weight × its price change, added up, ÷ all the weights",
      numbers: (n) =>
        `(${n(p.food_weight!)} × ${n(p.food_rise!)} + ${n(p.housing_weight!)} × ${n(p.housing_rise!)} + ` +
        `${n(p.transport_weight!)} × ${n(p.transport_rise!)} + ${n(p.other_weight!)} × ${n(p.other_rise!)}) ÷ ` +
        n(p.food_weight! + p.housing_weight! + p.transport_weight! + p.other_weight!),
      value: r.inflation * 100,
      unit: "%",
    },
  ],

  "economy.foundations.monetary_policy": ({ parameters: p, result: r }) => {
    const cut = r.money_before.interest_rate - r.money_after.interest_rate;
    return [
      ...(p.policy === "money" && !r.at_floor
        ? [
            {
              finds: "New interest rate",
              formula: "old rate − extra money ÷ money wanted per point",
              numbers: (n) =>
                `${n(p.starting_rate!)} − ${n(p.money_change!)} ÷ ${n(p.money_response!)}`,
              value: r.money_after.interest_rate,
              unit: "%",
            } satisfies Formula,
          ]
        : []),
      {
        finds: "Real interest rate after the change",
        formula: "real rate = nominal rate − expected inflation",
        numbers: (n) => `${n(r.money_after.interest_rate)} − ${n(p.expected_inflation!)}`,
        value: r.money_after.real_rate,
        unit: "%",
      },
      {
        finds: "Extra spending at the same price level, in $ billion",
        formula: "fall in the rate × (consumption + investment gained per point) × confidence",
        numbers: (n) =>
          `${n(cut)} × (${n(p.consumption_response!)} + ${n(p.investment_response!)}) × ${n(p.confidence!)} ÷ 100`,
        value: r.consumption_change + r.investment_change,
        where: "A negative answer means less spending.",
      },
    ];
  },

  "economy.foundations.commons": ({ parameters: p, result: r }) => {
    if (r.free.boats === 0) return [];
    const [k, price, cost] = [p.fish_at_first!, p.price!, p.boat_cost!];
    const [q, g] = [p.catch_share! / 100, p.growth! / 100];
    return [
      {
        finds: "Fish left when anyone may fish, in tonnes",
        formula: "S = c ÷ (p × q)",
        numbers: (n) => `${n(cost)} ÷ (${n(price)} × ${n(q)})`,
        value: r.free.fish,
        where: "Here one boat's catch, q × S, sells for exactly its cost c.",
      },
      {
        finds: "Boats when anyone may fish",
        formula: "boats = g ÷ q × (1 − S ÷ K)",
        numbers: (n) => `${n(g)} ÷ ${n(q)} × (1 − ${n(r.free.fish)} ÷ ${n(k)})`,
        value: r.free.boats,
        where: "They catch exactly the fish that are born, g × S × (1 − S ÷ K).",
      },
      {
        finds: "What fishing earns with the best number of boats, in $ a year",
        formula: "surplus = boats × (p × q × S − c)",
        numbers: (n) =>
          `${n(r.best.boats)} × (${n(price)} × ${n(q)} × ${n(r.best.fish)} − ${n(cost)})`,
        value: r.best.surplus,
        where: "The best number is half of those that come freely.",
      },
    ];
  },

  "economy.foundations.phillips": ({ parameters: p, result: r }) => {
    const cost = p.event === "cost";
    const push = (n: Print) => (cost ? ` + ${n(p.cost_push!)}` : "");
    return [
      {
        finds: "Inflation just after",
        formula: `π = πe − b × (u − uₙ)${cost ? " + cost push" : ""}`,
        numbers: (n) =>
          `${n(p.expected_inflation!)} − ${n(p.slope!)} × (${n(r.short.unemployment)} − ${n(p.natural!)})${push(n)}`,
        value: r.short.inflation,
        unit: "%",
        where: "πe is the inflation people expect and uₙ the natural rate of unemployment.",
      },
    ];
  },
  "economy.foundations.fiscal_policy": ({ parameters: p, result: r }) => {
    const shares = (n: Print) => [p.saved!, p.taxed!, p.imported!].map((v) => n(v / 100));
    return [
      ...(p.rounds === "all"
        ? [
            {
              finds: "Multiplier",
              formula: "k = 1 ÷ (MPS + MPT + MPM)",
              numbers: (n) => `1 ÷ (${shares(n).join(" + ")})`,
              value: r.multiplier,
            } satisfies Formula,
          ]
        : []),
      ...(p.tax_change !== 0
        ? [
            {
              finds: "First round out of the change in taxes, in $ billion",
              formula: "−ΔT × (1 − MPS − MPT − MPM) ÷ (1 − MPT)",
              numbers: (n) =>
                `${n(-p.tax_change!)} × (1 − ${shares(n).join(" − ")}) ÷ (1 − ${n(p.taxed! / 100)})`,
              value: r.from_taxes,
              where: "A tax change is money after tax, so only saving and imports leak out of it.",
            } satisfies Formula,
          ]
        : []),
      ...(r.investment_change !== 0
        ? [
            {
              finds: "First round with firms' investment, in $ billion",
              formula: "ΔG + the part from taxes + ΔI",
              numbers: (n) =>
                `${n(p.government_change!)} + ${n(r.from_taxes)} + ${n(r.investment_change)}`,
              value: r.first_round,
              where:
                "ΔI is the change in what firms invest, because the government borrows more or less.",
            } satisfies Formula,
          ]
        : []),
      {
        finds: "Change in total spending, in $ billion",
        formula: "ΔAD = k × first round",
        numbers: (n) => `${n(r.multiplier)} × ${n(r.first_round)}`,
        value: r.spending_change,
      },
      {
        finds: "Budget balance after the change, in $ billion",
        formula: "tax revenue − government spending",
        numbers: (n) =>
          `(${n(p.revenue!)} + ${n(p.tax_change!)} + ${n(r.extra_tax)}) − (${n(p.government!)} + ${n(p.government_change!)})`,
        value: r.budget_after,
        where: "The third part of the revenue is tax on the change in output.",
      },
    ];
  },

  "economy.foundations.market_power": ({ parameters: p, result: r }) => {
    if (r.quantity === 0) return [];
    const free = p.market !== "perfect" && !r.capped;
    return [
      ...(free
        ? [
            {
              finds: "Output where MR = MC",
              formula: "a − 2bQ = c + 2dQ, so Q = (a − c) ÷ (2b + 2d)",
              numbers: (n) =>
                `(${n(r.top_price!)} − ${n(p.first_cost!)}) ÷ (2 × ${n(p.demand_slope!)} + 2 × ${n(p.cost_rise!)})`,
              value: r.quantity,
              unit: "units",
            } satisfies Formula,
            {
              finds: "Price",
              formula: "P = a − bQ",
              numbers: (n) => `${n(r.top_price!)} − ${n(p.demand_slope!)} × ${n(r.quantity)}`,
              value: r.price,
              unit: "$",
            } satisfies Formula,
          ]
        : []),
      {
        finds: "Profit a day",
        formula: "profit = (P − AC) × Q",
        numbers: (n) => `(${n(r.price)} − ${n(r.average_cost!)}) × ${n(r.quantity)}`,
        value: r.profit,
        unit: "$",
      },
      ...(free
        ? [
            {
              finds: "Welfare lost a day",
              formula: "½ × (P − MC) × (best output − output)",
              numbers: (n) =>
                `0.5 × (${n(r.price)} − ${n(r.marginal_cost)}) × (${n(r.best_quantity!)} − ${n(r.quantity)})`,
              value: r.welfare_loss,
              unit: "$",
              where: "The triangle between demand and marginal cost.",
            } satisfies Formula,
          ]
        : []),
    ];
  },
};
