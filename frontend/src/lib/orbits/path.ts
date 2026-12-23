/**
 * The whole path of each body, for drawing. The samples are evenly spaced in time, so a comet
 * near the Sun, where it is fastest, has only a few of them and straight lines between them make
 * corners. Both bodies move on exact ellipses, and the response gives the ellipse. So between two
 * samples this adds points of that same ellipse, evenly spaced in eccentric anomaly E:
 *
 *   r = a(cos E − e) ê + a√(1 − e²) sin E q̂,
 *
 * with ê towards periapsis and q̂ a quarter turn on, the way the body goes round. The samples
 * themselves stay in the list untouched, and `at[k]` says where sample k is. Nothing here is a
 * result: tables, downloads and checks use the samples.
 */
import type { TwoBodyResponse } from "@/lib/api/client";

export interface OrbitPath {
  x1: number[];
  y1: number[];
  x2: number[];
  y2: number[];
  at: number[];
}

const TURN = 2 * Math.PI;
const STEP = TURN / 360; // 1° of E: a chord strays from the ellipse by a·STEP²/8, 0.004 % of a
/** A run of hundreds of periods takes longer steps, so that it still draws quickly. */
const MOST_POINTS = 8000;

export function orbitPath(
  result: Pick<TwoBodyResponse, "m1" | "m2" | "samples" | "elements">,
): OrbitPath {
  const { samples: s, elements: el } = result;
  const [toBody1, toBody2] = [
    -result.m2 / (result.m1 + result.m2),
    result.m1 / (result.m1 + result.m2),
  ];
  const way = el.h < 0 ? -1 : 1;
  // A circle has no periapsis; any direction then serves, and x is as good as another.
  const round = el.e < 1e-9;
  const [ex, ey] = round ? [1, 0] : [Math.cos(el.omega), Math.sin(el.omega)];
  const e = round ? 0 : el.e;
  const [qx, qy] = [-ey * way, ex * way];
  const minor = el.a * Math.sqrt((1 - e) * (1 + e));
  const periods = (s.t.at(-1)! - s.t[0]!) / el.period;
  const step = Math.max(STEP, (periods * TURN) / MOST_POINTS);
  const anomaly = (i: number) => {
    const [x, y] = [s.x[i]!, s.y[i]!];
    return Math.atan2((x * qx + y * qy) / minor, (x * ex + y * ey) / el.a + e);
  };

  const path: OrbitPath = { x1: [], y1: [], x2: [], y2: [], at: [] };
  s.t.forEach((t, i) => {
    path.at.push(path.x1.length);
    path.x1.push(s.x1[i]!);
    path.y1.push(s.y1[i]!);
    path.x2.push(s.x2[i]!);
    path.y2.push(s.y2[i]!);
    if (i === s.t.length - 1) return;
    const from = anomaly(i);
    const forward = (((anomaly(i + 1) - from) % TURN) + TURN) % TURN;
    // Whole turns between two samples would only draw over the same ellipse, so one is enough.
    const arc = (s.t[i + 1]! - t) / el.period >= 1 ? TURN + forward : forward;
    const pieces = Math.ceil(arc / step);
    for (let k = 1; k < pieces; k++) {
      const E = from + (arc * k) / pieces;
      const [along, across] = [el.a * (Math.cos(E) - e), minor * Math.sin(E)];
      const [x, y] = [along * ex + across * qx, along * ey + across * qy];
      path.x1.push(toBody1 * x);
      path.y1.push(toBody1 * y);
      path.x2.push(toBody2 * x);
      path.y2.push(toBody2 * y);
    }
  });
  return path;
}
