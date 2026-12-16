"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { formatExp, formatSig } from "@/lib/format";
import { type Launch, at, summary, terminalSpeed } from "@/lib/projectile/flight";
import { PgKnob } from "./PgKnob";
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
const CREAM = "#f4ecd8";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

function niceStep(span: number): number {
  const raw = span / 6;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}

/** Range at each whole-degree angle, with the page's air resistance and without any. */
function rangeCurve(l: Launch) {
  return Array.from({ length: 91 }, (_, a) => ({
    a,
    air: summary({ ...l, angleDeg: a }).range,
    vac: summary({ ...l, angleDeg: a, drag: 0 }).range,
  }));
}

const FAN = [15, 30, 45, 60, 75];

/**
 * Five paths at one speed, drawn to the same scale, so the reader sees that complementary angles
 * land close together (exactly together with no air resistance) and that air resistance favours
 * the lower ones.
 */
function AngleFan({ launch, onPick }: { launch: Launch; onPick: (a: number) => void }) {
  const W = 640;
  const H = 230;
  const runs = FAN.map((a) => {
    const l = { ...launch, angleDeg: a };
    return { a, l, s: summary(l) };
  });
  const k = Math.min(
    (W - 70) / Math.max(...runs.map((r) => r.s.range), 1),
    (H - 50) / Math.max(...runs.map((r) => r.s.apex), launch.height, 1),
  );
  const X = (x: number) => 30 + x * k;
  const Y = (y: number) => H - 26 - y * k;
  const best = runs.reduce((m, r) => (r.s.range > m.s.range ? r : m));
  return (
    <div className="pg-fan">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Five paths launched at 15, 30, 45, 60 and 75 degrees at the same speed."
      >
        <path d={`M0 ${H - 25.5}H${W}`} stroke="#f4ecd8" strokeOpacity={0.4} />
        {runs.map((r) => {
          const d = Array.from({ length: 49 }, (_, i) => {
            const q = at(r.l, (r.s.time * i) / 48);
            return `${i ? "L" : "M"}${X(q.x).toFixed(1)} ${Y(Math.max(0, q.y)).toFixed(1)}`;
          }).join("");
          const on = Math.round(launch.angleDeg) === r.a;
          return (
            <g key={r.a}>
              <path
                d={d}
                fill="none"
                stroke={on ? "#d9a649" : r === best ? "#f4ecd8" : "#7fa6bd"}
                strokeWidth={on || r === best ? 2.2 : 1.4}
              />
              <text x={X(r.s.range)} y={H - 8} fill="#f4ecd8" fontSize={12} textAnchor="middle">
                {r.a}°
              </text>
            </g>
          );
        })}
      </svg>
      <div className="pg-fan-keys">
        {runs.map((r) => (
          <button
            key={r.a}
            type="button"
            aria-pressed={Math.round(launch.angleDeg) === r.a}
            onClick={() => onPick(r.a)}
          >
            <b>{r.a}°</b> lands at {formatSig(r.s.range, 3)} m
          </button>
        ))}
      </div>
    </div>
  );
}

/** Range against launch angle, with air resistance and (dashed) without, the best angle marked. */
function RangeByAngle({ launch }: { launch: Launch }) {
  const W = 640;
  const H = 240;
  const pts = rangeCurve(launch);
  const top = Math.max(...pts.map((p) => p.vac), 1);
  const X = (a: number) => 48 + (a / 90) * (W - 70);
  const Y = (r: number) => H - 34 - (r / top) * (H - 60);
  const line = (f: (p: (typeof pts)[number]) => number) =>
    pts.map((p, i) => `${i ? "L" : "M"}${X(p.a).toFixed(1)} ${Y(f(p)).toFixed(1)}`).join("");
  const best = pts.reduce((m, p) => (p.air > m.air ? p : m));
  const now = summary(launch).range;
  return (
    <div className="pg-stage">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Range against launch angle. With this air resistance the longest throw is at about ${best.a} degrees.`}
      >
        <path d={`M48 ${H - 33.5}H${W - 22}`} stroke="#f4ecd8" strokeOpacity={0.4} />
        {[0, 15, 30, 45, 60, 75, 90].map((a) => (
          <text
            key={a}
            x={X(a)}
            y={H - 14}
            fill="#f4ecd8"
            fillOpacity={0.75}
            fontSize={12}
            textAnchor="middle"
          >
            {a}°
          </text>
        ))}
        <path
          d={line((p) => p.vac)}
          fill="none"
          stroke="#f4ecd8"
          strokeOpacity={0.55}
          strokeDasharray="3 5"
        />
        <path d={line((p) => p.air)} fill="none" stroke="#7fa6bd" strokeWidth={2} />
        <path d={`M${X(best.a)} ${Y(best.air)}V${H - 34}`} stroke="#7fa6bd" strokeDasharray="2 4" />
        <text x={X(best.a)} y={Y(best.air) - 10} fill="#7fa6bd" fontSize={13} textAnchor="middle">
          longest at {best.a}°
        </text>
        <circle cx={X(launch.angleDeg)} cy={Y(now)} r={5} fill="#d9a649" />
        <text x={X(launch.angleDeg) + 9} y={Y(now) + 18} fill="#d9a649" fontSize={12}>
          yours
        </text>
      </svg>
    </div>
  );
}

/**
 * The top of the projectile page: drag the launch arrow to set speed and angle, watch the ball fly
 * with air resistance and (dotted) without it, and compare launch angles. It draws the exact
 * closed-form motion for linear drag (`flight.ts`); the numerical run below is compared with it.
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
  const sim = useRef({ now: 0, t0: 0, dragging: false, paused: false, view: 1, hold: 0 });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    lRef.current = launch;
    sim.current.t0 = sim.current.now;
  }, [launch]);

  useEffect(() => {
    const sc = stage.current;
    if (!sc) return;
    const c0 = sc.getContext("2d");
    if (!c0) return;
    const ctx: CanvasRenderingContext2D = c0;
    const dpr = window.devicePixelRatio || 1;
    const H = 380;
    let W = 0;
    const fit = () => {
      W = sc.clientWidth;
      sc.width = W * dpr;
      sc.height = H * dpr;
    };
    fit();
    window.addEventListener("resize", fit);
    const LX = 70; // launcher x
    const GY = H - 46; // ground y

    function frame(ts: number) {
      const s = sim.current;
      const p = lRef.current;
      const pv: Launch = { ...p, drag: 0 };
      const sm = summary(p);
      const sv = summary(pv);
      const T = sm.time;
      if (!s.paused && !s.dragging) s.now += Math.min((ts - last) / 1000, 0.033);
      last = ts;
      let t = s.now - s.t0;
      if (t > T + 1.4) {
        s.t0 = s.now;
        t = 0;
      }
      // world -> pixels: equal scale both ways, eased so the view does not jump
      const xExt = Math.max(sm.range, sv.range, 1) * 1.08;
      const yExt = Math.max(sm.apex, sv.apex, p.height, 1) * 1.2;
      const target = Math.min((W - LX - 40) / xExt, (GY - 40) / yExt);
      s.view += (target - s.view) * 0.2;
      const sc2 = s.view;
      const X = (x: number) => LX + x * sc2;
      const Y = (y: number) => GY - y * sc2;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // ground and distance ticks
      ctx.fillStyle = "#3a4a44";
      ctx.fillRect(0, GY, W, H - GY);
      ctx.strokeStyle = CREAM + "99";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, GY);
      ctx.lineTo(W, GY);
      ctx.stroke();
      const step = niceStep(xExt);
      ctx.font = `600 12px ${SANS}`;
      ctx.fillStyle = CREAM + "cc";
      for (let d = 0; d * sc2 + LX < W - 20; d += step) {
        ctx.fillText(`${formatSig(d, 3)} m`, X(d) - 10, GY + 18);
        ctx.beginPath();
        ctx.moveTo(X(d), GY);
        ctx.lineTo(X(d), GY + 5);
        ctx.stroke();
      }
      // dotted path without air resistance, solid path with air resistance up to the ball
      const draw = (pp: Launch, tEnd: number, dash: number[], col: string, w: number) => {
        ctx.setLineDash(dash);
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        const n = 80;
        for (let i = 0; i <= n; i++) {
          const q = at(pp, (tEnd * i) / n);
          if (i) ctx.lineTo(X(q.x), Y(Math.max(0, q.y)));
          else ctx.moveTo(X(q.x), Y(q.y));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      draw(pv, sv.time, [3, 6], CREAM + "88", 1.8);
      draw(p, Math.min(t, T), [], CREAM, 2.8);
      // landing marks and labels
      ctx.fillStyle = CREAM;
      ctx.font = `600 13px ${SANS}`;
      if (sv.range > 0 && p.drag > 0)
        ctx.fillText("no air resistance", X(sv.range) - 34, Y(0) - 10);
      if (t >= T) {
        ctx.beginPath();
        ctx.arc(X(sm.range), GY, 5, 0, 7);
        ctx.fill();
        ctx.fillText(`${formatSig(sm.range, 3)} m`, X(sm.range) - 22, GY - 30);
      }
      // launcher arrow (the handle you drag)
      const a = (p.angleDeg * Math.PI) / 180;
      const ax = LX + Math.cos(a) * p.speed * PX_PER_MS;
      const ay = Y(p.height) - Math.sin(a) * p.speed * PX_PER_MS;
      ctx.strokeStyle = "#d9a649";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(LX, Y(p.height));
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = "#d9a649";
      ctx.beginPath();
      ctx.arc(ax, ay, 8, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#8c8472";
      ctx.fillRect(LX - 14, Y(p.height), 28, GY - Y(p.height));
      ctx.fillStyle = CREAM;
      ctx.font = `600 13px ${SANS}`;
      ctx.fillText(
        `${formatSig(p.speed, 3)} m/s at ${formatSig(p.angleDeg, 3)}°`,
        LX + 14,
        Y(p.height) + 26 > GY - 6 ? GY - 6 : Y(p.height) + 26,
      );
      // the ball
      if (t <= T) {
        const q = at(p, t);
        ctx.fillStyle = "#d9a649";
        ctx.beginPath();
        ctx.arc(X(q.x), Y(Math.max(0, q.y)), 7 + 2 * Math.cbrt(p.mass), 0, 7);
        ctx.fill();
      }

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
    const dx = e.clientX - box.left - 70;
    const originY = 380 - 46 - launch.height * sim.current.view;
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

  const knob = (
    id: "speed" | "angle" | "drag" | "mass",
    field: "initial_speed" | "launch_angle_deg" | "drag_coefficient" | "mass",
    tone: "k" | "m" | "b",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    help: string,
  ) => (
    <PgKnob
      id={`pp-${id}`}
      label={label}
      unit={unit}
      value={draft[id]}
      min={min}
      max={max}
      step={step}
      help={help}
      tone={tone}
      onChange={(v) => setDraft((d) => ({ ...d, [id]: v }))}
      onCommit={(v) => onCommit(field, v)}
    />
  );

  if (!valid) return null;
  const vt = terminalSpeed(launch);
  const cut = sumVac.range > 0 ? 1 - sum.range / sumVac.range : 0;
  return (
    <section className="pg" aria-labelledby="pp-title" data-testid="playground">
      <h2 id="pp-title">Launch a ball</h2>
      <p className="pg-lead">
        Drag the end of the gold arrow to choose how hard and how steeply to throw. The ball follows
        the path worked out from Newton&apos;s second law.
      </p>
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 380, cursor: "crosshair" }}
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
      </div>
      <div className="pg-bar">
        <span>
          <b>
            Flight time {formatSig(sum.time, 3)} s, range {formatSig(sum.range, 3)} m, maximum
            height {formatSig(sum.apex, 3)} m.
          </b>{" "}
          {draft.drag > 0
            ? `With no air resistance the range would be ${formatSig(sumVac.range, 3)} m, so air resistance takes off ${formatSig(cut * 100, 2)}%.`
            : "With no air resistance the path is a parabola."}
        </span>
        <span className="pg-sp" />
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
      <p className="pg-note">
        The dotted path is the same throw with no air resistance. Distances are measured along the
        ground from the launcher.
      </p>

      <h3>One speed, five angles</h3>
      <p>
        The same throw at five launch angles, with the air resistance and mass set below. Pick one
        to launch it.
      </p>
      <AngleFan launch={launch} onPick={(a) => onCommit("launch_angle_deg", a)} />
      <p className="pg-starts">
        Or start from a real throw:{" "}
        {SETS.map((s, i) => (
          <span key={s.name}>
            <button type="button" title={s.text} onClick={() => onSet(s.v)}>
              {s.name.toLowerCase()}
            </button>
            {i < SETS.length - 2 ? ", " : i === SETS.length - 2 ? " or " : "."}
          </span>
        ))}
      </p>

      <h3>What changes the throw</h3>
      <div className="pg-knobs pg-knobs-4">
        {knob(
          "speed",
          "initial_speed",
          "k",
          "Speed of the throw",
          "m/s",
          1,
          60,
          0.5,
          "A faster throw goes higher and farther.",
        )}
        {knob(
          "angle",
          "launch_angle_deg",
          "m",
          "Angle of the throw",
          "°",
          0,
          90,
          1,
          "Measured above the horizontal. Without air resistance, 45° from the ground goes farthest.",
        )}
        {knob(
          "drag",
          "drag_coefficient",
          "b",
          "Air resistance",
          "kg/s",
          0,
          3,
          0.05,
          "The push of the air or water against the ball is F = bv: double the speed and the push doubles.",
        )}
        {knob(
          "mass",
          "mass",
          "k",
          "The ball's mass",
          "kg",
          0.005,
          10,
          0.005,
          "A heavier ball is slowed less by the same air resistance.",
        )}
      </div>

      <h3>Why air resistance shortens the throw</h3>
      <div className="pg-two">
        <div>
          <p>
            With no air resistance, launched from the ground, the range depends only on the speed,
            the angle and gravity.
          </p>
          <Tex
            tex={`R=\\dfrac{\\textcolor{#a8691d}{v}^2\\sin 2\\textcolor{#35637f}{\\theta}}{g}=${formatSig(sumVac.range, 3)}\\text{ m}`}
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
            tex={`v_\\text{t}=\\dfrac{\\textcolor{#35637f}{m}\\,g}{\\textcolor{#a2443a}{b}}=${Number.isFinite(vt) ? formatSig(vt, 3) + "\\text{ m/s}" : "\\infty"}`}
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
      <details className="pg-reveal">
        <summary>Show the range at every angle</summary>
        <RangeByAngle launch={launch} />
      </details>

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
