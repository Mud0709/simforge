/** The main formulas of the IB Maths pages, with the numbers of the run on screen. */
import { raised } from "./arithmetic";
import type { Formula, Formulas } from "./types";

const total = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0);

export const quant: Formulas = {
  "quant.foundations.descriptive": (r) => {
    const { mean } = r;
    if (r.scale !== 1 || r.shift !== 0)
      return [
        {
          finds: "New mean",
          formula: "new mean = a × mean + b",
          numbers: (n) => `${n(r.scale)} × ${n(mean)} + ${n(r.shift)}`,
          value: r.transformed.mean,
          where: "Every value x became ax + b.",
        },
        {
          finds: "New standard deviation",
          formula: "new σ = |a| × σ",
          numbers: (n) => `${n(Math.abs(r.scale))} × ${n(r.ib.standard_deviation)}`,
          value: r.transformed.standard_deviation,
          where: "Adding b moves every value by the same amount, so the spread stays the same.",
        },
      ];
    return [
      {
        finds: "Mean",
        formula: "x̄ = Σx ÷ n",
        numbers: (n) =>
          r.n <= 12
            ? `(${r.values.map(n).join(" + ")}) ÷ ${r.n}`
            : `${n(total(r.values))} ÷ ${r.n}`,
        value: mean,
      },
      {
        finds: "Standard deviation",
        formula: "σ = √(Σ(x − x̄)² ÷ n)",
        numbers: (n) => `√(${n(total(r.values.map((v) => (v - mean) ** 2)))} ÷ ${r.n})`,
        value: r.ib.standard_deviation,
        where: "Σ(x − x̄)² adds up the squared distances from the mean.",
      },
      {
        finds: "Interquartile range",
        formula: "IQR = Q₃ − Q₁",
        numbers: (n) => `${n(r.ib.q3)} − ${n(r.ib.q1)}`,
        value: r.ib.iqr,
      },
    ];
  },

  "quant.foundations.regression": ({ parameters: p, result: r }) => {
    const other = p.predict === "x";
    const line = other ? r.x_on_y : r.y_on_x;
    if (!line) return [];
    return [
      {
        finds: `Predicted ${p.predict}`,
        formula: other ? "x = cy + d" : "y = ax + b",
        numbers: (n) => `${n(line.gradient)} × ${n(p.known!)} + ${n(line.intercept)}`,
        value: r.prediction,
        where: other
          ? "c and d are the gradient and intercept of the x on y line."
          : "a and b are the gradient and intercept of the y on x line.",
      },
    ];
  },

  "quant.foundations.distributions": ({ parameters: p, result: r }) => {
    if (p.kind === "normal")
      return (
        [
          ["Lower", p.low!, r.z_low],
          ["Upper", p.high!, r.z_high],
        ] as const
      ).flatMap(([end, x, z]): Formula[] =>
        z == null
          ? []
          : [
              {
                finds: `${end} end in standard deviations`,
                formula: "z = (x − μ) ÷ σ",
                numbers: (n) => `(${n(x)} − ${n(p.mean!)}) ÷ ${n(p.spread!)}`,
                value: z,
                where: end === "Lower" ? "μ is the mean and σ the standard deviation." : undefined,
              },
            ],
      );
    const ks = r.exact_bars.flatMap((chance, i) => {
      const k = Math.round(r.bar_edges[i]! + 0.5);
      return k >= p.least! && k <= p.most! ? [{ k, chance }] : [];
    });
    return [
      ...(ks.length === 1
        ? [
            {
              finds: `Chance of exactly ${ks[0]!.k}`,
              formula: "P(X = k) = C(n, k) × pᵏ × (1 − p)ⁿ⁻ᵏ",
              numbers: (n) => {
                const k = ks[0]!.k;
                return `${n(choose(p.trials!, k))} × ${n(p.chance!)}${raised(k)} × ${n(1 - p.chance!)}${raised(p.trials! - k)} × 100`;
              },
              value: r.probability * 100,
              unit: "%",
            } satisfies Formula,
          ]
        : ks.length > 1 && ks.length <= 5
          ? [
              {
                finds: "Chance of landing in the range",
                formula: ks.map(({ k }) => `P(X = ${k})`).join(" + "),
                numbers: (n) => `(${ks.map((x) => n(x.chance)).join(" + ")}) × 100`,
                value: r.probability * 100,
                unit: "%",
              } satisfies Formula,
            ]
          : []),
      {
        finds: "Expected number of successes",
        formula: "E(X) = np",
        numbers: (n) => `${n(p.trials!)} × ${n(p.chance!)}`,
        value: r.mean,
      },
      {
        finds: "Standard deviation",
        formula: "σ = √(np(1 − p))",
        numbers: (n) => `√(${n(p.trials!)} × ${n(p.chance!)} × (1 − ${n(p.chance!)}))`,
        value: r.standard_deviation,
      },
    ];
  },

  "quant.foundations.probability": ({ parameters: p, result: r }) => {
    if (p.kind === "table")
      return [
        {
          finds: "Chance of A for someone in B",
          formula: "P(A|B) = P(A ∩ B) ÷ P(B)",
          numbers: (n) => `${n(p.both!)} ÷ (${n(p.both!)} + ${n(p.only_b!)})`,
          value: r.a_given_b,
          where: "The group's size cancels, so you can divide the numbers of people.",
        },
        {
          finds: "P(A) × P(B)",
          formula: "equal to P(A ∩ B) only when A and B are independent",
          numbers: (n) => `${n(r.p_a)} × ${n(r.p_b)}`,
          value: r.product,
        },
      ];
    const test = p.kind === "test";
    const branches = r.branches.filter((b) => b.clue_chance != null);
    return [
      {
        finds: test ? "Chance of a positive test" : "Chance that an item is faulty",
        formula: test
          ? "P(B) = P(A) × P(B|A) + P(A′) × P(B|A′)"
          : "P(B) = P(A₁) × P(B|A₁) + P(A₂) × P(B|A₂) + P(A₃) × P(B|A₃)",
        numbers: (n) => branches.map((b) => `${n(b.chance)} × ${n(b.clue_chance!)}`).join(" + "),
        value: r.p_b,
        where: test ? "A is being ill and B is testing positive." : "B is being faulty.",
      },
      {
        finds: test
          ? "Chance of being ill after a positive test"
          : "Chance that it came from source 1",
        formula: test ? "P(A|B) = P(A) × P(B|A) ÷ P(B)" : "P(A₁|B) = P(A₁) × P(B|A₁) ÷ P(B)",
        numbers: (n) => `${n(r.p_both)} ÷ ${n(r.p_b)}`,
        value: r.a_given_b,
      },
    ];
  },

  "quant.foundations.expected_value": ({ parameters: p, result: r }) => {
    const prizes = [p.prize_1!, p.prize_2!, p.prize_3!, p.prize_4!];
    return [
      {
        finds: "Expected value of a prize",
        formula: "E(X) = Σ x × P(X = x)",
        numbers: (n) => prizes.map((x, i) => `${n(x)} × ${n(r.chances[i]!)}`).join(" + "),
        value: r.expected,
        unit: "$",
      },
      {
        finds: "Average gain a game",
        formula: "gain = E(X) − price",
        numbers: (n) => `${n(r.expected)} − ${n(p.price!)}`,
        value: r.gain,
        unit: "$",
        where:
          "The game is fair when this is 0. If X stands for your gain and not for the prize, that is E(X) = 0.",
      },
      {
        finds: "Variance of a prize (HL)",
        formula: "Var(X) = E(X²) − [E(X)]²",
        numbers: (n) =>
          `${prizes.map((x, i) => `${n(x)}² × ${n(r.chances[i]!)}`).join(" + ")} − ${n(r.expected)}²`,
        value: r.variance,
      },
    ];
  },

  "quant.foundations.sampling": ({ parameters: p, result: r }) => {
    const shares: Formula[] =
      p.method === "stratified" && (p.sample_size! * r.group_sizes[3]!) % 1000 === 0
        ? [
            {
              finds: "Students to ask from the youngest year",
              formula: "n × size of the year ÷ size of the school",
              numbers: (n) => `${n(p.sample_size!)} × ${n(r.group_sizes[0]!)} ÷ 1000`,
              value: r.picked_groups[0]!,
            },
          ]
        : [];
    return [
      {
        finds: "True mean of the school",
        formula: "mean = Σ(students in a year × their mean) ÷ all students",
        numbers: (n) =>
          `(${r.group_sizes.map((size, i) => `${size} × (9 − ${i} × ${n(p.difference!)})`).join(" + ")}) ÷ 1000`,
        value: r.true_mean,
        unit: "hours",
      },
      ...shares,
      {
        finds: "How far this survey is off",
        formula: "miss = sample mean − true mean",
        numbers: (n) => `${n(r.sample_mean)} − ${n(r.true_mean)}`,
        value: r.sample_mean - r.true_mean,
        unit: "hours",
      },
    ];
  },
  "quant.foundations.inverse_normal": ({ parameters: p, result: r }) => {
    if (p.find === "both")
      return [
        {
          finds: "Standard deviation",
          formula: "σ = (x₂ − x₁) ÷ (z₂ − z₁)",
          numbers: (n) => `(${n(p.value_2!)} − ${n(p.value_1!)}) ÷ (${n(r.z)} − ${n(r.z_1!)})`,
          value: r.spread,
          where: "Subtracting the two equations x = μ + zσ makes μ disappear.",
        },
        {
          finds: "Mean",
          formula: "μ = x₁ − z₁σ",
          numbers: (n) => `${n(p.value_1!)} − ${n(r.z_1!)} × ${n(r.spread)}`,
          value: r.mean,
        },
      ];
    const from = `z is the calculator’s invNorm(${Number((p.side === "above" ? p.probability! : r.below).toPrecision(6))}, 0, 1)${p.side === "above" ? " with its sign changed, because the share is above x" : ""}.`;
    if (p.find === "mean")
      return [
        {
          finds: "Mean",
          formula: "μ = x − zσ",
          numbers: (n) => `${n(p.value!)} − ${n(r.z)} × ${n(p.spread!)}`,
          value: r.mean,
          where: from,
        },
      ];
    if (p.find === "spread")
      return [
        {
          finds: "Standard deviation",
          formula: "σ = (x − μ) ÷ z",
          numbers: (n) => `(${n(p.value!)} − ${n(p.mean!)}) ÷ ${n(r.z)}`,
          value: r.spread,
          where: from,
        },
      ];
    return [
      {
        finds: p.side === "middle" ? "Upper end" : "The value x",
        formula: "x = μ + zσ",
        numbers: (n) => `${n(p.mean!)} + ${n(r.z)} × ${n(p.spread!)}`,
        value: p.side === "above" ? r.low! : r.high!,
        where: from,
      },
    ];
  },
};

function choose(n: number, k: number): number {
  let ways = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) ways = (ways * (n - i + 1)) / i;
  return Math.round(ways);
}
