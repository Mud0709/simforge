/**
 * The strobe photograph's numbers, against references that do not use the code under test:
 * the vacuum formulas for a launch from height h, and the exponential decay of the horizontal
 * velocity under linear drag, which makes each flash gap e^{-k dt} times the one before.
 */
import { bestAngle, handHeight, makeThrow, type ThrowSettings } from "./plate";

const g = 9.80665;
const base: ThrowSettings = { speed: 13, angle: 50, drag: 0, mass: 0.43, flash: 0.1, gravity: g };
const rad = (d: number) => (d * Math.PI) / 180;

describe("handHeight", () => {
  it("puts the hand 0.62 m from a shoulder 1.45 m up, to the centimetre", () => {
    expect(handHeight(0)).toBe(1.45);
    expect(handHeight(90)).toBe(2.07);
    // 1.45 + 0.62 sin 50° = 1.92495 m
    expect(handHeight(50)).toBe(1.92);
  });
});

describe("makeThrow in a vacuum", () => {
  const T = makeThrow(base, 1);
  const h = handHeight(50);
  const vx = 13 * Math.cos(rad(50));
  const vy = 13 * Math.sin(rad(50));
  const tLand = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g;

  it("lands where the projectile formulas say", () => {
    // bisection to ~1e-12 s; 9 decimals leaves three orders of margin
    expect(T.T).toBeCloseTo(tLand, 9);
    expect(T.land).toBeCloseTo(vx * tLand, 8);
    expect(T.apex).toBeCloseTo(h + (vy * vy) / (2 * g), 9);
    expect(T.landVac).toBeCloseTo(T.land, 9);
  });

  it("leaves equal gaps across, so no speed is lost", () => {
    expect(T.firstGap).toBeCloseTo(vx * 0.1, 10);
    expect(T.lastGap).toBeCloseTo(vx * 0.1, 10);
    expect(T.lost).toBeCloseTo(0, 10);
  });

  it("flashes every 0.1 s from release until the ball lands", () => {
    expect(T.flashes[0]).toBe(0);
    expect(T.flashes.length).toBe(Math.floor(tLand / 0.1 + 1e-9) + 1);
  });
});

describe("makeThrow with air resistance", () => {
  const s = { ...base, drag: 0.08 };
  const T = makeThrow(s, 2);
  const k = 0.08 / 0.43;

  it("shrinks each gap by e^(-k dt), so the last is e^(-k (n-2) dt) of the first", () => {
    const n = T.flashes.length;
    expect(T.lastGap! / T.firstGap!).toBeCloseTo(Math.exp(-k * (n - 2) * 0.1), 10);
    expect(T.lost).toBeCloseTo(1 - Math.exp(-k * (n - 2) * 0.1), 10);
  });

  it("falls short of the same throw with no air", () => {
    expect(T.land).toBeLessThan(T.landVac);
    expect(T.landVac).toBeCloseTo(makeThrow(base, 3).land, 9);
  });
});

describe("bestAngle", () => {
  it("is well under 45° for a slow throw from a raised hand, with no air", () => {
    // From a fixed height h the best angle is asin(1 / sqrt(2 + 2gh/v^2)): 38.5° at 8 m/s from
    // 1.9 m. Here the hand rises with the angle (1.45 to 2.07 m), which favours steeper throws a
    // little, so the answer sits between that and 45°.
    const fixed = (Math.asin(1 / Math.sqrt(2 + (2 * g * 1.9) / 64)) * 180) / Math.PI;
    const b = bestAngle({ ...base, speed: 8 });
    expect(b.angle).toBeGreaterThanOrEqual(Math.floor(fixed));
    expect(b.angle).toBeLessThan(45);
  });

  it("drops further when air resistance is turned up", () => {
    expect(bestAngle({ ...base, drag: 0.3 }).angle).toBeLessThan(bestAngle(base).angle);
  });
});
