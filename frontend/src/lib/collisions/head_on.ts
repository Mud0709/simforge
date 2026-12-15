/**
 * Head-on collision of two blocks on a line, with a coefficient of restitution e.
 *
 * Conservation of momentum, m1 v1 + m2 v2 = m1 v1' + m2 v2', together with the definition of
 * restitution, v2' - v1' = e (v1 - v2), gives the two final velocities below (exact algebra).
 * Velocities are in m/s, masses in kg, positive to the right.
 */
export function collide(
  m1: number,
  v1: number,
  m2: number,
  v2: number,
  e: number,
): { v1: number; v2: number } {
  const p = m1 * v1 + m2 * v2;
  const M = m1 + m2;
  return { v1: (p - m2 * e * (v1 - v2)) / M, v2: (p + m1 * e * (v1 - v2)) / M };
}

export const momentum = (m1: number, v1: number, m2: number, v2: number): number =>
  m1 * v1 + m2 * v2;

export const kinetic = (m1: number, v1: number, m2: number, v2: number): number =>
  0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;

/** Block width on screen, in metres: grows with the cube root of mass (same density, 3D block). */
export const blockWidth = (m: number): number => 0.8 * Math.cbrt(m) + 0.4;

/**
 * Positions of both blocks (centres) at time t. Block 1 starts at x1, block 2 at x2 (x1 < x2).
 * They touch when the centre gap equals the half-widths' sum; if they approach (v1 > v2) that
 * happens at t_c = gap / (v1 - v2). Returns also the collision time (null if they never meet).
 */
export function positionsAt(
  m1: number,
  v1: number,
  x1: number,
  m2: number,
  v2: number,
  x2: number,
  e: number,
  t: number,
): { x1: number; x2: number; tc: number | null } {
  const touch = (blockWidth(m1) + blockWidth(m2)) / 2;
  const gap = x2 - x1 - touch;
  const closing = v1 - v2;
  if (closing <= 0 || gap < 0) return { x1: x1 + v1 * t, x2: x2 + v2 * t, tc: null };
  const tc = gap / closing;
  if (t <= tc) return { x1: x1 + v1 * t, x2: x2 + v2 * t, tc };
  const after = collide(m1, v1, m2, v2, e);
  const c1 = x1 + v1 * tc;
  const c2 = x2 + v2 * tc;
  return { x1: c1 + after.v1 * (t - tc), x2: c2 + after.v2 * (t - tc), tc };
}
