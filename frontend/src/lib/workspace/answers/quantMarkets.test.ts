import { describe, expect, it } from "vitest";

import { TRY_THIS } from "../tryThis";
import { quantMarkets } from "./quantMarkets";
import type { ModelId } from "@/lib/api/models";

/** Every answer passes here, so the voice rules hold for each branch the tests reach. */
function say(id: ModelId, r: unknown): string {
  const text = (quantMarkets[id] as (r: unknown) => string | null)(r);
  expect(text).not.toBeNull();
  expect(text).not.toMatch(/^(Yes|No|Not yet)\b|—|NaN|undefined|null|Infinity/);
  expect(text!.split(/\s+/).length).toBeLessThanOrEqual(66);
  return text!;
}

describe("series", () => {
  const series = (
    reading: string | null,
    o: { transform?: string; deterministic?: string; run?: boolean; n?: number } = {},
  ) =>
    say("quant.series.analyse", {
      transform: o.transform ?? "none",
      summary: { n: o.n ?? 1000 },
      stationarity: { run: o.run ?? true, deterministic: o.deterministic ?? "c", reading },
    });

  it("follows the joint reading and never calls it proof", () => {
    expect(series("stationary")).toMatch(
      /^This series seems to come back to a steady level.*1,000/,
    );
    expect(series("stationary")).toContain("isn't proof");
    expect(series("unit_root")).toMatch(/^This series seems to wander off\..*isn't proof/);
    expect(series("conflicting")).toMatch(/^It isn't clear whether this series wanders off/);
    expect(series("inconclusive", { n: 60 })).toMatch(/^These 60 values don't show/);
    expect(series(null)).toMatch(/^The tests couldn't tell whether this series/);
    expect(series(null, { run: false, n: 29 })).toMatch(
      /at least 50 values, and there are only 29/,
    );
  });

  it("names what was tested, and the trend line when there is one", () => {
    expect(series("stationary", { transform: "log" })).toMatch(/^The log of this series seems/);
    expect(series("unit_root", { transform: "difference" })).toMatch(
      /^The step-to-step changes in this series seem to wander.*they don't stay/,
    );
    expect(series("conflicting", { transform: "log_return" })).toMatch(
      /returns.* wander off or come/,
    );
    expect(series("stationary", { deterministic: "ct" })).toContain("a straight trend line");
  });
});

describe("forecast", () => {
  type Mae = Partial<Record<"mean" | "naive" | "seasonal_naive" | "drift" | "ar", number | null>>;
  const forecast = (mae: Mae, o: { benchmark?: string; worse?: string; failed?: string } = {}) => ({
    plot: { values: [100, -50] },
    evaluation: {
      origins: [50, 60, 70],
      benchmark: o.benchmark ?? "naive",
      scores: Object.entries(mae).map(([method, v]) => ({
        method,
        mae: v,
        failed: method === o.failed ? 1 : 0,
        worse_than_benchmark: method === o.worse,
      })),
    },
  });
  const tell = (...a: Parameters<typeof forecast>) => say("quant.series.forecast", forecast(...a));

  it("names the method with the smallest miss, for every order", () => {
    const words = {
      mean: /^Guessing the average so far/,
      naive: /^Repeating the last value/,
      drift: /^Carrying on in a straight line/,
      ar: /^The AR model/,
    };
    const keys = Object.keys(words) as (keyof typeof words)[];
    for (const best of keys)
      for (const gap of [0.03, 0.5, 10]) {
        const text = tell(
          Object.fromEntries(keys.map((k, i) => [k, k === best ? 2 : 2 + gap + i])),
        );
        expect(text).toMatch(words[best]);
        expect(text).toMatch(
          /forecast this series best\. Tested from 3 points.*missed by 2 on average/,
        );
      }
  });

  it("compares with the benchmark, last season included", () => {
    expect(tell({ naive: 2.5, ar: 2 })).toContain("against 2.5 for just repeating the last value");
    expect(tell({ seasonal_naive: 3, ar: 2 }, { benchmark: "seasonal_naive" })).toContain(
      "against 3 for just repeating the value from one season ago",
    );
    expect(tell({ naive: 2, ar: 3 })).toContain("none of the other methods did better");
    expect(tell({ naive: 2.5, ar: 2 }, { worse: "ar" })).toContain("a close call");
  });

  it("calls a tie within 1%, and an exact fit", () => {
    expect(tell({ naive: 1.005, ar: 1, mean: 4 })).toMatch(
      /^The best forecasts of this series were almost a tie between repeating the last value and the AR model.*other methods missed by more/,
    );
    expect(tell({ naive: 1, drift: 1e-14, ar: 3e-13 })).toMatch(
      /straight line.*AR model.*almost nothing/,
    );
  });

  it("leaves out a method that failed, and says when nothing was compared", () => {
    expect(tell({ naive: 2, mean: 3, ar: 1 }, { failed: "ar" })).toMatch(
      /^Repeating the last value.*leaves out the AR model/,
    );
    expect(tell({ naive: 2 })).toMatch(/the only method tested/);
    expect(say("quant.series.forecast", { evaluation: null })).toMatch(/^This run can't say which/);
    expect(quantMarkets["quant.series.forecast"]!(forecast({ ar: null }) as never)).toBeNull();
  });
});

describe("forecast interval coverage", () => {
  const cover = (o: {
    walk: boolean;
    real: number;
    exact?: number;
    n?: number;
    runs?: number;
    level?: number;
  }) => {
    const { walk, real, exact, n = 30, runs = 5000, level = 0.95 } = o;
    return say("quant.series.forecast.coverage", {
      scenario: walk ? "random_walk" : "ar1",
      n,
      replications: runs,
      level,
      rows: walk
        ? [
            { row: "naive_known_sigma", coverage: 0.951, exact: level },
            { row: "naive", coverage: real, exact },
          ]
        : [
            { row: "ar1_known_parameters", coverage: 0.951, exact: level },
            { row: "ar1_fitted", coverage: real, exact: null },
          ],
    });
  };

  it("uses the exact share on a random walk", () => {
    expect(cover({ walk: true, real: 0.938, exact: 0.9403 })).toMatch(
      /^The interval caught the future in 93\.8% of 5,000.*a little less often than the 95%.*caught 95\.1%/,
    );
    expect(cover({ walk: true, real: 0.97, exact: 0.9403, runs: 100 })).toMatch(/partly luck.*94%/);
    expect(cover({ walk: true, real: 0.948, exact: 0.9498, n: 1000 })).toContain(
      "keep that promise",
    );
  });

  it("allows a fitted AR the gap chance allows, and no more", () => {
    // sqrt(0.95 × 0.05 / 5000) = 0.00308, times 3.29 = 0.0101: the line is at 93.99%.
    expect(cover({ walk: false, real: 0.941 })).toContain("can be luck");
    expect(cover({ walk: false, real: 0.939 })).toContain("a little less often");
    expect(cover({ walk: false, real: 0.85 })).toMatch(/series, less often than/);
    // With 100 series the line is at 0.95 − 0.0717 = 87.8%.
    expect(cover({ walk: false, real: 0.89, runs: 100 })).toContain("can be luck");
  });
});

describe("backtest", () => {
  /** A long-only or long-short run reduced to what the sentence reads. */
  const back = (rule: number, hold: number, o: Record<string, unknown> = {}) =>
    say("quant.backtest.run", {
      settings: {
        strategy: { kind: o.kind ?? "momentum" },
        direction: o.direction ?? "long_short",
        cost_bps: o.cost ?? 10,
      },
      strategy: { total_return: rule, trades: o.trades ?? 5, exposure: 0.4, hit_rate: 0.52 },
      benchmark: { total_return: hold },
      ruined: o.ruined ? { period: 3 } : null,
    });

  it("says who came out ahead, over a grid of returns", () => {
    for (let a = -0.89; a < 2; a += 0.17)
      for (let b = -0.8931; b < 2; b += 0.13) {
        const text = back(a, b);
        expect(/^The rule beat simply holding/.test(text), `${a} ${b} ${text}`).toBe(a > b);
        expect(/still lost money/.test(text)).toBe(a > b && a < 0);
        expect(text).toContain(`it ${a > 0 ? "made" : "lost"} `);
        expect(text).toContain(`while holding ${b > 0 ? "made" : "lost"} `);
      }
  });

  it("explains a long-only gap from prices worked out here", () => {
    // Holding pays one entry, the rule k trades; the steps it sat out grew the price by `out`.
    for (const inside of [0.7, 1, 1.4])
      for (const out of [0.8, 0.999, 1.2])
        for (const k of [1, 4, 40])
          for (const cost of [0, 10, 100]) {
            const c = cost / 1e4;
            const rule = inside * (1 - c) ** k - 1;
            const hold = inside * out * (1 - c) - 1;
            if (Math.abs(rule - hold) < 1e-5) continue;
            const text = back(rule, hold, { direction: "long_only", trades: k, cost });
            const at = `${inside} ${out} ${k} ${cost}: ${text}`;
            expect(/price fell while it was out/.test(text), at).toBe(rule > hold);
            if (/price fell/.test(text)) expect(out, at).toBeLessThan(1);
            expect(/rises it missed/.test(text), at).toBe(rule < hold && out > 1);
            if (/cost of/.test(text)) expect(k > 1 && cost > 0, at).toBe(true);
          }
  });

  it("handles ruin, no trades, a tie and holding itself", () => {
    expect(back(-1, 0.2, { ruined: true })).toMatch(/lost everything.*Simply holding made 20%/);
    expect(back(0, 0.2, { trades: 0 })).toMatch(/^The rule didn't beat.*never traded.*made 20%/);
    expect(back(0, -0.2, { trades: 0 })).toMatch(/^The rule beat.*only by never trading.*lost 20%/);
    expect(back(0.12, 0.12)).toMatch(/just as well.*both made 12%/);
    expect(back(0.12, 0.12, { kind: "buy_and_hold" })).toMatch(/this rule is simply holding/);
    expect(back(0.1, 0.05, { cost: 0 })).toContain("with no costs");
  });

  it("keeps close results apart and never rounds a loss up to everything", () => {
    expect(back(0.1201, 0.1204)).toMatch(/made 12\.01%.*made 12\.04%/);
    expect(back(-0.9996, 0.1)).toContain("lost over 99%");
    // Money that shrank below what 1 + r can hold comes back as exactly −1 without a ruin.
    expect(back(-1, 0.1)).toContain("lost over 99%");
  });
});

describe("out of sample", () => {
  const walk = (rule: number, hold: number, o: Record<string, unknown> = {}) =>
    say("quant.backtest.walk_forward", {
      settings: { cost_bps: 10 },
      folds: ((o.train as (number | null)[]) ?? [1, 2]).map((train_sharpe) => ({ train_sharpe })),
      out_of_sample: {
        total_return: rule,
        trades: o.trades ?? 5,
        sharpe: o.sharpe === undefined ? 0.5 : o.sharpe,
      },
      benchmark: { total_return: hold },
      ruined: o.ruined ? { period: 3 } : null,
      uncertainty: { lo_interval: o.range === undefined ? [-0.4, 1.4] : o.range },
    });

  it("says how far to trust one stretch of new prices", () => {
    expect(walk(0.1, 0.05)).toContain("−0.4 to 1.4, includes 0, so it could be luck");
    expect(walk(0.1, 0.05, { range: [0.1, 0.9] })).toContain("0.1 to 0.9, leaves out 0");
    expect(walk(0.1, 0.05, { range: null })).toMatch(/One stretch of prices proves little\.$/);
  });

  it("matches the returns over a grid", () => {
    for (let a = -0.89; a < 1; a += 0.17)
      for (let b = -0.8931; b < 1; b += 0.13) {
        const text = walk(a, b);
        const want =
          a > 0
            ? a > b
              ? /^The rule still worked/
              : /^The rule still made money.*less than/
            : a > b
              ? /^The rule didn't make money.*holding did worse/
              : /^The rule didn't work/;
        expect(text, `${a} ${b}`).toMatch(want);
      }
  });

  it("compares the Sharpe ratios: the mean of 1 and 2 is 1.5", () => {
    expect(walk(0.1, 0.05)).toMatch(
      /from 1\.5 on average on the old prices to 0\.5.*A drop is common/,
    );
    expect(walk(0.1, 0.05, { train: [0.4] })).toMatch(/from 0\.4 on.*didn't drop/);
    expect(walk(0.1, 0.05, { train: [-1] })).toMatch(/^The rule worked/);
    expect(walk(0.1, 0.05, { train: [null, 1] })).not.toContain("Sharpe");
    expect(walk(0.1, 0.05, { sharpe: null })).not.toContain("Sharpe");
  });

  it("handles ruin, no trades and a tie", () => {
    expect(walk(-1, 0.2, { ruined: true })).toMatch(/lost everything/);
    expect(walk(0, 0.2, { trades: 0 })).toMatch(/^The rule never traded.*can't say/);
    expect(walk(0.1, 0.1)).toMatch(/no better than simply holding.*both made 10%/);
  });
});

describe("Sharpe ratio coverage", () => {
  const sharpe = (o: Record<string, unknown> = {}) =>
    say("quant.backtest.walk_forward.coverage", {
      scenario: o.scenario ?? "iid_normal",
      sharpe: o.sharpe ?? 0.1,
      n: o.n ?? 250,
      replications: o.runs ?? 1000,
      rows: [{ row: "lo", coverage: o.coverage ?? 0.945, limit: o.limit ?? 0.95 }],
    });

  it("gives the range: 1.96 × sqrt((1 + 0.1²/2)/250) = 0.124", () => {
    expect(sharpe()).toMatch(/about 0\.12 either way after 250 returns, which often isn't enough/);
    // 1.96 × sqrt(1.005/2000) = 0.0439, less than 0.1.
    expect(sharpe({ n: 2000 })).toMatch(/0\.044 either way after 2,000 returns\./);
    expect(sharpe({ sharpe: 0 })).not.toContain("rule out zero");
  });

  it("warns when the interval misses too often, and names a cause only where there is one", () => {
    expect(sharpe({ scenario: "ar1", limit: 0.85, coverage: 0.844 })).toMatch(
      /^You can be less sure.*84\.4%.*repeats the one before/,
    );
    expect(sharpe({ scenario: "ar1", limit: 0.85, coverage: 0.96, runs: 100 })).toContain(
      "partly luck",
    );
    expect(sharpe({ scenario: "iid_t5", sharpe: 0.5, limit: 0.91, coverage: 0.916 })).toContain(
      "extreme returns",
    );
    // 3.29 × sqrt(0.95 × 0.05 / 1000) = 0.0227: below 92.7% is more than chance.
    expect(sharpe({ coverage: 0.92 })).toContain("may be too few");
    expect(sharpe({ coverage: 0.93 })).toMatch(/^You can be sure of/);
  });
});

describe("overfitting", () => {
  const fit = (o: Record<string, unknown> = {}) => {
    const exceed = (o.exceed as number) ?? 120;
    return say("quant.backtest.overfit", {
      resolved: { trials: o.trials ?? 7 },
      best: {
        in_sample_sharpe: o.train === undefined ? 1.2 : o.train,
        out_of_sample_sharpe: o.test === undefined ? 0.3 : o.test,
        out_of_sample_rank: o.test === null ? null : (o.rank ?? 3),
        ranked: o.trials ?? 7,
      },
      null: { exceed, reps: 200, p_value: o.train === null ? null : (1 + exceed) / 201 },
    });
  };

  it("words the shuffle result by its p-value", () => {
    expect(fit()).toMatch(
      /^The best rule could easily be just lucky.*120 of 200 tries.*3rd of 7\.$/,
    );
    expect(fit({ exceed: 20 })).toMatch(/^The best rule could be just lucky/); // 21/201 = 0.104
    expect(fit({ exceed: 10 })).toMatch(/^The best rule could be/); // 11/201 = 0.0547
    expect(fit({ exceed: 9 })).toMatch(/^The best rule did better than luck usually/); // 0.0498
    expect(fit({ exceed: 0 })).toMatch(/none of 200 tries.*doesn't show that it will make money/);
    expect(fit({ exceed: 0, test: -0.4 })).toMatch(/didn't gain.*may not have lasted/);
  });

  it("handles a bad best, one setting, and nothing to score", () => {
    expect(fit({ train: -0.2 })).toMatch(/^The best rule isn't good/);
    expect(fit({ trials: 1 })).toMatch(/^This rule could easily.*it still did/);
    expect(fit({ trials: 1 })).not.toContain(" of 1");
    expect(fit({ train: null })).toMatch(/^There's no best rule to judge/);
    expect(fit({ test: null })).toContain("couldn't be scored");
    for (const [rank, word] of [
      [1, "1st"],
      [2, "2nd"],
      [11, "11th"],
      [12, "12th"],
      [21, "21st"],
    ])
      expect(fit({ trials: 30, rank })).toContain(`came ${word} of 30`);
  });
});

it("asks questions on every page of this lab", () => {
  for (const key of [
    "series",
    "forecast",
    "forecastCoverage",
    "backtest",
    "outOfSample",
    "sharpeCoverage",
    "overfitting",
  ] as const)
    expect(TRY_THIS[key].length).toBeGreaterThanOrEqual(2);
});
