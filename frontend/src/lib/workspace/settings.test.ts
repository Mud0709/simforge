import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { inputFields } from "@/lib/reference/compare";
import { changeSentence, readings } from "./readings";
import { BENCH_CASES, settingsOf } from "./settings";

// Fields differ by model, and the tests edit them by hand.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const load = (file: string) =>
  JSON.parse(readFileSync(`public/starting/${file}`, "utf8")).response as ModelResponse;
const files = readdirSync("public/starting").filter((f) => f !== "samples.json");
const run = (id: string, change: (r: Any) => void = () => {}) => {
  const r = load(`${id}.json`);
  change(r);
  return r;
};
const sentence = (id: string, change: (r: Any) => void) => {
  const now = run(id, change);
  return changeSentence(run(id), now, settingsOf(now), { cases: BENCH_CASES });
};

describe("every page's starting run", () => {
  it.each(files)("%s has key numbers", (file) => {
    expect(readings(load(file))?.items.length).toBeGreaterThan(0);
  });

  it.each(files.filter((f) => settingsOf(load(f)).length > 0))(
    "%s has a name for every setting that can change alone",
    (file) => {
      const r = load(file);
      const names = new Set(settingsOf(r).map((s) => s.name));
      const unnamed = Object.keys(inputFields(r))
        .filter(
          (k) =>
            !/^(dataset|recipe|options|solver)\.|(^|\.)(kind|preset|shocks|sweep_parameter)$/.test(
              k,
            ),
        )
        .map((k) => k.split(".").at(-1)!)
        .filter((k) => !names.has(k));
      expect(unnamed).toEqual([]);
    },
  );
});

describe("what a change is called on the Quant pages", () => {
  it("says columns by name, not by position", () => {
    expect(
      sentence("quant.stats.correlation", (r) => {
        r.columns = r.columns.slice(1);
      }),
    ).toMatch(/^You changed the columns from trial, length_cm, period_s to length_cm, period_s\./);
  });

  it("says a switch, a list and a percentage in words", () => {
    expect(sentence("quant.stats.ols", (r) => (r.intercept = false))).toMatch(
      /^You changed the intercept from on to off\./,
    );
    expect(sentence("quant.stats.ols", (r) => (r.confidence = 0.9))).toMatch(
      /^You changed the confidence level from 95% to 90%\./,
    );
    expect(sentence("quant.backtest.overfit", (r) => (r.settings.grid.lookback = [5, 10]))).toMatch(
      /^You changed the lookback from 1, 5, 10, 20, 40, 60, 120 to 5, 10\./,
    );
  });

  it("rounds a percentage the computer can't hold exactly", () => {
    // 100 × 0.55 is 55.00000000000001 in floating point.
    expect(sentence("quant.backtest.overfit", (r) => (r.settings.train_share = 0.55))).toContain(
      "to 55%.",
    );
  });

  it("calls a deeper slump a bigger gap, and says which side of normal it is on", () => {
    const slump = (depth: number) =>
      run("economy.nk3.schools", (r) => {
        r.schools[0].output_gap = [0, -depth, 0];
        r.horizon = 40 + depth;
      });
    expect(changeSentence(slump(0.4), slump(0.8), settingsOf(slump(0.8)))).toContain(
      "went up from 0.4% below normal to 0.8% below normal",
    );
  });

  it("doesn't count the range that comes with a swept setting", () => {
    expect(
      sentence("economy.nk3.sensitivity", (r) => {
        r.sweep_parameter = "a";
        r.lower = 0.1;
        r.upper = 3;
      }),
    ).not.toContain("other settings changed");
  });

  it("names another rule, whose windows are its own", () => {
    expect(
      sentence("quant.backtest.run", (r) => {
        r.settings.strategy = { kind: "ma_crossover", fast: 20, slow: 50 };
      }),
    ).toMatch(/^You switched to “moving-average crossover”\./);
  });

  it("doesn't compare runs on different data", () => {
    expect(sentence("quant.backtest.run", (r) => (r.dataset.sha256 = "0".repeat(64)))).toBe(
      "This run used different data, so its numbers can't be compared with the last run's.",
    );
  });

  it("says when only the cleaning changed", () => {
    expect(sentence("quant.backtest.run", (r) => (r.recipe_steps = 2))).toMatch(
      /^You changed the cleaning steps\./,
    );
  });
});
