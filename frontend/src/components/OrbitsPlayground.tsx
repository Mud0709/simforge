"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { formatSig } from "@/lib/format";
import { KMS_PER_AU_YR, orbitFrom, positionAt, visViva } from "@/lib/orbits/kepler";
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

const GOLD = "#e3b55f";
const PALE = "#f3e9d8";
const YEARS_PER_SECOND = 1 / 6; // Earth takes six seconds to go round

/** A small fixed-seed random generator, so the stars and hills are the same on every visit. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

/** The shape of an orbit as an SVG path, star at the origin (one focus), for the preset tiles. */
function orbitPath(r0: number, v0: number, size: number): { d: string; star: [number, number] } {
  const o = orbitFrom(r0, v0 / KMS_PER_AU_YR);
  const c = size / 2;
  if (!o.bound) return { d: "", star: [c, c] };
  const reach = Math.max(o.ra, 1.6);
  const k = (size * 0.42) / reach;
  // centre the ellipse's bounding box: x runs from -ra to rp
  const shift = ((o.ra - o.rp) / 2) * k;
  const pts: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const p = positionAt(o, (o.period * i) / 96);
    const sx = (o.startsAtPeriapsis ? 1 : -1) * p.x;
    pts.push(`${(c + sx * k + shift).toFixed(1)},${(c - p.y * k).toFixed(1)}`);
  }
  return { d: `M${pts.join("L")}Z`, star: [c + shift, c] };
}

/**
 * The top of the orbits page, set as a night sky over open country: the orbit hangs above the
 * horizon and the title sits in the corner like a caption. Choose the starting distance and
 * speed and watch the exact orbit (`kepler.ts`). The faint dots are equal time steps apart, so
 * they bunch up where the planet is slow.
 */
export function OrbitsPlayground({ intro }: { intro?: ReactNode } = {}) {
  const [v, setV] = useState<Vals>(DEFAULTS);
  const orbit = useMemo(() => orbitFrom(v.r0, v.v0 / KMS_PER_AU_YR), [v]);
  const oRef = useRef(orbit);
  const stage = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ now: 0, t0: 0, paused: false });
  const [paused, setPaused] = useState(false);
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
    // the page's own typeface (canvas text cannot read CSS variables)
    const SANS = getComputedStyle(c).fontFamily;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = seeded(7);
    const stars = Array.from({ length: 260 }, () => ({
      x: rnd(),
      y: rnd() * 0.8,
      r: rnd() < 0.08 ? 1.4 : 0.4 + rnd() * 0.7,
      p: rnd() * 6.28,
    }));
    const hill = Array.from({ length: 9 }, () => rnd());
    const trees = [0.58, 0.66, 0.84, 0.91, 0.97].map((x) => ({ x, s: 0.5 + rnd() * 0.8 }));
    const trail: { x: number; y: number }[] = [];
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
      // dusk: deep night overhead, a last band of light on the horizon
      const horizon = h * 0.86;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#0b0f22");
      sky.addColorStop(0.55, "#1c1a33");
      sky.addColorStop(0.82, "#4b2d3b");
      sky.addColorStop(0.95, "#a35f3b");
      sky.addColorStop(1, "#d08a4e");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      for (const st of stars) {
        const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(s.now * 1.3 + st.p);
        ctx.fillStyle = `rgba(243,233,216,${0.75 * tw * (1 - st.y)})`;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * horizon, st.r, 0, 7);
        ctx.fill();
      }
      // the land: a low ridge and a few flat-topped trees, in silhouette
      ctx.fillStyle = "#120d12";
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= 8; i++) {
        ctx.lineTo((w * i) / 8, horizon - 6 - hill[i]! * 22);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      for (const tr of trees) {
        const tx = tr.x * w;
        const ts = tr.s * Math.min(70, h * 0.08);
        const base = horizon - 4;
        ctx.fillRect(tx - 1.5, base - ts, 3, ts);
        ctx.beginPath();
        ctx.ellipse(tx, base - ts, ts * 0.9, ts * 0.28, 0, 0, 7);
        ctx.ellipse(tx - ts * 0.5, base - ts * 0.85, ts * 0.45, ts * 0.2, 0, 0, 7);
        ctx.fill();
      }

      const o = oRef.current;
      const cx = w / 2;
      const cy = horizon * 0.5;
      const reach = o.bound ? Math.max(o.ra, 1.15) * 1.08 : 1.5;
      const scale = Math.min(w * 0.42, horizon * 0.43) / reach;
      const X = (a: number) => cx + a * scale;
      const Y = (a: number) => cy - a * scale;
      // Earth's orbit, for scale
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = "rgba(243,233,216,.32)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      // the star, with a glow
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46);
      glow.addColorStop(0, "rgba(255,214,140,.9)");
      glow.addColorStop(0.25, "rgba(255,190,110,.35)");
      glow.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#ffe3a8";
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, 7);
      ctx.fill();
      if (!o.bound) {
        trail.length = 0;
        ctx.fillStyle = PALE;
        ctx.textAlign = "center";
        ctx.font = `500 18px ${SANS}`;
        ctx.fillText(
          "This speed is enough to escape. In this two-body model the planet never comes back.",
          cx,
          cy + 90,
        );
        ctx.font = `400 15px ${SANS}`;
        ctx.fillText("Lower the speed to get a closed orbit.", cx, cy + 116);
        ctx.textAlign = "left";
        raf = requestAnimationFrame(frame);
        return;
      }
      // the orbit and its equal-time dots
      ctx.strokeStyle = "rgba(227,181,95,.7)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const N = 240;
      for (let i = 0; i <= N; i++) {
        const p = positionAt(o, (o.period * i) / N);
        if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
        else ctx.lineTo(X(p.x), Y(p.y));
      }
      ctx.stroke();
      ctx.fillStyle = GOLD;
      for (let i = 0; i < 12; i++) {
        const p = positionAt(o, (o.period * i) / 12);
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), 2.5, 0, 7);
        ctx.fill();
      }
      // the planet and a short fading trail
      const t = (s.now - s.t0) * YEARS_PER_SECOND;
      const pos = positionAt(o, t);
      const px = X(pos.x);
      const py = Y(pos.y);
      if (!s.paused) {
        trail.push({ x: px, y: py });
        if (trail.length > 40) trail.shift();
      }
      for (let i = 1; i < trail.length; i++) {
        ctx.strokeStyle = `rgba(243,233,216,${(i / trail.length) * 0.6})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1]!.x, trail[i - 1]!.y);
        ctx.lineTo(trail[i]!.x, trail[i]!.y);
        ctx.stroke();
      }
      ctx.fillStyle = PALE;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, 7);
      ctx.fill();
      const r = Math.hypot(pos.x, pos.y);
      const speed = visViva(r, o.a) * KMS_PER_AU_YR;
      ctx.font = `500 14px ${SANS}`;
      const label = `${formatSig(r, 3)} AU, ${formatSig(speed, 3)} km/s`;
      const lw = ctx.measureText(label).width;
      const lx = px + 14 + lw > w - 16 ? px - 14 - lw : px + 14;
      ctx.fillText(label, lx, py - 10);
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
  const caption = orbit.bound
    ? orbit.e < 0.005
      ? `One orbit takes ${formatSig(orbit.period, 3)} years.`
      : `One orbit takes ${formatSig(orbit.period, 3)} years. The closest point is ${formatSig(orbit.rp, 3)} AU and the farthest is ${formatSig(orbit.ra, 3)} AU.`
    : `The escape speed from ${formatSig(v.r0, 3)} AU is ${formatSig(orbit.vEscape * KMS_PER_AU_YR, 3)} km/s.`;
  return (
    <section className="pg night" aria-label="Interactive orbit" data-testid="playground">
      <div className="night-hero">
        <canvas
          ref={stage}
          className="night-canvas"
          role="img"
          aria-label="A top-down view of a planet orbiting a star. The planet's distance and speed are printed beside it."
        />
        {intro && <div className="night-intro">{intro}</div>}
        <p className="night-caption" aria-live="polite">
          <b>{shape}</b> {caption}
        </p>
        <div className="night-actions">
          <button type="button" onClick={() => (sim.current.t0 = sim.current.now)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12a7 7 0 1 0 2-4.9M5 4v4h4" />
            </svg>
            <span>Start again</span>
          </button>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => {
              sim.current.paused = !paused;
              setPaused(!paused);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {paused ? <path d="M8 5l11 7-11 7z" /> : <path d="M8 5v14M16 5v14" />}
            </svg>
            <span>{paused ? "Resume" : "Pause"}</span>
          </button>
          <button type="button" onClick={() => setV(DEFAULTS)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M4 12h10M4 17h6" />
            </svg>
            <span>Reset settings</span>
          </button>
        </div>
      </div>

      <div className="night-body">
        <p className="night-note">
          Seen from above, with the planet always moving anticlockwise. The planet starts moving at
          right angles to the line to the star, so the start is its closest or farthest point. The
          faint dots are equal amounts of time apart. The star is one solar mass; 1 AU is the
          Earth&apos;s distance from the Sun, about 150 million km. The dashed circle marks 1 AU.
        </p>

        <h3>Try these settings</h3>
        <div className="night-sets">
          {SETS.map((s) => {
            const shapeOf = orbitPath(s.v.r0, s.v.v0, 120);
            const on = s.v.r0 === v.r0 && s.v.v0 === v.v0;
            return (
              <button key={s.name} type="button" aria-pressed={on} onClick={() => setV(s.v)}>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <path d={shapeOf.d} />
                  <circle cx={shapeOf.star[0]} cy={shapeOf.star[1]} r="3.5" />
                </svg>
                <b>{s.name}</b>
                <span>{s.text}</span>
              </button>
            );
          })}
        </div>

        <h3>Where it starts</h3>
        <div className="pg-knobs pg-knobs-2 night-knobs">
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

        <div className="night-essay">
          <h3>Why the dots bunch up</h3>
          <p>
            Gravitational potential energy turns into kinetic energy as the planet falls towards the
            star, so it speeds up, and the reverse happens as it climbs away. It covers more ground
            per second when it is close. That is Kepler&apos;s second law: the line from the star to
            the planet sweeps out equal areas in equal times. It follows from the fact that gravity
            pulls straight towards the star and never sideways, so the planet&apos;s angular
            momentum stays constant (an extension topic beyond the IB core). Kepler&apos;s first law
            is the shape: a bound orbit is an ellipse with the star at one focus, not at the centre.
          </p>
        </div>

        <h3>How the period depends on the size</h3>
        <div className="pg-two">
          <div>
            <p>
              Kepler&apos;s third law links the time for one orbit to the size of the ellipse. With
              the period T in years and the semi-major axis a in astronomical units (half the
              longest width of the ellipse; for a circle, just the radius), it takes this simple
              form.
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
                  The two agree to the rounding of the speed. Check it on Earth (T = 1 year, a = 1
                  AU) and on Mars (a = 1.52 AU gives T of about 1.87 years). This form works for a
                  star of one solar mass, in these units.
                </p>
              </>
            ) : (
              <p>With an escape, the orbit is not closed, so there is no period.</p>
            )}
          </div>
        </div>
        <p className="pg-try night-try">
          Try this. Start with the Earth setting and raise the speed a little. Does the planet end
          up farther from the star or closer? Does the farthest distance go up or down? Does the
          period? Use T² = a³ to predict both before you look.
        </p>
      </div>
    </section>
  );
}
