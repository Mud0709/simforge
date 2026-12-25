/** Key numbers that must agree with the graph and the sentence beside them. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { benchReadings } from "./benchReadings";
import { readingText } from "./readings";

/* eslint-disable @typescript-eslint/no-explicit-any */
const cards = (edit: (r: any) => void = () => {}) => {
  const { response } = JSON.parse(
    readFileSync("public/starting/economy.nk3.impulse_responses.json", "utf8"),
  );
  edit(response);
  const { items } = benchReadings(response as ModelResponse)!;
  return Object.fromEntries(items.map((i) => [i.label, readingText(i)]));
};

describe("the cards of an impulse response", () => {
  it("a lasting shock: the biggest gap is the furthest from the target, not from the new level", () => {
    // Inflation starts at the target and falls to a new level 2 points lower. The summary's peak is
    // the furthest from that new level, which is the start, at 0.
    const shown = cards((r) => {
      r.inflation_gap = [0, -1, -1.5, -1.75, -1.9];
      r.summary.inflation_gap = { steady_state: -2, peak_lag: 0, peak_value: 0, half_life: 1 };
    });
    expect(shown["Biggest inflation gap"]).toBe("1.9 points below target");
    expect(shown["Time for inflation to get halfway to its new level"]).toBe("1 period");
    expect(shown).not.toHaveProperty("Time for inflation's gap to halve");
  });

  it("a shock that fades keeps the half-life of the gap", () => {
    const shown = cards((r) => {
      r.output_gap = [1, 0.5, 0];
      r.summary.output_gap = { steady_state: 0, peak_lag: 0, peak_value: 1, half_life: 1 };
    });
    expect(shown["Biggest output gap"]).toBe("1% above normal");
    expect(shown["Time for output's gap to halve"]).toBe("1 period");
  });
});
