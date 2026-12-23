/**
 * The gravitational field round one or two bodies in the plane of the page, for drawing: field
 * lines and lines of equal potential. Positions are in any one length unit and masses in any one
 * mass unit, because only the shape is drawn. Both kinds of line are found numerically.
 */
export interface Body {
  x: number;
  y: number;
  mass: number;
}
export type Spot = readonly [number, number];
export interface Frame {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/** g/G at a point: the pull of each body, M/r² towards it. */
export function field(bodies: readonly Body[], [x, y]: Spot): Spot {
  let [gx, gy] = [0, 0];
  for (const b of bodies) {
    const [dx, dy] = [b.x - x, b.y - y];
    const r = Math.hypot(dx, dy);
    gx += (b.mass * dx) / r ** 3;
    gy += (b.mass * dy) / r ** 3;
  }
  return [gx, gy];
}

/** V/G at a point: −M/r added over the bodies. */
export const potential = (bodies: readonly Body[], [x, y]: Spot) =>
  bodies.reduce((v, b) => v - b.mass / Math.hypot(b.x - x, b.y - y), 0);

/** One field line, followed outwards from `from` against the pull, until it leaves the frame. */
export function fieldLine(
  bodies: readonly Body[],
  from: Spot,
  step: number,
  { xMin, xMax, yMin, yMax }: Frame,
): Spot[] {
  const away = (p: Spot): Spot => {
    const [gx, gy] = field(bodies, p);
    const g = Math.hypot(gx, gy);
    return g > 0 ? [-gx / g, -gy / g] : [0, 0];
  };
  const line: Spot[] = [from];
  let p = from;
  for (let i = 0; i < 3000; i++) {
    // The midpoint method: the direction halfway along the step.
    const a = away(p);
    const b = away([p[0] + (a[0] * step) / 2, p[1] + (a[1] * step) / 2]);
    p = [p[0] + b[0] * step, p[1] + b[1] * step];
    if (p[0] < xMin || p[0] > xMax || p[1] < yMin || p[1] > yMax) break;
    line.push(p);
  }
  return line;
}

/** Where V has the value `level`: short pieces, one or two per cell of a grid over the frame. */
export function contour(
  bodies: readonly Body[],
  level: number,
  { xMin, xMax, yMin, yMax }: Frame,
  columns = 180,
): [Spot, Spot][] {
  const size = (xMax - xMin) / columns;
  const rows = Math.ceil((yMax - yMin) / size);
  const at = (i: number, j: number): Spot => [xMin + i * size, yMin + j * size];
  const height = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: columns + 1 }, (_, i) => potential(bodies, at(i, j)) - level),
  );
  const pieces: [Spot, Spot][] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const corners = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ] as const;
      const cuts = corners.flatMap(([ci, cj], k): Spot[] => {
        const [ni, nj] = corners[(k + 1) % 4]!;
        const [a, b] = [height[cj]![ci]!, height[nj]![ni]!];
        if (a < 0 === b < 0) return [];
        const f = a / (a - b);
        const [p, q] = [at(ci, cj), at(ni, nj)];
        return [[p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]];
      });
      for (let k = 0; k + 1 < cuts.length; k += 2) pieces.push([cuts[k]!, cuts[k + 1]!]);
    }
  return pieces;
}
