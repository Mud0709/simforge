import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import questions from "@/lib/practice/questions.json";
import { worked } from "@/lib/worked";
import { evaluate } from "@/lib/worked/arithmetic";
import cases from "@/lib/worked/cases.json";
import { type Node, parse, plain } from "./parse";

/** A reading as one line: {top | bottom} is a fraction, √{…} a root, _{…} and ^{…} indices. */
const shown = (nodes: readonly Node[]): string =>
  nodes
    .map((n) => {
      if (n.is === "text" || n.is === "atom") return n.text;
      if (n.is === "fraction") return `{${shown(n.top)} | ${shown(n.bottom)}}`;
      if (n.is === "root") return `${n.index ?? ""}√{${shown(n.inside)}}`;
      if (n.is === "group") return n.open + shown(n.inside) + n.close;
      return n.glyph ?? `${n.is === "sub" ? "_" : "^"}{${shown(n.inside)}}`;
    })
    .join("");
const whole = (text: string) => shown(parse(text, true).nodes);
const sentence = (text: string) => shown(parse(text, false).nodes);

describe("a formula", () => {
  // Each worked out by hand from the order of operations.
  it.each([
    ["g = GM ÷ r²", "g = {GM | r²}"],
    ["v = √(2E ÷ m)", "v = √{{2E | m}}"],
    ["E = ½kx²", "E = {1 | 2}kx²"],
    ["γ = 1 ÷ √(1 − v² ÷ c²)", "γ = {1 | √{1 − {v² | c²}}}"],
    ["t = (u_y + √(u_y² + 2gh)) ÷ g", "t = {u_{y} + √{u_{y}² + 2gh} | g}"],
    ["2 × 3 ÷ 4 × 5", "{2 × 3 | 4} × 5"],
    ["6 ÷ 2 ÷ 3", "{6 | 2 × 3}"],
    ["a − b ÷ c", "a − {b | c}"],
    ["λ = ln 2 ÷ T½", "λ = {ln 2 | T_{½}}"],
    ["Δy = y × (Δy ÷ y)", "Δy = y × {Δy | y}"],
    ["(T☉ ÷ T)²", "({T☉ | T})²"],
    ["T = ⁴√(I ÷ σ)", "T = 4√{{I | σ}}"],
    ["PED = % change in quantity ÷ % change in price", "PED = {% change in quantity | % change in price}"], // prettier-ignore
    ["real GDP = nominal GDP ÷ deflator × 100", "real GDP = {nominal GDP | deflator} × 100"],
    ["fissions a second = power ÷ energy of one fission", "fissions a second = {power | energy of one fission}"], // prettier-ignore
    ["Y* = A / (1 - b)", "Y* = {A | 1 - b}"],
    ["Y_t = b·Y_{t-1}", "Y_{t} = b·Y_{t-1}"],
    ["N = N₀ × (½)^(t/T½)", "N = N₀ × ({1 | 2})^{t/T½}"],
    ["|I - I0| / max(I0)", "{|I - I0| | max(I0)}"],
  ])("%s", (typed, drawn) => expect(whole(typed)).toBe(drawn));
});

describe("a sentence", () => {
  it.each([
    ["Take the square root of m ÷ k before you multiply.", "Take the square root of {m | k} before you multiply."], // prettier-ignore
    ["Use p₁ ÷ T₁ = p₂ ÷ T₂", "Use {p₁ | T₁} = {p₂ | T₂}"],
    ["So the current is 12 V ÷ 12 Ω = 1 A.", "So the current is {12 V | 12 Ω} = 1 A."],
    ["Period T = 2π√(l/g)", "Period T = 2π√{{l | g}}"],
    ["{E} = ½{k}{x}²", "E = {1 | 2}kx²"],
  ])("%s", (typed, drawn) => expect(sentence(typed)).toBe(drawn));

  it.each([
    "It moves at 5 m/s in a field of 9.81 N/kg.",
    "Water’s specific heat capacity is 4200 J/(kg K).",
    "4 (3), 3 (2), n/a (1)",
    "Values look like dates written as dd/mm/yyyy or mm/dd/yyyy.",
    "at 1½ or 2½ wavelengths",
    "sin 30° is ½, so the torque halves",
    "with steps_per_orbit and co2_ppm",
    "mean of runs / expected",
    "a bracket) nobody opened, and (one nobody closed",
  ])("leaves alone: %s", (typed) => {
    const { nodes, rich } = parse(typed, false);
    expect(rich).toBe(false);
    expect(plain(nodes)).toBe(typed);
  });
});

describe("the sums on the pages", () => {
  const starting = readdirSync("public/starting")
    .filter((f) => f.includes(".foundations."))
    .map(
      (f) =>
        (JSON.parse(readFileSync(`public/starting/${f}`, "utf8")) as { response: ModelResponse })
          .response,
    );
  const lines = [...starting, ...(cases as unknown as ModelResponse[])].flatMap(worked);
  const sums = [
    ...lines.map((l) => l.numbers),
    ...questions.flatMap((q) => q.steps.map((s) => s.calc)),
  ];

  it("mean the same when they are drawn", () => {
    expect(sums.length).toBeGreaterThan(200);
    for (const sum of sums) {
      const drawn = plain(parse(sum, true).nodes).replaceAll("/", "÷").replaceAll("3√", "∛");
      const value = evaluate(sum);
      // Merging a ÷ b ÷ c into one fraction can move the last bits.
      expect(Math.abs(evaluate(drawn) - value), sum).toBeLessThanOrEqual(1e-12 * Math.abs(value));
    }
  });

  it("leave no division sign or bare root", () => {
    const left = (nodes: readonly Node[]): string => shown(nodes).replace(/√\{/g, "");
    for (const text of [...sums, ...lines.map((l) => l.formula)])
      expect(left(parse(text, true).nodes), text).not.toMatch(/[÷√]/);
  });
});
