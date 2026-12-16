"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { leaks, multiplier, respent, rounds, withdrawal } from "@/lib/economy/multiplierModel";
import { formatSig } from "@/lib/format";
import { PgKnob } from "./PgKnob";

type Vals = { mpc: number; tax: number; imports: number };

const DEFAULTS: Vals = { mpc: 0.8, tax: 0.2, imports: 0.1 };
const G = 10;
const ROUNDS = 14;
const SECONDS_PER_ROUND = 0.55;

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Textbook",
    text: "People spend 80% of extra income, and there are no taxes or imports (a closed economy with no tax).",
    v: { mpc: 0.8, tax: 0, imports: 0 },
  },
  {
    name: "Small open economy",
    text: "Much of each extra unit is spent on imports, so it leaks abroad.",
    v: { mpc: 0.8, tax: 0.2, imports: 0.3 },
  },
  {
    name: "Thrifty households",
    text: "People save most of their extra income. The effect fades fast.",
    v: { mpc: 0.4, tax: 0.2, imports: 0.1 },
  },
  {
    name: "Big spenders, low tax",
    text: "Almost everything is re-spent, so the multiplier is large and the total takes many rounds to build.",
    v: { mpc: 0.95, tax: 0.05, imports: 0.02 },
  },
];

const DEEP = "#0f2f33";
const GLASS = "#6fa79c";
const BRASS = "#b08a3e";
const SAVED = "#d8c9a0";
const TAXED = "#a9b8c9";
const IMPORTED = "#c9a9b6";

/**
 * The top of the multiplier page, set as still water: the government's 10 drops in, and every
 * round of re-spending is one more ring, as strong as that round's spending, so the rings fade
 * round by round. The multiplier itself is set very large over the water. Below, the rounds as
 * bars (a one-off 10) and their running total (10 every period), from `multiplierModel.ts`.
 */
export function MultiplierPlayground({ intro }: { intro?: ReactNode } = {}) {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const pond = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, paused: false, round: 0 });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    vRef.current = v;
  }, [v]);

  useEffect(() => {
    const c = stage.current;
    const pc = pond.current;
    if (!c || !pc) return;
    const c0 = c.getContext("2d");
    const q0 = pc.getContext("2d");
    if (!c0 || !q0) return;
    const cv: HTMLCanvasElement = c;
    const pv: HTMLCanvasElement = pc;
    const ctx: CanvasRenderingContext2D = c0;
    const qx: CanvasRenderingContext2D = q0;
    const SERIF = getComputedStyle(cv).fontFamily;
    let raf = 0;
    let last = performance.now();
    function fit(el: HTMLCanvasElement) {
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      return { dpr, w, h };
    }
    function frame(nowMs: number) {
      const s = sim.current;
      if (!s.paused) {
        s.now += Math.min(0.05, (nowMs - last) / 1000);
        s.round = Math.floor(s.now / SECONDS_PER_ROUND);
        if (s.round > ROUNDS + 5) s.now = 0;
      }
      last = nowMs;
      const p = vRef.current;
      const r = rounds(p, G, ROUNDS);

      // the water, seen from above, and one ring per round
      const Q = fit(pv);
      qx.setTransform(Q.dpr, 0, 0, Q.dpr, 0, 0);
      const water = qx.createRadialGradient(Q.w * 0.68, Q.h * 0.55, 20, Q.w * 0.6, Q.h * 0.5, Q.w);
      water.addColorStop(0, "#2c6d6b");
      water.addColorStop(0.5, "#174a4d");
      water.addColorStop(1, "#0b2629");
      qx.fillStyle = water;
      qx.fillRect(0, 0, Q.w, Q.h);
      // faint light on the surface
      qx.strokeStyle = "rgba(220,240,232,0.05)";
      qx.lineWidth = 1;
      for (let i = 0; i < 26; i++) {
        const y = (Q.h * (i + 0.5)) / 26;
        qx.beginPath();
        qx.moveTo(0, y);
        for (let x = 0; x <= Q.w; x += 20)
          qx.lineTo(x, y + Math.sin(x / 90 + i * 1.3 + s.now * 0.4) * 2.5);
        qx.stroke();
      }
      const cx = Q.w < 760 ? Q.w * 0.5 : Q.w * 0.7;
      const cy = Q.w < 760 ? Q.h * 0.5 : Q.h * 0.5;
      const reach = Math.hypot(Math.max(cx, Q.w - cx), Math.max(cy, Q.h - cy));
      const speed = reach / (SECONDS_PER_ROUND * 9);
      for (let k = 0; k < ROUNDS; k++) {
        const age = s.now - k * SECONDS_PER_ROUND;
        if (age < 0) break;
        const rad = 6 + age * speed;
        if (rad > reach) continue;
        const strength = Math.abs(r[k]!) / G;
        const fade = 1 - rad / reach;
        qx.strokeStyle = `rgba(232,246,240,${0.9 * fade * Math.max(0.2, strength)})`;
        qx.lineWidth = 1 + 9 * strength;
        qx.beginPath();
        qx.ellipse(cx, cy, rad, rad * 0.92, 0, 0, 7);
        qx.stroke();
      }
      qx.fillStyle = "rgba(232,246,240,0.9)";
      qx.beginPath();
      qx.arc(cx, cy, 4, 0, 7);
      qx.fill();

      // the rounds as bars and their running total, on the page below the water
      const A = fit(cv);
      const w = A.w;
      const h = A.h;
      ctx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const padL = 44;
      const padR = 12;
      const padT = 30;
      const padB = 40;
      const total = G * multiplier(p);
      const ymax = Math.max(total, G) * 1.12;
      const X = (k: number) => padL + ((w - padL - padR) * (k + 0.5)) / ROUNDS;
      const Y = (y: number) => h - padB - ((h - padT - padB) * y) / ymax;
      const bw = ((w - padL - padR) / ROUNDS) * 0.55;
      ctx.strokeStyle = DEEP;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, h - padB);
      ctx.lineTo(w - padR, h - padB);
      ctx.stroke();
      ctx.fillStyle = DEEP;
      ctx.font = `400 13px ${SERIF}`;
      ctx.textAlign = "right";
      ctx.fillText("round of spending (0 is the first)", w - padR, h - 4);
      ctx.textAlign = "center";
      for (let k = 0; k < ROUNDS; k += 2) ctx.fillText(String(k), X(k), h - padB + 18);
      ctx.textAlign = "left";
      ctx.fillText("change in real GDP", 0, padT - 14);
      ctx.textAlign = "right";
      ctx.fillText("0", padL - 8, h - padB + 4);
      ctx.fillText("10", padL - 8, Y(G) + 4);
      ctx.textAlign = "left";
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = DEEP;
      ctx.beginPath();
      ctx.moveTo(padL, Y(total));
      ctx.lineTo(w - padR, Y(total));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `italic 500 16px ${SERIF}`;
      ctx.fillText(
        `total change in output: ${G} × ${formatSig(multiplier(p), 3)} = ${formatSig(total, 3)}`,
        padL + 8,
        Y(total) - 10,
      );
      const shown = Math.min(ROUNDS, sim.current.round + 1);
      let cum = 0;
      const pts: [number, number][] = [];
      for (let k = 0; k < shown; k++) {
        cum += r[k]!;
        pts.push([X(k), Y(cum)]);
        ctx.fillStyle = GLASS;
        ctx.fillRect(X(k) - bw / 2, Y(r[k]!), bw, h - padB - Y(r[k]!));
      }
      ctx.strokeStyle = DEEP;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.fillStyle = DEEP;
      for (const [x, y] of pts) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, 7);
        ctx.fill();
      }
      ctx.font = `italic 400 15px ${SERIF}`;
      ctx.fillStyle = "#3f7a70";
      ctx.fillText("a one-off 10 alone: its effect fades", X(5), Y(r[5]!) - 16);
      ctx.fillStyle = DEEP;
      ctx.fillText("10 spent every period: output settles higher", X(2.4), Y(total * 0.5) - 20);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const knob = (
    key: keyof Vals,
    tone: "k" | "m" | "b",
    label: string,
    min: number,
    max: number,
    help: string,
  ) => (
    <PgKnob
      id={`mp-${key}`}
      label={label}
      unit=""
      value={v[key]}
      min={min}
      max={max}
      step={0.01}
      help={help}
      tone={tone}
      onChange={(x) => setV((d) => ({ ...d, [key]: x }))}
      onCommit={(x) => setV((d) => ({ ...d, [key]: x }))}
    />
  );
  const b = respent(v);
  const l = leaks(v);
  const valid = b >= 0 && b < 1;
  const pct = (x: number) => `${formatSig(x * 100, 3)}%`;
  return (
    <section className="pg pond" aria-label="Interactive multiplier" data-testid="playground">
      <div className="pond-hero">
        <canvas
          ref={pond}
          className="pond-canvas"
          role="img"
          aria-label="Rings spread on water from one point, one ring for each round of spending, each fainter than the one before."
        />
        {intro && <div className="pond-intro">{intro}</div>}
        <p className="pond-big" aria-hidden="true">
          {valid ? (
            <>
              <span>×</span>
              {formatSig(multiplier(v), 3)}
            </>
          ) : (
            "∞"
          )}
        </p>
        <div className="pond-actions">
          <button type="button" className="pg-primary" onClick={() => (sim.current.now = 0)}>
            Play again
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

      <p className="pond-result" aria-live="polite">
        <b>
          {valid
            ? `Multiplier ${formatSig(multiplier(v), 3)}: spending 10 more every period raises output by ${formatSig(G * multiplier(v), 3)} in the end.`
            : "With these settings all of each extra unit is re-spent, so there is no limit. Lower the propensity to consume, or raise tax or imports."}
        </b>{" "}
        {valid
          ? `Each round of spending is ${pct(b)} of the round before (the share spent on domestic output).`
          : ""}
      </p>
      <div className="pond-chart">
        <canvas
          ref={stage}
          style={{ height: 340, width: "100%", display: "block" }}
          role="img"
          aria-label="Bars show the extra spending in each round, shrinking round by round. A line shows the running total rising towards a dashed line, the long-run change in output."
        />
      </div>
      <p className="pg-note">
        Two cases share one picture. Bars: the government spends an extra 10 once. That 10 is income
        for someone, who spends part of it, which is income for someone else, so the effect on
        output in each later period is a fixed share of the one before and fades to zero. Line: the
        government spends an extra 10 every period. Each period&apos;s 10 adds its own fading bar,
        so output is the running total of the bars, and it settles higher by 10 × the multiplier.
      </p>

      <h3>Where an extra unit of income goes</h3>
      <div
        className="mp-split pond-split"
        role="img"
        aria-label={`Of each extra unit of income, ${pct(b)} is re-spent at home, ${pct(l.saved)} is saved, ${pct(l.taxed)} is taxed and ${pct(l.imported)} is spent on imports.`}
      >
        <span style={{ flex: Math.max(b, 0), background: GLASS }}>
          spent on domestic output {pct(b)}
        </span>
        <span style={{ flex: l.saved, background: SAVED }}>saved (MPS) {pct(l.saved)}</span>
        <span style={{ flex: l.taxed, background: TAXED }}>taxed {pct(l.taxed)}</span>
        <span style={{ flex: l.imported, background: IMPORTED }}>imports {pct(l.imported)}</span>
      </div>
      <p className="pg-note">
        Saving, tax and imports are the three leakages (withdrawals). Leakage = MPS × (1 − tax rate)
        + tax rate + MPM = {pct(l.saved)} + {pct(l.taxed)} + {pct(l.imported)} ={" "}
        {pct(withdrawal(v))}. The multiplier is 1 ÷ {formatSig(withdrawal(v), 3)} ={" "}
        {formatSig(multiplier(v), 3)}.
      </p>

      <h3>Try these settings</h3>
      <div className="pond-sets">
        {SETS.map((s) => {
          const on = s.v.mpc === v.mpc && s.v.tax === v.tax && s.v.imports === v.imports;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
              <span className="pond-k" aria-hidden="true">
                ×{formatSig(multiplier(s.v), 3)}
              </span>
              <b>{s.name}</b>
              <span>{s.text}</span>
            </button>
          );
        })}
      </div>

      <h3>What changes the multiplier</h3>
      <div className="pg-knobs pond-knobs">
        {knob(
          "mpc",
          "k",
          "Marginal propensity to consume (MPC)",
          0.2,
          0.98,
          "The share of extra disposable income (after tax) that households spend.",
        )}
        {knob(
          "tax",
          "m",
          "Marginal rate of tax",
          0,
          0.5,
          "The share of extra income taken as tax.",
        )}
        {knob(
          "imports",
          "b",
          "Marginal propensity to import (MPM)",
          0,
          0.5,
          "The share of extra income spent on goods made abroad.",
        )}
      </div>

      <div className="pond-essay">
        <h3>Why a small leak matters</h3>
        <p>
          A leak does not just remove its share once. It removes that share in every round, so the
          later rounds shrink faster. The multiplier is 1 divided by the total leakage: halve the
          leakage and the multiplier doubles.
        </p>
        <p className="pg-try">
          Try this. On the Textbook setting the multiplier is 5. Add a 20% tax, so leakage becomes
          (1 − 0.8) × 0.8 + 0.2. Work out the new multiplier by hand, then check.
        </p>
      </div>
    </section>
  );
}
