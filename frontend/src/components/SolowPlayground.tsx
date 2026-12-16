"use client";

import { useEffect, useRef, useState } from "react";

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

const CREAM = "#f4ecd8";
const OCHRE = "#d9a649";
const BLUE = "#7ba7c2";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

const econ = (v: Vals): Economy => ({ alpha: v.alpha, delta: v.delta, n: v.n, g: G });

const RATES = Array.from({ length: 18 }, (_, i) => Math.round((i + 1) * 5) / 100); // 0.05 to 0.9

/**
 * Steady-state consumption per effective worker at each saving rate, as a row of bars. The
 * tallest is the golden rule, at a saving rate equal to capital's share of income.
 */
function SavingBars({ v, onPick }: { v: Vals; onPick: (s: number) => void }) {
  const e = econ(v);
  const cs = RATES.map((r) => steadyConsumption(e, r));
  const top = Math.max(...cs);
  const best = RATES[cs.indexOf(top)]!;
  return (
    <div className="pg-bars" role="group" aria-label="Long-run consumption at each saving rate">
      {RATES.map((r, i) => {
        const on = Math.abs(v.s - r) < 1e-9;
        return (
          <button
            key={r}
            type="button"
            aria-pressed={on}
            aria-label={`Saving rate ${r}: consumption ${formatSig(cs[i]!, 3)}`}
            className={r === best ? "best" : undefined}
            onClick={() => onPick(r)}
          >
            <span style={{ height: `${(cs[i]! / top) * 100}%` }} />
            <small>{i % 3 === 2 ? r : ""}</small>
          </button>
        );
      })}
      <p>
        Tallest at a saving rate of {best}, with consumption {formatSig(top, 3)}. Capital&apos;s
        share of income is {v.alpha}.
      </p>
    </div>
  );
}

/**
 * The top of the Solow page: the classic diagram. Saving builds capital (ochre curve); growth
 * and wear-out use capital up (blue line). Where they cross is the steady state, and the dot
 * walks there year by year (`solowModel.ts`, the same recurrence as the exact lab below).
 */
export function SolowPlayground() {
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
      // the Solow diagram
      const A = fit(scv);
      sx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      sx.fillStyle = "#26332f";
      sx.fillRect(0, 0, A.w, A.h);
      const padL = 56;
      const padR = 24;
      const padT = 20;
      const padB = 40;
      const xmax = kStar * 1.6;
      const lam = lambda(e);
      const ymax = Math.max(p.s * Math.pow(xmax, p.alpha), lam * xmax * 0.55) * 1.1;
      const X = (k: number) => padL + ((A.w - padL - padR) * k) / xmax;
      const Y = (y: number) => A.h - padB - ((A.h - padT - padB) * y) / ymax;
      sx.strokeStyle = "rgba(244,236,216,.55)";
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(padL, padT);
      sx.lineTo(padL, A.h - padB);
      sx.lineTo(A.w - padR, A.h - padB);
      sx.stroke();
      sx.fillStyle = "rgba(244,236,216,.8)";
      sx.font = `12px ${SANS}`;
      sx.fillText("capital per worker, k", A.w - padR - 130, A.h - padB + 30);
      sx.fillText("per effective worker, per year", 6, padT - 4);
      // gap between investment and break-even, at the current k
      const inv = (k: number) => p.s * Math.pow(k, p.alpha);
      sx.strokeStyle = OCHRE;
      sx.lineWidth = 3;
      sx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const k = (xmax * i) / 160;
        if (i === 0) sx.moveTo(X(k), Y(inv(k)));
        else sx.lineTo(X(k), Y(inv(k)));
      }
      sx.stroke();
      sx.strokeStyle = BLUE;
      sx.beginPath();
      sx.moveTo(X(0), Y(0));
      sx.lineTo(X(xmax), Y(lam * xmax));
      sx.stroke();
      // the steady state
      sx.setLineDash([4, 5]);
      sx.strokeStyle = "rgba(244,236,216,.6)";
      sx.lineWidth = 1;
      sx.beginPath();
      sx.moveTo(X(kStar), Y(lam * kStar));
      sx.lineTo(X(kStar), A.h - padB);
      sx.stroke();
      sx.setLineDash([]);
      sx.fillStyle = CREAM;
      sx.fillText("steady state", X(kStar) - 30, A.h - padB + 16);
      sx.fillStyle = OCHRE;
      sx.font = `600 13px ${SANS}`;
      sx.fillText("saving (investment)", X(xmax * 0.14), Y(inv(xmax * 0.14)) - 14);
      sx.fillStyle = BLUE;
      sx.fillText(
        "break-even: depreciation plus dilution from population and technology growth",
        X(xmax * 0.55),
        Y(lam * xmax * 0.55) + 22,
      );
      // the walking dot
      const k = s.k;
      sx.strokeStyle = CREAM;
      sx.lineWidth = 4;
      sx.beginPath();
      sx.moveTo(X(k), Y(inv(k)));
      sx.lineTo(X(k), Y(lam * k));
      sx.stroke();
      sx.fillStyle = CREAM;
      sx.beginPath();
      sx.arc(X(k), Y(inv(k)), 6, 0, 7);
      sx.fill();
      sx.font = `13px ${SANS}`;
      sx.font = `600 14px ${SANS}`;
      sx.fillText(`year ${s.year}`, padL + 10, padT + 18);
      // the time path
      const B = fit(pcv);
      px.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
      px.fillStyle = "#26332f";
      px.fillRect(0, 0, B.w, B.h);
      const qL = 56;
      const qB = 26;
      const qT = 14;
      const qy = Math.max(kStar, ...s.hist) * 1.15;
      const QX = (t: number) => qL + ((B.w - qL - 24) * t) / YEARS;
      const QY = (kk: number) => B.h - qB - ((B.h - qT - qB) * kk) / qy;
      px.setLineDash([4, 5]);
      px.strokeStyle = "rgba(244,236,216,.6)";
      px.lineWidth = 1;
      px.beginPath();
      px.moveTo(qL, QY(kStar));
      px.lineTo(B.w - 24, QY(kStar));
      px.stroke();
      px.setLineDash([]);
      px.fillStyle = "rgba(244,236,216,.8)";
      px.font = `12px ${SANS}`;
      px.fillText("steady state", B.w - 110, QY(kStar) - 6);
      px.fillText("years", QX(50) + 18, B.h - 6);
      for (const t of [0, 25, 50, 75, 100]) px.fillText(String(t), QX(t) - 6, B.h - 6);
      px.fillText("k", 20, qT + 8);
      px.strokeStyle = CREAM;
      px.lineWidth = 2.5;
      px.beginPath();
      s.hist.forEach((kk, t) => (t === 0 ? px.moveTo(QX(t), QY(kk)) : px.lineTo(QX(t), QY(kk))));
      px.stroke();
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
  return (
    <section className="pg" aria-label="Interactive growth model" data-testid="playground">
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 360 }}
          role="img"
          aria-label="The Solow diagram. A curve for saving and a straight line for break-even investment cross at the steady state. A dot walks along the curve towards the crossing, year by year."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>
            Where it settles: capital {formatSig(kStar, 3)}, output {formatSig(yStar, 3)},
            consumption {formatSig(cStar, 3)} each per effective worker.
          </b>{" "}
          Convergence is slow: the economy closes half of its remaining distance to the steady state
          about every {formatSig(halfLife(e), 2)} years.
        </span>
        <span className="pg-sp" />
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
      <p className="pg-note">
        The economy starts with little capital. Watch the dot: while the ochre curve is above the
        blue line, capital is growing, by roughly the length of the cream bar each year. The steady
        state is the level where the two lines meet and capital stops changing. An effective worker
        is one worker multiplied by the technology level; technology grows 2% a year here, so all
        values are per effective worker. Time moves in annual steps.
      </p>

      <h3>Capital over the years</h3>
      <div className="pg-stage">
        <canvas
          ref={path}
          style={{ height: 170 }}
          role="img"
          aria-label="Capital per worker over 100 years, rising fast at first and then levelling off at the steady state."
        />
      </div>

      <h3>Saving rate against long-run consumption</h3>
      <p>
        Each bar is a country with these settings and a different saving rate, and its height is
        what each effective worker consumes once capital has settled. Pick a bar to run that
        country.
      </p>
      <SavingBars v={v} onPick={(sr) => setV((d) => ({ ...d, s: sr }))} />
      <p className="pg-starts">
        Or start from{" "}
        {SETS.map((s, i) => (
          <span key={s.name}>
            <button type="button" title={s.text} onClick={() => setV(s.v)}>
              {s.name.toLowerCase()}
            </button>
            {i < SETS.length - 2 ? ", " : i === SETS.length - 2 ? " or " : "."}
          </span>
        ))}
      </p>

      <h3>What changes the steady state</h3>
      <div className="pg-knobs pg-knobs-4">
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

      <h3>Why capital per worker levels off</h3>
      <p>
        When capital is low, an extra machine adds a lot of output, so saving outruns break-even and
        capital rises. As capital piles up, each extra unit adds less (diminishing returns), while
        break-even grows in a straight line. The two meet at the steady state, and above that point
        capital would fall. A higher saving rate lifts the steady state but not the long-run growth
        rate: output per person keeps rising only at the rate technology improves (here 2% a year).
        Consumption is highest at the golden rule, where the saving rate equals capital&apos;s share
        of income; saving more than that leaves less to consume.
      </p>
      <p className="pg-try">
        Try this. Raise the growth of the workforce to 0.045. Before you look at the bars, predict
        whether the tallest bar moves to a different saving rate. Then check, and explain why using
        capital&apos;s share of national income.
      </p>
    </section>
  );
}
