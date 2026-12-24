import { describe, expect, it } from "vitest";

import type { ChosenDataset } from "./dataset";
import { type Table, asCleaned, guessDate, guessNumber, guessPair, separatorOf } from "./guess";

const data = (numbers: Record<string, number>, dates: string[] = []): ChosenDataset => ({
  label: "mine.csv",
  sha256: "ab",
  source: { kind: "upload", file: new File([], "mine.csv") },
  options: {},
  columns: [...dates, ...Object.keys(numbers)],
  numbers: Object.entries(numbers).map(([name, min]) => ({ name, min })),
  dates,
});
const price = (d: Table, was = "") => guessNumber(d, was, { label: "Price column", above0: true });

describe("guessNumber", () => {
  it("takes the only column of numbers, and says so", () => {
    expect(price(data({ level: 3 }))).toEqual({ name: "level", note: "Price column: level." });
  });
  it("takes the one named as a price among several", () => {
    expect(price(data({ open: 1, Close: 2, volume: 5 })).name).toBe("Close");
  });
  it("keeps the column already chosen when the new data has it", () => {
    expect(price(data({ open: 1, close: 2 }), "open").name).toBe("open");
  });
  it("picks none when more than one would do, and asks", () => {
    const guess = price(data({ Close: 1, "Adj Close": 2, volume: 5 }));
    expect(guess.name).toBe("");
    expect(guess.note).toBe("Choose the price column: it could be Close, Adj Close, volume.");
  });
  it("never offers a column with values at or below 0 as prices", () => {
    expect(price(data({ price: -1, zero: 0 }))).toEqual({
      name: "",
      note: "It has no column of numbers that are all above 0, so there are no prices to use.",
    });
  });
  it("leaves out a column that cleaning removed", () => {
    const left = asCleaned(data({ price: 1, other: 2 }), [
      { op: "drop_columns", columns: ["price"] },
    ]);
    expect(price(left, "price").name).toBe("other");
  });
  it("follows a renamed column, and claims nothing about values that cleaning can change", () => {
    const steps = [{ op: "rename_column" as const, column: "shut", to: "price" }];
    const table = asCleaned(data({ shut: 5, volume: 1 }), steps);
    expect([table.columns, price(table).name]).toEqual([["price", "volume"], "price"]);
    expect(price(asCleaned(data({ shut: -1 }), steps))).toEqual({
      name: "",
      note: "Choose the price column.",
    });
  });
});

describe("guessDate", () => {
  it("takes the first column of dates, or says there is none", () => {
    expect(guessDate(data({ a: 1 }, ["day", "end"])).name).toBe("day");
    expect(guessDate(data({ a: 1 }))).toEqual({
      name: "",
      note: "It has no column of dates.",
    });
  });
});

describe("guessPair", () => {
  it("says which of two columns it took as the response", () => {
    const pair = guessPair(data({ hours: 1, score: 2 }));
    expect([pair.predictors, pair.response]).toEqual([["hours"], "score"]);
    expect(pair.note).toMatch(/^Response: score. Predictor: hours. Swap them/);
  });
  it("asks when there are more than two, and says when there are too few", () => {
    const three = guessPair(data({ a: 1, b: 2, c: 3 }));
    expect([three.predictors, three.response]).toEqual([[], ""]);
    expect(three.note).toMatch(/^Choose the response/);
    expect(guessPair(data({ a: 1 })).note).toMatch(/only one/);
  });
  it("knows cause and effect in the pendulum sample", () => {
    const d: ChosenDataset = {
      ...data({ trial: 1, length_cm: 20, period_s: 0.9 }),
      source: { kind: "sample", sample_id: "lab_measurements" },
    };
    const pair = guessPair(d);
    expect([pair.predictors, pair.response]).toEqual([["length_cm"], "period_s"]);
  });
});

describe("separatorOf", () => {
  it.each([
    ["a,b", "comma"],
    ["a;b", "semicolon"],
    ["a\tb", "tab"],
    ["a", "comma"],
    ["a;b,c", "comma"],
  ])("%j is %s", (line, separator) => {
    expect(separatorOf(line)).toBe(separator);
  });
});
