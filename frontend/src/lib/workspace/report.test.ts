import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { ORBITS_FIELDS } from "@/lib/orbits/fields";
import { BENCH_CASES, settingsOf } from "./settings";
import { settingRows } from "./report";

const starting = (id: string): ModelResponse =>
  JSON.parse(readFileSync(`public/starting/${id}.json`, "utf8")).response;
const rows = (r: ModelResponse, cases = BENCH_CASES) =>
  Object.fromEntries(settingRows(r, settingsOf(r), cases).map((s) => [s.label, s.value]));

describe("the settings in a report", () => {
  it("names the data, the columns and both kinds of a backtest", () => {
    expect(rows(starting("quant.backtest.walk_forward"))).toMatchObject({
      Data: "Sample: momentum prices",
      "Price column": "price",
      Grid: "momentum",
      Split: "walk-forward",
      "Training window": "250 periods",
      Cost: "10 bps",
    });
  });

  it("says when the data was someone's own file and had been cleaned", () => {
    const r = starting("quant.backtest.run") as unknown as Record<string, unknown>;
    const own = { ...r, recipe_steps: 2, dataset: { source: "upload", sample_id: null } };
    expect(rows(own as unknown as ModelResponse).Data).toBe(
      "Your own file, after 2 cleaning steps",
    );
  });

  it("leaves out settings that a choice switched off", () => {
    // The binomial case: the normal curve's mean is on neither the form nor the report.
    const shown = rows(starting("quant.foundations.distributions"));
    expect(JSON.stringify(shown)).not.toContain("170");
    expect(JSON.stringify(shown)).not.toContain("162");
  });

  it("cuts a long list and says by how much", () => {
    const r = starting("physics.collisions.discs") as unknown as { discs: object[] };
    const many = { ...r, discs: Array.from({ length: 11 }, () => r.discs[0]) };
    expect(rows(many as unknown as ModelResponse).Discs).toMatch(/; and 3 more$/);
  });

  it("gives a mass, a distance and a time in the units the page shows", () => {
    const orbit = settingRows(starting("physics.orbits.two_body"), ORBITS_FIELDS);
    expect(Object.fromEntries(orbit.map((s) => [s.label, s.value]))).toMatchObject({
      "Mass m₁": "1 Sun masses",
      "Duration T": "365.257 days",
    });
  });

  it("shows no stored names or raw values, whatever the model", () => {
    for (const file of readdirSync("public/starting").filter((f) => f !== "samples.json")) {
      const r = starting(file.replace(/\.json$/, ""));
      // Column names are the file's own, underscores and all.
      const own = settingRows(r, settingsOf(r), BENCH_CASES).filter((s) => !/olumn/.test(s.label));
      expect(JSON.stringify(own), file).not.toMatch(/[a-z]_[a-z]{2,}|\[object|undefined|NaN/);
    }
  });
});
