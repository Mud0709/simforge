import { clockText, steady, widestClock, widestOf } from "./steady";

describe("steady", () => {
  it("gives every value of a series the decimals its largest needs for three figures", () => {
    const { text, widest } = steady([0, 1.8, -12.345], " m/s");
    expect([0, 1.8, -12.345, -0.04].map(text)).toEqual([
      "0.0 m/s",
      "1.8 m/s",
      "\u221212.3 m/s",
      "0.0 m/s", // never a minus zero
    ]);
    expect(widest).toBe("\u221212.3 m/s");
  });

  it("keeps every whole-number digit, and needs no decimals for zeros", () => {
    expect(steady([98765]).text(98765)).toBe("98765");
    expect(steady([0, 0]).text(0)).toBe("0");
    expect(steady([]).widest).toBe("");
  });

  it("uses powers of ten where plain decimals would read 0 or run on", () => {
    expect(steady([2e-9]).text(2e-9)).toBe("2 \u00d7 10\u207b\u2079");
  });
});

describe("the clock", () => {
  it("keeps its digits through a run", () => {
    const end = 20;
    expect([0, 12.8, 12.85, 20].map((t) => clockText(t, end))).toEqual([
      "0.00 s",
      "12.80 s",
      "12.85 s",
      "20.00 s",
    ]);
  });

  it.each([
    [365.257 * 86400, 100 * 86400, "100.0 days"], // the Earth's year
    [75.3 * 365.25 * 86400, 0, "0.00 years"], // Halley's comet
    [5560, 2780, "0.77 hours"], // a low satellite: 2780 ÷ 3600
    [1.2e-7, 6e-8, "0.060 µs"],
    [5e-8, 2.22e-8, "22.20 ns"],
    [2.5e-4, 1e-4, "0.100 ms"],
    [3000, 1500, "1500 s"],
  ])("counts a run of %d s in a unit people read", (end, now, text) => {
    expect(clockText(now, end)).toBe(text);
  });

  it("reserves room for the longest text", () => {
    expect(widestClock([0, 10, 20])).toBe("20.00 s");
    expect(widestClock([0, 5e-13, 5e-11])).toBe("5.00e-11 s");
    expect(widestOf(["a", "abc", "de"])).toBe("abc");
  });
});
