/**
 * A small hard-disc gas in a 2D box, for the page's playground. Reduced units: every disc has
 * mass 1 and radius r, Boltzmann's constant is 1, so the temperature T is the mean kinetic
 * energy per disc (in 2D, <KE> = k T). Collisions are perfectly elastic.
 *
 * This is a time-stepped animation model (small fixed steps, positions advanced and overlaps
 * resolved), unlike the exact event-driven lab below it on the page. The tests check that it
 * conserves energy and agrees with the ideal-gas law within a stated tolerance.
 */
export type Gas = {
  n: number;
  lx: number;
  ly: number;
  r: number;
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  /** total momentum the discs have given the walls since the last reset (sum of 2 m |v_n|) */
  impulse: number;
  time: number;
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n discs on a loose grid (no overlaps), all with speed sqrt(2T) and random directions. */
export function makeGas(
  n: number,
  lx: number,
  ly: number,
  r: number,
  T: number,
  rand: () => number,
): Gas {
  const cols = Math.ceil(Math.sqrt((n * lx) / ly));
  const rows = Math.ceil(n / cols);
  const g: Gas = {
    n,
    lx,
    ly,
    r,
    x: new Float64Array(n),
    y: new Float64Array(n),
    vx: new Float64Array(n),
    vy: new Float64Array(n),
    impulse: 0,
    time: 0,
  };
  const speed = Math.sqrt(2 * T);
  for (let i = 0; i < n; i++) {
    g.x[i] = ((i % cols) + 0.5) * (lx / cols);
    g.y[i] = (Math.floor(i / cols) + 0.5) * (ly / rows);
    const a = rand() * 2 * Math.PI;
    g.vx[i] = speed * Math.cos(a);
    g.vy[i] = speed * Math.sin(a);
  }
  return g;
}

export const kineticEnergy = (g: Gas): number => {
  let k = 0;
  for (let i = 0; i < g.n; i++) k += 0.5 * (g.vx[i]! ** 2 + g.vy[i]! ** 2);
  return k;
};

/** Temperature: the mean kinetic energy per disc. */
export const temperature = (g: Gas): number => kineticEnergy(g) / g.n;

/** Advance by dt: move, bounce off the walls (recording the impulse), collide pairs. */
export function step(g: Gas, dt: number): void {
  const { n, r, x, y, vx, vy } = g;
  for (let i = 0; i < n; i++) {
    x[i] = x[i]! + vx[i]! * dt;
    y[i] = y[i]! + vy[i]! * dt;
    if (x[i]! < r) {
      x[i] = 2 * r - x[i]!;
      g.impulse += 2 * Math.abs(vx[i]!);
      vx[i] = Math.abs(vx[i]!);
    } else if (x[i]! > g.lx - r) {
      x[i] = 2 * (g.lx - r) - x[i]!;
      g.impulse += 2 * Math.abs(vx[i]!);
      vx[i] = -Math.abs(vx[i]!);
    }
    if (y[i]! < r) {
      y[i] = 2 * r - y[i]!;
      g.impulse += 2 * Math.abs(vy[i]!);
      vy[i] = Math.abs(vy[i]!);
    } else if (y[i]! > g.ly - r) {
      y[i] = 2 * (g.ly - r) - y[i]!;
      g.impulse += 2 * Math.abs(vy[i]!);
      vy[i] = -Math.abs(vy[i]!);
    }
  }
  const d2 = 4 * r * r;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = x[i]! - x[j]!;
      if (dx > 2 * r || dx < -2 * r) continue;
      const dy = y[i]! - y[j]!;
      const q = dx * dx + dy * dy;
      if (q >= d2 || q === 0) continue;
      const dist = Math.sqrt(q);
      const nx = dx / dist;
      const ny = dy / dist;
      const vn = (vx[i]! - vx[j]!) * nx + (vy[i]! - vy[j]!) * ny;
      if (vn < 0) {
        // equal masses, elastic: swap the velocity components along the line of centres
        vx[i] = vx[i]! - vn * nx;
        vy[i] = vy[i]! - vn * ny;
        vx[j] = vx[j]! + vn * nx;
        vy[j] = vy[j]! + vn * ny;
      }
      const push = (2 * r - dist) / 2;
      x[i] = x[i]! + nx * push;
      y[i] = y[i]! + ny * push;
      x[j] = x[j]! - nx * push;
      y[j] = y[j]! - ny * push;
    }
  }
  g.time += dt;
}

/** Scale every velocity so the temperature becomes T. */
export function setTemperature(g: Gas, T: number): void {
  const now = temperature(g);
  const f = now > 0 ? Math.sqrt(T / now) : 1;
  for (let i = 0; i < g.n; i++) {
    g.vx[i] = g.vx[i]! * f;
    g.vy[i] = g.vy[i]! * f;
  }
}

/** Move the right wall; discs the wall would cut off are pulled inside. */
export function setWidth(g: Gas, lx: number): void {
  g.lx = lx;
  for (let i = 0; i < g.n; i++) if (g.x[i]! > lx - g.r) g.x[i] = lx - g.r;
}

/** Pressure (force per length of wall, 2D) measured from the impulse over `time`. */
export const measuredPressure = (g: Gas, impulse: number, time: number): number =>
  impulse / (time * 2 * (g.lx + g.ly));

/** The ideal-gas law in 2D: P A = N k T, so P = N T / (lx ly). */
export const idealPressure = (n: number, T: number, lx: number, ly: number): number =>
  (n * T) / (lx * ly);

/** Speed distribution of a 2D gas at temperature T (mass 1): f(v) = (v/T) exp(-v^2 / 2T). */
export const speedDensity = (v: number, T: number): number =>
  (v / T) * Math.exp((-v * v) / (2 * T));
