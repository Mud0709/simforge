"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import {
  type Gas,
  idealPressure,
  makeGas,
  measuredPressure,
  mulberry32,
  setTemperature,
  setWidth,
  speedDensity,
  step,
  temperature,
} from "@/lib/gas/discs";
import { formatSig } from "@/lib/format";
import { Tex } from "./Tex";

type Vals = { n: number; T: number; lx: number };

const DEFAULTS: Vals = { n: 60, T: 1, lx: 30 };
const LY = 14;
const R = 0.3;
const WINDOW = 1.5; // simulated time per pressure sample
const KEEP = 8; // samples averaged

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Crowded and cool",
    text: "Many discs, slow, in a small box.",
    v: { n: 110, T: 0.3, lx: 16 },
  },
  {
    name: "Hot",
    text: "The same discs with three times the energy each.",
    v: { n: 60, T: 3, lx: 30 },
  },
  {
    name: "Squeezed",
    text: "Push the wall in. The same discs have less room.",
    v: { n: 60, T: 1, lx: 12 },
  },
  {
    name: "A few discs",
    text: "Fewer discs, so fewer hits on the wall each second.",
    v: { n: 12, T: 1, lx: 30 },
  },
];

const INK = "#2a2a33";
const BLUE_UI = "#1c5fd1";
const BINS = 28;

function mix(a: number[], b: number[], t: number): string {
  const c = a.map((x, i) => Math.round(x + (b[i]! - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const BLUE = [126, 178, 255];
const OCHRE = [255, 210, 122];
const RED = [255, 107, 90];

function discColour(sp: number): string {
  return sp < 1 ? mix(BLUE, OCHRE, Math.max(0, sp)) : mix(OCHRE, RED, Math.min(1, sp - 1));
}

/** A still picture of a preset's gas, like a listing photo: the discs after they have mixed. */
function GasThumb({ v, seed }: { v: Vals; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const g = makeGas(v.n, v.lx, LY, R, v.T, mulberry32(seed));
    for (let i = 0; i < 160; i++) step(g, 0.02);
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = w * dpr;
    c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#22405e");
    bg.addColorStop(1, "#16293d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const k = Math.min((w - 24) / 40, (h - 24) / LY);
    const ox = (w - v.lx * k) / 2;
    const oy = (h - LY * k) / 2;
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, v.lx * k, LY * k);
    const mean = Math.sqrt(2 * temperature(g));
    for (let i = 0; i < g.n; i++) {
      ctx.fillStyle = discColour(Math.hypot(g.vx[i]!, g.vy[i]!) / mean);
      ctx.beginPath();
      ctx.arc(ox + g.x[i]! * k, oy + g.y[i]! * k, Math.max(1.6, R * k), 0, 7);
      ctx.fill();
    }
  }, [v, seed]);
  return <canvas ref={ref} aria-hidden="true" />;
}

/**
 * The top of the gas page: discs in a box. The animation is a small time-stepped simulation
 * (`discs.ts`); it shows the pressure the discs make on the walls and the spread of their speeds.
 * The exact, event-driven version is the lab below.
 */
export function GasPlayground({ intro }: { intro?: ReactNode } = {}) {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const sim = useRef<{
    g: Gas;
    rand: () => number;
    win: { imp: number; t0: number };
    samples: { imp: number; t: number }[];
    hist: Float64Array;
    paused: boolean;
    n: number;
  }>({
    g: makeGas(DEFAULTS.n, DEFAULTS.lx, LY, R, DEFAULTS.T, mulberry32(42)),
    rand: mulberry32(43),
    win: { imp: 0, t0: 0 },
    samples: [],
    hist: new Float64Array(BINS),
    paused: false,
    n: DEFAULTS.n,
  });
  const box = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const histC = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [read, setRead] = useState<{ p: number | null; T: number }>({ p: null, T: DEFAULTS.T });

  useEffect(() => {
    const s = sim.current;
    if (s.n !== v.n) {
      s.g = makeGas(v.n, v.lx, LY, R, v.T, s.rand);
      s.n = v.n;
    } else {
      setWidth(s.g, v.lx);
      setTemperature(s.g, v.T);
    }
    s.samples = [];
    s.g.impulse = 0;
    s.win = { imp: 0, t0: s.g.time };
  }, [v]);

  useEffect(() => {
    const bc = box.current;
    const hc = histC.current;
    if (!bc || !hc) return;
    const b0 = bc.getContext("2d");
    const h0 = hc.getContext("2d");
    if (!b0 || !h0) return;
    const bcv: HTMLCanvasElement = bc;
    const hcv: HTMLCanvasElement = hc;
    const bx: CanvasRenderingContext2D = b0;
    const hx: CanvasRenderingContext2D = h0;
    const SANS = getComputedStyle(hcv).fontFamily;
    let raf = 0;
    let last = performance.now();
    let lastRead = 0;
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
      const dtFrame = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      if (!s.paused) {
        const steps = Math.max(1, Math.round((dtFrame * 3) / 0.01));
        for (let i = 0; i < steps; i++) step(s.g, 0.01);
        if (s.g.time - s.win.t0 >= WINDOW) {
          s.samples.push({ imp: s.g.impulse - s.win.imp, t: s.g.time - s.win.t0 });
          if (s.samples.length > KEEP) s.samples.shift();
          s.win = { imp: s.g.impulse, t0: s.g.time };
        }
      }
      const g = s.g;
      // the box, as the wide picture at the top of the page
      const A = fit(bcv);
      bx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      const bg = bx.createLinearGradient(0, 0, 0, A.h);
      bg.addColorStop(0, "#2a4a6b");
      bg.addColorStop(1, "#162a3e");
      bx.fillStyle = bg;
      bx.fillRect(0, 0, A.w, A.h);
      // the box sits under the headline and the settings bar
      const o = over.current;
      const top = o ? o.offsetTop + o.offsetHeight + 28 : A.h * 0.5;
      const scale = Math.min((A.w - (A.w < 760 ? 32 : 80)) / 40, (A.h - top - 28) / LY);
      const ox = (A.w - g.lx * scale) / 2;
      const oy = top + (A.h - top - 28 - LY * scale) / 2;
      bx.fillStyle = "rgba(255,255,255,0.04)";
      bx.fillRect(ox, oy, g.lx * scale, LY * scale);
      bx.strokeStyle = "rgba(255,255,255,.85)";
      bx.lineWidth = 2;
      bx.strokeRect(ox, oy, g.lx * scale, LY * scale);
      const mean = Math.sqrt(2 * temperature(g));
      for (let i = 0; i < g.n; i++) {
        bx.fillStyle = discColour(Math.hypot(g.vx[i]!, g.vy[i]!) / mean);
        bx.beginPath();
        bx.arc(ox + g.x[i]! * scale, oy + g.y[i]! * scale, R * scale, 0, 7);
        bx.fill();
      }
      // the speed histogram
      const H = fit(hcv);
      hx.setTransform(H.dpr, 0, 0, H.dpr, 0, 0);
      hx.clearRect(0, 0, H.w, H.h);
      const T = temperature(g);
      const vmax = 4.5 * Math.sqrt(T);
      const counts = new Float64Array(BINS);
      for (let i = 0; i < g.n; i++) {
        const k = Math.min(BINS - 1, Math.floor((Math.hypot(g.vx[i]!, g.vy[i]!) / vmax) * BINS));
        counts[k] = counts[k]! + 1;
      }
      for (let k = 0; k < BINS; k++) s.hist[k] = s.hist[k]! * 0.93 + (counts[k]! / g.n) * 0.07;
      const padL = 36;
      const padB = 26;
      const pw = H.w - padL - 20;
      const ph = H.h - padB - 14;
      const bw = vmax / BINS;
      const ymax = Math.max(...Array.from(s.hist), speedDensity(Math.sqrt(T), T) * bw) * 1.15;
      hx.fillStyle = "rgba(28,95,209,.25)";
      for (let k = 0; k < BINS; k++) {
        const hh = (s.hist[k]! / ymax) * ph;
        hx.fillRect(padL + (k * pw) / BINS + 1, 14 + ph - hh, pw / BINS - 2, hh);
      }
      hx.strokeStyle = BLUE_UI;
      hx.lineWidth = 2.5;
      hx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const vv = (i / 120) * vmax;
        const yy = 14 + ph - ((speedDensity(vv, T) * bw) / ymax) * ph;
        if (i === 0) hx.moveTo(padL + (i / 120) * pw, yy);
        else hx.lineTo(padL + (i / 120) * pw, yy);
      }
      hx.stroke();
      hx.fillStyle = INK;
      hx.font = `500 13px ${SANS}`;
      for (let i = 0; i <= 4; i += 2) {
        const vv = (vmax * i) / 4;
        hx.fillText(formatSig(vv, 2), padL + (i / 4) * pw - 6, H.h - 8);
      }
      hx.fillText("speed", padL + pw / 2 - 40, H.h - 8);
      hx.fillText("bars: share of discs now   line: the prediction", 4, 12);
      if (nowMs - lastRead > 300) {
        lastRead = nowMs;
        let imp = 0;
        let tt = 0;
        for (const x of s.samples) {
          imp += x.imp;
          tt += x.t;
        }
        setRead({ p: tt > 0 ? measuredPressure(g, imp, tt) : null, T });
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ideal = idealPressure(v.n, read.T, v.lx, LY);
  const slider = (key: keyof Vals, label: string, min: number, max: number, step_: number) => (
    <label className="lst-field" htmlFor={`gp-${key}`}>
      <span>{label}</span>
      <b>{formatSig(v[key], 3)}</b>
      <input
        id={`gp-${key}`}
        type="range"
        min={min}
        max={max}
        step={step_}
        value={v[key]}
        onChange={(e) => setV((d) => ({ ...d, [key]: Number(e.target.value) }))}
      />
    </label>
  );
  const restart = () => {
    const s = sim.current;
    s.g = makeGas(v.n, v.lx, LY, R, v.T, s.rand);
    s.samples = [];
    s.win = { imp: 0, t0: 0 };
    s.hist = new Float64Array(BINS);
  };
  const scroller = useRef<HTMLDivElement>(null);
  const scrollBy = (d: number) => scroller.current?.scrollBy({ left: d * 320, behavior: "smooth" });
  return (
    <section className="pg lst" aria-label="Interactive gas" data-testid="playground">
      <div className="lst-hero">
        <canvas
          ref={box}
          className="lst-canvas"
          role="img"
          aria-label="Discs moving in a box and bouncing off each other and the walls. Fast discs are red, slow ones blue."
        />
        <div className="lst-over" ref={over}>
          {intro && <div className="lst-intro">{intro}</div>}
          <div className="lst-search" role="group" aria-label="What changes the gas">
            {slider("n", "Number of discs", 5, 120, 1)}
            {slider("T", "Temperature", 0.2, 4, 0.05)}
            {slider("lx", "Width of the box", 10, 40, 1)}
          </div>
        </div>
      </div>

      <div className="lst-reading">
        <div className="lst-price" aria-live="polite">
          <span>Measured pressure</span>
          <b>{read.p === null ? "…" : formatSig(read.p, 3)}</b>
          <span>
            Ideal-gas law <strong>{formatSig(ideal, 3)}</strong> (force per length of wall)
          </span>
        </div>
        <p>
          <span className="sr-only">
            {read.p === null
              ? "Measuring the pressure…"
              : `Measured pressure ${formatSig(read.p, 3)}, ideal-gas law ${formatSig(ideal, 3)} (force per length of wall).`}{" "}
          </span>
          {read.p === null
            ? "Measuring the pressure…"
            : `The two are ${formatSig(Math.abs(read.p / ideal - 1) * 100, 2)}% apart. The law treats discs as points, but real discs take up room, so the measured pressure is a bit higher. The measured value is an average over the last 12 time units.`}
        </p>
        <div className="lst-actions">
          <button type="button" className="pg-primary" onClick={restart}>
            Restart with equal speeds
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
        Blue discs are slow and red ones are fast. The box is flat, so pressure is the force per
        length of wall. Units are simple, not SI: every disc has mass 1, k = 1, and temperature is
        measured as the mean kinetic energy of a disc. The box is 14 tall, and its width is set
        above. The animation takes small steps in time; the exact version is in the lab below.
      </p>

      <div className="lst-row-head">
        <div>
          <h3>Try these settings</h3>
          <p>Four boxes of gas, with the pressure the ideal-gas law gives for each.</p>
        </div>
        <div className="lst-arrows">
          <button type="button" aria-label="Scroll the settings left" onClick={() => scrollBy(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" aria-label="Scroll the settings right" onClick={() => scrollBy(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
      <div className="lst-cards" ref={scroller}>
        {SETS.map((s, i) => {
          const on = s.v.n === v.n && s.v.T === v.T && s.v.lx === v.lx;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
              <span className="lst-photo">
                <GasThumb v={s.v} seed={100 + i} />
                <i>{s.name}</i>
              </span>
              <b>P = {formatSig(idealPressure(s.v.n, s.v.T, s.v.lx, LY), 3)}</b>
              <span className="lst-specs">
                {s.v.n} discs | T = {s.v.T} | width {s.v.lx}
              </span>
              <span className="lst-text">{s.text}</span>
            </button>
          );
        })}
      </div>

      <h3>What changes the gas</h3>
      <dl className="lst-facts">
        <div>
          <dt>Number of discs</dt>
          <dd>More discs hit the walls more often.</dd>
        </div>
        <div>
          <dt>Temperature</dt>
          <dd>The mean kinetic energy of a disc. Hotter discs move faster.</dd>
        </div>
        <div>
          <dt>Width of the box</dt>
          <dd>A wider box gives the discs more room.</dd>
        </div>
      </dl>

      <h3>Where the pressure comes from</h3>
      <div className="pg-two">
        <div>
          <p>
            Each time a disc bounces off a wall, its momentum reverses and the wall receives an
            impulse. Many bounces a second add up to a steady force. A faster disc arrives with more
            momentum and reaches the wall more often, so the force on the wall grows with
            temperature. A smaller box means more hits on each stretch of wall.
          </p>
        </div>
        <div>
          <Tex
            tex={`PA=NkT\\quad\\Rightarrow\\quad P=\\dfrac{${v.n}\\times${formatSig(read.T, 3)}}{${formatSig(v.lx * LY, 3)}}=${formatSig(ideal, 3)}`}
            block
          />
          <p className="pg-leg">
            P is the pressure, A the area of the box (width × 14), N the number of discs. Here k =
            1, so T is the mean kinetic energy of a disc: with two ways to move, each disc has kT on
            average. In three dimensions each disc has (3/2)kT, the IB form Ek = (3/2)kT, and the
            law is the familiar PV = NkT.
          </p>
        </div>
      </div>

      <h3>Why the speeds spread out</h3>
      <p>
        Press &ldquo;Restart with equal speeds&rdquo; and watch the bars. At the start every disc
        moves at the same speed. Collisions pass energy between discs, so some speed up and some
        slow down, and the bars settle onto the blue line. That line is the Maxwell-Boltzmann speed
        distribution for a gas in two dimensions (the 3D version you may know has a different shape,
        because there is more room for fast speeds). Once the bars match the curve the gas is in
        equilibrium: single discs keep changing speed, but the shape stays put.
      </p>
      <div className="lst-hist">
        <canvas
          ref={histC}
          style={{ height: 190 }}
          role="img"
          aria-label="Bars show how many discs have each speed. A curve shows the equilibrium distribution."
        />
      </div>
      <p className="pg-try">
        Try this. Halve the box width. Before you look, predict what happens to the pressure, then
        check the reading and the formula.
      </p>
    </section>
  );
}
