import { type Spot, contour, field, fieldLine, potential } from "./field";

const bodies = [
  { x: 0, y: 0, mass: 4 },
  { x: 9, y: 0, mass: 1 },
];
const frame = { xMin: -10, xMax: 20, yMin: -15, yMax: 15 };

describe("the gravity field map", () => {
  it("cancels where the hand calculation says: M/r² equal at 6 and 3 for masses 4 and 1", () => {
    expect(Math.hypot(...field(bodies, [6, 0]))).toBeCloseTo(0, 12);
    expect(potential(bodies, [6, 0])).toBeCloseTo(-4 / 6 - 1 / 3, 12);
  });

  it("is the downhill slope of the potential, by finite differences", () => {
    const h = 1e-5;
    for (const [x, y] of [
      [2, 3],
      [-4, 1],
      [8, -2],
    ] as Spot[]) {
      const [gx, gy] = field(bodies, [x, y]);
      const slope = (a: Spot, b: Spot) => (potential(bodies, a) - potential(bodies, b)) / (2 * h);
      expect(gx).toBeCloseTo(-slope([x + h, y], [x - h, y]), 7);
      expect(gy).toBeCloseTo(-slope([x, y + h], [x, y - h]), 7);
    }
  });

  it("draws contours on their level, crossing the field at right angles", () => {
    const level = -0.8;
    const pieces = contour(bodies, level, frame);
    expect(pieces.length).toBeGreaterThan(50);
    for (const [p, q] of pieces) {
      expect(potential(bodies, p)).toBeCloseTo(level, 1);
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const length = Math.hypot(dx, dy);
      if (length < 0.05) continue; // a corner of a cell: too short to have a direction
      const [gx, gy] = field(bodies, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
      const g = Math.hypot(gx, gy);
      if (g > 0.02) expect(Math.abs((gx * dx + gy * dy) / (g * length))).toBeLessThan(0.15);
    }
  });

  it("follows a field line straight out from one body, always uphill in potential", () => {
    const one = fieldLine([bodies[0]!], [0.6, 0.8], 0.1, frame);
    for (const [x, y] of one) expect(y / x).toBeCloseTo(4 / 3, 9);
    const line = fieldLine(bodies, [0.6, 0.8], 0.1, frame);
    const v = line.map((p) => potential(bodies, p));
    expect(v.every((x, i) => i === 0 || x > v[i - 1]!)).toBe(true);
    expect(line.length).toBeGreaterThan(50);
  });
});
