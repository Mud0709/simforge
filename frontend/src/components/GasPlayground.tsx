"use client";

import { useEffect, useRef, useState } from "react";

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
import { PgKnob } from "./PgKnob";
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

const CREAM = "#f4ecd8";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const BINS = 28;

type Reading = { n: number; T: number; lx: number; p: number };

/**
 * The reader's recorded readings as pressure against the box's area, with the ideal-gas curve
 * P = NkT / A for the current discs and temperature. Readings taken at other settings are drawn
 * hollow, since the curve does not apply to them.
 */
function Readings({ log, n, T }: { log: Reading[]; n: number; T: number }) {
  const W = 640;
  const H = 230;
  const A0 = 10 * LY;
  const A1 = 40 * LY;
  const pMax = Math.max(idealPressure(n, T, 10, LY), ...log.map((r) => r.p), 0.1) * 1.1;
  const X = (a: number) => 54 + ((a - A0) / (A1 - A0)) * (W - 74);
  const Y = (p: number) => H - 32 - (p / pMax) * (H - 52);
  const curve = Array.from({ length: 61 }, (_, i) => {
    const a = A0 + ((A1 - A0) * i) / 60;
    return `${i ? "L" : "M"}${X(a).toFixed(1)} ${Y(idealPressure(n, T, a / LY, LY)).toFixed(1)}`;
  }).join("");
  const same = (r: Reading) => r.n === n && Math.abs(r.T / T - 1) < 0.08;
  return (
    <div className="pg-stage">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Pressure against the box's area: ${log.length} recorded readings and the ideal-gas curve for ${n} discs at temperature ${formatSig(T, 2)}.`}
      >
        <path
          d={`M54 ${H - 31.5}H${W - 20}M54.5 16V${H - 32}`}
          stroke={CREAM}
          strokeOpacity={0.4}
        />
        {[150, 250, 350, 450, 550].map((a) => (
          <text
            key={a}
            x={X(a)}
            y={H - 14}
            fill={CREAM}
            fillOpacity={0.75}
            fontSize={12}
            textAnchor="middle"
          >
            {a}
          </text>
        ))}
        <text x={W - 20} y={H - 38} fill={CREAM} fillOpacity={0.75} fontSize={12} textAnchor="end">
          area of the box
        </text>
        <text x={60} y={22} fill={CREAM} fillOpacity={0.75} fontSize={12}>
          pressure (up to {formatSig(pMax, 2)})
        </text>
        <path d={curve} fill="none" stroke="#7ba7c2" strokeWidth={2} />
        {log.map((r, i) => (
          <circle
            key={i}
            cx={X(r.lx * LY)}
            cy={Y(r.p)}
            r={5}
            fill={same(r) ? "#d9a649" : "none"}
            stroke="#d9a649"
            strokeWidth={1.5}
          />
        ))}
        {log.length === 0 && (
          <text
            x={W / 2}
            y={H / 2}
            fill={CREAM}
            fillOpacity={0.7}
            fontSize={14}
            textAnchor="middle"
          >
            No readings yet. Record one above.
          </text>
        )}
      </svg>
    </div>
  );
}

function mix(a: number[], b: number[], t: number): string {
  const c = a.map((x, i) => Math.round(x + (b[i]! - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const BLUE = [123, 167, 194];
const OCHRE = [217, 166, 73];
const RED = [201, 96, 79];

/**
 * The top of the gas page: discs in a box. The animation is a small time-stepped simulation
 * (`discs.ts`); it shows the pressure the discs make on the walls and the spread of their speeds.
 * The exact, event-driven version is the lab below.
 */
export function GasPlayground() {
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
  const histC = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [read, setRead] = useState<{ p: number | null; T: number }>({ p: null, T: DEFAULTS.T });
  const [log, setLog] = useState<Reading[]>([]);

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
      // the box
      const A = fit(bcv);
      bx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      bx.fillStyle = "#26332f";
      bx.fillRect(0, 0, A.w, A.h);
      const scale = (A.w - 40) / 40;
      const ox = (A.w - g.lx * scale) / 2;
      const oy = (A.h - LY * scale) / 2;
      bx.strokeStyle = "rgba(244,236,216,.75)";
      bx.lineWidth = 2;
      bx.strokeRect(ox, oy, g.lx * scale, LY * scale);
      const mean = Math.sqrt(2 * temperature(g));
      for (let i = 0; i < g.n; i++) {
        const sp = Math.hypot(g.vx[i]!, g.vy[i]!) / mean;
        bx.fillStyle =
          sp < 1 ? mix(BLUE, OCHRE, Math.max(0, sp)) : mix(OCHRE, RED, Math.min(1, (sp - 1) / 1));
        bx.beginPath();
        bx.arc(ox + g.x[i]! * scale, oy + g.y[i]! * scale, R * scale, 0, 7);
        bx.fill();
      }
      // the speed histogram
      const H = fit(hcv);
      hx.setTransform(H.dpr, 0, 0, H.dpr, 0, 0);
      hx.fillStyle = "#26332f";
      hx.fillRect(0, 0, H.w, H.h);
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
      hx.fillStyle = "rgba(123,167,194,.85)";
      for (let k = 0; k < BINS; k++) {
        const hh = (s.hist[k]! / ymax) * ph;
        hx.fillRect(padL + (k * pw) / BINS + 1, 14 + ph - hh, pw / BINS - 2, hh);
      }
      hx.strokeStyle = CREAM;
      hx.lineWidth = 2;
      hx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const vv = (i / 120) * vmax;
        const yy = 14 + ph - ((speedDensity(vv, T) * bw) / ymax) * ph;
        if (i === 0) hx.moveTo(padL + (i / 120) * pw, yy);
        else hx.lineTo(padL + (i / 120) * pw, yy);
      }
      hx.stroke();
      hx.fillStyle = "rgba(244,236,216,.8)";
      hx.font = `12px ${SANS}`;
      for (let i = 0; i <= 4; i += 2) {
        const vv = (vmax * i) / 4;
        hx.fillText(formatSig(vv, 2), padL + (i / 4) * pw - 6, H.h - 8);
      }
      hx.fillText("speed", padL + pw / 2 - 40, H.h - 8);
      hx.fillText("bars: share of discs now   curve: the prediction", 4, 12);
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

  const knob = (
    key: keyof Vals,
    tone: "k" | "m" | "b",
    label: string,
    unit: string,
    min: number,
    max: number,
    step_: number,
    help: string,
  ) => (
    <PgKnob
      id={`gp-${key}`}
      label={label}
      unit={unit}
      value={v[key]}
      min={min}
      max={max}
      step={step_}
      help={help}
      tone={tone}
      onChange={(x) => setV((d) => ({ ...d, [key]: x }))}
      onCommit={(x) => setV((d) => ({ ...d, [key]: x }))}
    />
  );
  const ideal = idealPressure(v.n, read.T, v.lx, LY);
  return (
    <section className="pg" aria-label="Interactive gas" data-testid="playground">
      <div className="pg-stage">
        <canvas
          ref={box}
          style={{ height: 380 }}
          role="img"
          aria-label="Discs moving in a box and bouncing off each other and the walls. Fast discs are red, slow ones blue."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>
            {read.p === null
              ? "Measuring the pressure…"
              : `Measured pressure ${formatSig(read.p, 3)}, ideal-gas law ${formatSig(ideal, 3)} (force per length of wall).`}
          </b>{" "}
          {read.p === null
            ? ""
            : `The two are ${formatSig(Math.abs(read.p / ideal - 1) * 100, 2)}% apart. The law treats discs as points, but real discs take up room, so the measured pressure is a bit higher. The measured value is an average over the last 12 time units.`}
        </span>
        <span className="pg-sp" />
        <button
          type="button"
          className="pg-primary"
          onClick={() => {
            const s = sim.current;
            s.g = makeGas(v.n, v.lx, LY, R, v.T, s.rand);
            s.samples = [];
            s.win = { imp: 0, t0: 0 };
            s.hist = new Float64Array(BINS);
          }}
        >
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
      <p className="pg-note">
        Blue discs are slow and red ones are fast. The box is flat, so pressure is the force per
        length of wall. Units are simple, not SI: every disc has mass 1, k = 1, and temperature is
        measured as the mean kinetic energy of a disc. The box is 14 tall, and its width is set
        below. The animation takes small steps in time; the exact version is in the lab below.
      </p>

      <h3>Your readings</h3>
      <p>
        Record the measured pressure, change one setting, let the reading settle and record again.
        Keep the discs and the temperature fixed and change only the width: the points should fall
        on the curve, because pressure times area stays the same (Boyle&apos;s law).
      </p>
      <div className="pg-bar">
        <button
          type="button"
          className="pg-primary"
          disabled={read.p === null}
          onClick={() =>
            read.p !== null &&
            setLog((l) => [...l.slice(-11), { n: v.n, T: read.T, lx: v.lx, p: read.p! }])
          }
        >
          Record this reading
        </button>
        <button type="button" disabled={log.length === 0} onClick={() => setLog([])}>
          Clear readings
        </button>
      </div>
      <Readings log={log} n={v.n} T={read.T} />
      <p className="pg-leg">
        The blue curve is the ideal-gas law for the discs and temperature now. Filled dots were
        recorded at these settings; hollow ones at others, so the curve does not apply to them.
      </p>
      <p className="pg-starts">
        Or start from a different gas:{" "}
        {SETS.map((s, i) => (
          <span key={s.name}>
            <button type="button" title={s.text} onClick={() => setV(s.v)}>
              {s.name.toLowerCase()}
            </button>
            {i < SETS.length - 2 ? ", " : i === SETS.length - 2 ? " or " : "."}
          </span>
        ))}
      </p>

      <h3>What changes the gas</h3>
      <div className="pg-knobs">
        {knob("n", "k", "Number of discs", "", 5, 120, 1, "More discs hit the walls more often.")}
        {knob(
          "T",
          "m",
          "Temperature",
          "",
          0.2,
          4,
          0.05,
          "The mean kinetic energy of a disc. Hotter discs move faster.",
        )}
        {knob(
          "lx",
          "b",
          "Width of the box",
          "",
          10,
          40,
          1,
          "A wider box gives the discs more room.",
        )}
      </div>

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
        slow down, and the bars settle onto the cream curve. That curve is the Maxwell-Boltzmann
        speed distribution for a gas in two dimensions (the 3D version you may know has a different
        shape, because there is more room for fast speeds). Once the bars match the curve the gas is
        in equilibrium: single discs keep changing speed, but the shape stays put.
      </p>
      <div className="pg-stage">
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
