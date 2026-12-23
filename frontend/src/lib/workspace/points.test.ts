import type { Data } from "plotly.js";
import { describe, expect, it } from "vitest";

import { marksFor } from "./points";

const line = (name: string, x: (number | string)[], y: (number | string)[]) =>
  ({ name, x, y }) as unknown as Data;
const at = (marks: ReturnType<typeof marksFor>) => marks.map((m) => [m.x, m.y]);

describe("marksFor", () => {
  const TITLE = "Consumption per effective worker over time";
  const YEARS = [0, 1, 2, 3, 4];
  const SOLOW = [
    line("Saving stays the same", YEARS, [5, 5, 5, 5, 5]),
    line("Saves more from year 1", YEARS, [5, 3, 4, 6, 7]),
  ];
  const ANSWER =
    "People consume less straight away, pull ahead in year 3, and then the gain levels off.";

  it("marks the drop, the year in the sentence and the end, in reading order", () => {
    const marks = marksFor("economy.solow", ANSWER, TITLE, SOLOW);
    expect(at(marks)).toEqual([
      [1, 3],
      [3, 6],
      [4, 7],
    ]);
    expect(marks.map((m) => ANSWER.slice(0, m.after))).toEqual([
      "People consume less straight away",
      "People consume less straight away, pull ahead in year 3",
      ANSWER.slice(0, -1),
    ]);
  });

  it("marks nothing the answer doesn't say, on another graph, or for another model", () => {
    expect(marksFor("economy.solow", "Saving more changes nothing.", TITLE, SOLOW)).toEqual([]);
    expect(marksFor("economy.solow", ANSWER, "Capital over time", SOLOW)).toEqual([]);
    expect(marksFor("economy.solow", ANSWER, TITLE, [])).toEqual([]);
    expect(marksFor("no.such.model", ANSWER, TITLE, SOLOW)).toEqual([]);
  });

  it("gives one phrase two marks when the graph shows both sides", () => {
    const marks = marksFor("economy.nk3.monte_carlo", "wrong by 2% either way.", "Output gap x", [
      line("9 in 10 futures (exact)", [1, 2], [1, 2]),
      line("9 in 10 futures (exact, lower)", [1, 2], [-1, -2]),
    ]);
    expect(at(marks)).toEqual([
      [2, 2],
      [2, -2],
    ]);
    expect(marks.map((m) => m.nth)).toEqual([0, 1]);
  });

  it("reads a smooth line between its samples", () => {
    const [mark] = marksFor(
      "physics.foundations.decay",
      "the true value is 2.5 s",
      "Nuclei left against time",
      [line("Expected number left", [0, 1, 2, 3], [100, 80, 60, 50])],
    );
    expect(mark).toMatchObject({ x: 2.5, y: 55 });
  });

  it("finds the lowest or highest of two prices from the words", () => {
    const prices = [line("Price buyers pay and sellers keep", [500, 500], [10, 7])];
    const answer = "Buyers pay $2 more per unit and sellers keep $1 less.";
    const title = "Demand and supply with the policy";
    expect(at(marksFor("economy.foundations.intervention", answer, title, prices))).toEqual([
      [500, 10],
      [500, 7],
    ]);
  });

  it("keeps a named row's place on a graph with names up the side", () => {
    const [mark] = marksFor("quant.foundations.descriptive", "42 stands out.", "Box plot", [
      line("outliers (beyond 1.5 × IQR)", [42], ["values"]),
    ]);
    expect(mark).toMatchObject({ x: 42, y: "values" });
  });
});
