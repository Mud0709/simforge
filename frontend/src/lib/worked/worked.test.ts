import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import cases from "./cases.json";
import fixtures from "@/lib/foundations/kit/fixtures.json";
import { evaluate, printed } from "./arithmetic";
import { FORMULAS, worked, workedLine } from "./index";

const STARTING = "public/starting";
const starting = readdirSync(STARTING)
  .filter((f) => f.includes(".foundations."))
  .map((f) => {
    const { response } = JSON.parse(readFileSync(`${STARTING}/${f}`, "utf8")) as {
      response: ModelResponse;
    };
    return [f, response] as const;
  });
/** Real runs of the choices no opening run makes: each kind of tax, two bodies, weights over 100. */
const choices = (cases as unknown as ModelResponse[]).map(
  (r, i) => [`${r.model.id}, choice ${i + 1}`, r] as const,
);
const runs = [
  ...starting,
  ...choices,
  ...(Object.entries(fixtures) as unknown as [string, ModelResponse][]),
];

describe("evaluate", () => {
  // Worked by hand or on a calculator, not taken from the function.
  it.each([
    ["2 + 3 × 4", 14],
    ["(2 + 3) × 4", 20],
    ["12 ÷ 3 ÷ 2", 2],
    ["5 − 2 − 1", 2],
    ["3 × (−2)²", 12],
    ["−2²", -4],
    ["2 × 10⁻³", 0.002],
    ["√(9) + ∛(8)", 5],
    ["10 × sin(30°)", 5],
    ["tan⁻¹(1)", 45],
    ["ln(2)", 0.693147],
    ["2 × π", 6.283185],
  ])("%s", (text, value) => expect(evaluate(text)).toBeCloseTo(value, 5));

  it.each(["2 +", "(2", "2 x 3", "sin(1)", "2 3", "√(9°)"])("refuses %s", (text) =>
    expect(() => evaluate(text)).toThrow(),
  );
});

describe("printed", () => {
  it.each([
    [0.3, "0.3"],
    [-2, "(−2)"],
    [5.972e24, "(5.97 × 10²⁴)"],
    [-0.00012, "(−1.2 × 10⁻⁴)"],
    [0, "0"],
    [1013, "1013"],
  ])("%s", (v, text) => expect(printed(v, 3)).toBe(text));
});

describe("the formula with this run's numbers", () => {
  it("is there for every IB page's opening run", () => {
    for (const [file, run] of [...starting, ...choices])
      expect(worked(run).length, file).toBeGreaterThan(0);
  });

  it.each(runs)("%s: every formula works out to the run's own number", (_, run) => {
    const formulas = FORMULAS[run.model.id as keyof typeof FORMULAS] as
      ((r: ModelResponse) => Parameters<typeof workedLine>[0][]) | undefined;
    for (const f of formulas?.(run) ?? []) {
      const line = workedLine(f);
      // `workedLine` leaves out a sum that does not give the answer; none may need leaving out.
      expect(line, `${f.finds}: ${f.numbers((v) => printed(v, 9))} against ${f.value}`).not.toBe(
        null,
      );
    }
  });

  it("prints more figures when four would not give the answer", () => {
    const line = workedLine({
      finds: "",
      formula: "",
      numbers: (n) => `${n(1000.4)} − ${n(1000.1)}`,
      value: 0.3,
    });
    expect(line).toMatchObject({ numbers: "1000.4 − 1000.1", answer: "0.3" });
  });

  it("shows nothing when the sum does not give the answer", () => {
    expect(workedLine({ finds: "", formula: "", numbers: () => "2 × 2", value: 5 })).toBeNull();
  });
});

describe("every formula", () => {
  // TypeScript lets an unknown key through here, and the page would silently leave its text out.
  it("has only the parts that the page shows", () => {
    const parts = new Set(["finds", "formula", "numbers", "value", "unit", "where"]);
    const unknown = runs.flatMap(([name, r]) =>
      (
        (
          FORMULAS[r.model.id as keyof typeof FORMULAS] as
            ((r: ModelResponse) => object[]) | undefined
        )?.(r) ?? []
      )
        .flatMap((f) => Object.keys(f))
        .filter((k) => !parts.has(k))
        .map((k) => `${name}: ${k}`),
    );
    expect(unknown).toEqual([]);
  });
});
