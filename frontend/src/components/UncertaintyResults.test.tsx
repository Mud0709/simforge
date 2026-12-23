import type { FoundationsUncertaintyResponse } from "@/lib/api/client";
import { uncertaintySentence } from "./UncertaintyResults";

/** q = x^n with x = 2 ± 0.1: the IB rule gives n·x^(n−1)·0.1, the worst case is 2.1^n − 2^n. */
function power(exponent: number, ibGap: number): FoundationsUncertaintyResponse {
  const ib = exponent * 2 ** (exponent - 1) * 0.1;
  return {
    parameters: { operation: "power", a: 2, delta_a: 0.1, exponent },
    result: {
      value: 2 ** exponent,
      ib_absolute: ib,
      exact_deviation: 2.1 ** exponent - 2 ** exponent,
      ib_gap: ibGap,
      mc_sd: ib / 3,
    },
  } as unknown as FoundationsUncertaintyResponse;
}

describe("uncertaintySentence", () => {
  it("calls the rule exact for a power of 1, whatever rounding left in the gap", () => {
    const text = uncertaintySentence(power(1, 1.4e-17));
    expect(text).toContain("exactly the true worst case");
    expect(text).not.toContain("% more");
  });

  it("gives the small excess for a square: 0.41 against 0.4, 2.5 % more", () => {
    expect(uncertaintySentence(power(2, 0.41 - 0.4))).toContain("0.41, 2.5 % more");
  });
});
