import { describe, expect, it } from "vitest";

import { zigzags } from "./zigzag";

describe("zigzags", () => {
  it("sees a path that swings every period", () => {
    // (-0.6)^t, which changes sign every period.
    expect(zigzags([0, 0, 1, -0.6, 0.36, -0.216, 0.13])).toBe(true);
  });
  it("leaves a smooth fall, a single swing and a flat line alone", () => {
    expect(zigzags([0, 0, 1, 0.8, 0.64, 0.512, 0.41])).toBe(false);
    expect(zigzags([0, 0, 1, 0.2, 0.5, 0.4, 0.3, 0.2])).toBe(false);
    expect(zigzags([0, 0, 0, 0])).toBe(false);
    expect(zigzags([])).toBe(false);
  });
  it("ignores swings too small to see", () => {
    expect(zigzags([1, 1.001, 0.999, 1.001, 0.999, 1.001])).toBe(false);
  });
});
