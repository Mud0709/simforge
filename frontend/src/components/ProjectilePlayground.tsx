"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { formatExp, formatSig } from "@/lib/format";
import { type Launch, at, energyShares, summary, terminalSpeed } from "@/lib/projectile/flight";
import { LstCard, LstCards, LstFacts, LstField, LstSearch } from "./ListingParts";
import { Tex } from "./Tex";

export interface ProjectileValues {
  speed: number;
  angle: number;
  drag: number;
  mass: number;
}

export interface ProjectilePlaygroundProps {
  speed: number;
  angle: number;
  drag: number;
  mass: number;
  height: number;
  gravity: number;
  /** One of the four launch settings was let go: the page sets it and reruns the numerical lab. */
  onCommit: (
    name: "initial_speed" | "launch_angle_deg" | "drag_coefficient" | "mass",
    value: number,
  ) => void;
  onSet: (v: ProjectileValues) => void;
  check?: { position: number; energy: number } | null;
  /** The page title and its links, set over the sky. */
  intro?: ReactNode;
}

export const PROJECTILE_DEFAULTS: ProjectileValues = { speed: 20, angle: 45, drag: 0.1, mass: 1 };

const SETS: { name: string; text: string; v: ProjectileValues }[] = [
  {
    name: "Football kick",
    text: "Fast and steep. Air makes only a small difference.",
    v: { speed: 25, angle: 45, drag: 0.1, mass: 0.43 },
  },
  {
    name: "Shot put",
    text: "Heavy and slow, so air hardly matters.",
    v: { speed: 14, angle: 38, drag: 0.02, mass: 7 },
  },
  {
    name: "Badminton shuttle",
    text: "Light, so air resistance takes most of its speed. It falls steeply.",
    v: { speed: 40, angle: 40, drag: 0.35, mass: 0.005 },
  },
  {
    name: "No air resistance",
    text: "The textbook parabola, as in a vacuum.",
    v: { speed: 20, angle: 45, drag: 0, mass: 1 },
  },
];

const PX_PER_MS = 3.4; // length of the launch arrow per m/s
const INK = "#10213a"; // the deep navy of the page's type
// Formula colours: the launch arrow's blue for v, the page's ink for the rest
const C_V = "#1c5fd1";
const C_THETA = "#10213a";
const C_B = "#10213a";

function niceStep(span: number): number {
  const raw = span / 6;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}

/** A soft cloud: overlapping radial puffs, drawn once per frame at a slowly drifting x. */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, a: number) {
  const puffs = [
    [0, 0, 0.36],
    [0.28, -0.08, 0.3],
    [-0.3, 0.04, 0.26],
    [0.55, 0.06, 0.22],
    [-0.55, 0.1, 0.18],
  ] as const;
  for (const [dx, dy, r] of puffs) {
    const cx = x + dx * w;
    const cy = y + dy * w;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * w);
    g.addColorStop(0, `rgba(255,250,246,${a})`);
    g.addColorStop(1, "rgba(255,250,246,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * w, 0, 7);
    ctx.fill();
  }
}

/** The same launch as the lab uses, from a preset's four settings. */
function toLaunch(v: ProjectileValues, height: number, gravity: number): Launch {
  return { speed: v.speed, angleDeg: v.angle, height, mass: v.mass, drag: v.drag, gravity };
}

/** A small picture of a preset for its card: its path over the ground, to scale. */
function ThrowThumb({
  v,
  height,
  gravity,
}: {
  v: ProjectileValues;
  height: number;
  gravity: number;
}) {
  const l = toLaunch(v, height, gravity);
  const sm = summary(l);
  const k = Math.min(136 / Math.max(sm.range, 1), 60 / Math.max(sm.apex, l.height, 1));
  const d = Array.from({ length: 41 }, (_, i) => {
    const q = at(l, (sm.time * i) / 40);
    return `${i ? "L" : "M"}${(12 + q.x * k).toFixed(1)} ${(76 - Math.max(0, q.y) * k).toFixed(1)}`;
  }).join("");
  return (
    <svg className="lst-svg lst-svg-day" viewBox="0 0 160 90" aria-hidden="true">
      <path d="M0 76.5H160" stroke="#10213a" strokeOpacity={0.5} />
      <path d={d} stroke="#10213a" strokeWidth={1.6} fill="none" />
    </svg>
  );
}

/**
 * The top of the projectile page, set as an open sky: the title large over it, the throw
 * crossing the whole width. Drag the end of the arrow to set speed and angle; the ball flies with
 * air resistance and (dotted) without it. It draws the exact closed-form motion for linear drag
 * (`flight.ts`); the numerical run below is compared with it.
 */
export function ProjectilePlayground({
  speed,
  angle,
  drag,
  mass,
  height,
  gravity,
  onCommit,
  onSet,
  check,
  intro,
}: ProjectilePlaygroundProps) {
  const [draft, setDraft] = useState<ProjectileValues>({ speed, angle, drag, mass });
  const [seen, setSeen] = useState({ speed, angle, drag, mass });
  if (
    !Object.is(seen.speed, speed) ||
    !Object.is(seen.angle, angle) ||
    !Object.is(seen.drag, drag) ||
    !Object.is(seen.mass, mass)
  ) {
    setSeen({ speed, angle, drag, mass });
    setDraft({ speed, angle, drag, mass });
  }
  const valid =
    [draft.speed, draft.angle, draft.drag, draft.mass, height, gravity].every(Number.isFinite) &&
    draft.speed > 0 &&
    draft.mass > 0 &&
    draft.drag >= 0 &&
    gravity > 0 &&
    height >= 0 &&
    draft.angle >= 0 &&
    draft.angle <= 90;
  const launch: Launch = useMemo(
    () => ({
      speed: valid ? draft.speed : 20,
      angleDeg: valid ? draft.angle : 45,
      height: valid ? height : 0,
      mass: valid ? draft.mass : 1,
      drag: valid ? draft.drag : 0,
      gravity: valid ? gravity : 9.80665,
    }),
    [draft, height, gravity, valid],
  );
  const vacuum: Launch = useMemo(() => ({ ...launch, drag: 0 }), [launch]);
  const sum = useMemo(() => summary(launch), [launch]);
  const sumVac = useMemo(() => summary(vacuum), [vacuum]);

  const lRef = useRef(launch);
  const stage = useRef<HTMLCanvasElement>(null);
  const energy = useRef<HTMLCanvasElement>(null);
  const sim = useRef({
    now: 0,
    t0: 0,
    dragging: false,
    paused: false,
    view: 1,
    hold: 0,
    lx: 80,
    gy: 500,
  });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    lRef.current = launch;
    sim.current.t0 = sim.current.now;
  }, [launch]);

  useEffect(() => {
    const sc = stage.current;
    const ec = energy.current;
    if (!sc || !ec) return;
    const c0 = sc.getContext("2d");
    const e0 = ec.getContext("2d");
    if (!c0 || !e0) return;
    const ctx: CanvasRenderingContext2D = c0;
    const ex: CanvasRenderingContext2D = e0;
    const dpr = window.devicePixelRatio || 1;
    // the page's own typeface (canvas text cannot read CSS variables)
    const SANS = getComputedStyle(sc).fontFamily;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const EH = 170;
    let W = 0;
    let H = 0;
    let EW = 0;
    const fit = () => {
      W = sc.clientWidth;
      H = sc.clientHeight;
      sc.width = W * dpr;
      sc.height = H * dpr;
      EW = ec.clientWidth;
      ec.width = EW * dpr;
      ec.height = EH * dpr;
      sim.current.lx = Math.max(48, Math.min(W * 0.07, 120));
      sim.current.gy = H - (W < 760 ? 44 : 140);
    };
    fit();
    window.addEventListener("resize", fit);

    function frame(ts: number) {
      const s = sim.current;
      const p = lRef.current;
      const pv: Launch = { ...p, drag: 0 };
      const sm = summary(p);
      const sv = summary(pv);
      const T = sm.time;
      const dt = Math.min((ts - last) / 1000, 0.033);
      if (!s.paused && !s.dragging) s.now += dt;
      last = ts;
      let t = s.now - s.t0;
      if (t > T + 1.4) {
        s.t0 = s.now;
        t = 0;
      }
      const LX = s.lx;
      const GY = s.gy;
      // world -> pixels: equal scale both ways, eased so the view does not jump. The throw may
      // rise into the title, as the plane does in the reference: it is drawn over the sky only.
      const xExt = Math.max(sm.range, sv.range, 1) * 1.06;
      const yExt = Math.max(sm.apex, sv.apex, p.height, 1) * 1.15;
      const target = Math.min((W - LX - 60) / xExt, (GY - (W < 760 ? 50 : H * 0.42)) / yExt);
      s.view += (target - s.view) * 0.2;
      const sc2 = s.view;
      const X = (x: number) => LX + x * sc2;
      const Y = (y: number) => GY - y * sc2;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // the sky: cool blue at the top, a warm haze at the horizon
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#6f9fd8");
      sky.addColorStop(0.5, "#a9c8ea");
      sky.addColorStop(1, "#eaf2fa");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      const drift = still ? 0 : s.now * 6;
      cloud(ctx, ((W * 0.18 + drift) % (W + 400)) - 200, H * 0.62, Math.max(260, W * 0.3), 0.55);
      cloud(
        ctx,
        ((W * 0.72 + drift * 0.6) % (W + 400)) - 200,
        H * 0.7,
        Math.max(220, W * 0.24),
        0.5,
      );
      cloud(
        ctx,
        ((W * 0.45 + drift * 0.4) % (W + 400)) - 200,
        H * 0.48,
        Math.max(160, W * 0.16),
        0.28,
      );
      // the ground: one fine line, distances under it
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, GY + 0.5);
      ctx.lineTo(W, GY + 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const step = niceStep(xExt);
      ctx.font = `500 12px ${SANS}`;
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.6;
      for (let d = 0; d * sc2 + LX < W - 30; d += step) {
        ctx.fillText(`${formatSig(d, 3)} m`, X(d) - 8, GY + 20);
        ctx.fillRect(X(d), GY, 1, 6);
      }
      ctx.globalAlpha = 1;
      // dotted path without air resistance, solid path with air resistance up to the ball
      const draw = (pp: Launch, tEnd: number, dash: number[], col: string, w: number) => {
        ctx.setLineDash(dash);
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        const n = 90;
        for (let i = 0; i <= n; i++) {
          const q = at(pp, (tEnd * i) / n);
          if (i) ctx.lineTo(X(q.x), Y(Math.max(0, q.y)));
          else ctx.moveTo(X(q.x), Y(q.y));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      draw(pv, sv.time, [2, 7], "rgba(16,33,58,0.45)", 1.5);
      draw(p, Math.min(t, T), [], INK, 2);
      ctx.fillStyle = INK;
      ctx.font = `500 13px ${SANS}`;
      if (sv.range > 0 && p.drag > 0) {
        ctx.globalAlpha = 0.7;
        ctx.fillText("no air resistance", X(sv.range) - 50, GY - 12);
        ctx.globalAlpha = 1;
      }
      if (t >= T) {
        ctx.beginPath();
        ctx.arc(X(sm.range), GY, 4, 0, 7);
        ctx.fill();
        ctx.font = `600 15px ${SANS}`;
        ctx.fillText(`${formatSig(sm.range, 3)} m`, X(sm.range) - 20, GY - 34);
      }
      // the launcher: a short post and the arrow you drag
      const a = (p.angleDeg * Math.PI) / 180;
      const ax = LX + Math.cos(a) * p.speed * PX_PER_MS;
      const ay = Y(p.height) - Math.sin(a) * p.speed * PX_PER_MS;
      ctx.fillStyle = INK;
      ctx.fillRect(LX - 3, Y(p.height), 6, GY - Y(p.height) + 1);
      ctx.strokeStyle = C_V;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(LX, Y(p.height));
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = C_V;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ax, ay, 9, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = `500 13px ${SANS}`;
      ctx.fillText(`${formatSig(p.speed, 3)} m/s at ${formatSig(p.angleDeg, 3)}°`, ax + 14, ay + 4);
      // the ball: a lit sphere with its shadow on the ground
      if (t <= T) {
        const q = at(p, t);
        const bx = X(q.x);
        const by = Y(Math.max(0, q.y));
        const r = 8 + 2.5 * Math.cbrt(p.mass);
        const lift = Math.min(1, (GY - by) / 300);
        ctx.fillStyle = `rgba(16,33,58,${0.18 * (1 - lift) + 0.05})`;
        ctx.beginPath();
        ctx.ellipse(bx, GY, r * (1.4 - lift * 0.6), 2.5, 0, 0, 7);
        ctx.fill();
        const g = ctx.createRadialGradient(bx - r / 3, by - r / 3, r / 6, bx, by, r);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.7, "#dfe4ec");
        g.addColorStop(1, "#9aa6b8");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, 7);
        ctx.fill();
      }

      // energy over the flight, on the page below the sky
      ex.setTransform(dpr, 0, 0, dpr, 0, 0);
      ex.clearRect(0, 0, EW, EH);
      const pad = EH - 24;
      const ox = 48;
      const span = EW - ox - 28;
      const n = 160;
      const pts: number[][] = [];
      for (let i = 0; i <= n; i++) {
        const sh = energyShares(p, (T * i) / n);
        pts.push([i / n, sh.heat, sh.potential, sh.kinetic]);
      }
      const layer = (top: (r: number[]) => number, col: string) => {
        ex.fillStyle = col;
        ex.beginPath();
        ex.moveTo(ox, pad);
        pts.forEach((r) => ex.lineTo(ox + r[0]! * span, pad - Math.min(1, top(r)) * pad * 0.92));
        ex.lineTo(ox + span, pad);
        ex.closePath();
        ex.fill();
      };
      layer((r) => r[1]! + r[2]! + r[3]!, "#2f5d8a");
      layer((r) => r[1]! + r[2]!, "#a9bdd6");
      layer((r) => r[1]!, "#d9805a");
      ex.fillStyle = INK;
      ex.fillRect(ox + Math.min(1, T > 0 ? t / T : 0) * span - 1, 0, 2, pad);
      ex.font = `500 12px ${SANS}`;
      for (let i = 0; i <= 4; i++)
        ex.fillText(`${formatSig((T * i) / 4, 2)} s`, ox + (span * i) / 4 - 8, EH - 6);
      ex.fillText("100%", 0, 14);
      ex.fillText("0%", 16, pad);
      raf = requestAnimationFrame(frame);
    }
    let last = performance.now();
    let raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
    };
  }, []);

  function aim(e: React.PointerEvent<HTMLCanvasElement>) {
    const box = stage.current!.getBoundingClientRect();
    const dx = e.clientX - box.left - sim.current.lx;
    const originY = sim.current.gy - launch.height * sim.current.view;
    const dy = originY - (e.clientY - box.top);
    const angle = Math.max(0, Math.min(90, (Math.atan2(dy, Math.max(dx, 0.001)) * 180) / Math.PI));
    const speedV = Math.max(1, Math.min(60, Math.hypot(dx, dy) / PX_PER_MS));
    setDraft((d) => ({
      ...d,
      speed: Math.round(speedV * 10) / 10,
      angle: Math.round(angle * 10) / 10,
    }));
    sim.current.t0 = sim.current.now;
  }

  const field = (
    id: "speed" | "angle" | "drag" | "mass",
    name: "initial_speed" | "launch_angle_deg" | "drag_coefficient" | "mass",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <LstField
      id={`pp-${id}`}
      label={label}
      unit={unit}
      value={draft[id]}
      min={min}
      max={max}
      step={step}
      onChange={(v) => setDraft((d) => ({ ...d, [id]: v }))}
      onCommit={(v) => onCommit(name, v)}
    />
  );

  if (!valid) return null;
  const vt = terminalSpeed(launch);
  const cut = sumVac.range > 0 ? 1 - sum.range / sumVac.range : 0;
  return (
    <section className="pg lst" aria-labelledby="pp-title" data-testid="playground">
      <div className="lst-hero lst-day">
        <canvas
          ref={stage}
          className="lst-canvas"
          style={{ cursor: "crosshair" }}
          role="img"
          aria-label="A launcher on the left. Drag to aim: the arrow sets the launch speed and angle. The ball's path is drawn with air resistance and, dotted, without."
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            sim.current.dragging = true;
            aim(e);
          }}
          onPointerMove={(e) => sim.current.dragging && aim(e)}
          onPointerUp={() => {
            sim.current.dragging = false;
            onCommit("initial_speed", draft.speed);
            onCommit("launch_angle_deg", draft.angle);
          }}
          onKeyDown={(e) => {
            const d = e.shiftKey ? 5 : 1;
            if (e.key === "ArrowUp") onCommit("launch_angle_deg", Math.min(90, draft.angle + d));
            if (e.key === "ArrowDown") onCommit("launch_angle_deg", Math.max(0, draft.angle - d));
            if (e.key === "ArrowRight") onCommit("initial_speed", Math.min(60, draft.speed + d));
            if (e.key === "ArrowLeft") onCommit("initial_speed", Math.max(1, draft.speed - d));
          }}
        />
        <div className="lst-over">
          {intro && <div className="lst-intro">{intro}</div>}
          <div className="lst-panel">
            <h2 id="pp-title">Launch a ball</h2>
            <p>Drag the end of the arrow, or use the sliders. Each change reruns the lab below.</p>
            <LstSearch label="What changes the throw">
              {field("speed", "initial_speed", "Speed of the throw", "m/s", 1, 60, 0.5)}
              {field("angle", "launch_angle_deg", "Angle of the throw", "°", 0, 90, 1)}
              {field("drag", "drag_coefficient", "Air resistance", "kg/s", 0, 3, 0.05)}
              {field("mass", "mass", "The ball's mass", "kg", 0.005, 10, 0.005)}
            </LstSearch>
          </div>
        </div>
      </div>

      <div className="lst-reading">
        <div className="lst-price" aria-live="polite">
          <span>Range</span>
          <b>{formatSig(sum.range, 3)} m</b>
          <span>
            in <strong>{formatSig(sum.time, 3)} s</strong>, up to{" "}
            <strong>{formatSig(sum.apex, 3)} m</strong> high
          </span>
        </div>
        <p>
          <span className="sr-only">
            Flight time {formatSig(sum.time, 3)} s, range {formatSig(sum.range, 3)} m, maximum
            height {formatSig(sum.apex, 3)} m.{" "}
          </span>
          {draft.drag > 0
            ? `With no air resistance the range would be ${formatSig(sumVac.range, 3)} m, so air resistance takes off ${formatSig(cut * 100, 2)}%.`
            : "With no air resistance the path is a parabola."}{" "}
          The dotted path is the same throw with no air resistance. Distances are measured along the
          ground from the launcher.
        </p>
        <div className="lst-actions">
          <button
            type="button"
            className="pg-primary"
            onClick={() => (sim.current.t0 = sim.current.now)}
          >
            Throw again
          </button>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => {
              sim.current.paused = !paused;
              setPaused(!paused);
            }}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" onClick={() => onSet(PROJECTILE_DEFAULTS)}>
            Reset settings
          </button>
        </div>
      </div>

      <LstCards title="Try these settings" lead="Four throws, with how far each one goes.">
        {SETS.map((s) => (
          <LstCard
            key={s.name}
            name={s.name}
            picture={<ThrowThumb v={s.v} height={height} gravity={gravity} />}
            headline={<>{formatSig(summary(toLaunch(s.v, height, gravity)).range, 3)} m</>}
            specs={
              <>
                {s.v.speed} m/s | {s.v.angle}° | {s.v.mass} kg
              </>
            }
            text={s.text}
            on={
              draft.speed === s.v.speed &&
              draft.angle === s.v.angle &&
              draft.drag === s.v.drag &&
              draft.mass === s.v.mass
            }
            onClick={() => onSet(s.v)}
          />
        ))}
      </LstCards>

      <h3>What changes the throw</h3>
      <LstFacts
        items={[
          ["Speed of the throw", "A faster throw goes higher and farther."],
          [
            "Angle of the throw",
            "Measured above the horizontal. Without air resistance, 45° from the ground goes farthest.",
          ],
          [
            "Air resistance",
            "The push of the air against the ball is F = bv: double the speed and the push doubles. A heavier ball is slowed less by the same push.",
          ],
        ]}
      />

      <div className="lst-energy">
        <div>
          <h3>Where the energy goes</h3>
          <p>
            At launch all of the energy is kinetic. On the way up it turns into gravitational
            potential energy, and on the way down it turns back. Air resistance does work against
            the motion, so some of the energy is lost as heat, and the ball lands with less than it
            started with.
          </p>
          <p className="pg-key">
            <span className="pg-heat">lost as heat</span>
            <span className="pg-spring">gravitational potential energy</span>
            <span className="pg-move">kinetic energy</span>
          </p>
        </div>
        <canvas
          ref={energy}
          style={{ height: 170, width: "100%", display: "block" }}
          role="img"
          aria-label="Chart of how the energy is shared between movement, height and heat during the flight"
        />
      </div>

      <h3>Why air resistance shortens the throw</h3>
      <div className="pg-two">
        <div>
          <p>
            With no air resistance, launched from the ground, the range depends only on the speed,
            the angle and gravity.
          </p>
          <Tex
            tex={`R=\\dfrac{\\textcolor{${C_V}}{v}^2\\sin 2\\textcolor{${C_THETA}}{\\theta}}{g}=${formatSig(sumVac.range, 3)}\\text{ m}`}
            block
          />
          <p className="pg-leg">
            <b className="pg-k">v</b> is the launch speed, <b className="pg-m">θ</b> the launch
            angle and g = {formatSig(gravity, 4)} m/s² the gravitational field strength. This holds
            for a launch from ground level
            {height > 0
              ? `; yours is ${formatSig(height, 3)} m, so the number above uses the full equations`
              : ""}
            .
          </p>
        </div>
        <div>
          <p>
            With air resistance proportional to speed, a falling ball stops speeding up when air
            resistance balances its weight. That is the terminal speed. If it is far above the
            launch speed, the ball never gets near it in this throw. (Real air resistance at ball
            speeds grows faster than this; this page uses the simpler linear version, and the next
            page does the squared one.)
          </p>
          <Tex
            tex={`v_\\text{t}=\\dfrac{\\textcolor{${C_THETA}}{m}\\,g}{\\textcolor{${C_B}}{b}}=${Number.isFinite(vt) ? formatSig(vt, 3) + "\\text{ m/s}" : "\\infty"}`}
            block
          />
          <p className="pg-leg">
            <b className="pg-m">m</b> is the mass and <b className="pg-b">b</b> the drag coefficient
            (air resistance is F = bv). With no air resistance there is no limit.
          </p>
        </div>
      </div>
      <p className="pg-try">
        Try this. Set air resistance to 0 and note the range at 45°. Then turn air resistance on. Is
        the longest throw still at 45°? Write down whether you expect it to move up or down, then
        move the launch angle knob to find out.
      </p>

      <h3>Checking the answer a second way</h3>
      <p>
        The path above comes from the exact solution for air resistance proportional to speed. The
        numerical run below solves the same motion in small steps and compares the two. If the two
        agree to within a tiny error, the path is unlikely to hide a calculation mistake.
      </p>
      {check ? (
        <dl className="pg-check">
          <div>
            <dt>Largest distance between the two paths, in metres</dt>
            <dd>{formatExp(check.position)}</dd>
          </div>
          <div>
            <dt>Largest error in the energy balance, as a share of the starting energy</dt>
            <dd>{formatExp(check.energy)}</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}
