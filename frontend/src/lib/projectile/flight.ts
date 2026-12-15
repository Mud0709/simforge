/**
 * Projectile with linear drag F = -b v in closed form (g downward, launched from height h).
 * With k = b/m: vx = vx0 e^{-kt}, x = vx0 s, vy = vy0 e^{-kt} - g s, y = h + vy0 s + g psi,
 * where s = (1 - e^{-kt})/k and psi = (s - t)/k. As k -> 0 these tend to the vacuum parabola;
 * small k t uses a series so there is no cancellation. Inputs: finite, g > 0, mass > 0, b >= 0.
 * This is the exact solution; the page's numerical run is compared against it.
 */
export interface Launch {
  speed: number; // m/s
  angleDeg: number; // degrees above horizontal
  height: number; // m
  mass: number; // kg
  drag: number; // b, kg/s
  gravity: number; // m/s^2
}

export interface Point {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function sAndPsi(k: number, t: number): { s: number; psi: number } {
  const u = k * t;
  if (u < 1e-3) {
    // s = t (1 - u/2 + u^2/6 - u^3/24), psi = -t^2/2 + k t^3/6 - k^2 t^4/24
    return {
      s: t * (1 - u / 2 + (u * u) / 6 - (u * u * u) / 24),
      psi: -(t * t) / 2 + (k * t * t * t) / 6 - (k * k * t * t * t * t) / 24,
    };
  }
  const s = -Math.expm1(-u) / k;
  return { s, psi: (s - t) / k };
}

export function at(p: Launch, t: number): Point {
  const k = p.drag / p.mass;
  const a = (p.angleDeg * Math.PI) / 180;
  const vx0 = p.speed * Math.cos(a);
  const vy0 = p.speed * Math.sin(a);
  const { s, psi } = sAndPsi(k, t);
  const e = Math.exp(-k * t);
  return {
    x: vx0 * s,
    y: p.height + vy0 * s + p.gravity * psi,
    vx: vx0 * e,
    vy: vy0 * e - p.gravity * s,
  };
}

/** Time of the highest point (vy = 0), or 0 if the launch is level or downward. */
export function apexTime(p: Launch): number {
  const k = p.drag / p.mass;
  const vy0 = p.speed * Math.sin((p.angleDeg * Math.PI) / 180);
  if (vy0 <= 0) return 0;
  return k < 1e-9 ? vy0 / p.gravity : Math.log1p((k * vy0) / p.gravity) / k;
}

/** Time the projectile reaches y = 0, found by bisection after the apex; 0 if it starts on the ground going down. */
export function flightTime(p: Launch): number {
  const ta = apexTime(p);
  if (at(p, ta).y <= 0) return 0;
  let hi = Math.max(1, ta * 2);
  for (let i = 0; i < 80 && at(p, hi).y > 0; i++) hi *= 2;
  let lo = ta;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (at(p, mid).y > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface Summary {
  time: number;
  range: number;
  apex: number;
  impactSpeed: number;
}

export function summary(p: Launch): Summary {
  const time = flightTime(p);
  const end = at(p, time);
  return {
    time,
    range: end.x,
    apex: at(p, apexTime(p)).y,
    impactSpeed: Math.hypot(end.vx, end.vy),
  };
}

/** Terminal speed m g / b for vertical fall; Infinity with no drag. */
export function terminalSpeed(p: Launch): number {
  return p.drag > 0 ? (p.mass * p.gravity) / p.drag : Infinity;
}

/** Energy shares at time t: kinetic, gravitational (relative to the ground), and lost to drag. */
export function energyShares(p: Launch, t: number) {
  const pt = at(p, t);
  const a0 = (p.angleDeg * Math.PI) / 180;
  void a0;
  const e0 = 0.5 * p.mass * p.speed * p.speed + p.mass * p.gravity * p.height;
  if (e0 <= 0) return { kinetic: 0, potential: 0, heat: 0 };
  const kinetic = (0.5 * p.mass * (pt.vx * pt.vx + pt.vy * pt.vy)) / e0;
  const potential = (p.mass * p.gravity * Math.max(0, pt.y)) / e0;
  return { kinetic, potential, heat: Math.max(0, 1 - kinetic - potential) };
}
