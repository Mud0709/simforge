import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { explain } from "../explain";
import { quoted } from "./quantData";

const seen: string[] = [];
/** The answer to a hand-made response, checked for the rules every answer follows. */
function say(id: string, body: object): string {
  const text = explain(null, { model: { id }, ...body } as unknown as ModelResponse);
  if (text === null) throw new Error("no answer");
  seen.push(text);
  expect(text).not.toMatch(/^(Yes|No|Not yet)\b/);
  expect(text).not.toMatch(/NaN|undefined|null|Infinity|\s\s/);
  return text;
}

describe("names from the user's file", () => {
  it("are quoted, tidied and cut", () => {
    expect(quoted("age")).toBe("“age”");
    expect(quoted(" two\n lines ")).toBe("“two lines”");
    expect(quoted("x".repeat(200))).toBe(`“${"x".repeat(23)}…”`);
    expect(quoted("  ")).toBe("a column with no name");
  });
});

const KINDS = {
  number: 0,
  leading_zero_number: 0,
  non_finite_number: 0,
  date: 0,
  ambiguous_date: 0,
  text: 0,
};
const column = (name: string, type: string, kinds: object = {}, invalid = 0) => ({
  name,
  type,
  invalid_count: invalid,
  kind_counts: { ...KINDS, ...kinds },
});

describe("what is in the file", () => {
  const file = (columns: object[], missing = 0, repeats = 0, rows = 10) =>
    say("quant.dataset_profile", {
      n_rows: rows,
      n_columns: columns.length,
      missing_cells: missing,
      duplicates: { duplicate_rows: repeats },
      columns,
    });

  it("counts the columns by type and says when every cell is filled", () => {
    expect(
      file([column("a", "numeric"), column("d", "date"), column("t", "categorical", { text: 10 })]),
    ).toMatch(
      /^This file holds 10 rows and 3 columns: 1 of numbers, 1 of dates and 1 of text or labels\. Every cell has a value and no row repeats another\./,
    );
    expect(file([column("a", "empty")], 1, 0, 1)).toMatch(
      /1 row and 1 column: 1 with nothing in it\. Before you use it, look at the 1 cell with no value\.$/,
    );
  });

  it("names what to look at: missing, repeated, invalid, mixed and unclear dates", () => {
    const t = file(
      [
        column("pay", "categorical", { number: 6, text: 3 }),
        column("rating", "categorical", { number: 9, text: 1 }),
        column("day", "categorical", { ambiguous_date: 10 }),
        column("n", "numeric", { number: 8, text: 2 }, 2),
      ],
      7,
      1,
    );
    expect(t).toContain(
      "look at the 7 cells with no value, 1 row that repeats another and 2 cells that don't fit the type you chose.",
    );
    expect(t).toContain("“pay” and “rating” mix numbers and text, and “day” has dates like");
    expect(file([column("a", "categorical", { number: 1, date: 9 })])).toContain(
      "“a” mixes numbers and dates.",
    );
    expect(
      file([
        column("a", "categorical", { number: 1, date: 9 }),
        column("b", "categorical", { number: 1, text: 9 }),
        column("c", "categorical", { number: 1, text: 9 }),
      ]),
    ).toContain("3 columns mix different kinds of value.");
  });
});

describe("what the cleaning changed", () => {
  const step = (op: string, before: number, after: number, cells = 0, note = "") => ({
    op,
    rows_before: before,
    rows_after: after,
    cells_changed: cells,
    note,
  });
  const clean = (steps: ReturnType<typeof step>[], missing = 0, invalid = 0) =>
    say("quant.data.clean", {
      recipe_log: steps.map((s, i) => ({ ...s, step: i + 1 })),
      n_rows_in: 10,
      n_rows: steps.at(-1)?.rows_after ?? 10,
      missing_cells: missing,
      columns: [column("a", "numeric", {}, invalid)],
    });

  it("adds up the rows each kind of step took out", () => {
    // 10 -> 9 repeated, 9 -> 6 missing, 6 -> 5 and 5 -> 3 filtered: 7 of 10 gone.
    expect(
      clean([
        step("drop_duplicates", 10, 9),
        step("drop_missing", 9, 6),
        step("filter_range", 6, 5),
        step("filter_categories", 5, 3),
      ]),
    ).toBe(
      "The cleaning took out 7 of the 10 rows. 3 had a missing value, 1 repeated another row and " +
        "3 didn't pass your filter. Every cell now has a value.",
    );
    expect(
      clean([step("drop_missing", 10, 9, 0, "Dropped 1 row(s) missing or invalid")]),
    ).toContain("The row it took out had a missing or invalid value.");
  });

  it("warns about filled cells, and lists what is still missing", () => {
    expect(clean([step("fill_missing", 10, 10, 3)])).toBe(
      "The cleaning filled in 3 missing cells. Nobody measured the values that were filled in, " +
        "so they can shift your averages.",
    );
    expect(clean([step("drop_duplicates", 10, 9)], 6, 1)).toContain(
      "6 cells still have no value and 1 cell doesn't fit its column's type.",
    );
    expect(clean([step("drop_columns", 10, 10)])).toContain("removed the columns you listed");
    expect(clean([step("select_columns", 10, 10)])).toContain("kept only the columns you chose");
  });

  it("says when nothing changed, and when nothing is left", () => {
    expect(clean([])).toMatch(/^The cleaning changed nothing, because there are no steps yet/);
    expect(clean([step("drop_duplicates", 10, 10)], 1)).toBe(
      "The cleaning didn't change any values or take out any rows. Its steps found nothing to do. " +
        "1 cell still has no value.",
    );
    expect(clean([step("sort", 10, 10), step("set_type", 10, 10)])).toContain(
      "It only sorted the rows and set how columns are read.",
    );
    expect(
      clean([step("drop_missing", 10, 4), step("filter_range", 4, 0), step("sort", 0, 0)]),
    ).toBe(
      "The cleaning took out every one of the 10 rows, so there is no data left. Step 2 removed " +
        "the last of them, so change that step first.",
    );
  });
});

describe("what to know before modelling", () => {
  type Col = { name?: string; lag1: number | null; pairs?: number; values?: number[] };
  const look = (cols: Col[], o: { rows?: number; full?: number; time?: object | null } = {}) =>
    say("quant.data.explore", {
      n_rows: o.rows ?? 100,
      columns: cols.map((c) => ({
        name: c.name ?? "v",
        lag1: c.lag1,
        lag1_pairs: c.pairs ?? 99,
      })),
      scatter: {
        k: 1,
        n_complete: o.full ?? o.rows ?? 100,
        values: cols.map((c) => c.values ?? [3, 1, 4, 1, 5]),
      },
      time: o.time ?? null,
    });
  const time = (days: number[], total = days.length, median: number | null = 1) => ({
    gaps_total: total,
    median_interval_days: median,
    gaps: days.map((d) => ({ days: d })),
  });

  it("names the strongest link and its direction", () => {
    const t = look([
      { name: "a", lag1: 0.5 },
      { name: "b", lag1: 0.9 },
    ]);
    expect(t).toMatch(/^Before you model this data, know that each row hints at the next/);
    expect(t).toContain("In “b”, a high value is usually followed by another high one (r₁ = 0.9)");
    expect(t).toContain("only matters if the order");
    expect(look([{ lag1: 0.9991 }])).toContain("(r₁ = 0.999)");
    expect(look([{ lag1: -0.6 }])).toContain("followed by a low one (r₁ = −0.6)");
  });

  it("calls a link clear only when it beats both 0.3 and the noise of that many rows", () => {
    for (const pairs of [3, 10, 30, 100, 5000])
      for (let r = -0.95; r < 1; r += 0.05) {
        const linked = look([{ lag1: r, pairs }]).includes("hints at the next");
        expect(linked).toBe(Math.abs(r) >= 0.3 && r * r * pairs >= 4);
      }
  });

  it("does not mistake a row number for a finding", () => {
    const counter = { name: "trial", lag1: 0.75, pairs: 11, values: [1, 2, 3, 4, 5] };
    expect(look([counter, { name: "p", lag1: 0.7, pairs: 11 }])).toContain("In “p”");
    expect(look([counter])).toContain("goes up or down in equal steps");
  });

  it("describes gaps, incomplete rows and too little data", () => {
    expect(look([{ lag1: 0.1 }], { time: time([7, 12]) })).toMatch(
      /no column here shows a clear link.*The dates also have 2 gaps, the longest 12 days\.$/,
    );
    expect(look([{ lag1: 0.1 }], { time: time([3, 3, 4]) })).toMatch(/could just be weekends\.$/);
    // Only 100 gaps are listed, so the longest of 150 is not known.
    expect(look([{ lag1: 0.1 }], { time: time(Array(100).fill(9), 150) })).toMatch(/150 gaps\.$/);
    expect(look([{ lag1: 0.1 }], { time: time([]) })).toMatch(/The dates have no gaps\.$/);
    expect(look([{ lag1: 0.1 }], { time: time([], 0, null) })).not.toContain("gaps");
    expect(look([{ lag1: 0.1 }], { rows: 10, full: 7 })).toContain(
      "Only 7 of the 10 rows have a number in every column you chose.",
    );
    expect(look([{ lag1: null, pairs: 0 }])).toMatch(/get more of it/);
  });
});

/** Fisher's interval, worked out here from its definition. */
function fisher(r: number, n: number, z = 1.959964) {
  const half = z / Math.sqrt(n - 3);
  return [Math.tanh(Math.atanh(r) - half), Math.tanh(Math.atanh(r) + half)] as const;
}
const estimate = (r: number | null, n: number, p: number | null = 1e-6) => {
  const known = r !== null && n >= 4;
  const [low, high] = known ? (Math.abs(r) === 1 ? [r, r] : fisher(r, n)) : [null, null];
  return { value: r, interval_low: low, interval_high: high, p_value: p };
};

describe("which columns move together", () => {
  type P = { r: number | null; n?: number; p?: number | null; rs?: number };
  const compare = (pairs: P[], names = ["a", "b", "c"]) => {
    const at = [
      [0, 1],
      [0, 2],
      [1, 2],
    ];
    return say("quant.stats.correlation", {
      confidence: 0.95,
      columns: names.map((name) => ({ name })),
      pairs: pairs.map((x, i) => ({
        a: at[i]![0],
        b: at[i]![1],
        pearson: estimate(x.r, x.n ?? 50, x.p),
        spearman: estimate(x.rs ?? x.r, x.n ?? 50, x.p),
      })),
    });
  };

  it("names the strongest pair and which way it goes", () => {
    expect(compare([{ r: 0.5 }, { r: -0.9 }, { r: 0.1 }])).toMatch(
      /^“a” and “c” move together most: when one is higher, the other tends to be lower \(r = −0\.9\)\. The 95% interval, −0\.942 to −0\.829, leaves out 0/,
    );
    expect(compare([{ r: 0.2, n: 5000 }])).toMatch(
      /^“a” and “b” move together, though only weakly: /,
    );
    expect(compare([{ r: 0.99999 }])).toContain("(r = 0.99999)");
    // The closest pair has too few rows to be clear, so the next one is named instead.
    expect(compare([{ r: 0.8, n: 5 }, { r: 0.6 }])).toContain(
      "“a” and “c” move together most clearly",
    );
  });

  it("says when 0 is still possible, for every size and number of rows", () => {
    expect(compare([{ r: 0.1 }, { r: 0.2 }, { r: 0 }])).toMatch(
      /^None of these columns clearly move together\. The closest pair is “a” and “c”, with r = 0\.2/,
    );
    for (const n of [4, 10, 30, 1000])
      for (let r = -0.95; r < 1; r += 0.05) {
        const clear = Math.abs(Math.atanh(r)) > 1.959964 / Math.sqrt(n - 3);
        const t = compare([{ r, n }]);
        expect(t.includes("no straight-line link")).toBe(!clear);
        expect(t.includes("tends to be lower")).toBe(clear && r < 0);
      }
  });

  it("warns that the best of several pairs can be luck", () => {
    // 3 × 0.02 = 0.06 is above 0.05; 3 × 0.01 = 0.03 is not.
    const best = (p: number) => compare([{ r: 0.33, p }, { r: 0.1 }, { r: 0.1 }]);
    expect(best(0.02)).toContain("It's the best of 3 pairs");
    expect(best(0.01)).not.toContain("best of");
  });

  it("covers an exact line, a curve and too little data", () => {
    expect(compare([{ r: -1, p: null }])).toMatch(
      /every point sits on one straight line \(r = −1\)/,
    );
    expect(compare([{ r: 0.1, rs: 0.8 }])).toMatch(/move together in order, but not clearly/);
    expect(compare([{ r: null }])).toMatch(/^There isn't enough here/);
    expect(compare([{ r: 0.9, n: 3 }])).toMatch(/^There isn't enough here/);
  });
});

describe("how often an interval contains the truth", () => {
  // The 99.9% range of a 95% method over 5,000 samples: 0.95 ± 3.29 √(0.95 × 0.05 / 5000).
  const half = 3.29 * Math.sqrt((0.95 * 0.05) / 5000);
  const band = { nominal_band_low: 0.95 - half, nominal_band_high: 0.95 + half };
  const run = (p: number, s: number | null = null, scenario = "normal", flat = 0) =>
    say("quant.stats.correlation.coverage", {
      confidence: 0.95,
      replications: 5000,
      scenario,
      perfect_spearman: flat,
      pearson: { coverage: p, ...band },
      spearman: s === null ? null : { coverage: s, ...band },
    });

  it("judges the count against the range luck allows", () => {
    expect(run(0.9458, 0.951)).toBe(
      "A 95% interval contained the true correlation in 94.6% of 5,000 samples. That's close " +
        "enough to 95% for the difference to be luck. The one for ranks (Spearman) did as well, with 95.1%.",
    );
    expect(run(0.8, null, "t3")).toMatch(
      /too far below.*too narrow\. This data has far more extreme/,
    );
    expect(run(0.93)).not.toContain("extreme");
    expect(run(0.97, 0.95)).toMatch(/wider than it needs to be\..*kept its promise/);
    expect(run(0.9998)).toContain("just under 100%");
    expect(run(0.95, 0.858, "normal", 709)).toMatch(/fell short, with 85\.8%, partly because 709/);
    for (let c = 0.9; c < 1; c += 0.001) {
      const t = run(c);
      expect(t.includes("too narrow")).toBe(c < 0.95 - half);
      expect(t.includes("wider than")).toBe(c > 0.95 + half);
    }
  });

  const bars = (scenario: string, usual: number, hc3: number, hc0 = hc3) =>
    say("quant.stats.ols.coverage", {
      confidence: 0.95,
      scenario,
      ...band,
      counts: [
        { method: "classical", coverage: usual },
        { method: "HC0", coverage: hc0 },
        { method: "HC3", coverage: hc3 },
      ],
    });

  it("says whether the usual error bars can be trusted", () => {
    expect(bars("unequal", 0.7058, 0.9028)).toBe(
      "You can't trust the usual error bars here: their 95% intervals contained the true slope in " +
        "70.6% of samples. The scatter grows with x, and their formula assumes it is the same " +
        "everywhere. The robust ones (HC3) did better, with 90.3%, but still fell short.",
    );
    expect(bars("unequal", 0.7, 0.95)).toContain("kept their promise");
    expect(bars("unequal", 0.7, 0.98)).toContain("a little too wide");
    expect(bars("unequal", 0.9, 0.85)).toContain("did no better");
    expect(bars("unequal", 0.95, 0.95)).toContain(
      "This run can't show whether to trust the usual error bars",
    );
    expect(bars("unequal", 0.99, 0.95)).toContain("wider than they need to be");
    expect(bars("equal", 0.95, 0.95)).not.toContain("fell short");
    expect(bars("equal", 0.95, 0.944, 0.9)).toMatch(/^You can trust.*The robust HC0 fell short/);
    expect(bars("equal", 0.93, 0.95)).toContain("about 1 run in 1,000");
  });
});

describe("how much the line explains", () => {
  type O = {
    r2?: number | null;
    kind?: string;
    perfect?: boolean;
    predictors?: number;
    f_p?: number;
    bp?: number | null;
    slope?: number;
    usual?: [number, number];
    robust?: { type: string; se: number | null; low?: number; high?: number }[];
    cooks?: { row: number; distance: number }[];
    dw?: number | null;
  };
  const fit = (o: O) => {
    const robust = o.robust ?? [{ type: "HC3", se: 1, low: 1, high: 3 }];
    const c = (name: string, estimate: number, [low, high]: [number, number]) => ({
      name,
      estimate,
      interval_low: low,
      interval_high: high,
      robust: robust.map((h) => ({ ...h, interval_low: h.low, interval_high: h.high })),
    });
    return say("quant.stats.ols", {
      response: { name: "y" },
      predictors: Array.from({ length: o.predictors ?? 1 }, (_, i) => ({ name: `x${i}` })),
      intercept: true,
      confidence: 0.95,
      robust: robust.map((h) => h.type),
      coefficients: [c("(intercept)", 1, [0, 2]), c("x", o.slope ?? 2, o.usual ?? [1.5, 2.5])],
      fit: {
        r2: o.r2 === undefined ? 0.6 : o.r2,
        r2_kind: o.kind ?? "centred",
        perfect: o.perfect ?? false,
        f_p: o.f_p ?? 0.001,
      },
      tests: [{ id: "breusch_pagan", p_value: o.bp === undefined ? 0.5 : o.bp }],
      cooks: o.cooks ?? [{ row: 4, distance: 0.2 }],
      durbin_watson: o.dw == null ? null : { statistic: o.dw },
    });
  };

  it("warns about what this fit can't show: one strong row, drift, or no cause", () => {
    const strong = [
      { row: 4, distance: 0.2 },
      { row: 9, distance: 1.3 },
    ];
    expect(fit({ cooks: strong, dw: 0.1 })).toContain("One row (9 in the file) moves this fit");
    expect(fit({ dw: 0.1 })).toContain("even series with no link could fit this well");
    for (const dw of [2, null]) expect(fit({ dw })).toMatch(/doesn't show what causes what/);
  });

  it("gives R² as a share, and the slope in the columns' own units", () => {
    expect(fit({})).toMatch(
      /^The line explains about 60% of the ups and downs in “y”\. On average, 1 more in “x” goes with 2 more in “y”\. /,
    );
    expect(fit({ slope: -0.5, usual: [-1, -0.1] })).toContain("goes with 0.5 less in “y”");
    expect(fit({ r2: 0.002 })).toContain("less than 1%");
    expect(fit({ r2: 0.9999 })).toContain("more than 99%");
    expect(fit({ usual: [-0.3, 1.5] })).toContain(
      "The slope's 95% interval, −0.3 to 1.5, includes 0, so there may be no straight-line link.",
    );
    expect(fit({ slope: 2e9, usual: [1e9, 3e9] })).toContain("goes with 2e9 more");
  });

  it("points to the robust error bars when the scatter is uneven, and uses them itself", () => {
    expect(fit({ bp: 0.01 })).toContain("read the robust error bars (HC3) instead");
    expect(fit({ bp: 0.05 })).not.toContain("unevenly");
    expect(fit({ bp: 0.01, robust: [] })).toContain("the usual error bars can be wrong");
    expect(fit({ bp: 0.01, robust: [{ type: "HC3", se: null }] })).toContain("can be wrong");
    expect(fit({ bp: 0.01, robust: [{ type: "HC3", se: 1, low: -1, high: 5 }] })).toContain(
      "−1 to 5, includes 0",
    );
  });

  it("handles several columns, an exact fit, a flat response and no intercept", () => {
    expect(fit({ predictors: 3 })).toMatch(
      /^Your 3 columns together explain about 60%.*“y”\. A good/,
    );
    expect(fit({ predictors: 3, f_p: 0.3 })).toContain("could explain that much by luck");
    expect(fit({ r2: 1, perfect: true })).toMatch(/^The line explains all of “y”/);
    expect(fit({ r2: null, perfect: true })).toMatch(/^There is nothing for the line to explain/);
    expect(fit({ kind: "uncentred" })).toMatch(/isn't a fair percentage/);
  });
});

it("keeps every answer short", () => {
  expect(seen.length).toBeGreaterThan(100);
  for (const t of seen) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(66);
});
