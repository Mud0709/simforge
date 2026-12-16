"use client";

import { useEffect, useRef, useState } from "react";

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

const CREAM = "#f4ecd8";
const OCHRE = "#d9a649";
const BLUE = "#7ba7c2";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

/**
 * The top of the multiplier page: the government spends 10 more every period. That becomes
 * income, part is re-spent, and so on round by round. Bars are each round's new spending, the
 * line is the running total, and the dashed line is where it ends up (`multiplierModel.ts`).
 */
export function MultiplierPlayground() {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, paused: false, round: 0 });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    vRef.current = v;
  }, [v]);

  useEffect(() => {
    const c = stage.current;
    if (!c) return;
    const c0 = c.getContext("2d");
    if (!c0) return;
    const cv: HTMLCanvasElement = c;
    const ctx: CanvasRenderingContext2D = c0;
    let raf = 0;
    let last = performance.now();
    function frame(nowMs: number) {
      const s = sim.current;
      if (!s.paused) {
        s.now += Math.min(0.05, (nowMs - last) / 1000);
        s.round = Math.floor(s.now / SECONDS_PER_ROUND);
        if (s.round > ROUNDS + 5) s.now = 0;
      }
      last = nowMs;
      const p = vRef.current;
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#26332f";
      ctx.fillRect(0, 0, w, h);
      const padL = 60;
      const padR = 24;
      const padT = 24;
      const padB = 36;
      const total = G * multiplier(p);
      const ymax = Math.max(total, G) * 1.12;
      const X = (k: number) => padL + ((w - padL - padR) * (k + 0.5)) / ROUNDS;
      const Y = (y: number) => h - padB - ((h - padT - padB) * y) / ymax;
      const bw = ((w - padL - padR) / ROUNDS) * 0.6;
      ctx.strokeStyle = "rgba(244,236,216,.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, padT);
      ctx.lineTo(padL, h - padB);
      ctx.lineTo(w - padR, h - padB);
      ctx.stroke();
      ctx.fillStyle = "rgba(244,236,216,.8)";
      ctx.font = `12px ${SANS}`;
      ctx.fillText("round of spending (0 is the first)", w - padR - 190, h - 2);
      for (let k = 0; k < ROUNDS; k += 2) ctx.fillText(String(k), X(k) - 4, h - padB + 16);
      ctx.fillText("change in real GDP", 6, padT - 8);
      ctx.fillText("0", padL - 14, h - padB + 4);
      ctx.fillText(formatSig(total, 3), 6, Y(total) + 4);
      ctx.fillText("10", padL - 20, Y(G) + 4);
      // where it ends up
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(244,236,216,.6)";
      ctx.beginPath();
      ctx.moveTo(padL, Y(total));
      ctx.lineTo(w - padR, Y(total));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = CREAM;
      ctx.font = `600 13px ${SANS}`;
      ctx.fillText(
        `total change in output: ${G} × ${formatSig(multiplier(p), 3)} = ${formatSig(total, 3)}`,
        padL + 12,
        Y(total) - 8,
      );
      const r = rounds(p, G, ROUNDS);
      const shown = Math.min(ROUNDS, sim.current.round + 1);
      let cum = 0;
      const pts: [number, number][] = [];
      for (let k = 0; k < shown; k++) {
        cum += r[k]!;
        pts.push([X(k), Y(cum)]);
        ctx.fillStyle = OCHRE;
        ctx.fillRect(X(k) - bw / 2, Y(r[k]!), bw, h - padB - Y(r[k]!));
      }
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.fillStyle = CREAM;
      for (const [x, y] of pts) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, 7);
        ctx.fill();
      }
      ctx.font = `12px ${SANS}`;
      ctx.fillStyle = OCHRE;
      ctx.fillText("a one-off 10 alone: its effect fades", X(5), Y(r[5]!) - 16);
      ctx.fillStyle = CREAM;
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
    <section className="pg" aria-label="Interactive multiplier" data-testid="playground">
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 340 }}
          role="img"
          aria-label="Bars show the extra spending in each round, shrinking round by round. A line shows the running total rising towards a dashed line, the long-run change in output."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>
            {valid
              ? `Multiplier ${formatSig(multiplier(v), 3)}: spending 10 more every period raises output by ${formatSig(G * multiplier(v), 3)} in the end.`
              : "With these settings all of each extra unit is re-spent, so there is no limit. Lower the propensity to consume, or raise tax or imports."}
          </b>{" "}
          {valid
            ? `Each round of spending is ${pct(b)} of the round before (the share spent on domestic output).`
            : ""}
        </span>
        <span className="pg-sp" />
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
      <p className="pg-note">
        Two cases share one picture. Bars: the government spends an extra 10 once. That 10 is income
        for someone, who spends part of it, which is income for someone else, so the effect on
        output in each later period is a fixed share of the one before and fades to zero. Line: the
        government spends an extra 10 every period. Each period&apos;s 10 adds its own fading bar,
        so output is the running total of the bars, and it settles higher by 10 × the multiplier.
      </p>

      <h3>Where an extra unit of income goes</h3>
      <div
        className="mp-split"
        role="img"
        aria-label={`Of each extra unit of income, ${pct(b)} is re-spent at home, ${pct(l.saved)} is saved, ${pct(l.taxed)} is taxed and ${pct(l.imported)} is spent on imports.`}
      >
        <span style={{ flex: Math.max(b, 0), background: BLUE }}>
          spent on domestic output {pct(b)}
        </span>
        <span style={{ flex: l.saved, background: OCHRE }}>saved (MPS) {pct(l.saved)}</span>
        <span style={{ flex: l.taxed, background: "#c9604f" }}>taxed {pct(l.taxed)}</span>
        <span style={{ flex: l.imported, background: "#b8b2a4" }}>imports {pct(l.imported)}</span>
      </div>
      <p className="pg-note">
        Saving, tax and imports are the three leakages (withdrawals). Leakage = MPS × (1 − tax rate)
        + tax rate + MPM = {pct(l.saved)} + {pct(l.taxed)} + {pct(l.imported)} ={" "}
        {pct(withdrawal(v))}. The multiplier is 1 ÷ {formatSig(withdrawal(v), 3)} ={" "}
        {formatSig(multiplier(v), 3)}.
      </p>

      <h3>Four economies, the same 10 of new spending</h3>
      <p>
        Each strip is one economy. Its pieces are the rounds of re-spending, from the first 10 on
        the left to ever smaller rounds on the right, and the strip&apos;s full length is the total
        rise in output. Pick one to run it.
      </p>
      <div className="pg-ladders">
        {SETS.map((s) => {
          // enough rounds that what is left over is under 0.5% of the total
          const b = respent(s.v);
          const r = rounds(
            s.v,
            G,
            b > 0 ? Math.min(200, Math.ceil(Math.log(0.005) / Math.log(b))) : 1,
          );
          const total = G * multiplier(s.v);
          const most = Math.max(...SETS.map((x) => G * multiplier(x.v)));
          const on = s.v.mpc === v.mpc && s.v.tax === v.tax && s.v.imports === v.imports;
          return (
            <button
              key={s.name}
              type="button"
              aria-pressed={on}
              title={s.text}
              onClick={() => setV(s.v)}
            >
              <span className="pg-ladder-name">
                <b>{s.name}</b> multiplier {formatSig(multiplier(s.v), 3)}
              </span>
              <span className="pg-ladder" style={{ width: `${(total / most) * 100}%` }}>
                {r.map((x, i) => (
                  <i key={i} style={{ flex: x }} />
                ))}
              </span>
              <span className="pg-ladder-total">+{formatSig(total, 3)}</span>
            </button>
          );
        })}
      </div>

      <h3>What changes the multiplier</h3>
      <div className="pg-knobs">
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

      <h3>Why a small leak matters</h3>
      <p>
        A leak does not just remove its share once. It removes that share in every round, so the
        later rounds shrink faster. The multiplier is 1 divided by the total leakage: halve the
        leakage and the multiplier doubles.
      </p>
      <p className="pg-try">
        Try this. On the Textbook setting the multiplier is 5. Add a 20% tax, so leakage becomes (1
        − 0.8) × 0.8 + 0.2. Work out the new multiplier by hand, then check.
      </p>
    </section>
  );
}
