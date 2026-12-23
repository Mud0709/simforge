import { orbitPath } from "./path";

/**
 * A run made without the code under test: Kepler's equation M = E − e sin E solved by bisection,
 * then x = a(cos E − e), y = b sin E, turned by ω and, for a clockwise orbit, mirrored first.
 */
function run({ a = 1, e = 0.967, omega = 0, way = 1, n = 41, periods = 1, m1 = 3, m2 = 1 }) {
  const b = a * Math.sqrt(1 - e * e);
  const t = Array.from({ length: n }, (_, i) => (i * periods) / (n - 1)); // the period is 1 s
  const rel = t.map((time) => {
    const M = 2 * Math.PI * time;
    let [lo, hi] = [M - 1, M + 1];
    for (let k = 0; k < 60; k++) {
      const E = (lo + hi) / 2;
      if (E - e * Math.sin(E) < M) lo = E;
      else hi = E;
    }
    const [u, v] = [a * (Math.cos(lo) - e), way * b * Math.sin(lo)];
    return [
      u * Math.cos(omega) - v * Math.sin(omega),
      u * Math.sin(omega) + v * Math.cos(omega),
    ] as const;
  });
  const M = m1 + m2;
  return {
    m1,
    m2,
    elements: { a, e, omega, h: way, period: 1 },
    samples: {
      t,
      x: rel.map((r) => r[0]),
      y: rel.map((r) => r[1]),
      x1: rel.map((r) => (-m2 / M) * r[0]),
      y1: rel.map((r) => (-m2 / M) * r[1]),
      x2: rel.map((r) => (m1 / M) * r[0]),
      y2: rel.map((r) => (m1 / M) * r[1]),
    },
  } as unknown as Parameters<typeof orbitPath>[0];
}

/** The sharpest turn between neighbouring pieces of a line, in degrees. */
function sharpest(x: number[], y: number[]) {
  let most = 0;
  for (let i = 1; i < x.length - 1; i++) {
    const [ax, ay] = [x[i]! - x[i - 1]!, y[i]! - y[i - 1]!];
    const [bx, by] = [x[i + 1]! - x[i]!, y[i + 1]! - y[i]!];
    most = Math.max(most, Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)));
  }
  return (most * 180) / Math.PI;
}

describe("orbitPath", () => {
  it("has no corners near the Sun, where the samples alone have a sharp one", () => {
    const halley = run({ periods: 2, n: 81 }); // so that one passage falls inside the run
    const path = orbitPath(halley);
    expect(sharpest(halley.samples.x2, halley.samples.y2)).toBeGreaterThan(45);
    expect(sharpest(path.x2, path.y2)).toBeLessThan(5);
  });

  it.each([
    ["anticlockwise", { omega: 0.7 }],
    ["clockwise", { omega: 0.7, way: -1 }],
    ["round", { e: 0 }],
    ["over three periods", { omega: 2, periods: 3 }],
  ])("keeps every added point on the ellipse (%s)", (_, options) => {
    const { m1, m2, elements, samples } = run(options);
    const path = orbitPath({ m1, m2, elements, samples });
    const { a, e, omega } = elements;
    // An ellipse is the points whose distances to its two foci add up to 2a. One focus is the
    // other body; the second is 2ae away, on the far side from periapsis.
    const [fx, fy] = [-2 * a * e * Math.cos(omega), -2 * a * e * Math.sin(omega)];
    path.x2.forEach((x2, i) => {
      const [x, y] = [x2 - path.x1[i]!, path.y2[i]! - path.y1[i]!];
      expect(Math.hypot(x, y) + Math.hypot(x - fx, y - fy)).toBeCloseTo(2 * a, 9);
      // The barycentre stays put: m₁r₁ + m₂r₂ = 0.
      expect(m1 * path.x1[i]! + m2 * x2).toBeCloseTo(0, 12);
    });
  });

  it("goes the short way between samples and keeps the samples themselves", () => {
    const back = run({ way: -1, omega: 1 });
    const path = orbitPath(back);
    expect(path.at.map((i) => path.x2[i])).toEqual(back.samples.x2);
    expect(path.at.map((i) => path.y1[i])).toEqual(back.samples.y1);
    // One turn drawn once: the length is the ellipse's own, not twice round.
    const long = path.x2.reduce(
      (sum, x, i) => (i ? sum + Math.hypot(x - path.x2[i - 1]!, path.y2[i]! - path.y2[i - 1]!) : 0),
      0,
    );
    // Ramanujan's formula for the perimeter, for the relative orbit times m₁/M = 3/4.
    const [a, b] = [0.75, 0.75 * Math.sqrt(1 - 0.967 ** 2)];
    const h = ((a - b) / (a + b)) ** 2;
    const perimeter = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
    expect(long / perimeter).toBeCloseTo(1, 3);
  });

  it("stays quick to draw over hundreds of periods", () => {
    const path = orbitPath(run({ periods: 900, n: 2001 }));
    expect(path.x1.length).toBeLessThan(12_000);
  });
});
