"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { formatSig } from "@/lib/format";
import { KMS_PER_AU_YR, orbitFrom, positionAt, visViva } from "@/lib/orbits/kepler";
import { LstCard, LstCards, LstFacts, LstField, LstSearch } from "./ListingParts";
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

const STAR = "#ffd27a";
const PLANET = "#7eb2ff";
const YEARS_PER_SECOND = 1 / 6; // Earth takes six seconds to go round

/** A small fixed-seed random generator, so the faint background stars stay put. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

/** The shape of an orbit as an SVG path, star at one focus, for the preset cards. */
function orbitPath(r0: number, v0: number, w: number, h: number) {
  const o = orbitFrom(r0, v0 / KMS_PER_AU_YR);
  if (!o.bound) return { d: "", star: [w / 2, h / 2] as const };
  const k = Math.min((w * 0.84) / (o.ra + o.rp), (h * 0.84) / (2 * o.a * Math.sqrt(1 - o.e * o.e)));
  // the long axis runs from -ra to rp (or mirrored); centre its box in the card
  const shift = ((o.ra - o.rp) / 2) * k;
  const pts: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const p = positionAt(o, (o.period * i) / 96);
    const sx = (o.startsAtPeriapsis ? 1 : -1) * p.x;
    pts.push(`${(w / 2 + sx * k + shift).toFixed(1)},${(h / 2 - p.y * k).toFixed(1)}`);
  }
  return { d: `M${pts.join("L")}Z`, star: [Math.round((w / 2 + shift) * 10) / 10, h / 2] as const };
}

function OrbitThumb({ v }: { v: Vals }) {
  const { d, star } = orbitPath(v.r0, v.v0, 160, 90);
  return (
    <svg className="lst-svg" viewBox="0 0 160 90" aria-hidden="true">
      <path d={d} fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="1.3" />
      <circle cx={star[0]} cy={star[1]} r="3.2" fill={STAR} />
    </svg>
  );
}

/**
 * The top of the orbits page, in the base theme: the settings and the title on the left of the
 * dark picture, the orbit on the right. Choose the starting distance and speed and watch the
 * exact orbit (`kepler.ts`). The dots are equal time steps apart, so they bunch up where the
 * planet is slow.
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
    const SANS = getComputedStyle(c).fontFamily;
    const rnd = seeded(7);
    const stars = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 0.8 }));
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
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#2a4a6b");
      bg.addColorStop(1, "#162a3e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      for (const st of stars) ctx.fillRect(st.x * w, st.y * h, st.r, st.r);

      const o = oRef.current;
      const narrow = w < 760;
      const cx = narrow ? w / 2 : w * 0.66;
      const cy = narrow ? h / 2 : h * 0.54;
      const room = narrow ? Math.min(w, h) / 2 - 16 : Math.min(w * 0.32, h * 0.42);
      const reach = o.bound ? Math.max(o.ra, 1.15) * 1.08 : 1.5;
      const scale = room / reach;
      const X = (a: number) => cx + a * scale;
      const Y = (a: number) => cy - a * scale;
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = "rgba(255,255,255,.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,.6)";
      ctx.font = `500 12px ${SANS}`;
      ctx.fillText("1 AU", cx + scale * 0.71 + 4, cy - scale * 0.71 - 4);
      ctx.fillStyle = STAR;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, 7);
      ctx.fill();
      if (!o.bound) {
        trail.length = 0;
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = `700 16px ${SANS}`;
        ctx.fillText("This speed is enough to escape.", cx, cy + 60);
        ctx.font = `500 14px ${SANS}`;
        ctx.fillText("In this two-body model the planet never comes back.", cx, cy + 82);
        ctx.fillText("Lower the speed to get a closed orbit.", cx, cy + 102);
        ctx.textAlign = "left";
        raf = requestAnimationFrame(frame);
        return;
      }
      ctx.strokeStyle = "rgba(255,255,255,.8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const N = 240;
      for (let i = 0; i <= N; i++) {
        const p = positionAt(o, (o.period * i) / N);
        if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
        else ctx.lineTo(X(p.x), Y(p.y));
      }
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 12; i++) {
        const p = positionAt(o, (o.period * i) / 12);
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), 2.8, 0, 7);
        ctx.fill();
      }
      const t = (s.now - s.t0) * YEARS_PER_SECOND;
      const pos = positionAt(o, t);
      const px = X(pos.x);
      const py = Y(pos.y);
      if (!s.paused) {
        trail.push({ x: px, y: py });
        if (trail.length > 36) trail.shift();
      }
      for (let i = 1; i < trail.length; i++) {
        ctx.strokeStyle = `rgba(126,178,255,${(i / trail.length) * 0.8})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1]!.x, trail[i - 1]!.y);
        ctx.lineTo(trail[i]!.x, trail[i]!.y);
        ctx.stroke();
      }
      ctx.fillStyle = PLANET;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, 7);
      ctx.fill();
      const r = Math.hypot(pos.x, pos.y);
      const speed = visViva(r, o.a) * KMS_PER_AU_YR;
      const label = `${formatSig(r, 3)} AU, ${formatSig(speed, 3)} km/s`;
      ctx.font = `700 13px ${SANS}`;
      const lw = ctx.measureText(label).width;
      const lx = px + 14 + lw > w - 12 ? px - 14 - lw : px + 14;
      ctx.fillStyle = "rgba(22,42,62,.75)";
      ctx.fillRect(lx - 6, py - 27, lw + 12, 22);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(label, lx, py - 11);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const field = (
    key: keyof Vals,
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <LstField
      id={`op-${key}`}
      label={label}
      unit={unit}
      value={v[key]}
      min={min}
      max={max}
      step={step}
      onChange={(x) => setV((d) => ({ ...d, [key]: x }))}
    />
  );
  const shape = !orbit.bound
    ? "Too fast: the planet escapes."
    : orbit.e < 0.005
      ? `A circle, about ${formatSig(v.r0, 3)} AU from the star.`
      : `An ellipse with eccentricity ${formatSig(orbit.e, 2)} (0 is a circle, close to 1 is long and thin).`;
  const detail = orbit.bound
    ? orbit.e < 0.005
      ? `One orbit takes ${formatSig(orbit.period, 3)} years.`
      : `One orbit takes ${formatSig(orbit.period, 3)} years. The closest point is ${formatSig(orbit.rp, 3)} AU and the farthest is ${formatSig(orbit.ra, 3)} AU.`
    : `The escape speed from ${formatSig(v.r0, 3)} AU is ${formatSig(orbit.vEscape * KMS_PER_AU_YR, 3)} km/s.`;
  return (
    <section className="pg lst lst-orbits" aria-label="Interactive orbit" data-testid="playground">
      <div className="lst-hero lst-split">
        <canvas
          ref={stage}
          className="lst-canvas"
          role="img"
          aria-label="A top-down view of a planet orbiting a star. The planet's distance and speed are printed beside it."
        />
        <div className="lst-over">
          {intro && <div className="lst-intro">{intro}</div>}
          <LstSearch label="Where it starts">
            {field("r0", "Starting distance", "AU", 0.3, 3, 0.01)}
            {field("v0", "Starting speed", "km/s", 3, 60, 0.1)}
          </LstSearch>
        </div>
      </div>

      <div className="lst-reading">
        <div className="lst-price" aria-live="polite">
          <span>One orbit takes</span>
          <b>{orbit.bound ? `${formatSig(orbit.period, 3)} yr` : "never closes"}</b>
          <span>{shape}</span>
        </div>
        <p>
          <span className="sr-only">{shape} </span>
          {detail}
        </p>
        <div className="lst-actions">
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
          <button type="button" onClick={() => setV(DEFAULTS)}>
            Reset settings
          </button>
        </div>
      </div>
      <p className="pg-note">
        Seen from above, with the planet always moving anticlockwise. The planet starts moving at
        right angles to the line to the star, so the start is its closest or farthest point. The
        dots are equal amounts of time apart. The star is one solar mass; 1 AU is the Earth&apos;s
        distance from the Sun, about 150 million km, shown by the dashed circle.
      </p>

      <LstCards
        title="Try these settings"
        lead="Four starts, with the time one orbit takes for each."
      >
        {SETS.map((s) => {
          const o = orbitFrom(s.v.r0, s.v.v0 / KMS_PER_AU_YR);
          return (
            <LstCard
              key={s.name}
              name={s.name}
              picture={<OrbitThumb v={s.v} />}
              headline={o.bound ? `T = ${formatSig(o.period, 3)} yr` : "escapes"}
              specs={
                <>
                  {s.v.r0} AU | {s.v.v0} km/s
                </>
              }
              text={s.text}
              on={s.v.r0 === v.r0 && s.v.v0 === v.v0}
              onClick={() => setV(s.v)}
            />
          );
        })}
      </LstCards>

      <h3>Where it starts</h3>
      <LstFacts
        items={[
          ["Starting distance", "How far the planet is from the star at the start."],
          [
            "Starting speed",
            "Sideways, at right angles to the line to the star. Earth moves at about 30 km/s.",
          ],
        ]}
      />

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
