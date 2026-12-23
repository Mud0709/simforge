import { describe, expect, it } from "vitest";

import { samplesToShow } from "./CollisionScene";

describe("samplesToShow", () => {
  const t = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it("stops an open track at three times the last collision", () => {
    expect(samplesToShow(t, 1, true)).toBe(4); // 0, 1, 2, 3
  });

  it("shows everything between two walls, with no collision, or with a late one", () => {
    expect(samplesToShow(t, 1, false)).toBe(t.length);
    expect(samplesToShow(t, null, true)).toBe(t.length);
    expect(samplesToShow(t, 0, true)).toBe(t.length);
    expect(samplesToShow(t, 6, true)).toBe(t.length);
  });
});
