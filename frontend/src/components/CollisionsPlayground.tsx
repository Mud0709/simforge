"use client";

import { useEffect, useRef, useState } from "react";

import { blockWidth, collide, kinetic, momentum, positionsAt } from "@/lib/collisions/head_on";
import { formatSig } from "@/lib/format";
import { PgKnob } from "./PgKnob";

type Vals = { m1: number; v1: number; m2: number; v2: number; e: number };

const DEFAULTS: Vals = { m1: 2, v1: 3, m2: 1, v2: 0, e: 1 };

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Equal masses, bouncy",
    text: "The moving block stops and the other leaves with its velocity.",
    v: { m1: 1, v1: 3, m2: 1, v2: 0, e: 1 },
  },
  {
    name: "Heavy hits light",
    text: "The heavy block barely slows. The light one shoots off.",
    v: { m1: 4, v1: 2, m2: 1, v2: 0, e: 1 },
  },
  {
    name: "Clay",
    text: "The blocks stick and move off together. Most of the kinetic energy is gone.",
    v: { m1: 1, v1: 3, m2: 1, v2: 0, e: 0 },
  },
  {
    name: "Approaching, partly inelastic",
    text: "Two blocks moving towards each other. Some kinetic energy is lost.",
    v: { m1: 1.5, v1: 2, m2: 1, v2: -2, e: 0.6 },
  },
];

const CREAM = "#f4ecd8";
const OCHRE = "#d9a649";
const BLUE = "#7ba7c2";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const TRACK = 12; // metres shown
const X1 = 2;
const X2 = 7;
const SPAN = 5; // seconds per run

/** Position against time for both block centres over one run, with the collision marked. */
function PositionTime({ v }: { v: Vals }) {
  const W = 640;
  const H = 220;
  const n = 100;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = (SPAN * i) / n;
    return { t, ...positionsAt(v.m1, v.v1, X1, v.m2, v.v2, X2, v.e, t) };
  });
  const xs = pts.flatMap((p) => [p.x1, p.x2]);
  const lo = Math.min(0, ...xs);
  const hi = Math.max(TRACK, ...xs);
  const T = (t: number) => 46 + (t / SPAN) * (W - 66);
  const P = (x: number) => H - 30 - ((x - lo) / (hi - lo)) * (H - 50);
  const line = (k: "x1" | "x2") =>
    pts.map((p, i) => `${i ? "L" : "M"}${T(p.t).toFixed(1)} ${P(p[k]).toFixed(1)}`).join("");
  const tc = pts[0]!.tc;
  return (
    <div className="pg-stage">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Position against time for the two blocks. Each line is straight, and both bend at the same instant, the collision."
      >
        <path
          d={`M46 ${H - 29.5}H${W - 20}M46.5 20V${H - 30}`}
          stroke={CREAM}
          strokeOpacity={0.4}
        />
        {[0, 1, 2, 3, 4, 5].map((t) => (
          <text
            key={t}
            x={T(t)}
            y={H - 12}
            fill={CREAM}
            fillOpacity={0.75}
            fontSize={12}
            textAnchor="middle"
          >
            {t} s
          </text>
        ))}
        <text x={40} y={P(hi) + 4} fill={CREAM} fillOpacity={0.75} fontSize={12} textAnchor="end">
          {formatSig(hi, 2)} m
        </text>
        <text x={40} y={P(lo) + 4} fill={CREAM} fillOpacity={0.75} fontSize={12} textAnchor="end">
          {formatSig(lo, 2)} m
        </text>
        {tc !== null && tc <= SPAN && (
          <path
            d={`M${T(tc)} 20V${H - 30}`}
            stroke={CREAM}
            strokeOpacity={0.5}
            strokeDasharray="2 4"
          />
        )}
        <path d={line("x1")} fill="none" stroke={OCHRE} strokeWidth={2} />
        <path d={line("x2")} fill="none" stroke={BLUE} strokeWidth={2} />
        <text x={W - 24} y={P(pts[n]!.x1) - 8} fill={OCHRE} fontSize={12} textAnchor="end">
          left block
        </text>
        <text x={W - 24} y={P(pts[n]!.x2) + 16} fill={BLUE} fontSize={12} textAnchor="end">
          right block
        </text>
      </svg>
    </div>
  );
}

/**
 * The top of the collisions page: two blocks on a frictionless line. Set the masses, the speeds
 * and the coefficient of restitution e, then watch the collision and see what momentum and
 * kinetic energy do. The motion is the exact closed form from `head_on.ts`.
 */
export function CollisionsPlayground() {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, t0: 0, paused: false });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    vRef.current = v;
    sim.current.t0 = sim.current.now;
  }, [v]);

  useEffect(() => {
    const c = stage.current;
    if (!c) return;
    const c0 = c.getContext("2d");
    if (!c0) return;
    const ctx: CanvasRenderingContext2D = c0;
    let raf = 0;
    let last = performance.now();
    function frame(nowMs: number) {
      const s = sim.current;
      if (!s.paused) s.now += Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      const dpr = window.devicePixelRatio || 1;
      const w = c!.clientWidth;
      const h = c!.clientHeight;
      if (c!.width !== Math.round(w * dpr) || c!.height !== Math.round(h * dpr)) {
        c!.width = Math.round(w * dpr);
        c!.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#26332f";
      ctx.fillRect(0, 0, w, h);
      const p = vRef.current;
      let t = s.now - s.t0;
      if (t > SPAN + 1) {
        s.t0 = s.now;
        t = 0;
      }
      t = Math.min(t, SPAN);
      const padL = 30;
      const padR = 30;
      const X = (m: number) => padL + ((w - padL - padR) * m) / TRACK;
      const gy = h - 60;
      // ground and ticks
      ctx.strokeStyle = "rgba(244,236,216,.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(w - padR, gy);
      ctx.stroke();
      ctx.fillStyle = "rgba(244,236,216,.8)";
      ctx.font = `12px ${SANS}`;
      for (let m = 0; m <= TRACK; m += 2) {
        ctx.fillText(`${m} m`, X(m) - 10, gy + 20);
        ctx.beginPath();
        ctx.moveTo(X(m), gy);
        ctx.lineTo(X(m), gy + 5);
        ctx.stroke();
      }
      const pos = positionsAt(p.m1, p.v1, X1, p.m2, p.v2, X2, p.e, t);
      const after = collide(p.m1, p.v1, p.m2, p.v2, p.e);
      const hit = pos.tc !== null && t > pos.tc;
      const draw = (x: number, m: number, color: string, vel: number, label: string) => {
        const bw = blockWidth(m);
        const bh = 36 + 26 * Math.cbrt(m);
        const left = X(x - bw / 2);
        const wpx = X(x + bw / 2) - left;
        ctx.fillStyle = color;
        ctx.fillRect(left, gy - bh, wpx, bh);
        ctx.fillStyle = "#26231e";
        ctx.font = `600 13px ${SANS}`;
        ctx.fillText(`${formatSig(m, 3)} kg`, left + wpx / 2 - 16, gy - bh / 2 + 5);
        // velocity arrow above the block
        const len = vel * 16;
        const ay = gy - bh - 24;
        const cx = left + wpx / 2;
        ctx.strokeStyle = CREAM;
        ctx.fillStyle = CREAM;
        ctx.lineWidth = 2;
        if (Math.abs(len) > 3) {
          ctx.beginPath();
          ctx.moveTo(cx, ay);
          ctx.lineTo(cx + len, ay);
          ctx.stroke();
          const d = Math.sign(len);
          ctx.beginPath();
          ctx.moveTo(cx + len, ay);
          ctx.lineTo(cx + len - 8 * d, ay - 5);
          ctx.lineTo(cx + len - 8 * d, ay + 5);
          ctx.fill();
        }
        ctx.font = `12px ${SANS}`;
        ctx.fillText(
          Math.abs(vel) < 1e-9 ? "at rest" : `${label} ${formatSig(vel, 3)} m/s`,
          cx - 40,
          ay - 12,
        );
      };
      draw(pos.x1, p.m1, OCHRE, hit ? after.v1 : p.v1, "v =");
      draw(pos.x2, p.m2, BLUE, hit ? after.v2 : p.v2, "v =");
      ctx.fillStyle = "rgba(244,236,216,.8)";
      ctx.font = `12px ${SANS}`;
      ctx.fillText(hit ? "after the collision" : "before the collision", padL, 22);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const closing = v.v1 - v.v2 > 0;
  const after = collide(v.m1, v.v1, v.m2, v.v2, v.e);
  const p0 = momentum(v.m1, v.v1, v.m2, v.v2);
  const k0 = kinetic(v.m1, v.v1, v.m2, v.v2);
  const k1 = kinetic(v.m1, after.v1, v.m2, after.v2);
  const kept = k0 > 0 ? (k1 / k0) * 100 : 100;
  const knob = (
    key: keyof Vals,
    tone: "k" | "m" | "b",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    help: string,
  ) => (
    <PgKnob
      id={`cp-${key}`}
      label={label}
      unit={unit}
      value={v[key]}
      min={min}
      max={max}
      step={step}
      help={help}
      tone={tone}
      onChange={(x) => setV((d) => ({ ...d, [key]: x }))}
      onCommit={(x) => setV((d) => ({ ...d, [key]: x }))}
    />
  );
  return (
    <section className="pg" aria-label="Interactive collision" data-testid="playground">
      <p className="pg-lead">
        Two blocks slide on a smooth line with no friction. Change their masses and speeds, and how
        bouncy the collision is, then watch what happens.
      </p>
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 270 }}
          role="img"
          aria-label="Two blocks on a line. The left block moves right and hits the other one. Arrows show each block's velocity before and after the collision."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>
            {closing
              ? `Afterwards: left block ${formatSig(after.v1, 3)} m/s, right block ${formatSig(after.v2, 3)} m/s.`
              : "The left block is not closing in on the right one, so they never collide."}
          </b>{" "}
          {closing
            ? `Momentum stays ${formatSig(p0, 3)} kg m/s. The blocks keep ${formatSig(kept, 3)}% of their kinetic energy.`
            : "Give the left block a larger velocity than the right block."}
        </span>
        <span className="pg-sp" />
        <button
          type="button"
          className="pg-primary"
          onClick={() => (sim.current.t0 = sim.current.now)}
        >
          Run again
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
        <button type="button" onClick={() => setV(DEFAULTS)}>
          Reset settings
        </button>
      </div>
      <p className="pg-note">
        Arrows show each block&apos;s velocity (positive means to the right). The blocks are
        idealised: no friction, a collision that takes no time, and motion in one dimension. Block
        size is only a drawing aid.
      </p>

      <h3>Four collisions, before and after</h3>
      <table className="pg-table pg-ledger">
        <thead>
          <tr>
            <th scope="col">Collision</th>
            <th scope="col">Before (m/s)</th>
            <th scope="col">After (m/s)</th>
            <th scope="col">Kinetic energy kept</th>
          </tr>
        </thead>
        <tbody>
          {SETS.map((s) => {
            const a = collide(s.v.m1, s.v.v1, s.v.m2, s.v.v2, s.v.e);
            const k0s = kinetic(s.v.m1, s.v.v1, s.v.m2, s.v.v2);
            const on =
              s.v.m1 === v.m1 &&
              s.v.v1 === v.v1 &&
              s.v.m2 === v.m2 &&
              s.v.v2 === v.v2 &&
              s.v.e === v.e;
            return (
              <tr key={s.name} className={on ? "on" : undefined}>
                <th scope="row">
                  <button type="button" aria-pressed={on} onClick={() => setV(s.v)} title={s.text}>
                    {s.name}
                  </button>
                  <small>
                    {s.v.m1} kg and {s.v.m2} kg, e = {s.v.e}
                  </small>
                </th>
                <td>
                  {formatSig(s.v.v1, 3)} and {formatSig(s.v.v2, 3)}
                </td>
                <td>
                  {formatSig(a.v1, 3)} and {formatSig(a.v2, 3)}
                </td>
                <td>{formatSig((kinetic(s.v.m1, a.v1, s.v.m2, a.v2) / k0s) * 100, 3)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="pg-leg">
        Velocities are the left block&apos;s, then the right block&apos;s. Pick a collision to run
        it above.
      </p>

      <h3>Masses, velocities and e</h3>
      <div className="pg-knobs pg-knobs-5">
        {knob(
          "m1",
          "k",
          "Left block's mass",
          "kg",
          0.5,
          5,
          0.1,
          "More mass means more inertia, so its velocity changes less.",
        )}
        {knob(
          "v1",
          "k",
          "Left block's velocity",
          "m/s",
          -4,
          6,
          0.1,
          "Positive is to the right, negative to the left.",
        )}
        {knob(
          "m2",
          "m",
          "Right block's mass",
          "kg",
          0.5,
          5,
          0.1,
          "The same, for the other block. A heavier block changes its velocity less.",
        )}
        {knob(
          "v2",
          "m",
          "Right block's velocity",
          "m/s",
          -4,
          6,
          0.1,
          "Give it a negative velocity to make the blocks approach each other.",
        )}

        {knob(
          "e",
          "b",
          "Coefficient of restitution, e",
          "",
          0,
          1,
          0.05,
          "e = speed of separation ÷ speed of approach. 1 is elastic (no kinetic energy lost), 0 is perfectly inelastic (the blocks stick).",
        )}
      </div>

      <h3>The same collision as a graph</h3>
      <p>
        Position against time for both blocks&apos; centres. The slope of each line is the
        block&apos;s velocity, so the bend where the lines meet is the collision: each slope changes
        at that instant, and nowhere else.
      </p>
      <PositionTime v={v} />

      <h3>What is conserved</h3>
      <p>
        Momentum is conserved in any collision if no external resultant force acts on the two
        blocks. Kinetic energy is conserved only if the collision is elastic (e = 1). Otherwise some
        of it is transferred to thermal energy, sound and deformation of the blocks. (Elastic and
        inelastic are the IB words; e is an extra tool that measures how inelastic.)
      </p>
      <table className="pg-table">
        <thead>
          <tr>
            <th scope="col">Quantity</th>
            <th scope="col">Before</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Total momentum (kg m/s)</th>
            <td>{formatSig(p0, 4)}</td>
            <td>{formatSig(momentum(v.m1, after.v1, v.m2, after.v2), 4)}</td>
          </tr>
          <tr>
            <th scope="row">Total kinetic energy (J)</th>
            <td>{formatSig(k0, 4)}</td>
            <td>{formatSig(k1, 4)}</td>
          </tr>
        </tbody>
      </table>
      <p className="pg-try">
        Try this. Keep e = 1 and make the right block much heavier than the left one. Predict the
        sign of the left block&apos;s final velocity, then check. Which conservation law explains
        it?
      </p>
    </section>
  );
}
