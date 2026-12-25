import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { guessResult, guessTopic, named, wayOf } from "./guess";

// Fields differ by model, and the tests edit them by hand.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** A page's real starting run, with some fields changed by hand. */
const run = (id: string, change: (r: Any) => void = () => {}) => {
  const { response } = JSON.parse(readFileSync(`public/starting/${id}.json`, "utf8"));
  change(response);
  return response as ModelResponse;
};
const throwOf = (range: number) =>
  run("physics.projectile", (r) => {
    r.analytical.range = range;
  });

describe("guess first", () => {
  it("asks about the headline, or about the number the changed setting is for", () => {
    expect(guessTopic(throwOf(34), null)?.label).toBe("Range");
    const crash = run("physics.foundations.collisions");
    expect(guessTopic(crash, "e")?.label).toBe("Kinetic energy after");
    expect(guessTopic(crash, "contact_time")?.label).toBe("Average force");
  });

  it("asks nothing when the page has no number that can go up or down", () => {
    expect(guessTopic(null, null)).toBeNull();
    const constant = run("quant.stats.correlation", (r) => {
      r.pairs.forEach((p: Any) => (p.pearson.value = null));
    });
    expect(guessTopic(constant, null)).toBeNull();
  });

  it("marks the guess against the two runs", () => {
    const range = guessTopic(throwOf(34), null)!;
    const said = (way: "up" | "down" | "same", before: number, after: number) =>
      guessResult(way, range, throwOf(before), throwOf(after));
    expect(said("up", 30, 40)).toBe("You guessed that the range would go up, and it did.");
    expect(said("up", 40, 30)).toBe("You guessed that the range would go up, but it went down.");
    expect(said("same", 40, 30)).toBe(
      "You guessed that the range would stay the same, but it went down.",
    );
    expect(said("same", 40, 40)).toBe(
      "You guessed that the range would stay the same, and it did.",
    );
    // Below what the page can show at 6 figures, it is the same number to a reader.
    expect(said("down", 40, 40 - 1e-9)).toBe(
      "You guessed that the range would go down, but it stayed the same.",
    );
  });

  it("doesn't compare numbers that aren't there or aren't alike", () => {
    expect(wayOf("Range", throwOf(30), run("physics.oscillator"))).toBeNull();
  });

  it("tests nothing when the two runs used different data", () => {
    const fit = (sha256: string) =>
      run("quant.stats.correlation", (r) => {
        r.dataset.sha256 = sha256;
      });
    const topic = guessTopic(fit("a"), null)!;
    expect(guessResult("same", topic, fit("a"), fit("a"))).toContain("and it did.");
    expect(guessResult("same", topic, fit("a"), fit("b"))).toContain("nothing was tested");
  });

  it("asks about sums of money, which are written as text", () => {
    const price = (p: number) =>
      run("economy.foundations.trade", (r) => {
        r.result.after.buyers_pay = p;
      });
    const topic = guessTopic(price(5), null)!;
    expect(guessResult("up", topic, price(5), price(12))).toContain("would go up, and it did.");
    expect(wayOf(topic.label, price(1200), price(-5))).toBe("down");
  });

  it("closes the comma in a name that has one", () => {
    expect(named({ label: "Share explained, R²", value: 1 })).toBe("the share explained, R²,");
  });
});

it("keeps the capital of a person's name inside a sentence", () => {
  expect(named({ label: "Gini after tax and transfer", value: 0.3 })).toBe(
    "the Gini after tax and transfer",
  );
  expect(named({ label: "Sharpe ratio", value: 1 })).toBe("the Sharpe ratio");
});

it("names a number that says which one it is", () => {
  expect(named({ label: "This survey's mean", value: 1 })).toBe("this survey's mean");
  expect(named({ label: "Range", value: 1 })).toBe("the range");
});
