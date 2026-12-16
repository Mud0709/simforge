/**
 * The strobe photograph: a dark plate with a metre grid, a thrower, and one image of the ball for
 * each flash. Drawing only; the motion comes from the exact linear-drag solution in
 * `lib/projectile/flight`. Distances are measured from the point below the hand.
 */
import { type Launch, apexTime, at, flightTime } from "@/lib/projectile/flight";

export const SHOULDER = 1.45; // m above the feet
export const ARM = 0.62; // m, shoulder to hand

export interface ThrowSettings {
  speed: number; // m/s
  angle: number; // degrees above horizontal
  drag: number; // b, kg/s
  mass: number; // kg
  flash: number; // s between flashes
  gravity: number; // m/s^2
}

/** Height of the hand at release for a throw at this angle, to the centimetre. */
export function handHeight(angleDeg: number): number {
  return Math.round((SHOULDER + ARM * Math.sin((angleDeg * Math.PI) / 180)) * 100) / 100;
}

export function launchOf(s: ThrowSettings): Launch {
  return {
    speed: s.speed,
    angleDeg: s.angle,
    height: handHeight(s.angle),
    mass: s.mass,
    drag: s.drag,
    gravity: s.gravity,
  };
}

export interface Throw {
  n: number;
  s: ThrowSettings;
  L: Launch;
  T: number; // flight time, s
  ta: number; // time of the top, s
  apex: number; // m
  land: number; // m from the hand
  flashes: number[];
  Lv: Launch;
  Tv: number;
  landVac: number;
  /** Share of the sideways speed lost between the first and the last flash gap, or null. */
  lost: number | null;
  firstGap: number | null;
  lastGap: number | null;
}

export function makeThrow(s: ThrowSettings, n: number): Throw {
  const L = launchOf(s);
  const T = flightTime(L);
  const ta = apexTime(L);
  const flashes: number[] = [];
  for (let i = 0; i * s.flash <= T + 1e-9; i++) flashes.push(i * s.flash);
  const Lv = { ...L, drag: 0 };
  const Tv = flightTime(Lv);
  const gap = (i: number, j: number) => at(L, flashes[j] ?? 0).x - at(L, flashes[i] ?? 0).x;
  const m = flashes.length;
  const firstGap = m >= 4 ? gap(0, 1) : null;
  const lastGap = m >= 4 ? gap(m - 2, m - 1) : null;
  return {
    n,
    s: { ...s },
    L,
    T,
    ta,
    apex: at(L, ta).y,
    land: at(L, T).x,
    flashes,
    Lv,
    Tv,
    landVac: at(Lv, Tv).x,
    firstGap,
    lastGap,
    lost: firstGap && lastGap !== null ? 1 - lastGap / firstGap : null,
  };
}

/** Best angle to the nearest degree for these settings (the hand height follows the angle). */
export function bestAngle(s: ThrowSettings): { angle: number; range: number } {
  let angle = 0;
  let range = 0;
  for (let a = 1; a <= 85; a++) {
    const L = launchOf({ ...s, angle: a });
    const r = at(L, flightTime(L)).x;
    if (r > range) {
      range = r;
      angle = a;
    }
  }
  return { angle, range };
}

export const fmt = (x: number, s = 3): string => {
  if (!Number.isFinite(x)) return "–";
  if (x === 0) return "0";
  const d = Math.max(0, s - 1 - Math.floor(Math.log10(Math.abs(x))));
  return String(+x.toFixed(d));
};

const HAND = '"Bradley Hand","Segoe Print","Noteworthy","Comic Neue",cursive';

interface Live extends Throw {
  t: number; // animation clock, s (negative while winding up)
  shown: number;
  done: boolean;
  ink: number;
}

export interface PlateHandle {
  throwWith: (s: ThrowSettings, n: number) => Throw;
  clear: () => void;
  setVacuum: (on: boolean) => void;
  setSettings: (s: ThrowSettings) => void;
  destroy: () => void;
}

export interface PlateCallbacks {
  /** The reader aimed by dragging (or keys) and let go: throw at this speed and angle. */
  onAim: (speed: number, angle: number) => void;
  /** Arrow keys changed the aim without throwing. */
  onAimChange: (speed: number, angle: number) => void;
  onThrowKey: () => void;
  onLanded: (n: number) => void;
}

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createPlate(cv: HTMLCanvasElement, cb: PlateCallbacks): PlateHandle {
  const ctx = typeof cv.getContext === "function" ? cv.getContext("2d") : null;
  if (!ctx || typeof ResizeObserver === "undefined" || typeof matchMedia === "undefined") {
    // No canvas here (a test environment): the numbers still work, nothing is drawn.
    return {
      throwWith: (s, n) => makeThrow(s, n),
      clear: () => {},
      setVacuum: () => {},
      setSettings: () => {},
      destroy: () => {},
    };
  }
  const c = ctx;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let st: ThrowSettings = {
    speed: 13,
    angle: 50,
    drag: 0.08,
    mass: 0.43,
    flash: 0.1,
    gravity: 9.81,
  };
  let vac = false;
  let plates: Live[] = [];
  let now: Live | null = null;
  let aiming: { a: number; v: number } | null = null;
  let touched = false;
  let flashGlow = 0;
  let W = 0;
  let H = 0;
  let dpr = 1;
  const view = { k: 40 };
  let raf = 0;

  const grain = document.createElement("canvas");
  grain.width = 256;
  grain.height = 256;
  {
    const gx = grain.getContext("2d");
    if (gx) {
      const im = gx.createImageData(256, 256);
      const r = seeded(7);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = r() * 255;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
        im.data[i + 3] = 16;
      }
      gx.putImageData(im, 0, 0);
    }
  }

  function fit() {
    dpr = window.devicePixelRatio || 1;
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const AIM = () => (W < 520 ? 5 : 9); // arrow pixels per m/s
  const GROUND = () => H - Math.max(46, H * 0.11);
  const X = (x: number) => 40 + (x + ARM) * view.k; // x measured from the hand
  const Y = (y: number) => GROUND() - y * view.k;

  function frameView() {
    const all = [...plates, now].filter((t): t is Live => t !== null);
    let reach = W < 520 ? 8 : 12;
    let top = 5;
    for (const t of all) {
      reach = Math.max(reach, t.land + 2, vac ? t.landVac + 2 : 0);
      top = Math.max(top, t.apex * 1.15, vac ? at(t.Lv, apexTime(t.Lv)).y * 1.1 : 0);
    }
    const target = Math.min((W - 80) / (reach + 1 + ARM), (GROUND() - 40) / top);
    view.k += (target - view.k) * (still ? 1 : 0.12);
  }

  function pencil(pts: [number, number][], col: string, w: number, seed: number) {
    const r = seeded(seed);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineCap = "round";
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const j = (r() - 0.5) * 1.6;
      if (i) c.lineTo(x + j, y + j);
      else c.moveTo(x, y);
    });
    c.stroke();
  }
  function ball(x: number, y: number, alpha: number, fresh: boolean) {
    const r = Math.max(3.2, 0.22 * view.k * 0.5 + 2.4);
    const R = r * (fresh ? 2.6 : 1.7);
    const gr = c.createRadialGradient(x - r / 3, y - r / 3, r / 5, x, y, R);
    gr.addColorStop(0, `rgba(255,252,240,${alpha})`);
    gr.addColorStop(0.38, `rgba(240,232,212,${alpha * 0.9})`);
    gr.addColorStop(1, "rgba(240,232,212,0)");
    c.fillStyle = gr;
    c.beginPath();
    c.arc(x, y, R, 0, 7);
    c.fill();
  }
  /** The thrower, feet placed so the hand is at x = 0 when the arm points along `release`. */
  function figure(arm: number, lean: number, alpha: number, release: number) {
    const k = view.k;
    const feet = -ARM * Math.cos((release * Math.PI) / 180);
    const P = (x: number, y: number): [number, number] => [X(feet + x), GROUND() - y * k];
    c.strokeStyle = `rgba(226,218,198,${alpha})`;
    c.fillStyle = c.strokeStyle;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = Math.max(2.2, 0.11 * k);
    const hip: [number, number] = [lean * 0.3, 0.95];
    const sh: [number, number] = [lean, SHOULDER];
    const seg = (...pp: [number, number][]) => {
      c.beginPath();
      pp.forEach((p, i) => {
        const q = P(...p);
        if (i) c.lineTo(...q);
        else c.moveTo(...q);
      });
      c.stroke();
    };
    seg([-0.34, 0], [-0.16, 0.48], hip);
    seg([0.32, 0], [0.24, 0.5], hip);
    seg(hip, sh);
    const th = (arm * Math.PI) / 180;
    const el: [number, number] = [
      sh[0] + 0.31 * Math.cos(th - 0.35),
      sh[1] + 0.31 * Math.sin(th - 0.35),
    ];
    seg(sh, el, [sh[0] + ARM * Math.cos(th), sh[1] + ARM * Math.sin(th)]);
    seg(sh, [sh[0] + 0.25, sh[1] - 0.12], [sh[0] + 0.48, sh[1] - 0.02]);
    const hd = P(sh[0] + 0.03, sh[1] + 0.2);
    c.beginPath();
    c.arc(hd[0], hd[1], 0.12 * k, 0, 7);
    c.fill();
  }
  function hand(
    text: string,
    x: number,
    y: number,
    col: string,
    size: number,
    align: CanvasTextAlign = "left",
  ) {
    const px = Math.max(11, Math.round(size * Math.min(1, W / 640)));
    c.font = `${px}px ${HAND}`;
    c.fillStyle = col;
    c.textAlign = align;
    c.fillText(text, x, y);
  }

  function drawThrow(T: Live, alpha: number, live: boolean) {
    const shown = live ? T.shown : T.flashes.length;
    for (let i = 0; i < shown; i++) {
      const q = at(T.L, T.flashes[i] ?? 0);
      ball(X(q.x), Y(q.y), alpha * 0.95, false);
    }
    if (!live) hand(String(T.n), X(T.land), Y(0) + 22, `rgba(226,218,198,${alpha})`, 15, "center");
  }
  function annotate(T: Live) {
    const a = Math.min(1, T.ink);
    if (a <= 0) return;
    c.globalAlpha = a;
    const red = "#e0715a";
    const f = T.flashes;
    if (f.length >= 4) {
      const xs = (i: number) => at(T.L, f[i] ?? 0).x;
      const g1: [number, number] = [xs(0), xs(1)];
      const g2: [number, number] = [xs(f.length - 2), xs(f.length - 1)];
      const yb = Y(0) + 12;
      [g1, g2].forEach((gg, i) => {
        const [a0, a1] = gg;
        pencil(
          [
            [X(a0), yb - 5],
            [X(a0), yb],
            [X(a1), yb],
            [X(a1), yb - 5],
          ],
          red,
          1.4,
          40 + i,
        );
        hand(`${fmt(a1 - a0)} m`, (X(a0) + X(a1)) / 2, yb + 18, red, 14, "center");
      });
    }
    const ax = X(at(T.L, T.ta).x);
    const ay = Y(T.apex);
    pencil(
      [
        [ax, ay - 12],
        [ax, Y(0)],
      ],
      "rgba(224,113,90,.55)",
      1,
      9,
    );
    hand(`top: ${fmt(T.apex)} m up`, ax + 8, ay - 14, red, 15);
    const lx = X(T.land);
    const ly = Y(0);
    pencil(
      [
        [lx - 6, ly - 6],
        [lx + 6, ly + 6],
      ],
      red,
      1.6,
      3,
    );
    pencil(
      [
        [lx - 6, ly + 6],
        [lx + 6, ly - 6],
      ],
      red,
      1.6,
      4,
    );
    if (lx + Math.min(130, W * 0.2) < W)
      hand(`${fmt(T.land)} m, ${fmt(T.T)} s`, lx + 14, ly - 4, red, 16);
    else
      hand(
        `lands at ${fmt(T.land)} m, ${fmt(T.T)} s`,
        lx,
        Math.min(H - 8, ly + 44),
        red,
        16,
        "right",
      );
    c.globalAlpha = 1;
  }

  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#101211";
    c.fillRect(0, 0, W, H);
    const k = view.k;
    const step = k < 14 ? 5 : k < 28 ? 2 : 1;
    c.strokeStyle = "rgba(206,200,184,.09)";
    c.lineWidth = 1;
    for (let m = -ARM; X(m) < W; m += step) {
      c.beginPath();
      c.moveTo(X(m) + 0.5, 0);
      c.lineTo(X(m) + 0.5, Y(0));
      c.stroke();
    }
    for (let m = 0; Y(m) > 0; m += step) {
      c.beginPath();
      c.moveTo(0, Y(m) + 0.5);
      c.lineTo(W, Y(m) + 0.5);
      c.stroke();
    }
    const vg = c.createRadialGradient(W * 0.4, H * 0.55, H * 0.2, W * 0.45, H * 0.5, W * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,.55)");
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(206,200,184,.16)";
    c.fillRect(0, Y(0), W, 1.5);
    const sx = W - 30 - step * k;
    pencil(
      [
        [sx, 26],
        [sx, 32],
        [sx + step * k, 32],
        [sx + step * k, 26],
      ],
      "rgba(226,218,198,.6)",
      1.2,
      77,
    );
    hand(`${step} m`, sx + (step * k) / 2, 22, "rgba(226,218,198,.7)", 14, "center");

    for (const P of plates) drawThrow(P, 0.32, false);
    const T = now;
    if (vac && T) {
      c.setLineDash([2, 6]);
      c.strokeStyle = "rgba(226,218,198,.45)";
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i <= 80; i++) {
        const q = at(T.Lv, (T.Tv * i) / 80);
        if (i) c.lineTo(X(q.x), Y(q.y));
        else c.moveTo(X(q.x), Y(q.y));
      }
      c.stroke();
      c.setLineDash([]);
      hand("no air", X(T.landVac), Y(0) - 10, "rgba(226,218,198,.7)", 14, "center");
    }
    const aim = aiming ? aiming.a : st.angle;
    if (T && T.t < 0.02 && !T.done) {
      const s = Math.min(1, (T.t + 0.22) / 0.22);
      figure((aim + 200) * (1 - s) + aim * s, -0.16 + 0.16 * s, 0.85, aim);
    } else if (aiming) {
      figure(aim + 200, -0.1, 0.85, aim);
    } else {
      const rel = T ? T.s.angle : aim;
      if (T) {
        figure(rel + 200, -0.08, 0.16, rel);
        figure(rel + 100, 0, 0.22, rel);
      }
      figure(rel, 0, 0.85, rel);
    }
    if (T) {
      drawThrow(T, 1, true);
      if (!T.done && T.t >= 0) {
        const q = at(T.L, Math.min(T.t, T.T));
        ball(X(q.x), Y(q.y), 0.85, true);
      }
      annotate(T);
    }
    if (aiming || !T || (!touched && T.done)) {
      const v = aiming ? aiming.v : st.speed;
      const hx = X(0);
      const hy = Y(handHeight(aim));
      const th = (aim * Math.PI) / 180;
      const len = v * AIM();
      const ex = hx + len * Math.cos(th);
      const ey = hy - len * Math.sin(th);
      pencil(
        [
          [hx, hy],
          [ex, ey],
        ],
        "rgba(217,166,73,.9)",
        2,
        5,
      );
      pencil(
        [
          [ex - 10 * Math.cos(th - 0.45), ey + 10 * Math.sin(th - 0.45)],
          [ex, ey],
          [ex - 10 * Math.cos(th + 0.45), ey + 10 * Math.sin(th + 0.45)],
        ],
        "rgba(217,166,73,.9)",
        2,
        6,
      );
      const narrow = W < 520;
      hand(
        `${fmt(v)} m/s at ${Math.round(aim)}°`,
        narrow ? ex - 4 : ex + 10,
        narrow ? ey - 12 : ey - 6,
        "#d9a649",
        16,
        narrow ? "right" : "left",
      );
      if (!touched && !aiming && !narrow)
        hand(
          "drag from the hand to aim, let go to throw",
          ex + 10,
          ey + 16,
          "rgba(226,218,198,.65)",
          16,
        );
    }
    if (flashGlow > 0) {
      c.fillStyle = `rgba(255,250,235,${flashGlow})`;
      c.fillRect(0, 0, W, H);
    }
    c.drawImage(grain, 0, 0, W, H);
  }

  let last = performance.now();
  function tick(t: number) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const T = now;
    if (T && !T.done) {
      T.t += still ? 99 : dt;
      while (T.shown < T.flashes.length && (T.flashes[T.shown] ?? Infinity) <= T.t) {
        T.shown++;
        flashGlow = still ? 0 : 0.07;
      }
      if (T.t >= T.T) {
        T.done = true;
        T.shown = T.flashes.length;
        cb.onLanded(T.n);
      }
    }
    if (T && T.done && T.ink < 1) T.ink += still ? 1 : dt * 1.6;
    flashGlow = Math.max(0, flashGlow - dt * 0.6);
    frameView();
    draw();
    raf = requestAnimationFrame(tick);
  }

  function aimFrom(e: PointerEvent) {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const sx = X(0);
    const sy = Y(SHOULDER);
    const a = Math.max(0, Math.min(85, (Math.atan2(sy - y, Math.max(1, x - sx)) * 180) / Math.PI));
    const v = Math.max(3, Math.min(35, Math.hypot(x - sx, y - sy) / AIM()));
    aiming = { a: Math.round(a), v: Math.round(v * 2) / 2 };
  }
  const down = (e: PointerEvent) => {
    cv.setPointerCapture(e.pointerId);
    aimFrom(e);
  };
  const move = (e: PointerEvent) => {
    if (aiming) aimFrom(e);
  };
  const up = () => {
    if (!aiming) return;
    const { v, a } = aiming;
    aiming = null;
    cb.onAim(v, a);
  };
  const key = (e: KeyboardEvent) => {
    const d = e.shiftKey ? 5 : 1;
    let { speed, angle } = st;
    if (e.key === "ArrowUp") angle = Math.min(85, angle + d);
    else if (e.key === "ArrowDown") angle = Math.max(0, angle - d);
    else if (e.key === "ArrowRight") speed = Math.min(35, speed + d / 2);
    else if (e.key === "ArrowLeft") speed = Math.max(3, speed - d / 2);
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      cb.onThrowKey();
      return;
    } else return;
    e.preventDefault();
    cb.onAimChange(speed, angle);
  };
  cv.addEventListener("pointerdown", down);
  cv.addEventListener("pointermove", move);
  cv.addEventListener("pointerup", up);
  cv.addEventListener("keydown", key);
  const ro = new ResizeObserver(fit);
  ro.observe(cv);
  fit();
  raf = requestAnimationFrame(tick);

  return {
    throwWith(s, n) {
      st = { ...s };
      touched = touched || n > 1;
      if (now) {
        plates.push(now);
        if (plates.length > 3) plates.shift();
      }
      const T = makeThrow(s, n);
      now = { ...T, t: -0.22, shown: 0, done: false, ink: 0 };
      return T;
    },
    clear() {
      plates = [];
    },
    setVacuum(on) {
      vac = on;
    },
    setSettings(s) {
      st = { ...s };
    },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("keydown", key);
    },
  };
}
