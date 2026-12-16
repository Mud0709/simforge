"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import {
  type Economy,
  halfLife,
  lambda,
  outputOf,
  stepK,
  steadyConsumption,
  steadyK,
} from "@/lib/economy/solowModel";
import { formatSig } from "@/lib/format";
import { PgKnob } from "./PgKnob";

type Vals = { s: number; delta: number; n: number; alpha: number };

const G = 0.02; // technology growth, fixed on this page
const DEFAULTS: Vals = { s: 0.25, delta: 0.05, n: 0.01, alpha: 0.3 };
const YEARS = 100;
const SECONDS_PER_YEAR = 0.1;

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Low saver",
    text: "A country that invests little ends up with little capital.",
    v: { ...DEFAULTS, s: 0.1 },
  },
  {
    name: "High saver",
    text: "More saving builds more capital, but each extra bit adds less.",
    v: { ...DEFAULTS, s: 0.5 },
  },
  {
    name: "Golden rule",
    text: "The saving rate that leaves the most to consume in the long run.",
    v: { ...DEFAULTS, s: DEFAULTS.alpha },
  },
  {
    name: "Fast-growing population",
    text: "Each worker gets less capital, so the steady state falls.",
    v: { ...DEFAULTS, n: 0.045 },
  },
];

const INK = "#18203a";
const GOLD = "#d99a2b"; // saving (investment)
const TEAL = "#2f7f86"; // break-even
const WINDOW = "#ffd58a";

const econ = (v: Vals): Economy => ({ alpha: v.alpha, delta: v.delta, n: v.n, g: G });

/** Capital per effective worker over the 100 years, from the same start as the animation. */
function pathOf(v: Vals): number[] {
  const e = econ(v);
  let k = 0.15 * steadyK(e, v.s);
  const out = [k];
  for (let t = 0; t < YEARS; t++) {
    k = stepK(e, v.s, k);
    out.push(k);
  }
  return out;
}

/** A small fixed-seed random generator, so the lit windows are the same on every visit. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

/** A preset's century as a tiny skyline: one bar per year, all presets on one height scale. */
function MiniSkyline({ path, top }: { path: number[]; top: number }) {
  const w = 120;
  const h = 44;
  const bw = w / path.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {path.map((k, t) => {
        // rounded: server and browser maths can differ in the last digit (hydration)
        const bh = Math.round((k / top) * h * 100) / 100;
        const x = Math.round(t * bw * 100) / 100;
        return <rect key={t} x={x} y={h - bh} width={1.4} height={bh} />;
      })}
    </svg>
  );
}

/**
 * The top of the Solow page, set as a city at dawn: every year adds one building, as tall as the
 * capital per effective worker that year, so the skyline is the capital path and its level top is
 * the steady state. Below it, the classic Solow diagram: saving (gold curve) against break-even
 * (teal line), with the dot walking to the crossing. Both use `solowModel.ts`, the same
 * recurrence as the exact lab below.
 */
export function SolowPlayground({ intro }: { intro?: ReactNode } = {}) {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const vRef = useRef(v);
  const stage = useRef<HTMLCanvasElement>(null);
  const path = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, k: 0, year: 0, hist: [] as number[], paused: false, restart: true });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    vRef.current = v;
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
    const SANS = getComputedStyle(pcv).fontFamily;
    const rnd = seeded(5);
    const lit = Array.from({ length: (YEARS + 1) * 40 }, () => rnd() < 0.32);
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
      const e = econ(p);
      const kStar = steadyK(e, p.s);
      if (s.restart) {
        s.k = 0.15 * kStar;
        s.year = 0;
        s.hist = [s.k];
        s.restart = false;
        s.now = 0;
      }
      if (!s.paused) {
        s.now += Math.min(0.05, (nowMs - last) / 1000);
        while (s.now >= SECONDS_PER_YEAR) {
          s.now -= SECONDS_PER_YEAR;
          if (s.year >= YEARS + 10) {
            s.restart = true;
            break;
          }
          if (s.year < YEARS) {
            s.k = stepK(e, p.s, s.k);
            s.hist.push(s.k);
          }
          s.year++;
        }
      }
      last = nowMs;

      // the city at dawn: one building per year, its height the capital that year
      const B = fit(pcv);
      px.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
      const sky = px.createLinearGradient(0, 0, 0, B.h);
      sky.addColorStop(0, "#1f2d4d");
      sky.addColorStop(0.45, "#55597a");
      sky.addColorStop(0.72, "#c98b7a");
      sky.addColorStop(0.9, "#efc39a");
      sky.addColorStop(1, "#f6dcc0");
      px.fillStyle = sky;
      px.fillRect(0, 0, B.w, B.h);
      const ground = B.h - 34;
      const left = Math.max(24, B.w * 0.04);
      const right = B.w - left;
      const top = B.h * (B.w < 760 ? 0.2 : 0.56);
      const qy = Math.max(kStar, ...s.hist) * 1.08;
      const QY = (kk: number) => ground - ((ground - top) * kk) / qy;
      const bw = (right - left) / (YEARS + 1);
      s.hist.forEach((kk, t) => {
        const x = left + t * bw;
        const y = QY(kk);
        px.fillStyle = t === s.hist.length - 1 ? "#2a3866" : INK;
        px.fillRect(x + 0.5, y, Math.max(1, bw - 1), ground - y);
        // lit windows, two columns where the building is wide enough
        if (bw >= 5) {
          px.fillStyle = WINDOW;
          const rows = Math.floor((ground - y - 6) / 7);
          for (let r = 0; r < rows && r < 40; r++) {
            if (!lit[t * 40 + r]) continue;
            px.fillRect(x + bw * 0.25, y + 5 + r * 7, Math.max(1, bw * 0.18), 3);
            if (lit[(t * 40 + r + 7) % lit.length])
              px.fillRect(x + bw * 0.58, y + 5 + r * 7, Math.max(1, bw * 0.18), 3);
          }
        }
      });
      px.fillStyle = INK;
      px.fillRect(0, ground, B.w, B.h - ground);
      // the steady state: a fine line the roofs rise towards
      px.setLineDash([3, 6]);
      px.strokeStyle = "rgba(255,240,220,.85)";
      px.lineWidth = 1;
      px.beginPath();
      px.moveTo(left, QY(kStar));
      px.lineTo(right, QY(kStar));
      px.stroke();
      px.setLineDash([]);
      px.fillStyle = "rgba(255,240,220,.95)";
      px.font = `500 13px ${SANS}`;
      px.textAlign = "right";
      px.fillText("steady state", right, QY(kStar) - 8);
      px.textAlign = "left";
      px.fillStyle = "rgba(255,240,220,.8)";
      for (const t of [0, 25, 50, 75, 100]) {
        px.textAlign = t === 100 ? "right" : "left";
        px.fillText(
          t === 0 || t === 100 ? `year ${t}` : String(t),
          t === 100 ? right : left + t * bw,
          ground + 22,
        );
      }
      px.textAlign = "left";

      // the Solow diagram, on the white page under the city
      const A = fit(scv);
      sx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      sx.clearRect(0, 0, A.w, A.h);
      const padL = 44;
      const padR = 16;
      const padT = 28;
      const padB = 40;
      const xmax = kStar * 1.6;
      const lam = lambda(e);
      const ymax = Math.max(p.s * Math.pow(xmax, p.alpha), lam * xmax * 0.55) * 1.1;
      const X = (k: number) => padL + ((A.w - padL - padR) * k) / xmax;
      const Y = (y: number) => A.h - padB - ((A.h - padT - padB) * y) / ymax;
      sx.strokeStyle = INK;
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(padL, padT);
      sx.lineTo(padL, A.h - padB);
      sx.lineTo(A.w - padR, A.h - padB);
      sx.stroke();
      sx.fillStyle = INK;
      sx.font = `500 12px ${SANS}`;
      sx.textAlign = "right";
      sx.fillText("capital per worker, k", A.w - padR, A.h - padB + 30);
      sx.textAlign = "left";
      sx.fillText("per effective worker, per year", padL - 40, padT - 12);
      const inv = (k: number) => p.s * Math.pow(k, p.alpha);
      sx.save();
      sx.beginPath();
      sx.rect(padL, padT - 4, A.w - padL - padR, A.h - padT - padB + 4);
      sx.clip();
      sx.strokeStyle = GOLD;
      sx.lineWidth = 3;
      sx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const k = (xmax * i) / 160;
        if (i === 0) sx.moveTo(X(k), Y(inv(k)));
        else sx.lineTo(X(k), Y(inv(k)));
      }
      sx.stroke();
      sx.strokeStyle = TEAL;
      sx.beginPath();
      sx.moveTo(X(0), Y(0));
      sx.lineTo(X(xmax), Y(lam * xmax));
      sx.stroke();
      sx.restore();
      sx.setLineDash([3, 5]);
      sx.strokeStyle = INK;
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(X(kStar), Y(lam * kStar));
      sx.lineTo(X(kStar), A.h - padB);
      sx.stroke();
      sx.setLineDash([]);
      sx.fillStyle = INK;
      sx.fillText("steady state", X(kStar) - 34, A.h - padB + 16);
      sx.font = `700 13px ${SANS}`;
      sx.fillStyle = GOLD;
      sx.fillText("saving (investment)", X(xmax * 0.12), Y(inv(xmax * 0.12)) - 14);
      sx.fillStyle = TEAL;
      const brk = "break-even: depreciation plus dilution from population and technology growth";
      const bwid = sx.measureText(brk).width;
      sx.fillText(
        A.w < 700 ? "break-even" : brk,
        Math.min(X(xmax * 0.5), A.w - padR - (A.w < 700 ? 80 : bwid)),
        Y(lam * xmax * 0.5) + 24,
      );
      const k = s.k;
      sx.strokeStyle = INK;
      sx.lineWidth = 4;
      sx.beginPath();
      sx.moveTo(X(k), Y(inv(k)));
      sx.lineTo(X(k), Y(lam * k));
      sx.stroke();
      sx.fillStyle = INK;
      sx.beginPath();
      sx.arc(X(k), Y(inv(k)), 6, 0, 7);
      sx.fill();
      sx.font = `700 14px ${SANS}`;
      sx.fillText(`year ${s.year}`, padL + 10, padT + 12);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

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
      id={`sp-${key}`}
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
  const e = econ(v);
  const kStar = steadyK(e, v.s);
  const yStar = outputOf(e, kStar);
  const cStar = steadyConsumption(e, v.s);
  const presetPaths = useMemo(() => SETS.map((s) => pathOf(s.v)), []);
  const presetTop = Math.max(...presetPaths.flat());
  return (
    <section className="pg city" aria-label="Interactive growth model" data-testid="playground">
      <div className="city-hero">
        <canvas
          ref={path}
          className="city-canvas"
          role="img"
          aria-label="Capital per worker over 100 years, drawn as a skyline: one building per year, rising fast at first and then levelling off at the steady state."
        />
        {intro && <div className="city-intro">{intro}</div>}
        <div className="city-actions">
          <button type="button" className="pg-primary" onClick={() => (sim.current.restart = true)}>
            Start again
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

      <h3 className="city-h">Capital over the years</h3>
      <p className="city-caption">
        Each building is one year, as tall as the capital per effective worker that year. The city
        grows fast while capital is scarce, then its roofline levels off at the steady state.
      </p>

      <div className="city-split">
        <div className="city-diagram">
          <canvas
            ref={stage}
            style={{ height: 380, width: "100%", display: "block" }}
            role="img"
            aria-label="The Solow diagram. A curve for saving and a straight line for break-even investment cross at the steady state. A dot walks along the curve towards the crossing, year by year."
          />
        </div>
        <div className="city-settle" aria-live="polite">
          <p className="city-settle-head">Where it settles, each per effective worker</p>
          <dl>
            <div>
              <dt>capital</dt>
              <dd>{formatSig(kStar, 3)}</dd>
            </div>
            <div>
              <dt>output</dt>
              <dd>{formatSig(yStar, 3)}</dd>
            </div>
            <div>
              <dt>consumption</dt>
              <dd>{formatSig(cStar, 3)}</dd>
            </div>
          </dl>
          <p>
            <span className="sr-only">
              Where it settles: capital {formatSig(kStar, 3)}, output {formatSig(yStar, 3)},
              consumption {formatSig(cStar, 3)} each per effective worker.{" "}
            </span>
            Convergence is slow: the economy closes half of its remaining distance to the steady
            state about every {formatSig(halfLife(e), 2)} years.
          </p>
        </div>
      </div>
      <p className="pg-note">
        The economy starts with little capital. Watch the dot: while the gold curve is above the
        teal line, capital is growing, by roughly the length of the dark bar each year. The steady
        state is the level where the two lines meet and capital stops changing. An effective worker
        is one worker multiplied by the technology level; technology grows 2% a year here, so all
        values are per effective worker. Time moves in annual steps.
      </p>

      <h3 className="city-h">Try these settings</h3>
      <div className="city-sets">
        {SETS.map((s, i) => {
          const on =
            s.v.s === v.s && s.v.delta === v.delta && s.v.n === v.n && s.v.alpha === v.alpha;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
              <MiniSkyline path={presetPaths[i]!} top={presetTop} />
              <b>{s.name}</b>
              <span>{s.text}</span>
            </button>
          );
        })}
      </div>

      <h3 className="city-h">What changes the steady state</h3>
      <div className="pg-knobs pg-knobs-4 city-knobs">
        {knob(
          "s",
          "k",
          "Saving rate",
          "",
          0.02,
          0.8,
          0.01,
          "The share of output that is invested.",
        )}
        {knob(
          "delta",
          "m",
          "Capital lost to depreciation",
          "per year",
          0.01,
          0.2,
          0.005,
          "The share of machines and buildings that wears out each year.",
        )}
        {knob(
          "n",
          "m",
          "Growth of the workforce",
          "per year",
          -0.005,
          0.06,
          0.0025,
          "More workers means less capital for each one.",
        )}
        {knob(
          "alpha",
          "b",
          "Capital's share of national income",
          "",
          0.1,
          0.6,
          0.01,
          "The share of income paid to owners of capital. A bigger share means diminishing returns set in more slowly.",
        )}
      </div>

      <div className="city-essay">
        <h3 className="city-h">Why capital per worker levels off</h3>
        <p>
          When capital is low, an extra machine adds a lot of output, so saving outruns break-even
          and capital rises. As capital piles up, each extra unit adds less (diminishing returns),
          while break-even grows in a straight line. The two meet at the steady state, and above
          that point capital would fall. A higher saving rate lifts the steady state but not the
          long-run growth rate: output per person keeps rising only at the rate technology improves
          (here 2% a year). Consumption is highest at the golden rule, where the saving rate equals
          capital&apos;s share of income; saving more than that leaves less to consume.
        </p>
        <p className="pg-try">
          Try this. Set the saving rate to 0.6. Does steady-state consumption go up or down? Predict
          it, then compare with the Golden rule setting.
        </p>
      </div>
    </section>
  );
}
