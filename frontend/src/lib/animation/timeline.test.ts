/**
 * Slice 1 of docs/plans/ROADMAP_2_6_PLAN.md: the timeline module (decisions D3, D5, D6, D9,
 * D11's master timeline and transform). Every expected value below is worked by hand from the
 * plan's definitions, never taken from the module's output.
 *
 * Contract these tests fix (the builder implements it):
 * - sampleIndexAt(t, tau): the largest i with t[i] <= tau, clamped to [0, N-1] (D3).
 * - clockAt({ wall0, tau0, rate, tEnd }, now): min(tau0 + rate * (now - wall0), tEnd), wall
 *   times in seconds (D6).
 * - defaultRate(duration): { rate, label } with label null unless the end of the 1-2-5 list
 *   is used and playback falls outside 4-16 s (D5).
 * - masterTimeline(tracks): { master, placeAt(tau) -> { sample, ended }[] } (D11).
 * - displayedSamplesPerPeriod(n, cycles, T, r, fFrame): { value, binding, warn } (D9).
 * - fitTransform(bounds, box, equal): { toX, toY }, model y up mapped to SVG y down (D11).
 */
import {
  clockAt,
  defaultRate,
  startingRate,
  displayedSamplesPerPeriod,
  fitTransform,
  masterTimeline,
  sampleIndexAt,
} from "./timeline";

/** Checked array access (the config has noUncheckedIndexedAccess). */
function at(a: readonly number[], i: number): number {
  const v = a[i];
  if (v === undefined) throw new Error(`index ${i} out of range`);
  return v;
}

/** Mulberry32: a small seeded PRNG so the random checks are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Relative closeness. 1e-12 covers a few double roundings (each at most 2^-53 ≈ 1.1e-16
 * relative) with a wide margin, while any real formula error (an off-by-one in N - 1, a wrong
 * term) changes the value by percent-level amounts.
 */
function expectRelClose(actual: number, expected: number, rel = 1e-12): void {
  const scale = Math.max(Math.abs(expected), Number.MIN_VALUE);
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(rel);
}

describe("sampleIndexAt (D3: sample-and-hold, binary search)", () => {
  const t = [0, 0.1, 0.3, 1];

  it.each([
    [0, 0],
    [0.1, 1],
    [0.3, 2],
    [1, 3],
  ])("returns i exactly at tau = t[i] (tau = %s -> %s)", (tau, i) => {
    expect(sampleIndexAt(t, tau)).toBe(i);
  });

  it.each([
    [0.05, 0],
    [0.0999, 0],
    [0.1000001, 1],
    [0.2, 1],
    [0.2999, 1],
    [0.3000001, 2],
    [0.5, 2],
    [0.9999999, 2],
  ])("holds sample i for tau inside [t[i], t[i+1]) (tau = %s -> %s)", (tau, i) => {
    expect(sampleIndexAt(t, tau)).toBe(i);
  });

  it("clamps: 0 before the start, the last index at and after the end", () => {
    expect(sampleIndexAt(t, -1)).toBe(0);
    expect(sampleIndexAt(t, -1e-300)).toBe(0);
    expect(sampleIndexAt(t, 1)).toBe(3);
    expect(sampleIndexAt(t, 1.5)).toBe(3);
    expect(sampleIndexAt(t, 1e300)).toBe(3);
  });

  it("a one-sample track always gives sample 0", () => {
    expect(sampleIndexAt([0], -1)).toBe(0);
    expect(sampleIndexAt([0], 0)).toBe(0);
    expect(sampleIndexAt([0], 5)).toBe(0);
  });

  it("is non-decreasing and satisfies t[i] <= tau < t[i+1] over 1000 seeded random tau", () => {
    const rand = mulberry32(20261128);
    const taus = Array.from({ length: 1000 }, () => -0.2 + 1.4 * rand()).sort((a, b) => a - b);
    let previous = -1;
    for (const tau of taus) {
      const i = sampleIndexAt(t, tau);
      expect(i).toBeGreaterThanOrEqual(previous);
      previous = i;
      // Invariant from the definition (largest i with t[i] <= tau, clamped).
      if (tau >= at(t, 0)) expect(at(t, i)).toBeLessThanOrEqual(tau);
      if (i + 1 < t.length) expect(tau).toBeLessThan(at(t, i + 1));
    }
  });

  it("agrees with a linear scan on a long uneven grid (independent method)", () => {
    const rand = mulberry32(7);
    const grid: number[] = [0];
    for (let k = 1; k < 500; k += 1) grid.push(at(grid, k - 1) + 0.001 + rand());
    const linear = (tau: number): number => {
      let best = 0;
      for (let k = 0; k < grid.length; k += 1) if (at(grid, k) <= tau) best = k;
      return best;
    };
    const end = at(grid, grid.length - 1);
    for (let k = 0; k < 300; k += 1) {
      const tau = -1 + (end + 2) * rand();
      expect(sampleIndexAt(grid, tau)).toBe(linear(tau));
    }
    for (let k = 0; k < grid.length; k += 1) expect(sampleIndexAt(grid, at(grid, k))).toBe(k);
  });
});

describe("clockAt (D6: anchored clock)", () => {
  it("gives tau0 + r * (now - wall0) exactly for integer-valued inputs", () => {
    // Integers below 2^53 add and multiply exactly in doubles, so === is the right test.
    const anchor = { wall0: 1000, tau0: 3, rate: 2, tEnd: 100 };
    expect(clockAt(anchor, 1000)).toBe(3);
    expect(clockAt(anchor, 1010)).toBe(23);
    expect(clockAt(anchor, 1048)).toBe(99);
  });

  it("reaches t_end exactly and stays there past the end (no loop, no overshoot)", () => {
    const anchor = { wall0: 0, tau0: 0, rate: 1, tEnd: 5 };
    expect(clockAt(anchor, 5)).toBe(5);
    expect(clockAt(anchor, 6)).toBe(5);
    expect(clockAt(anchor, 1e9)).toBe(5);
    // A non-integer end still comes back as the very same double (min, not arithmetic).
    const flight = { wall0: 12, tau0: 0.25, rate: 3, tEnd: 2.0387359836901124 };
    expect(clockAt(flight, 1e6)).toBe(2.0387359836901124);
  });

  it("is non-decreasing in wall time and never exceeds t_end", () => {
    const anchor = { wall0: 10, tau0: 0.5, rate: 0.01, tEnd: 0.7 };
    let previous = -Infinity;
    for (let now = 10; now <= 40; now += 0.25) {
      const tau = clockAt(anchor, now);
      expect(tau).toBeGreaterThanOrEqual(previous);
      expect(tau).toBeLessThanOrEqual(0.7);
      previous = tau;
    }
  });

  it("re-anchoring on a rate change leaves tau continuous", () => {
    const first = { wall0: 100, tau0: 0, rate: 1, tEnd: 50 };
    const switchAt = 107;
    const tauAtSwitch = clockAt(first, switchAt); // 7 by hand
    expect(tauAtSwitch).toBe(7);
    const second = { wall0: switchAt, tau0: tauAtSwitch, rate: 5, tEnd: 50 };
    // At the switch both anchors give the same tau: no jump.
    expect(clockAt(second, switchAt)).toBe(clockAt(first, switchAt));
    // Afterwards tau advances at the new rate from there: 7 + 5 * 3 = 22.
    expect(clockAt(second, 110)).toBe(22);
    // And the end is still hit exactly: 7 + 5 * 10 = 57 > 50.
    expect(clockAt(second, 117)).toBe(50);
  });
});

describe("startingRate (a page keeps its speed from run to run)", () => {
  // The defaults used below are worked by hand in the defaultRate tests.
  it.each([
    // The page's first run has nothing to keep: 1.5 / 8 = 0.1875, nearest 0.2.
    ["the first run", 1.5, null, { rate: 0.2, picked: false, replaced: null }],
    // 1.5 s in real time lasts 1.5 s, inside 1-30 s: no switch to 0.2.
    ["a slightly short run", 1.5, [1, false], { rate: 1, picked: false, replaced: null }],
    // 25 s in real time lasts 25 s: no switch to 2.
    ["a slightly long run", 25, [1, false], { rate: 1, picked: false, replaced: null }],
    // 0.8 s would be over in 0.8 s: 0.8 / 8 = 0.1.
    ["a run that would flash by", 0.8, [1, false], { rate: 0.1, picked: false, replaced: 1 }],
    // 10 s at 0.1 would take 100 s: back to real time.
    ["a run that would drag on", 10, [0.1, false], { rate: 1, picked: false, replaced: 0.1 }],
    // The same two runs, with the speed picked by a person.
    ["a picked speed, short run", 0.8, [1, true], { rate: 1, picked: true, replaced: null }],
    ["a picked speed, long run", 10, [0.1, true], { rate: 0.1, picked: true, replaced: null }],
    // 1e6 s plays at 1e5; real time is far outside the rates offered for it (over 100 times off).
    ["a picked speed off the list", 1e6, [1, true], { rate: 1e5, picked: false, replaced: 1 }],
  ] as const)("%s", (_, duration, page, expected) => {
    expect(startingRate(duration, page && { rate: page[0], picked: page[1] })).toEqual(expected);
  });
});

describe("defaultRate (D5: 1-2-5 list, real time for 2-20 s runs)", () => {
  it.each([2, 5, 20])("plays a %s s run in real time (rate 1, unlabelled)", (duration) => {
    const result = defaultRate(duration);
    expect(result.rate).toBe(1);
    expect(result.label).toBeNull();
  });

  // Hand-worked: target = D / 8; compare |log10 r - log10 target| for the two neighbours.
  it.each([
    // 0.05 / 8 = 0.00625; log10 gap to 0.005 is 0.097, to 0.01 is 0.204 -> 0.005.
    [0.05, 0.005],
    // 100 / 8 = 12.5; gap to 10 is 0.097, to 20 is 0.204 -> 10.
    [100, 10],
    // 1e4 / 8 = 1250; gap to 1000 is 0.097, to 2000 is 0.204 -> 1000.
    [1e4, 1000],
    // 1e6 / 8 = 125000; gap to 1e5 is 0.097, to 2e5 is 0.204 -> 1e5 (plays 10 s).
    [1e6, 1e5],
    // 1e-3 / 8 = 1.25e-4; gap to 1e-4 is 0.097, to 2e-4 is 0.204 -> 1e-4 (plays 10 s).
    [1e-3, 1e-4],
    // Just outside the real-time window: 1.99 / 8 = 0.249 -> 0.2 (gap 0.096; 0.5 is 0.303).
    [1.99, 0.2],
    // 20.01 / 8 = 2.501 -> 2 (gap 0.097; 5 is 0.301).
    [20.01, 2],
  ])("duration %s s -> rate %s, unlabelled", (duration, rate) => {
    const result = defaultRate(duration);
    // The module parses each rate from a literal such as "5e-3", which is the same double as
    // the JS literal 0.005, so the worked rates are compared exactly.
    expect(result.rate).toBe(rate);
    expect(result.label).toBeNull();
  });

  it("uses the fastest rate with a label when even 1e10x leaves playback past 16 s", () => {
    // 1e15 s at 1e10x plays in 1e5 s, far outside 4-16 s.
    const result = defaultRate(1e15);
    expect(result.rate).toBe(1e10);
    expect(result.label).toBe("fastest available rate: plays in 100000 s");
  });

  it("uses the slowest rate with a label when even 1e-12x leaves playback under 4 s", () => {
    // 1e-13 s at 1e-12x plays in 0.1 s, far below 4 s.
    const result = defaultRate(1e-13);
    expect(result.rate).toBe(1e-12);
    expect(result.label).toEqual(expect.stringContaining("slowest available rate"));
  });

  it("returns a 1-2-5 rate playing in [8/sqrt(2.5), 8*sqrt(2.5)] s whenever the list reaches D/8", () => {
    // Invariant: neighbouring 1-2-5 entries differ by at most a factor 2.5, so the log-nearest
    // entry is within sqrt(2.5) of D/8. The slack 1e-9 absorbs log/pow rounding only.
    const rand = mulberry32(42);
    const low = 8 / Math.sqrt(2.5);
    const high = 8 * Math.sqrt(2.5);
    for (let k = 0; k < 500; k += 1) {
      const duration = 10 ** (-4 + 9 * rand()); // 1e-4 .. 1e5 s, so D/8 stays in the list
      const { rate, label } = defaultRate(duration);
      const exponent = Math.floor(Math.log10(rate) + 1e-9);
      const mantissa = rate / 10 ** exponent;
      expect([1, 2, 5].some((m) => Math.abs(mantissa - m) < 1e-9)).toBe(true);
      expect(rate).toBeGreaterThanOrEqual(1e-5 * (1 - 1e-12));
      expect(rate).toBeLessThanOrEqual(1e5 * (1 + 1e-12));
      expect(label).toBeNull();
      if (duration >= 2 && duration <= 20) {
        expect(rate).toBe(1);
      } else {
        const playback = duration / rate;
        expect(playback).toBeGreaterThanOrEqual(low * (1 - 1e-9));
        expect(playback).toBeLessThanOrEqual(high * (1 + 1e-9));
      }
    }
  });
});

describe("masterTimeline (D11: master track, landed or ended tracks)", () => {
  const short = { t: [0, 1, 2] };
  const long = { t: [0, 0.5, 1, 1.5, 2, 2.5, 3] };

  it("picks the track with the largest t_end", () => {
    expect(masterTimeline([short, long]).master).toBe(1);
    expect(masterTimeline([long, short]).master).toBe(0);
  });

  it("a tie on t_end takes the first listed track", () => {
    const other = { t: [0, 2] };
    expect(masterTimeline([short, other]).master).toBe(0);
    expect(masterTimeline([other, short]).master).toBe(0);
  });

  it("at tau = 3 the short track holds its last sample flagged ended; the master is at its end", () => {
    const placed = masterTimeline([long, short]).placeAt(3);
    expect(placed[0]).toEqual({ sample: 6, ended: false });
    expect(placed[1]).toEqual({ sample: 2, ended: true });
  });

  it("each track is placed by its own grid; ended only once tau passes its t_end", () => {
    const timeline = masterTimeline([long, short]);
    // tau = 1.2: long grid -> index 2 (t = 1), short grid -> index 1 (t = 1).
    expect(timeline.placeAt(1.2)).toEqual([
      { sample: 2, ended: false },
      { sample: 1, ended: false },
    ]);
    // tau = 2 equals the short track's t_end: at its last sample but not yet ended (t_end < tau).
    expect(timeline.placeAt(2)).toEqual([
      { sample: 4, ended: false },
      { sample: 2, ended: false },
    ]);
    expect(timeline.placeAt(2.0000001)[1]).toEqual({ sample: 2, ended: true });
    expect(timeline.placeAt(0)).toEqual([
      { sample: 0, ended: false },
      { sample: 0, ended: false },
    ]);
  });
});

describe("displayedSamplesPerPeriod (D9: under-resolved motion warning)", () => {
  // S = min((N - 1) / cycles, fFrame * T / r), warn when S < 8.
  it("N = 400, 20 cycles, T = 1 s, r = 1: series term 399/20 = 19.95 binds, no warning", () => {
    const s = displayedSamplesPerPeriod(400, 20, 1, 1, 60);
    expectRelClose(s.value, 19.95); // frame term 60 * 1 / 1 = 60 is larger
    expect(s.binding).toBe("series");
    expect(s.warn).toBe(false);
  });

  it("same run at r = 100: frame term 60 * 1 / 100 = 0.6 binds, warning", () => {
    const s = displayedSamplesPerPeriod(400, 20, 1, 100, 60);
    expectRelClose(s.value, 0.6); // series term 19.95 is larger
    expect(s.binding).toBe("frame");
    expect(s.warn).toBe(true);
  });

  it("N = 400, 100 cycles, T = 0.2 s, r = 1: series term 399/100 = 3.99 binds, warning", () => {
    const s = displayedSamplesPerPeriod(400, 100, 0.2, 1, 60);
    expectRelClose(s.value, 3.99); // frame term 60 * 0.2 = 12 is larger
    expect(s.binding).toBe("series");
    expect(s.warn).toBe(true);
  });

  it("exactly 8 samples per period does not warn (the threshold is S < 8)", () => {
    // (161 - 1) / 20 = 8 exactly in doubles; frame term 60 is larger.
    const s = displayedSamplesPerPeriod(161, 20, 1, 1, 60);
    expect(s.value).toBe(8);
    expect(s.warn).toBe(false);
  });
});

describe("input checks (CLAUDE.md: reject non-finite or degenerate input at the boundary)", () => {
  it("sampleIndexAt rejects an empty grid", () => {
    expect(() => sampleIndexAt([], 0)).toThrow(RangeError);
  });

  it("masterTimeline rejects no tracks and any empty track", () => {
    expect(() => masterTimeline([])).toThrow(RangeError);
    expect(() => masterTimeline([{ t: [0, 1] }, { t: [] }])).toThrow(RangeError);
  });

  it.each([
    ["n", [NaN, 20, 1, 1, 60]],
    ["n", [0, 20, 1, 1, 60]],
    ["cycles", [400, 0, 1, 1, 60]],
    ["cycles", [400, Infinity, 1, 1, 60]],
    ["period", [400, 20, -1, 1, 60]],
    ["rate", [400, 20, 1, NaN, 60]],
    ["fFrame", [400, 20, 1, 1, 0]],
  ])("displayedSamplesPerPeriod rejects a bad %s (never a silent warn: false)", (_name, args) => {
    const [n, cycles, period, rate, fFrame] = args as [number, number, number, number, number];
    expect(() => displayedSamplesPerPeriod(n, cycles, period, rate, fFrame)).toThrow(RangeError);
  });

  it("fitTransform rejects zero-width and non-finite bounds", () => {
    const box = { x: 0, y: 0, width: 100, height: 100 };
    expect(() => fitTransform({ xMin: 1, xMax: 1, yMin: 0, yMax: 1 }, box, false)).toThrow(
      RangeError,
    );
    expect(() => fitTransform({ xMin: 0, xMax: 1, yMin: 2, yMax: 2 }, box, true)).toThrow(
      RangeError,
    );
    expect(() => fitTransform({ xMin: 0, xMax: NaN, yMin: 0, yMax: 1 }, box, false)).toThrow(
      RangeError,
    );
  });
});

describe("fitTransform (D11: model bounds to an SVG box)", () => {
  const box = { x: 10, y: 20, width: 400, height: 200 };

  it("maps the bounds' corners to the box's corners, model y up to SVG y down", () => {
    const bounds = { xMin: -3, xMax: 5, yMin: 0, yMax: 12.5 };
    const f = fitTransform(bounds, box, false);
    // 1e-12 relative: each coordinate is one multiply-add, so at most a couple of roundings.
    expectRelClose(f.toX(-3), 10);
    expectRelClose(f.toX(5), 410);
    expectRelClose(f.toY(0), 220); // ground (yMin) at the bottom edge
    expectRelClose(f.toY(12.5), 20); // yMax at the top edge
    // The centre maps to the centre (linearity).
    expectRelClose(f.toX(1), 210);
    expectRelClose(f.toY(6.25), 120);
  });

  it("with equal scales on matching aspect still hits all four corners", () => {
    // Bounds 8 m x 4 m into 400 px x 200 px: 50 px/m on both axes.
    const f = fitTransform({ xMin: 0, xMax: 8, yMin: -2, yMax: 2 }, box, true);
    expectRelClose(f.toX(0), 10);
    expectRelClose(f.toX(8), 410);
    expectRelClose(f.toY(-2), 220);
    expectRelClose(f.toY(2), 20);
  });

  it("with equal on a mismatched aspect uses one scale and keeps the bounds inside the box", () => {
    // Bounds 10 m wide, 1 m tall into 400 x 200: the x axis limits, 40 px/m on both axes.
    const bounds = { xMin: 0, xMax: 10, yMin: 0, yMax: 1 };
    const f = fitTransform(bounds, box, true);
    const sx = (f.toX(10) - f.toX(0)) / 10;
    const sy = (f.toY(0) - f.toY(1)) / 1; // SVG y grows downward
    expectRelClose(sx, 40);
    expectRelClose(sy, 40);
    const corners: [number, number][] = [
      [0, 0],
      [10, 0],
      [0, 1],
      [10, 1],
    ];
    for (const [x, y] of corners) {
      expect(f.toX(x)).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(f.toX(x)).toBeLessThanOrEqual(410 + 1e-9);
      expect(f.toY(y)).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(f.toY(y)).toBeLessThanOrEqual(220 + 1e-9);
    }
  });

  it("without equal, the two scales differ when the aspects differ", () => {
    const f = fitTransform({ xMin: 0, xMax: 10, yMin: 0, yMax: 1 }, box, false);
    expectRelClose((f.toX(10) - f.toX(0)) / 10, 40);
    expectRelClose((f.toY(0) - f.toY(1)) / 1, 200);
  });
});
