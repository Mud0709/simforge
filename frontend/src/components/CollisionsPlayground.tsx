"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { blockWidth, collide, kinetic, momentum, positionsAt } from "@/lib/collisions/head_on";
import { formatSig } from "@/lib/format";
import { LstCard, LstCards, LstFacts, LstField, LstSearch } from "./ListingParts";
import { Tex } from "./Tex";

type Vals = { m1: number; v1: number; m2: number; v2: number; e: number };

const DEFAULTS: Vals = { m1: 2, v1: 3, m2: 1, v2: 0, e: 1 };

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Equal masses, elastic",
    text: "The moving glider stops and the other leaves with its velocity.",
    v: { m1: 1, v1: 3, m2: 1, v2: 0, e: 1 },
  },
  {
    name: "Heavy hits light",
    text: "The heavy glider barely slows. The light one shoots off.",
    v: { m1: 4, v1: 2, m2: 1, v2: 0, e: 1 },
  },
  {
    name: "Sticky",
    text: "The gliders stick and move off together. Most of the kinetic energy is gone.",
    v: { m1: 1, v1: 3, m2: 1, v2: 0, e: 0 },
  },
  {
    name: "Head on, partly inelastic",
    text: "Two gliders moving towards each other. Some kinetic energy is lost.",
    v: { m1: 1.5, v1: 2, m2: 1, v2: -2, e: 0.6 },
  },
];

const TRACK = 12; // metres shown
const X1 = 2;
const X2 = 7;
const SPAN = 5; // seconds per run

/** The two gliders: blue on the left, warm yellow on the right (the base theme's two colours). */
const LEFT = "#7eb2ff";
const RIGHT = "#ffd27a";

/** Kinetic energy kept, as a percentage (100 when nothing moves). */
function keptPct(x: Vals) {
  const a = collide(x.m1, x.v1, x.m2, x.v2, x.e);
  const k0 = kinetic(x.m1, x.v1, x.m2, x.v2);
  return k0 > 0 ? (kinetic(x.m1, a.v1, x.m2, a.v2) / k0) * 100 : 100;
}

/** A small picture of a preset for its card: the two gliders on the rail, with their arrows. */
function TrackThumb({ v }: { v: Vals }) {
  const X = (m: number) => 12 + (136 * m) / TRACK;
  const glider = (x: number, m: number, vel: number, fill: string) => {
    const w = Math.round(X(x + blockWidth(m) / 2) - X(x - blockWidth(m) / 2));
    const h = Math.round(10 + 8 * Math.cbrt(m));
    const l = Math.round(X(x) - w / 2);
    const len = Math.round(vel * 6);
    const cx = Math.round(X(x));
    return (
      <g>
        <rect x={l} y={58 - h} width={w} height={h} rx={2} fill={fill} />
        {len !== 0 && (
          <path
            d={`M${cx} ${48 - h}h${len}m${-4 * Math.sign(len)} -3l${4 * Math.sign(len)} 3l${-4 * Math.sign(len)} 3`}
            stroke="#fff"
            strokeWidth={1.5}
            fill="none"
          />
        )}
      </g>
    );
  };
  return (
    <svg className="lst-svg" viewBox="0 0 160 90" aria-hidden="true">
      <rect x={6} y={58} width={148} height={6} rx={1} fill="#c9d3de" />
      {glider(X1, v.m1, v.v1, LEFT)}
      {glider(X2, v.m2, v.v2, RIGHT)}
    </svg>
  );
}

/**
 * The top of the collisions page in the base theme: two gliders on an air track, the kind used in
 * school labs because the air cushion removes almost all friction. Set the masses, the velocities
 * and the coefficient of restitution e, then watch the collision and see what momentum and
 * kinetic energy do. The motion is the exact closed form from `head_on.ts`.
 */
export function CollisionsPlayground({ intro }: { intro?: ReactNode } = {}) {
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
    const FONT = getComputedStyle(c).fontFamily;
    let raf = 0;
    let last = performance.now();
    function arrow(x: number, y: number, len: number) {
      if (Math.abs(len) < 3) return;
      const d = Math.sign(len);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len - 6 * d, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + len, y);
      ctx.lineTo(x + len - 10 * d, y - 5.5);
      ctx.lineTo(x + len - 10 * d, y + 5.5);
      ctx.fill();
    }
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
      // the navy behind the track comes from the page's CSS, so the title and picture are one piece
      ctx.clearRect(0, 0, w, h);
      const p = vRef.current;
      let t = s.now - s.t0;
      if (t > SPAN + 1) {
        s.t0 = s.now;
        t = 0;
      }
      t = Math.min(t, SPAN);
      const narrow = w < 760;
      const pad = Math.max(24, w * 0.07);
      const X = (m: number) => pad + ((w - 2 * pad) * m) / TRACK;
      const gy = Math.round(narrow ? h * 0.62 : h * 0.6);
      // the air track: a long aluminium rail with a row of air holes, on two feet
      const rail = ctx.createLinearGradient(0, gy, 0, gy + 16);
      rail.addColorStop(0, "#e6ecf2");
      rail.addColorStop(1, "#9fb0c2");
      ctx.fillStyle = rail;
      ctx.fillRect(X(-0.3), gy, X(TRACK + 0.3) - X(-0.3), 16);
      ctx.fillStyle = "rgba(22,42,62,0.55)";
      for (let x = X(0); x <= X(TRACK); x += 9) ctx.fillRect(x, gy + 5, 1.6, 1.6);
      ctx.fillStyle = "#0f2133";
      ctx.fillRect(X(0.6), gy + 16, 10, 26);
      ctx.fillRect(X(TRACK - 0.6) - 10, gy + 16, 10, 26);
      // metre marks under the rail
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = `500 12px ${FONT}`;
      ctx.textAlign = "center";
      for (let m = 0; m <= TRACK; m += 2) {
        ctx.fillRect(X(m) - 0.5, gy + 20, 1, 6);
        ctx.fillText(`${m} m`, X(m), gy + 40);
      }
      const pos = positionsAt(p.m1, p.v1, X1, p.m2, p.v2, X2, p.e, t);
      const after = collide(p.m1, p.v1, p.m2, p.v2, p.e);
      const hit = pos.tc !== null && t > pos.tc;
      // start again as soon as a glider runs off the end of the track
      const off = (x: number, m: number) =>
        x - blockWidth(m) / 2 > TRACK + 0.3 || x + blockWidth(m) / 2 < -0.3;
      if (off(pos.x1, p.m1) || off(pos.x2, p.m2)) s.t0 = s.now;
      const draw = (x: number, m: number, fill: string, vel: number) => {
        const bwm = blockWidth(m);
        const bh = 30 + 24 * Math.cbrt(m);
        const left = X(x - bwm / 2);
        const wpx = X(x + bwm / 2) - left;
        const top = gy - 3 - bh;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(left, top, wpx, bh, 4);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(left + 3, top + 2, wpx - 6, 2);
        ctx.fillStyle = "#13263a";
        ctx.font = `700 15px ${FONT}`;
        ctx.fillText(`${formatSig(m, 3)} kg`, left + wpx / 2, top + bh / 2 + 5);
        // velocity arrow above the glider, 18 px per m/s
        const ay = top - 22;
        const cx = left + wpx / 2;
        ctx.strokeStyle = "#ffffff";
        ctx.fillStyle = "#ffffff";
        ctx.lineWidth = 2;
        arrow(cx, ay, vel * 18);
        ctx.font = `600 14px ${FONT}`;
        ctx.fillText(Math.abs(vel) < 1e-9 ? "at rest" : `${formatSig(vel, 3)} m/s`, cx, ay - 12);
      };
      draw(pos.x1, p.m1, LEFT, hit ? after.v1 : p.v1);
      draw(pos.x2, p.m2, RIGHT, hit ? after.v2 : p.v2);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(hit ? "After the collision" : "Before the collision", pad, gy + 70);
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
  const kept = keptPct(v);
  const field = (
    key: keyof Vals,
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <LstField
      id={`cp-${key}`}
      label={label}
      unit={unit}
      value={v[key]}
      min={min}
      max={max}
      step={step}
      onChange={(x) => setV((d) => ({ ...d, [key]: x }))}
    />
  );
  return (
    <section className="pg lst" aria-label="Interactive collision" data-testid="playground">
      <div className="lst-hero lst-track">
        <canvas
          ref={stage}
          className="lst-canvas"
          role="img"
          aria-label="Two gliders on an air track. The left glider moves right and hits the other one. Arrows show each glider's velocity before and after the collision."
        />
        {intro && (
          <div className="lst-over">
            <div className="lst-intro">{intro}</div>
          </div>
        )}
        <div className="lst-bar">
          <LstSearch label="Masses, velocities and e">
            {field("m1", "Blue glider's mass", "kg", 0.5, 5, 0.1)}
            {field("v1", "Blue glider's velocity", "m/s", -4, 6, 0.1)}
            {field("m2", "Yellow glider's mass", "kg", 0.5, 5, 0.1)}
            {field("v2", "Yellow glider's velocity", "m/s", -4, 6, 0.1)}
            {field("e", "Coefficient of restitution, e", "", 0, 1, 0.05)}
          </LstSearch>
        </div>
      </div>

      <div className="lst-reading">
        <div className="lst-price" aria-live="polite">
          <span>Kinetic energy kept</span>
          <b>{closing ? `${formatSig(kept, 3)}%` : "no collision"}</b>
          <span>
            Momentum stays <strong>{formatSig(p0, 3)} kg m/s</strong>
          </span>
        </div>
        <p>
          {closing
            ? `Afterwards the blue glider moves at ${formatSig(after.v1, 3)} m/s and the yellow one at ${formatSig(after.v2, 3)} m/s.`
            : "The blue glider is not closing in on the yellow one, so they never collide. Give the blue glider a larger velocity than the yellow one."}
        </p>
        <div className="lst-actions">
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
      </div>
      <p className="pg-note">
        Arrows show each glider&apos;s velocity (positive means to the right). The gliders are
        idealised: no friction, a collision that takes no time, and motion in one dimension. Glider
        size is only a drawing aid.
      </p>

      <LstCards
        title="Try these settings"
        lead="Four collisions, with how much of the kinetic energy each one keeps."
      >
        {SETS.map((s) => (
          <LstCard
            key={s.name}
            name={s.name}
            picture={<TrackThumb v={s.v} />}
            headline={<>keeps {formatSig(keptPct(s.v), 3)}% of KE</>}
            specs={
              <>
                {s.v.m1} kg at {s.v.v1} m/s | {s.v.m2} kg{" "}
                {s.v.v2 === 0 ? "at rest" : `at ${s.v.v2} m/s`} | e = {s.v.e}
              </>
            }
            text={s.text}
            on={
              s.v.m1 === v.m1 &&
              s.v.v1 === v.v1 &&
              s.v.m2 === v.m2 &&
              s.v.v2 === v.v2 &&
              s.v.e === v.e
            }
            onClick={() => setV(s.v)}
          />
        ))}
      </LstCards>

      <h3>Masses, velocities and e</h3>
      <LstFacts
        items={[
          ["Mass", "More mass means more inertia, so that glider's velocity changes less."],
          [
            "Velocity",
            "Positive is to the right, negative to the left. Give the yellow glider a negative velocity to make them approach each other.",
          ],
          [
            "Coefficient of restitution, e",
            "e = speed of separation ÷ speed of approach. 1 is elastic (no kinetic energy lost), 0 is perfectly inelastic (the gliders stick).",
          ],
        ]}
      />

      <h3>What is conserved</h3>
      <div className="pg-two">
        <div>
          <p>
            Momentum is conserved in any collision if no external resultant force acts on the two
            gliders. Kinetic energy is conserved only if the collision is elastic (e = 1). Otherwise
            some of it is transferred to thermal energy, sound and deformation of the gliders.
            (Elastic and inelastic are the IB words; e is an extra tool that measures how
            inelastic.)
          </p>
          <Tex
            tex={`m_1u_1+m_2u_2=m_1v_1+m_2v_2\\quad\\Rightarrow\\quad ${formatSig(p0, 3)}=${formatSig(momentum(v.m1, after.v1, v.m2, after.v2), 3)}`}
            block
          />
        </div>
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
      </div>
      <p className="pg-try">
        Try this. Keep e = 1 and make the yellow glider much heavier than the blue one. Predict the
        sign of the blue glider&apos;s final velocity, then check. Which conservation law explains
        it?
      </p>
    </section>
  );
}
