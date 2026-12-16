"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { formatSig } from "@/lib/format";
import { GM, KMS_PER_AU_YR, orbitFrom, positionAt, visViva } from "@/lib/orbits/kepler";
import { PgKnob } from "./PgKnob";
import { Tex } from "./Tex";

type Vals = { r0: number; v0: number }; // AU, km/s

const DEFAULTS: Vals = { r0: 1, v0: 29.78 };

const SETS: { name: string; text: string; v: Vals }[] = [
  {
    name: "Earth",
    text: "1 AU out, at just the speed that keeps the orbit a circle.",
    v: { r0: 1, v0: 29.78 },
  },
  {
    name: "Mars",
    text: "Farther out, so slower, with a year of nearly two Earth years.",
    v: { r0: 1.52, v0: 24.1 },
  },
  {
    name: "Faster than a circle",
    text: "30% faster than Earth. It climbs out to about 5.4 AU, then falls back.",
    v: { r0: 1, v0: 38.7 },
  },
  {
    name: "Comet",
    text: "Starts close to the star at high speed and swings out to about 2.9 AU.",
    v: { r0: 0.59, v0: 50 },
  },
];

const CREAM = "#f4ecd8";
const OCHRE = "#d9a649";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const YEARS_PER_SECOND = 1 / 6; // Earth takes six seconds to go round

const SPEEDS = [0.8, 1, 1.15, 1.3]; // multiples of the circular speed at the start

/**
 * Small multiples: the orbit from the same starting distance at four speeds, each drawn to its own
 * scale with the star at the same place, labelled with its period and farthest distance.
 */
function SpeedRow({ r0, v0, onPick }: { r0: number; v0: number; onPick: (v0: number) => void }) {
  const vc = Math.sqrt(GM / r0) * KMS_PER_AU_YR;
  return (
    <div className="pg-row4">
      {SPEEDS.map((f) => {
        const kms = Math.round(vc * f * 10) / 10;
        const o = orbitFrom(r0, kms / KMS_PER_AU_YR);
        const far = Math.max(o.ra, r0);
        const k = 66 / far;
        // the long axis runs left-right; the star sits at the focus
        const d = Array.from({ length: 73 }, (_, i) => {
          const p = positionAt(o, (o.period * i) / 72);
          return `${i ? "L" : "M"}${(80 + p.x * k).toFixed(1)} ${(48 - p.y * k).toFixed(1)}`;
        }).join("");
        const on = Math.abs(v0 - kms) < 0.05;
        return (
          <button key={f} type="button" aria-pressed={on} onClick={() => onPick(kms)}>
            <svg viewBox="0 0 160 96" aria-hidden="true">
              <path
                d={d}
                fill="none"
                stroke={on ? OCHRE : CREAM}
                strokeOpacity={on ? 1 : 0.7}
                strokeWidth={1.5}
              />
              <circle cx={80} cy={48} r={3.5} fill={OCHRE} />
              <circle cx={Math.round(80 + r0 * k)} cy={48} r={2.5} fill={CREAM} />
            </svg>
            <b>{f === 1 ? "Circular speed" : `${f}× circular`}</b>
            <span>
              {formatSig(kms, 3)} km/s. One orbit takes {formatSig(o.period, 3)} yr and reaches{" "}
              {formatSig(far, 3)} AU.
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The top of the orbits page: a planet around a star the mass of the Sun. Choose the starting
 * distance and speed and watch the exact orbit (`kepler.ts`). The faint dots are equal time
 * steps apart, so they bunch up where the planet is slow.
 */
export function OrbitsPlayground() {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const orbit = useMemo(() => orbitFrom(v.r0, v.v0 / KMS_PER_AU_YR), [v]);
  const oRef = useRef(orbit);
  const stage = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, t0: 0, paused: false, areas: false });
  const [paused, setPaused] = useState(false);
  const [areas, setAreas] = useState(false);
  useEffect(() => {
    oRef.current = orbit;
    sim.current.t0 = sim.current.now;
  }, [orbit]);

  useEffect(() => {
    const c = stage.current;
    if (!c) return;
    const c0 = c.getContext("2d");
    if (!c0) return;
    const ctx: CanvasRenderingContext2D = c0;
    let raf = 0;
    let last = performance.now();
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
      ctx.fillStyle = "#26332f";
      ctx.fillRect(0, 0, w, h);
      const o = oRef.current;
      const reach = o.bound ? Math.max(o.ra, 1.15) * 1.12 : 1.5;
      const scale = (Math.min(w, h) / 2 / reach) * 0.95;
      const cx = w / 2;
      const cy = h / 2;
      const X = (a: number) => cx + a * scale;
      const Y = (a: number) => cy - a * scale;
      // Earth's orbit, for scale
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(244,236,216,.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(244,236,216,.7)";
      ctx.font = `12px ${SANS}`;
      ctx.fillText("Dashed circle: 1 AU, the Earth's distance from the Sun", 30, h - 18);
      // the Sun
      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, 7);
      ctx.fill();
      if (!o.bound) {
        ctx.fillStyle = CREAM;
        ctx.font = `600 15px ${SANS}`;
        ctx.fillText(
          "This speed is enough to escape. In this two-body model the planet never comes back.",
          30,
          36,
        );
        ctx.font = `13px ${SANS}`;
        ctx.fillText("Lower the speed to get a closed orbit.", 30, 58);
        raf = requestAnimationFrame(frame);
        return;
      }
      // the orbit and its equal-time dots
      ctx.strokeStyle = "rgba(244,236,216,.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const N = 240;
      for (let i = 0; i <= N; i++) {
        const p = positionAt(o, (o.period * i) / N);
        if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
        else ctx.lineTo(X(p.x), Y(p.y));
      }
      ctx.stroke();
      // Kepler's second law: every other twelfth of the period, shaded from the star. Each wedge
      // takes the same time, so each has the same area.
      if (s.areas) {
        for (let i = 0; i < 12; i += 2) {
          ctx.fillStyle = i % 4 === 0 ? "rgba(217,166,73,.35)" : "rgba(127,166,189,.35)";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let j = 0; j <= 20; j++) {
            const p = positionAt(o, (o.period * (i + j / 20)) / 12);
            ctx.lineTo(X(p.x), Y(p.y));
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = "rgba(244,236,216,.75)";
      for (let i = 0; i < 12; i++) {
        const p = positionAt(o, (o.period * i) / 12);
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), 2.5, 0, 7);
        ctx.fill();
      }
      // the planet
      const t = (s.now - s.t0) * YEARS_PER_SECOND;
      const pos = positionAt(o, t);
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(X(pos.x), Y(pos.y), 6, 0, 7);
      ctx.fill();
      const r = Math.hypot(pos.x, pos.y);
      const speed = visViva(r, o.a) * KMS_PER_AU_YR;
      ctx.font = `600 13px ${SANS}`;
      const lx = X(pos.x) + 12 > w - 190 ? X(pos.x) - 190 : X(pos.x) + 12;
      ctx.fillText(`${formatSig(r, 3)} AU, ${formatSig(speed, 3)} km/s`, lx, Y(pos.y) - 10);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const knob = (
    key: keyof Vals,
    tone: "k" | "m",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    help: string,
  ) => (
    <PgKnob
      id={`op-${key}`}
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
  const shape = !orbit.bound
    ? "Too fast: the planet escapes."
    : orbit.e < 0.005
      ? `A circle, about ${formatSig(v.r0, 3)} AU from the star.`
      : `An ellipse with eccentricity ${formatSig(orbit.e, 2)} (0 is a circle, close to 1 is long and thin).`;
  return (
    <section className="pg" aria-label="Interactive orbit" data-testid="playground">
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 460 }}
          role="img"
          aria-label="A top-down view of a planet orbiting a star. The planet's distance and speed are printed beside it."
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>{shape}</b>{" "}
          {orbit.bound
            ? orbit.e < 0.005
              ? `One orbit takes ${formatSig(orbit.period, 3)} years.`
              : `One orbit takes ${formatSig(orbit.period, 3)} years. The closest point is ${formatSig(orbit.rp, 3)} AU and the farthest is ${formatSig(orbit.ra, 3)} AU.`
            : `The escape speed from ${formatSig(v.r0, 3)} AU is ${formatSig(orbit.vEscape * KMS_PER_AU_YR, 3)} km/s.`}
        </span>
        <span className="pg-sp" />
        <button
          type="button"
          className="pg-primary"
          onClick={() => (sim.current.t0 = sim.current.now)}
        >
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
        <button
          type="button"
          aria-pressed={areas}
          onClick={() => {
            sim.current.areas = !areas;
            setAreas(!areas);
          }}
        >
          {areas ? "Hide the equal areas" : "Show the equal areas"}
        </button>
        <button type="button" onClick={() => setV(DEFAULTS)}>
          Reset settings
        </button>
      </div>
      <p className="pg-note">
        Seen from above, with the planet always moving anticlockwise. The planet starts moving at
        right angles to the line to the star, so the start is its closest or farthest point. The
        faint dots are equal amounts of time apart. The star is one solar mass; 1 AU is the
        Earth&apos;s distance from the Sun, about 150 million km.
      </p>

      <h3>Same start, four speeds</h3>
      <p>
        From {formatSig(v.r0, 3)} AU, the speed alone decides the shape. Below the circular speed
        the planet falls inwards; above it, the planet climbs out. Pick one to run it.
      </p>
      <SpeedRow r0={v.r0} v0={v.v0} onPick={(v0) => setV((d) => ({ ...d, v0 }))} />
      <p className="pg-starts">
        Or start from a real orbit:{" "}
        {SETS.map((s, i) => (
          <span key={s.name}>
            <button type="button" title={s.text} onClick={() => setV(s.v)}>
              {i === 0 || i === 1 ? s.name : s.name.toLowerCase()}
            </button>
            {i < SETS.length - 2 ? ", " : i === SETS.length - 2 ? " or " : "."}
          </span>
        ))}
      </p>

      <h3>Where it starts</h3>
      <div className="pg-knobs pg-knobs-2">
        {knob(
          "r0",
          "k",
          "Starting distance",
          "AU",
          0.3,
          3,
          0.01,
          "How far the planet is from the star at the start.",
        )}
        {knob(
          "v0",
          "m",
          "Starting speed",
          "km/s",
          3,
          60,
          0.1,
          "Sideways, at right angles to the line to the star. Earth moves at about 30 km/s.",
        )}
      </div>

      <h3>Why the dots bunch up</h3>
      <p>
        Gravitational potential energy turns into kinetic energy as the planet falls towards the
        star, so it speeds up, and the reverse happens as it climbs away. It covers more ground per
        second when it is close. That is Kepler&apos;s second law: the line from the star to the
        planet sweeps out equal areas in equal times. It follows from the fact that gravity pulls
        straight towards the star and never sideways, so the planet&apos;s angular momentum stays
        constant (an extension topic beyond the IB core). Kepler&apos;s first law is the shape: a
        bound orbit is an ellipse with the star at one focus, not at the centre.
      </p>

      <h3>How the period depends on the size</h3>
      <div className="pg-two">
        <div>
          <p>
            Kepler&apos;s third law links the time for one orbit to the size of the ellipse. With
            the period T in years and the semi-major axis a in astronomical units (half the longest
            width of the ellipse; for a circle, just the radius), it takes this simple form.
          </p>
        </div>
        <div>
          {orbit.bound ? (
            <>
              <Tex
                tex={`T^2=a^3\\quad\\text{here}\\quad T^2=${formatSig(orbit.period ** 2, 3)},\\; a^3=${formatSig(orbit.a ** 3, 3)}`}
                block
              />
              <p className="pg-leg">
                The two agree to the rounding of the speed. Check it on Earth (T = 1 year, a = 1 AU)
                and on Mars (a = 1.52 AU gives T of about 1.87 years). This form works for a star of
                one solar mass, in these units.
              </p>
            </>
          ) : (
            <p>With an escape, the orbit is not closed, so there is no period.</p>
          )}
        </div>
      </div>
      <p className="pg-try">
        Try this. Start with the Earth setting and raise the speed a little. Does the planet end up
        farther from the star or closer? Does the farthest distance go up or down? Does the period?
        Use T² = a³ to predict both before you look.
      </p>
    </section>
  );
}
