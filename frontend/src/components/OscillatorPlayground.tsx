"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { formatSig } from "@/lib/format";
import {
  type FreeParams,
  energyShares,
  halvingTime,
  naturalPeriod,
  rates,
  regime,
  stateAt,
} from "@/lib/oscillator/freeMotion";
import { Tex } from "./Tex";

/** The playground's three knobs, in the page's own inputs (kg, N/m, kg/s). */
export interface PlaygroundProps {
  mass: number;
  stiffness: number;
  damping: number;
  /** Called with a field name of the page's form and its new value, when a knob is released. */
  onKnob: (name: "mass" | "spring_constant" | "damping_coefficient", value: number) => void;
}

const W = 640;
const H = 150;
const MID = 75;
const WALL = 24;
const REST = 250;
const PX_PER_M = 900;
const X_MAX = 0.2;

const VERDICT: Record<ReturnType<typeof regime>, [string, string]> = {
  underdamped: [
    "Swings, then fades",
    "It overshoots the middle and keeps swinging while each swing shrinks.",
  ],
  critical: [
    "Fastest stop without overshoot",
    "Any more friction and it would creep back more slowly.",
  ],
  overdamped: ["Too much friction to swing", "It creeps back to the middle and never crosses it."],
};

/**
 * Drag the block, let go, and watch the exact motion of the free (undriven) oscillator play
 * out, with where the energy is. This is the closed-form solution, not the page's numerical
 * run: the checking below the figure still uses the solver.
 */
export function OscillatorPlayground({ mass, stiffness, damping, onKnob }: PlaygroundProps) {
  const valid =
    [mass, stiffness, damping].every(Number.isFinite) && mass > 0 && stiffness > 0 && damping >= 0;
  const params: FreeParams = useMemo(
    () => ({ mass, stiffness, damping }),
    [mass, stiffness, damping],
  );
  const [x, setX] = useState(0.1);
  const [dragging, setDragging] = useState(false);
  const [energy, setEnergy] = useState({ movement: 0, spring: 1, heat: 0 });
  const release = useRef({ x0: 0.1, t0: 0 });
  const clock = useRef(0);
  const svg = useRef<SVGSVGElement>(null);

  // Restart from the current position whenever the knobs change.
  useEffect(() => {
    release.current = { x0: x, t0: clock.current };
    // Only when a knob moves; x is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (dragging) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      clock.current += Math.min((now - last) / 1000, 0.05);
      last = now;
      let t = clock.current - release.current.t0;
      if (t > 10) {
        release.current = { x0: release.current.x0, t0: clock.current };
        t = 0;
      }
      const s = stateAt(params, release.current.x0, 0, t);
      setX(s.x);
      setEnergy(energyShares(params, release.current.x0, 0, s));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dragging, params]);

  function fromPointer(e: React.PointerEvent) {
    const box = svg.current!.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * W;
    const next = Math.max(-X_MAX, Math.min(X_MAX, (sx - REST) / PX_PER_M));
    setX(next);
    release.current = { x0: next, t0: clock.current };
    setEnergy({ movement: 0, spring: 1, heat: 0 });
  }

  if (!valid) return null;
  const { w0, gamma } = rates(params);
  const half = halvingTime(params);
  const [badge, why] = VERDICT[regime(params)];
  const px = REST + x * PX_PER_M;
  const coils = Array.from({ length: 24 }, (_, i) => {
    const cx = WALL + ((i + 0.5) / 24) * (px - 22 - WALL);
    return `${cx},${MID + (i % 2 === 0 ? -14 : 14)}`;
  }).join(" ");
  const r = 18 + 4 * Math.sqrt(mass);

  const knob = (
    label: string,
    unit: string,
    name: "mass" | "spring_constant" | "damping_coefficient",
    value: number,
    min: number,
    max: number,
    step: number,
    help: string,
    cls: string,
  ) => (
    <div className={`pg-knob ${cls}`}>
      <label htmlFor={`pg-${name}`}>
        {label}{" "}
        <b>
          {formatSig(value, 3)} {unit}
        </b>
      </label>
      <input
        id={`pg-${name}`}
        type="range"
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        key={`${name}-${value}`}
        onPointerUp={(e) => onKnob(name, Number((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => onKnob(name, Number((e.target as HTMLInputElement).value))}
      />
      <p>{help}</p>
    </div>
  );

  return (
    <section className="pg" aria-labelledby="pg-title" data-testid="playground">
      <h2 id="pg-title" className="pg-title">
        Swing.
      </h2>
      <p className="pg-tag">Pull the block. Let go.</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="pg-stage"
        role="img"
        aria-label="A block on a spring. Drag the block sideways and let go."
        onPointerDown={(e) => {
          svg.current?.setPointerCapture(e.pointerId);
          setDragging(true);
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging && fromPointer(e)}
        onPointerUp={() => setDragging(false)}
      >
        <rect x={0} y={MID - 50} width={WALL - 6} height={100} fill="var(--series-muted)" />
        <polyline
          points={`${WALL},${MID} ${coils} ${px - 22},${MID}`}
          fill="none"
          stroke="var(--series-muted)"
          strokeWidth={2}
        />
        <line
          x1={REST}
          x2={REST}
          y1={MID - 55}
          y2={MID + 55}
          stroke="var(--series-muted)"
          strokeDasharray="4 5"
        />
        <text x={REST} y={H - 6} textAnchor="middle" className="pg-svg-note">
          rest position
        </text>
        <circle
          cx={px}
          cy={MID}
          r={r}
          fill="var(--series-3)"
          stroke={dragging ? "var(--fg)" : "none"}
          strokeWidth={2}
          data-testid="pg-block"
          data-x={x.toFixed(3)}
        />
      </svg>
      <p className="pg-hint">
        Drag the block sideways, then release. This is the exact formula, played live.
      </p>
      <p className="pg-verdict">
        <span className="pg-badge">{badge}</span> {why}
      </p>

      <div className="pg-knobs">
        {knob(
          "How stiff the spring is",
          "N/m",
          "spring_constant",
          stiffness,
          4,
          100,
          1,
          "How hard the spring pulls back. Stiffer, faster wobble.",
          "k",
        )}
        {knob(
          "How heavy the block is",
          "kg",
          "mass",
          mass,
          0.2,
          4,
          0.1,
          "How heavy it is. Heavier, slower wobble.",
          "m",
        )}
        {knob(
          "How much friction",
          "kg/s",
          "damping_coefficient",
          damping,
          0,
          20,
          0.1,
          "How hard the surroundings fight the motion. More friction, quicker fade, or no swing at all.",
          "b",
        )}
      </div>

      <div className="pg-two">
        <div>
          <h2>Where does the energy go?</h2>
          <p>
            The block&apos;s energy is always <b>moving</b>, <b>stored in the spring</b>, or{" "}
            <b>lost as heat</b>. The total never changes; friction only moves energy into the heat
            bar.
          </p>
          <div className="pg-bars" aria-label="Energy shares">
            {(
              [
                ["Movement", energy.movement, "m"],
                ["Stored in spring", energy.spring, "k"],
                ["Lost as heat", energy.heat, "b"],
              ] as const
            ).map(([label, share, cls]) => (
              <div className="pg-bar" key={label}>
                <span>{label}</span>
                <div className="pg-track">
                  <i
                    className={cls}
                    style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2>The idea in two lines</h2>
          <p>How fast it wobbles, with no friction, depends only on the spring and the mass:</p>
          <p className="pg-formula">
            <Tex
              tex={`\\omega_0 = \\sqrt{\\dfrac{k}{m}} = ${formatSig(w0, 3)}\\ \\text{rad/s}`}
              block
            />
          </p>
          <p className="pg-legend">
            <b className="k">k</b> stiffness · <b className="m">m</b> mass · <Tex tex="\omega_0" />{" "}
            how many radians it turns each second (one full swing is <Tex tex="2\pi" /> radians), so
            one swing takes about {formatSig(naturalPeriod(params), 3)} s.
          </p>
          <p>How quickly friction wins:</p>
          <p className="pg-formula">
            <Tex tex={`\\gamma = \\dfrac{b}{2m} = ${formatSig(gamma, 2)}\\ \\text{s}^{-1}`} block />
          </p>
          <p className="pg-legend">
            <b className="b">b</b> friction · <Tex tex="\gamma" /> the fade rate.{" "}
            {half === null
              ? "With no friction it swings forever."
              : `Each swing's height halves about every ${formatSig(half, 2)} s.`}
          </p>
        </div>
      </div>
      <p className="pg-check">
        <b>Check yourself.</b> Double the mass and keep everything else. Does the wobble get faster
        or slower? Predict, then try it.
      </p>
    </section>
  );
}
