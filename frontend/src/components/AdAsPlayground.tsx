"use client";

import { useEffect, useRef, useState } from "react";

import { type ShockKind, halfLife, simulate } from "@/lib/economy/adAsModel";
import { formatSig } from "@/lib/format";
import { PgKnob } from "./PgKnob";

type Vals = { kind: ShockKind; size: number; eta: number; kappa: number };

const DEFAULTS: Vals = { kind: "demand", size: 3, eta: 1, kappa: 0.5 };
const PERIODS = 20;
const SECONDS_PER_PERIOD = 1;

const KINDS: [ShockKind, string][] = [
  ["demand", "Demand rises (permanent)"],
  ["money", "Money supply rises (permanent)"],
  ["cost", "Costs jump (one period only)"],
];

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Spending boom",
    text: "Households and firms want to buy 3% more at every price.",
    v: { ...DEFAULTS },
  },
  {
    name: "Central bank loosens",
    text: "More money. Output cannot stay above potential, so in the long run only prices rise (money neutrality).",
    v: { ...DEFAULTS, kind: "money" },
  },
  {
    name: "Oil price shock",
    text: "Costs jump once. Output falls while prices rise, then both recover.",
    v: { ...DEFAULTS, kind: "cost", size: 3 },
  },
  {
    name: "Sticky prices",
    text: "Prices respond little to output, so the adjustment takes long.",
    v: { ...DEFAULTS, kappa: 0.15 },
  },
];

const CREAM = "#f4ecd8";
const OCHRE = "#d9a649";
const BLUE = "#7ba7c2";
const GREEN = "#9cc27a";
const RED = "#d9776a";
/** A gap after the shock, in words: tiny gaps (under 0.05%) read as back where they started. */
const gap = (z: number, pron = "it") =>
  Math.abs(z) < 0.05 ? `back where ${pron} started` : `${z > 0 ? "+" : ""}${formatSig(z, 2)}%`;
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

/**
 * The top of the AD-AS page: a shock hits the economy and the diagram plays out period by
 * period (`adAsModel.ts`, the same recurrence as the exact lab below). Aggregate demand (AD) slopes
 * down, short-run aggregate supply (SRAS) slopes up and moves up as prices from last period are
 * built into this period's expectations, and long-run aggregate supply (LRAS) is vertical.
 */
export function AdAsPlayground() {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const path = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, paused: false });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    vRef.current = v;
    sim.current.now = 0;
  }, [v]);

  useEffect(() => {
    const sc = stage.current;
    const pc = path.current;
    if (!sc || !pc) return;
    const s0 = sc.getContext("2d");
    const p0 = pc.getContext("2d");
    if (!s0 || !p0) return;
    const scv: HTMLCanvasElement = sc;
    const pcv: HTMLCanvasElement = pc;
    const sx: CanvasRenderingContext2D = s0;
    const px: CanvasRenderingContext2D = p0;
    let raf = 0;
    let last = performance.now();
    function fit(c: HTMLCanvasElement) {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      return { dpr, w, h };
    }
    function frame(nowMs: number) {
      const s = sim.current;
      const p = vRef.current;
      if (!s.paused) {
        s.now += Math.min(0.05, (nowMs - last) / 1000);
        if (s.now > (PERIODS + 3) * SECONDS_PER_PERIOD) s.now = 0;
      }
      last = nowMs;
      const e = { eta: p.eta, kappa: p.kappa };
      const path_ = simulate(e, p.kind, p.size, PERIODS);
      const t = Math.min(PERIODS, Math.floor(s.now / SECONDS_PER_PERIOD));
      const cur = path_[t]!;
      const prev = path_[Math.max(0, t - 1)]!;
      // the diagram
      const A = fit(scv);
      sx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      sx.fillStyle = "#26332f";
      sx.fillRect(0, 0, A.w, A.h);
      let ext = 1;
      for (const q of path_)
        ext = Math.max(ext, Math.abs(q.x), Math.abs(q.p), Math.abs(q.d), Math.abs(q.m));
      const R = ext * 1.5;
      const pad = 36;
      const sideX = A.w - 2 * pad;
      const sideY = A.h - 2 * pad;
      const cx = A.w / 2;
      const cy = A.h / 2;
      const X = (x: number) => cx + (x / R) * (sideX / 2);
      const Y = (y: number) => cy - (y / R) * (sideY / 2);
      sx.strokeStyle = "rgba(244,236,216,.55)";
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(X(-R), Y(0));
      sx.lineTo(X(R), Y(0));
      sx.stroke();
      sx.fillStyle = "rgba(244,236,216,.8)";
      sx.font = `12px ${SANS}`;
      sx.fillText("output gap (% of potential)", X(R) - 160, Y(0) + 18);
      sx.fillText("price level (% change from start)", X(0) - 200, Y(R) + 4);
      // LRAS
      sx.strokeStyle = CREAM;
      sx.lineWidth = 2.5;
      sx.beginPath();
      sx.moveTo(X(0), Y(-R));
      sx.lineTo(X(0), Y(R));
      sx.stroke();
      sx.fillStyle = CREAM;
      sx.font = `600 13px ${SANS}`;
      sx.fillText("LRAS", X(0) + 8, Y(-R) - 4);
      const line = (f: (x: number) => number, color: string, width: number, dash: number[]) => {
        sx.setLineDash(dash);
        sx.strokeStyle = color;
        sx.lineWidth = width;
        sx.beginPath();
        let started = false;
        for (let i = 0; i <= 100; i++) {
          const x = -R + (2 * R * i) / 100;
          const y = f(x);
          if (Math.abs(y) > R) {
            started = false;
            continue;
          }
          if (!started) {
            sx.moveTo(X(x), Y(y));
            started = true;
          } else sx.lineTo(X(x), Y(y));
        }
        sx.stroke();
        sx.setLineDash([]);
      };
      // baseline curves (faint), then this period's
      line((x) => -x / p.eta, "rgba(123,167,194,.6)", 1.5, [4, 5]);
      line((x) => p.kappa * x, "rgba(217,166,73,.6)", 1.5, [4, 5]);
      const ad = (x: number) => cur.m + (cur.d - x) / p.eta;
      const sras = (x: number) => prev.p + p.kappa * x + cur.s;
      line(ad, BLUE, 3, []);
      line(sras, OCHRE, 3, []);
      sx.font = `600 13px ${SANS}`;
      sx.fillStyle = BLUE;
      sx.fillText("AD", X(-R * 0.5), Y(ad(-R * 0.5)) - 8);
      sx.fillStyle = OCHRE;
      sx.fillText("SRAS", X(R * 0.78), Y(sras(R * 0.78)) - 8);
      sx.fillStyle = CREAM;
      sx.beginPath();
      sx.arc(X(cur.x), Y(cur.p), 6, 0, 7);
      sx.fill();
      sx.font = `13px ${SANS}`;
      sx.fillText(`period ${t}`, 14, 22);
      sx.fillStyle = "rgba(244,236,216,.6)";
      sx.font = `12px ${SANS}`;
      sx.fillText("dashed: AD and SRAS before the shock", 14, 40);
      // the paths over time
      const B = fit(pcv);
      px.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
      px.fillStyle = "#26332f";
      px.fillRect(0, 0, B.w, B.h);
      const qL = 56;
      const qB = 26;
      const qT = 16;
      const qm = Math.max(1, ...path_.map((q) => Math.max(Math.abs(q.x), Math.abs(q.p)))) * 1.2;
      const QX = (k: number) => qL + ((B.w - qL - 24) * k) / PERIODS;
      const QY = (y: number) => qT + ((B.h - qT - qB) / 2) * (1 - y / qm);
      px.strokeStyle = "rgba(244,236,216,.5)";
      px.lineWidth = 1;
      px.beginPath();
      px.moveTo(qL, QY(0));
      px.lineTo(B.w - 24, QY(0));
      px.stroke();
      px.fillStyle = "rgba(244,236,216,.8)";
      px.font = `12px ${SANS}`;
      for (const k of [0, 5, 10, 15, 20]) px.fillText(String(k), QX(k) - 4, B.h - 8);
      px.fillText("period", B.w - 110, B.h - 8);
      px.fillText("0", qL - 14, QY(0) + 4);
      for (const [key, color, label] of [
        ["x", GREEN, "output gap"],
        ["p", RED, "price level"],
      ] as const) {
        px.strokeStyle = color;
        px.lineWidth = 2.5;
        px.beginPath();
        for (let k = 0; k <= t; k++) {
          const y = path_[k]![key];
          if (k === 0) px.moveTo(QX(k), QY(y));
          else px.lineTo(QX(k), QY(y));
        }
        px.stroke();
        px.fillStyle = color;
        px.font = `600 12px ${SANS}`;
        const y1 = path_[Math.min(PERIODS, 6)]![key];
        px.fillText(label, QX(6) + 6, QY(y1) + (key === "x" ? 16 : -8));
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const knob = (
    key: "size" | "eta" | "kappa",
    tone: "k" | "m" | "b",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    help: string,
  ) => (
    <PgKnob
      id={`ap-${key}`}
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
  const e = { eta: v.eta, kappa: v.kappa };
  const path_ = simulate(e, v.kind, v.size, PERIODS);
  const first = path_[1]!;
  const longP = v.kind === "demand" ? v.size / v.eta : v.kind === "money" ? v.size : 0;
  const what =
    v.kind === "cost"
      ? `A one-off cost shock of ${formatSig(v.size, 3)}% moves SRAS once. In period 1 output is ${formatSig(Math.abs(first.x), 3)}% ${first.x < 0 ? "below" : "above"} potential and prices are ${formatSig(Math.abs(first.p), 3)}% ${first.p < 0 ? "lower" : "higher"}. With output below potential, prices ease back and, if AD does not change, everything returns to where it began.`
      : `In period 1, output is ${formatSig(Math.abs(first.x), 3)}% ${first.x < 0 ? "below" : "above"} potential and prices are ${formatSig(Math.abs(first.p), 3)}% ${first.p < 0 ? "lower" : "higher"}. Rising prices cut quantity demanded along AD, and firms and workers build the higher prices into their costs, so SRAS shifts up each period, until output is back at potential and prices are ${formatSig(Math.abs(longP), 3)}% ${longP < 0 ? "lower" : "higher"} for good.`;
  return (
    <section className="pg" aria-label="Interactive AD-AS diagram" data-testid="playground">
      <div className="presets" role="radiogroup" aria-label="What hits the economy">
        {KINDS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={v.kind === k}
            onClick={() => setV((d) => ({ ...d, kind: k }))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 420 }}
          role="img"
          aria-label="An AD-AS diagram. After the shock, the AD or SRAS curve moves and the economy's dot moves along it, period by period, back to the vertical long-run supply line."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>{what}</b>{" "}
          {v.kind === "cost"
            ? ""
            : `The output gap halves about every ${formatSig(halfLife(e), 2)} periods.`}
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
        Each period, short-run aggregate supply (SRAS) starts from last period&apos;s price level
        and slopes up. Only once prices and wages have adjusted does output return to potential, on
        the vertical long-run aggregate supply (LRAS) line. Money and policy stay fixed after the
        shock. Output is the output gap: % above or below potential. Prices are the % change from
        the start.
      </p>

      <h3>Output and prices over time</h3>
      <div className="pg-stage">
        <canvas
          ref={path}
          style={{ height: 190 }}
          role="img"
          aria-label="Output and the price level over twenty periods after the shock."
        />
      </div>

      <h3>Four shocks, side by side</h3>
      <p>
        The output gap (green) and the price level (red) over {PERIODS} periods after each shock, as
        gaps from where they started. The faint line is zero. Pick one to run it above.
      </p>
      <div className="pg-row4">
        {SETS.map((s) => {
          const run = simulate({ eta: s.v.eta, kappa: s.v.kappa }, s.v.kind, s.v.size, PERIODS);
          const lim = Math.max(...run.flatMap((q) => [Math.abs(q.x), Math.abs(q.p)]), 0.1);
          const Y = (z: number) => 48 - (z / lim) * 38;
          const X = (t: number) => 8 + (t / PERIODS) * 144;
          const line = (k: "x" | "p") =>
            run
              .map((q, i) => `${i ? "L" : "M"}${X(q.t).toFixed(1)} ${Y(q[k]).toFixed(1)}`)
              .join("");
          const end = run[run.length - 1]!;
          const on =
            s.v.kind === v.kind &&
            s.v.size === v.size &&
            s.v.eta === v.eta &&
            s.v.kappa === v.kappa;
          return (
            <button
              key={s.name}
              type="button"
              aria-pressed={on}
              title={s.text}
              onClick={() => setV(s.v)}
            >
              <svg viewBox="0 0 160 96" aria-hidden="true">
                <path d="M8 48.5H152" stroke={CREAM} strokeOpacity={0.3} />
                <path d={line("x")} fill="none" stroke={GREEN} strokeWidth={1.6} />
                <path d={line("p")} fill="none" stroke={RED} strokeWidth={1.6} />
              </svg>
              <b>{s.name}</b>
              <span>
                After {PERIODS} periods: output {gap(end.x)}, prices {gap(end.p, "they")}.
              </span>
            </button>
          );
        })}
      </div>

      <h3>What changes the adjustment</h3>
      <div className="pg-knobs">
        {knob(
          "size",
          "k",
          "Size of the shock",
          "%",
          -5,
          5,
          0.5,
          "Negative means a fall in demand, money or costs.",
        )}
        {knob(
          "eta",
          "m",
          "How strongly demand reacts to prices (η)",
          "",
          0.3,
          3,
          0.1,
          "A higher η makes the AD curve flatter: the same price rise cuts the quantity demanded by more.",
        )}
        {knob(
          "kappa",
          "b",
          "How strongly prices react to output (κ)",
          "",
          0.1,
          2,
          0.05,
          "κ is the slope of SRAS: a higher κ means extra output pushes prices up more.",
        )}
      </div>

      <h3>Why it returns to potential</h3>
      <p>
        With output above potential, firms and workers see prices rising and build that into what
        they ask for next period, so SRAS shifts up. Each shift pulls output back down. The process
        stops only when output is at potential, which is why the long run is the vertical line. What
        the shock does leave behind is a different price level: for a rise in demand or the money
        supply, higher prices.
      </p>
      <p className="pg-try">
        Try this. Choose &ldquo;Money supply rises&rdquo; and compare the long-run price change with
        the size of the shock. Then choose &ldquo;Demand rises&rdquo;, and check that prices end up
        higher by the shock divided by η.
      </p>
    </section>
  );
}
