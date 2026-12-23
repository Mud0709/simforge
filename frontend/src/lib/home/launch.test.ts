import { describe, expect, it } from "vitest";

import { G, throwBall, whatHappened } from "./launch";

describe("the home page's throw", () => {
  it("lands at v² sin 2θ / g and peaks at (v sin θ)² / 2g", () => {
    // sin 60° = √3/2 and sin 30° = 1/2, so both are known without the code's own trigonometry.
    const t = throwBall(20, 30);
    expect(t.range).toBeCloseTo((400 * Math.sqrt(3)) / 2 / G, 10);
    expect(t.maxHeight).toBeCloseTo(100 / (2 * G), 10);
    expect(t.x.at(-1)).toBeCloseTo(t.range, 10);
    expect(t.y.at(-1)).toBe(0);
    expect(Math.min(...t.y)).toBe(0);
  });

  it("says what changed, with a reason only for one change", () => {
    const base = throwBall(20, 30);
    expect(whatHappened(base, null)).toMatch(/^The ball landed 35\.3 m away/);
    expect(whatHappened(throwBall(20, 45), base)).toMatch(
      /went further: 40\.8 m instead of 35\.3 m.*extra time won/,
    );
    expect(whatHappened(throwBall(20, 80), base)).toMatch(/didn't go as far.*lost speed cost more/);
    // 30° and 60° have the same sin 2θ.
    expect(whatHappened(throwBall(20, 60), base)).toMatch(/same place.*cancel out/);
    expect(whatHappened(throwBall(25, 30), base)).toMatch(/faster ball/);
    expect(whatHappened(throwBall(25, 45), base)).toMatch(/You changed two things/);
  });
});
