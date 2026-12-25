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

  it("puts a landing that rounding left just under the ground on the ground", () => {
    const answer = "it landed 31.3 m away instead of 40.8 m.";
    const marks = marksFor("physics.projectile.quadratic_drag", answer, "Trajectory: height", [
      line("With air", [0, 16, 31.3], [0, 8.8, -1.3e-15]),
      line("With no air", [0, 20, 40.8], [0, 10, -7.1e-15]),
    ]);
    expect(at(marks)).toEqual([
      [31.3, 0],
      [40.8, 0],
    ]);
  });

  it("marks the ends of upright bars, side by side over their name", () => {
    const answer = "It all stays as kinetic energy: 8 J before and 6 J after.";
    const bar = (name: string, y: number[]) =>
      ({ type: "bar", name, x: ["Ek₁", "Ek₂", "Total"], y }) as unknown as Data;
    const marks = marksFor(
      "physics.foundations.collisions",
      answer,
      "Kinetic energy before and after",
      [bar("Before", [6, 2, 8]), bar("After", [1, 5, 6])],
    );
    // Two bars share 0.8 of a name's space, so their centres are 0.2 either side of name 2.
    expect(at(marks)).toEqual([
      [1.8, 8],
      [2.2, 6],
    ]);
    expect(marks.map((m) => m.bar)).toEqual(["up", "up"]);
  });

  it("marks the ends of sideways bars, on the row of the setting in the sentence", () => {
    const answer =
      "Moving κ from 0.45 to 0.55 takes the half-life of a gap from 4.5 to 3.7 periods.";
    const bar = (name: string, x: number[]) =>
      ({
        type: "bar",
        orientation: "h",
        base: 4,
        name,
        x,
        y: ["Rate sensitivity a", "Phillips slope κ (tied)"],
      }) as unknown as Data;
    const marks = marksFor("economy.nk3.sensitivity", answer, "Tornado: half-life", [
      bar("Setting lowered (× 0.9)", [0.2, 0.5]),
      bar("Setting raised (× 1.1)", [-0.1, -0.3]),
    ]);
    expect(at(marks)).toEqual([
      [4.5, 0.8],
      [3.7, 1.2],
    ]);
    expect(marks.map((m) => m.bar)).toEqual(["right", "left"]);
    expect(answer.slice(marks[1]!.after)).toBe(".");
  });

  it("says when the graph draws the point itself, so its colour is left alone", () => {
    const find = (mode: string) =>
      marksFor("economy.foundations.market", "from $10 to $8", "Demand and supply", [
        { ...line("Equilibrium", [1, 2], [10, 8]), mode } as never,
      ]).map((m) => m.drawn);
    expect(find("markers")).toEqual([true, true]);
    expect(find("lines")).toEqual([undefined, undefined]);
  });
});
