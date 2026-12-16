"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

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

const BOARD = "#141b24";
const AMBER = "#ffc23d";
const WHITE = "#eef1f4";
const DIM = "rgba(238,241,244,0.45)";
const GREEN = "#7fd1a0";
const RED = "#ff8a73";

/** One line of a split-flap board: every character on its own tile; a tile flips when it changes. */
function Flap({ text, width }: { text: string; width: number }) {
  const chars = text.toUpperCase().padEnd(width, " ").slice(0, width).split("");
  return (
    <span className="flap" aria-hidden="true">
      {chars.map((c, i) => (
        <span key={`${i}-${c}`} className="flap-c">
          {c === " " ? " " : c}
        </span>
      ))}
    </span>
  );
}

const signed = (x: number) => `${x >= 0 ? "+" : "−"}${formatSig(Math.abs(x), 2)}%`;

/**
 * The top of the AD-AS page, set as a station departure board: the board reads out the period,
 * the output gap and the price level as the shock plays out, beside the AD-AS diagram drawn in
 * the board's colours (`adAsModel.ts`, the same recurrence as the exact lab below). Aggregate
 * demand (AD) slopes down, short-run aggregate supply (SRAS) slopes up and moves up as prices
 * from last period are built into this period's expectations, and long-run aggregate supply
 * (LRAS) is vertical.
 */
export function AdAsPlayground({ intro }: { intro?: ReactNode } = {}) {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const path = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, paused: false });
  const [paused, setPaused] = useState(false);
  const [period, setPeriod] = useState(0);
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
    const SANS = getComputedStyle(scv).fontFamily;
    let raf = 0;
    let last = performance.now();
    let shownPeriod = -1;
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
      if (t !== shownPeriod) {
        shownPeriod = t;
        setPeriod(t);
      }
      const cur = path_[t]!;
      const prev = path_[Math.max(0, t - 1)]!;
      // the diagram, in the board's colours
      const A = fit(scv);
      sx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      sx.clearRect(0, 0, A.w, A.h);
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
      // a fine dot grid, like the holes of an LED board
      sx.fillStyle = "rgba(238,241,244,0.07)";
      for (let gx = pad; gx <= A.w - pad; gx += 16)
        for (let gy = pad; gy <= A.h - pad; gy += 16) sx.fillRect(gx, gy, 1.5, 1.5);
      sx.strokeStyle = DIM;
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(X(-R), Y(0));
      sx.lineTo(X(R), Y(0));
      sx.stroke();
      sx.fillStyle = DIM;
      sx.font = `500 14px ${SANS}`;
      sx.textAlign = "right";
      sx.fillText("output gap (% of potential)", X(R), Y(0) + 20);
      sx.fillText("price level (% change from start)", X(0) - 10, Y(R) + 4);
      sx.textAlign = "left";
      sx.strokeStyle = WHITE;
      sx.lineWidth = 2;
      sx.setLineDash([6, 6]);
      sx.beginPath();
      sx.moveTo(X(0), Y(-R));
      sx.lineTo(X(0), Y(R));
      sx.stroke();
      sx.setLineDash([]);
      sx.fillStyle = WHITE;
      sx.font = `700 15px ${SANS}`;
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
      line((x) => -x / p.eta, "rgba(127,209,255,.35)", 1.5, [3, 5]);
      line((x) => p.kappa * x, "rgba(255,194,61,.35)", 1.5, [3, 5]);
      const ad = (x: number) => cur.m + (cur.d - x) / p.eta;
      const sras = (x: number) => prev.p + p.kappa * x + cur.s;
      line(ad, "#7fd1ff", 3, []);
      line(sras, AMBER, 3, []);
      sx.font = `700 15px ${SANS}`;
      sx.fillStyle = "#7fd1ff";
      sx.fillText("AD", X(-R * 0.5), Y(ad(-R * 0.5)) - 10);
      sx.fillStyle = AMBER;
      sx.fillText("SRAS", X(R * 0.74), Y(sras(R * 0.74)) - 10);
      sx.fillStyle = WHITE;
      sx.beginPath();
      sx.arc(X(cur.x), Y(cur.p), 7, 0, 7);
      sx.fill();
      sx.fillStyle = DIM;
      sx.font = `500 13px ${SANS}`;
      sx.fillText("dashed: AD and SRAS before the shock", pad, A.h - 8);
      // the paths over time, as a strip under the board
      const B = fit(pcv);
      px.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
      px.clearRect(0, 0, B.w, B.h);
      const qL = 40;
      const qB = 26;
      const qT = 16;
      const qm = Math.max(1, ...path_.map((q) => Math.max(Math.abs(q.x), Math.abs(q.p)))) * 1.2;
      const QX = (k: number) => qL + ((B.w - qL - 24) * k) / PERIODS;
      const QY = (y: number) => qT + ((B.h - qT - qB) / 2) * (1 - y / qm);
      px.strokeStyle = DIM;
      px.lineWidth = 1;
      px.beginPath();
      px.moveTo(qL, QY(0));
      px.lineTo(B.w - 24, QY(0));
      px.stroke();
      px.fillStyle = DIM;
      px.font = `500 13px ${SANS}`;
      for (const k of [0, 5, 10, 15, 20]) px.fillText(String(k), QX(k) - 4, B.h - 6);
      px.textAlign = "right";
      px.fillText("period", B.w - 24, B.h - 6);
      px.fillText("0", qL - 8, QY(0) + 4);
      px.textAlign = "left";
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
        px.font = `700 14px ${SANS}`;
        const y1 = path_[Math.min(PERIODS, 6)]![key];
        px.fillText(label, QX(6) + 6, QY(y1) + (key === "x" ? 18 : -10));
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
  const now = path_[Math.min(PERIODS, period)]!;
  const status =
    period === 0
      ? "before shock"
      : Math.abs(now.x) < 0.05
        ? "at potential"
        : now.x > 0
          ? "above potential"
          : "below potential";
  return (
    <section className="pg board" aria-label="Interactive AD-AS diagram" data-testid="playground">
      <div className="board-hero">
        <div className="board-left">
          {intro && <div className="board-intro">{intro}</div>}
          <div className="presets board-tabs" role="radiogroup" aria-label="What hits the economy">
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
          <dl className="board-rows">
            <div>
              <dt>Period</dt>
              <dd>
                <Flap text={String(period).padStart(2, "0")} width={2} />
              </dd>
            </div>
            <div>
              <dt>Output gap</dt>
              <dd>
                <Flap text={signed(now.x)} width={6} />
              </dd>
            </div>
            <div>
              <dt>Price level</dt>
              <dd>
                <Flap text={signed(now.p)} width={6} />
              </dd>
            </div>
            <div>
              <dt>Output</dt>
              <dd>
                <Flap text={status} width={15} />
              </dd>
            </div>
          </dl>
          <p className="sr-only" aria-live="off">
            Period {period}: output gap {signed(now.x)}, price level {signed(now.p)}, output{" "}
            {status}.
          </p>
          <div className="board-actions">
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
        <div className="board-right">
          <canvas
            ref={stage}
            className="board-canvas"
            role="img"
            aria-label="An AD-AS diagram. After the shock, the AD or SRAS curve moves and the economy's dot moves along it, period by period, back to the vertical long-run supply line."
          />
        </div>
        <div className="board-strip">
          <h3>Output and prices over time</h3>
          <canvas
            ref={path}
            style={{ height: 170, width: "100%", display: "block" }}
            role="img"
            aria-label="Output and the price level over twenty periods after the shock."
          />
        </div>
      </div>

      <p className="board-what" aria-live="polite">
        <b>{what}</b>{" "}
        {v.kind === "cost"
          ? ""
          : `The output gap halves about every ${formatSig(halfLife(e), 2)} periods.`}
      </p>
      <p className="pg-note">
        Each period, short-run aggregate supply (SRAS) starts from last period&apos;s price level
        and slopes up. Only once prices and wages have adjusted does output return to potential, on
        the vertical long-run aggregate supply (LRAS) line. Money and policy stay fixed after the
        shock. Output is the output gap: % above or below potential. Prices are the % change from
        the start.
      </p>

      <h3>Try these settings</h3>
      <div className="board-sets">
        {SETS.map((s) => {
          const on =
            s.v.kind === v.kind &&
            s.v.size === v.size &&
            s.v.eta === v.eta &&
            s.v.kappa === v.kappa;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
              <b>{s.name}</b>
              <span>{s.text}</span>
            </button>
          );
        })}
      </div>

      <h3>What changes the adjustment</h3>
      <div className="pg-knobs board-knobs">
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
