"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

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

const TRACK = 12; // metres shown
const X1 = 2;
const X2 = 7;
const SPAN = 5; // seconds per run

/** Two woods for the two blocks: pale maple on the left, walnut on the right. */
const MAPLE = { face: "#dcbb88", grain: "rgba(120,80,40,0.22)", ink: "#3b2614" };
const WALNUT = { face: "#86583a", grain: "rgba(20,10,4,0.35)", ink: "#f4e6cf" };

/** A fixed-seed random generator, so the grain is the same on every visit. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

/**
 * The top of the collisions page, set in a timber workshop: two wooden blocks on a long bench,
 * lit from a window. Set the masses, the speeds and the coefficient of restitution e, then watch
 * the collision and see what momentum and kinetic energy do. The motion is the exact closed form
 * from `head_on.ts`.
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
    const SERIF = getComputedStyle(c).fontFamily;
    const rnd = seeded(11);
    const boards = Array.from({ length: 40 }, () => ({ tone: rnd(), knot: rnd() }));
    const grain = Array.from({ length: 22 }, () => ({ y: rnd(), a: rnd(), f: 1 + rnd() * 3 }));
    let raf = 0;
    let last = performance.now();
    function block(
      left: number,
      top: number,
      wpx: number,
      bh: number,
      wood: typeof MAPLE,
      seed: number,
    ) {
      ctx.fillStyle = wood.face;
      ctx.fillRect(left, top, wpx, bh);
      // long grain along the block, then a lit top edge and a shadowed base
      ctx.strokeStyle = wood.grain;
      ctx.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        const yy = top + ((i + 0.5) * bh) / 9;
        ctx.beginPath();
        ctx.moveTo(left, yy);
        for (let x = 0; x <= wpx; x += 6) {
          ctx.lineTo(left + x, yy + Math.sin(x / (14 + seed * 3) + i * 1.7 + seed) * 1.6);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,240,210,0.35)";
      ctx.fillRect(left, top, wpx, 2);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(left + wpx - 3, top, 3, bh);
      ctx.strokeStyle = "rgba(255,236,205,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(left + 0.5, top + 0.5, wpx - 1, bh - 1);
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
      // the back wall: vertical boards, warm and dark
      const bw = Math.max(46, w / 26);
      for (let i = 0; i * bw < w; i++) {
        const b = boards[i % boards.length]!;
        const l = 15 + b.tone * 9;
        ctx.fillStyle = `hsl(24, 38%, ${l}%)`;
        ctx.fillRect(i * bw, 0, bw, h);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(i * bw, 0, 1.5, h);
      }
      // window light falling from the upper right
      const lightX = w * 0.3;
      const glow = ctx.createRadialGradient(lightX, h * 0.18, 10, lightX, h * 0.3, w * 0.55);
      glow.addColorStop(0, "rgba(255,226,170,0.42)");
      glow.addColorStop(0.5, "rgba(255,200,140,0.12)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      // a row of window panes, like a clerestory
      const wy = h * 0.2;
      const pw = Math.min(70, w / 18);
      for (let i = 0; i < 7; i++) {
        const px = lightX - 3.5 * pw + i * pw;
        const g = ctx.createLinearGradient(0, wy, 0, wy + 44);
        g.addColorStop(0, "rgba(236,226,196,0.85)");
        g.addColorStop(1, "rgba(160,170,140,0.6)");
        ctx.fillStyle = g;
        ctx.fillRect(px + 3, wy, pw - 6, 44);
      }
      ctx.strokeStyle = "rgba(40,25,14,0.9)";
      ctx.lineWidth = 3;
      ctx.strokeRect(lightX - 3.5 * pw, wy, 7 * pw, 44);

      // darker towards the edges, as in a room lit from one window
      const vig = ctx.createRadialGradient(lightX, h * 0.4, w * 0.2, lightX, h * 0.5, w * 0.85);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(8,4,2,0.55)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      const p = vRef.current;
      let t = s.now - s.t0;
      if (t > SPAN + 1) {
        s.t0 = s.now;
        t = 0;
      }
      t = Math.min(t, SPAN);
      const padL = Math.max(28, w * 0.06);
      const padR = padL;
      const X = (m: number) => padL + ((w - padL - padR) * m) / TRACK;
      const gy = Math.round(h * 0.64);
      // the bench: a thick slab running the full width
      const slab = ctx.createLinearGradient(0, gy, 0, gy + 46);
      slab.addColorStop(0, "#a8794a");
      slab.addColorStop(0.12, "#8a5c33");
      slab.addColorStop(1, "#5a3a20");
      ctx.fillStyle = slab;
      ctx.fillRect(0, gy, w, 46);
      ctx.strokeStyle = "rgba(40,22,10,0.35)";
      for (const g of grain) {
        ctx.lineWidth = 0.6 + g.a;
        ctx.beginPath();
        const yy = gy + 6 + g.y * 36;
        ctx.moveTo(0, yy);
        for (let x = 0; x <= w; x += 12) ctx.lineTo(x, yy + Math.sin(x / (60 * g.f) + g.a * 6) * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,230,190,0.45)";
      ctx.fillRect(0, gy, w, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, gy + 46, w, h - gy - 46);
      // distance marks scribed into the front of the bench
      ctx.fillStyle = "rgba(255,236,205,0.75)";
      ctx.font = `italic 400 14px ${SERIF}`;
      ctx.textAlign = "center";
      for (let m = 0; m <= TRACK; m += 2) {
        ctx.fillRect(X(m) - 0.5, gy + 4, 1, 8);
        ctx.fillText(`${m} m`, X(m), gy + 30);
      }
      const pos = positionsAt(p.m1, p.v1, X1, p.m2, p.v2, X2, p.e, t);
      const after = collide(p.m1, p.v1, p.m2, p.v2, p.e);
      const hit = pos.tc !== null && t > pos.tc;
      const draw = (x: number, m: number, wood: typeof MAPLE, vel: number, seed: number) => {
        const bwm = blockWidth(m);
        const bh = 40 + 30 * Math.cbrt(m);
        const left = X(x - bwm / 2);
        const wpx = X(x + bwm / 2) - left;
        // soft contact shadow on the bench
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.ellipse(left + wpx / 2, gy + 1, wpx * 0.62, 4, 0, 0, 7);
        ctx.fill();
        block(left, gy - bh, wpx, bh, wood, seed);
        ctx.fillStyle = wood.ink;
        ctx.font = `500 17px ${SERIF}`;
        ctx.fillText(`${formatSig(m, 3)} kg`, left + wpx / 2, gy - bh / 2 + 6);
        // velocity arrow above the block
        const len = vel * 18;
        const ay = gy - bh - 26;
        const cx = left + wpx / 2;
        ctx.strokeStyle = "#f4e6cf";
        ctx.fillStyle = "#f4e6cf";
        ctx.lineWidth = 1.5;
        if (Math.abs(len) > 3) {
          ctx.beginPath();
          ctx.moveTo(cx, ay);
          ctx.lineTo(cx + len, ay);
          ctx.stroke();
          const d = Math.sign(len);
          ctx.beginPath();
          ctx.moveTo(cx + len, ay);
          ctx.lineTo(cx + len - 9 * d, ay - 4.5);
          ctx.lineTo(cx + len - 9 * d, ay + 4.5);
          ctx.fill();
        }
        ctx.font = `italic 400 16px ${SERIF}`;
        ctx.fillText(
          Math.abs(vel) < 1e-9 ? "at rest" : `v = ${formatSig(vel, 3)} m/s`,
          cx,
          ay - 12,
        );
      };
      draw(pos.x1, p.m1, MAPLE, hit ? after.v1 : p.v1, 1);
      draw(pos.x2, p.m2, WALNUT, hit ? after.v2 : p.v2, 2);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,236,205,0.8)";
      ctx.font = `italic 400 16px ${SERIF}`;
      ctx.fillText(
        hit ? "after the collision" : "before the collision",
        padL,
        gy - 190 > 120 ? gy - 190 : 120,
      );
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
    <section className="pg shop" aria-label="Interactive collision" data-testid="playground">
      <div className="shop-hero">
        <canvas
          ref={stage}
          className="shop-canvas"
          role="img"
          aria-label="Two blocks on a line. The left block moves right and hits the other one. Arrows show each block's velocity before and after the collision."
        />
        {intro && <div className="shop-intro">{intro}</div>}
        <div className="shop-foot">
          <p className="shop-result" aria-live="polite">
            <b>
              {closing
                ? `Afterwards: left block ${formatSig(after.v1, 3)} m/s, right block ${formatSig(after.v2, 3)} m/s.`
                : "The left block is not closing in on the right one, so they never collide."}
            </b>{" "}
            {closing
              ? `Momentum stays ${formatSig(p0, 3)} kg m/s. The blocks keep ${formatSig(kept, 3)}% of their kinetic energy.`
              : "Give the left block a larger velocity than the right block."}
          </p>
          <div className="shop-actions">
            <button type="button" onClick={() => (sim.current.t0 = sim.current.now)}>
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
      </div>

      <div className="shop-body">
        <p className="shop-lead">
          Two blocks slide on a smooth line with no friction. Change their masses and speeds, and
          how bouncy the collision is, then watch what happens.
        </p>
        <p className="pg-note">
          Arrows show each block&apos;s velocity (positive means to the right). The blocks are
          idealised: no friction, a collision that takes no time, and motion in one dimension. Block
          size is only a drawing aid.
        </p>

        <h3>Try these settings</h3>
        <div className="shop-sets">
          {SETS.map((s) => {
            const on =
              s.v.m1 === v.m1 &&
              s.v.v1 === v.v1 &&
              s.v.m2 === v.m2 &&
              s.v.v2 === v.v2 &&
              s.v.e === v.e;
            return (
              <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
                <b>{s.name}</b>
                <span>{s.text}</span>
              </button>
            );
          })}
        </div>

        <h3>Masses, velocities and e</h3>
        <div className="pg-knobs pg-knobs-5 shop-knobs">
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

        <h3>What is conserved</h3>
        <p>
          Momentum is conserved in any collision if no external resultant force acts on the two
          blocks. Kinetic energy is conserved only if the collision is elastic (e = 1). Otherwise
          some of it is transferred to thermal energy, sound and deformation of the blocks. (Elastic
          and inelastic are the IB words; e is an extra tool that measures how inelastic.)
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
      </div>
    </section>
  );
}
