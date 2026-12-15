"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatExp, formatSig } from "@/lib/format";
import { energyShares, halvingTime, rates, regime, stateAt } from "@/lib/oscillator/freeMotion";
import { Tex } from "./Tex";

export type KnobName = "mass" | "spring_constant" | "damping_coefficient";

export interface PlaygroundProps {
  mass: number;
  stiffness: number;
  damping: number;
  /** A knob was let go: the page sets that input and reruns the numerical lab. */
  onKnob: (name: KnobName, value: number) => void;
  /** A set of three values was picked. */
  onSet: (values: { mass: number; spring_constant: number; damping_coefficient: number }) => void;
  /** Real numbers from the page's numerical run, when there is one. */
  check?: { displacement: number; energy: number } | null;
}

const SETS = [
  {
    name: "Stiff, little friction",
    text: "Fast swings that last a long time.",
    m: 1,
    k: 40,
    b: 0.1,
  },
  {
    name: "Car suspension",
    text: "Strong spring, a lot of friction. One overshoot, then it settles.",
    m: 1.5,
    k: 60,
    b: 12,
  },
  {
    name: "Door closer",
    text: "So much friction that it never swings. It eases back to the middle.",
    m: 1,
    k: 25,
    b: 12,
  },
  { name: "Soft toy spring", text: "Slow, wide swings that fade gradually.", m: 0.4, k: 8, b: 0.3 },
];

const SPAN = 10; // seconds across the stage
const START = 0.3; // metres the block is pulled down at the start

/**
 * The top of the oscillator page: a hanging block you can drag, its height over time as a line,
 * where the energy is, and the two formulas explained. It plays the exact closed-form motion of
 * the free oscillator (`freeMotion.ts`); the numerical run further down is checked against it.
 */
export function OscillatorPlayground({
  mass,
  stiffness,
  damping,
  onKnob,
  onSet,
  check,
}: PlaygroundProps) {
  const [draft, setDraft] = useState({ m: mass, k: stiffness, b: damping });
  // New numbers from the page (a preset, a reopened run): show them, adjusting state in render.
  const [seen, setSeen] = useState({ mass, stiffness, damping });
  if (seen.mass !== mass || seen.stiffness !== stiffness || seen.damping !== damping) {
    setSeen({ mass, stiffness, damping });
    setDraft({ m: mass, k: stiffness, b: damping });
  }
  const valid =
    [draft.m, draft.k, draft.b].every(Number.isFinite) &&
    draft.m > 0 &&
    draft.k > 0 &&
    draft.b >= 0;
  const params = useMemo(
    () => ({
      mass: valid ? draft.m : 1,
      stiffness: valid ? draft.k : 25,
      damping: valid ? draft.b : 0,
    }),
    [draft, valid],
  );
  const pRef = useRef(params);
  useEffect(() => {
    pRef.current = params;
  }, [params]);

  const stage = useRef<HTMLCanvasElement>(null);
  const energy = useRef<HTMLCanvasElement>(null);
  const sim = useRef({
    x: START,
    v: 0,
    x0: START,
    v0: 0,
    t0: 0,
    now: 0,
    drag: false,
    paused: false,
    hist: [] as { t: number; x: number }[],
  });
  const [paused, setPaused] = useState(false);

  const relaunch = useCallback((x: number, v: number) => {
    const s = sim.current;
    Object.assign(s, { x0: x, v0: v, t0: s.now });
    s.hist.length = 0;
  }, []);
  // A knob moved: carry on from where the block is, with the new numbers.
  useEffect(() => relaunch(sim.current.x, sim.current.v), [params, relaunch]);

  useEffect(() => {
    const sc = stage.current;
    const ec = energy.current;
    if (!sc || !ec) return;
    const ctx0 = sc.getContext("2d");
    const ex0 = ec.getContext("2d");
    if (!ctx0 || !ex0) return;
    const ctx: CanvasRenderingContext2D = ctx0;
    const ex: CanvasRenderingContext2D = ex0;
    // no canvas (a test DOM): the text still renders
    const dpr = window.devicePixelRatio || 1;
    let W = 0;
    const H = 400;
    const EH = 150;
    const fit = () => {
      W = sc.clientWidth;
      sc.width = W * dpr;
      sc.height = H * dpr;
      ec.width = W * dpr;
      ec.height = EH * dpr;
    };
    fit();
    window.addEventListener("resize", fit);
    const g = () => ({
      bx: W * 0.18,
      rest: H * 0.5,
      pm: H * 0.9,
      speed: (W - W * 0.18 - 24) / SPAN,
    });
    const yp = (x: number) => g().rest + x * g().pm;
    const cream = "#f4ecd8";
    const sans = "Helvetica Neue, Helvetica, Arial, sans-serif";

    function drawStage() {
      const s = sim.current;
      const p = pRef.current;
      const { w0, gamma, zeta } = rates(p);
      const q = g();
      const by = yp(s.x);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = `600 12px ${sans}`;
      ctx.fillStyle = cream + "aa";
      ctx.strokeStyle = cream + "55";
      ctx.lineWidth = 1;
      for (let t = 0; t <= SPAN; t += 2) {
        const xx = q.bx + t * q.speed;
        ctx.beginPath();
        ctx.moveTo(xx, H - 26);
        ctx.lineTo(xx, H - 20);
        ctx.stroke();
        ctx.fillText(`${t} s`, xx - 8, H - 8);
      }
      ctx.strokeStyle = cream + "bb";
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(0, q.rest);
      ctx.lineTo(W, q.rest);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = cream;
      ctx.font = `600 13px ${sans}`;
      ctx.fillText("Rest position", 16, q.rest - 10);
      // the curve the swings shrink along (a guide, only where there are swings)
      const A = Math.max(0.05, Math.abs(s.x0));
      if (zeta < 1) {
        ctx.strokeStyle = cream + "77";
        ctx.setLineDash([2, 6]);
        ctx.lineWidth = 1.6;
        for (const sg of [1, -1]) {
          ctx.beginPath();
          for (let i = 0; i <= 100; i++) {
            const t = (SPAN * i) / 100;
            const xx = q.bx + t * q.speed;
            const yy = q.rest + sg * A * Math.exp(-gamma * t) * q.pm;
            if (i) ctx.lineTo(xx, yy);
            else ctx.moveTo(xx, yy);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.fillStyle = cream + "cc";
        ctx.font = `600 12px ${sans}`;
        ctx.fillText(
          "the swings shrink along this curve",
          q.bx + 5 * q.speed,
          q.rest - A * Math.exp(-gamma * 5) * q.pm - 10,
        );
      }
      if (s.hist.length > 1) {
        ctx.lineWidth = 2.6;
        ctx.lineJoin = "round";
        ctx.strokeStyle = cream;
        ctx.beginPath();
        s.hist.forEach((h, i) => {
          const xx = q.bx + (h.t - s.t0) * q.speed;
          if (i) ctx.lineTo(xx, yp(h.x));
          else ctx.moveTo(xx, yp(h.x));
        });
        ctx.stroke();
        const last = s.hist[s.hist.length - 1]!;
        if (!s.drag) {
          const px = q.bx + (last.t - s.t0) * q.speed;
          ctx.strokeStyle = cream + "55";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(q.bx + 30, by);
          ctx.lineTo(px, by);
          ctx.stroke();
          ctx.fillStyle = cream;
          ctx.beginPath();
          ctx.arc(px, by, 4.5, 0, 7);
          ctx.fill();
        }
      }
      // spring and block
      const bot = by - 30;
      ctx.strokeStyle = "#d8cfbc";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(q.bx, 0);
      ctx.lineTo(q.bx, 16);
      for (let i = 1; i < 28; i++)
        ctx.lineTo(q.bx + (i % 2 ? 24 : -24), 16 + ((bot - 16) * i) / 28);
      ctx.lineTo(q.bx, bot);
      ctx.stroke();
      ctx.fillStyle = "#8c8472";
      ctx.fillRect(q.bx - 60, 0, 120, 7);
      const sz = 30 + 7 * Math.sqrt(p.mass);
      ctx.fillStyle = "#d9a649";
      ctx.beginPath();
      ctx.roundRect(q.bx - sz, by - 30, sz * 2, sz * 1.1, 5);
      ctx.fill();
      ctx.fillStyle = "#26231e";
      ctx.font = `700 15px ${sans}`;
      ctx.textAlign = "center";
      ctx.fillText(`${formatSig(p.mass, 2)} kg`, q.bx, by - 30 + sz * 0.7);
      ctx.textAlign = "left";
      void w0;
    }

    function drawEnergy() {
      const s = sim.current;
      const p = pRef.current;
      const q = g();
      ex.setTransform(dpr, 0, 0, dpr, 0, 0);
      ex.clearRect(0, 0, W, EH);
      const pad = EH - 22;
      const n = 200;
      const pts: number[][] = [];
      for (let i = 0; i <= n; i++) {
        const t = (SPAN * i) / n;
        const sh = energyShares(p, s.x0, s.v0, stateAt(p, s.x0, s.v0, t));
        pts.push([t, sh.heat, sh.spring, sh.movement]);
      }
      const layer = (top: (r: number[]) => number, col: string) => {
        ex.fillStyle = col;
        ex.beginPath();
        ex.moveTo(q.bx, pad);
        pts.forEach((r) => ex.lineTo(q.bx + r[0]! * q.speed, pad - top(r) * pad * 0.92));
        ex.lineTo(q.bx + SPAN * q.speed, pad);
        ex.closePath();
        ex.fill();
      };
      layer((r) => r[1]! + r[2]! + r[3]!, "#7fa6bd");
      layer((r) => r[1]! + r[2]!, "#d9a649");
      layer((r) => r[1]!, "#c4574a");
      const tn = Math.min(SPAN, s.now - s.t0);
      ex.fillStyle = cream;
      ex.fillRect(q.bx + tn * q.speed - 1, 0, 2, pad);
      ex.font = `600 12px ${sans}`;
      ex.fillStyle = cream + "cc";
      for (let t = 0; t <= SPAN; t += 2) ex.fillText(`${t} s`, q.bx + t * q.speed - 8, EH - 6);
      ex.fillText("100%", q.bx - 44, 14);
      ex.fillText("0%", q.bx - 30, pad);
      ex.fillText("Energy share", 12, EH - 6);
    }

    let raf = 0;
    let last = performance.now();
    const frame = (ts: number) => {
      const s = sim.current;
      const dt = Math.min((ts - last) / 1000, 0.033);
      last = ts;
      if (!s.drag && !s.paused) {
        s.now += dt;
        const t = s.now - s.t0;
        if (t > SPAN) {
          s.x0 = START;
          s.v0 = 0;
          s.t0 = s.now;
          s.hist.length = 0;
        } else {
          const st = stateAt(pRef.current, s.x0, s.v0, t);
          s.x = st.x;
          s.v = st.v;
          s.hist.push({ t: s.now, x: s.x });
        }
      }
      drawStage();
      drawEnergy();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
    };
  }, []);

  function grab(e: React.PointerEvent<HTMLCanvasElement>) {
    const box = stage.current!.getBoundingClientRect();
    const x = Math.max(-0.2, Math.min(0.4, (e.clientY - box.top - 200) / 360));
    Object.assign(sim.current, { x, v: 0, x0: x, v0: 0, t0: sim.current.now });
    sim.current.hist.length = 0;
  }
  function nudge(dx: number) {
    const x = Math.max(-0.2, Math.min(0.4, sim.current.x + dx));
    relaunch(x, 0);
    sim.current.x = x;
  }

  const { w0, gamma, zeta } = rates(params);
  const half = halvingTime(params);
  const swings = zeta < 1;
  const wd = w0 * Math.sqrt(Math.max(0, 1 - zeta * zeta));
  const verdict =
    zeta < 0.9
      ? ["It swings and slowly dies down.", " It passes the middle again and again."]
      : zeta <= 1.1
        ? [
            "It returns as fast as it can without overshooting.",
            " This is called critical damping.",
          ]
        : [
            "It does not swing.",
            " The friction is so strong that the block just creeps back to the middle.",
          ];

  const knob = (
    id: KnobName,
    key: "k" | "m" | "b",
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    help: string,
  ) => (
    <div className={`pg-knob pg-${key}`}>
      <label htmlFor={`pg-${id}`}>
        {label}{" "}
        <span>
          {formatSig(draft[key], 3)} {unit}
        </span>
      </label>
      <input
        id={`pg-${id}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={draft[key]}
        onChange={(e) => setDraft((d) => ({ ...d, [key]: Number(e.target.value) }))}
        onPointerUp={(e) => onKnob(id, Number((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => onKnob(id, Number((e.target as HTMLInputElement).value))}
      />
      <p>{help}</p>
    </div>
  );

  if (!valid) return null;
  return (
    <section className="pg" aria-labelledby="pg-title" data-testid="playground">
      <h2 id="pg-title">A mass on a spring</h2>
      <p className="pg-lead">
        Pull the block down and let go. The line shows where it is as time passes.
      </p>
      <div className="pg-stage">
        <canvas
          ref={stage}
          style={{ height: 400, cursor: "grab" }}
          role="img"
          aria-label="A block hanging from a spring. Drag it, or press the up and down arrow keys, then let go."
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            sim.current.drag = true;
            grab(e);
          }}
          onPointerMove={(e) => sim.current.drag && grab(e)}
          onPointerUp={() => {
            const s = sim.current;
            s.drag = false;
            relaunch(s.x, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") nudge(0.03);
            if (e.key === "ArrowUp") nudge(-0.03);
          }}
        />
      </div>
      <div className="pg-bar">
        <span>
          <b>{verdict[0]}</b>
          {verdict[1]}
        </span>
        <span className="pg-sp" />
        <button type="button" className="pg-primary" onClick={() => relaunch(START, 0)}>
          Pull it again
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
      </div>
      <p className="pg-note">
        The dashed line is the rest position, where the block hangs when nothing pulls on it. The
        dotted curve shows how fast the swings shrink. It is a guide, and a block with a lot of
        friction can stray slightly outside it.
      </p>

      <h3>Try these settings</h3>
      <div className="pg-sets">
        {SETS.map((s) => (
          <button
            key={s.name}
            type="button"
            onClick={() => onSet({ mass: s.m, spring_constant: s.k, damping_coefficient: s.b })}
          >
            <b>{s.name}</b>
            <span>{s.text}</span>
          </button>
        ))}
      </div>

      <h3>What changes the motion</h3>
      <div className="pg-knobs">
        {knob(
          "spring_constant",
          "k",
          "Spring stiffness",
          "N/m",
          4,
          100,
          1,
          "A stiffer spring pulls back harder, so each back-and-forth takes less time.",
        )}
        {knob(
          "mass",
          "m",
          "The block's mass",
          "kg",
          0.2,
          4,
          0.1,
          "A heavier block takes longer to speed up and slow down.",
        )}
        {knob(
          "damping_coefficient",
          "b",
          "Friction",
          "kg/s",
          0,
          20,
          0.1,
          "Like moving through oil or air: the faster the block moves, the harder this pushes back. With enough of it the block never swings at all.",
        )}
      </div>

      <h3>Where the energy is</h3>
      <p>
        The energy you put in by pulling the block is shared between three things: the block&apos;s
        movement, the spring (together with the block&apos;s height), and heat from the friction.
        The total never changes. As more of it turns into heat, less is left for the swinging.
      </p>
      <div className="pg-stage">
        <canvas
          ref={energy}
          style={{ height: 150 }}
          role="img"
          aria-label="Chart of how the energy is shared between movement, the spring and heat over ten seconds"
        />
      </div>
      <p className="pg-key">
        <span className="pg-heat">heat from friction</span>
        <span className="pg-spring">spring and height</span>
        <span className="pg-move">movement</span>
      </p>

      <h3>Why it swings at this rate</h3>
      <div className="pg-two">
        <div>
          <p>
            Take the friction away and the rate of swinging depends only on the spring and the mass.
          </p>
          <Tex
            tex={`\\omega_0=\\sqrt{\\dfrac{\\textcolor{#a8691d}{k}}{\\textcolor{#35637f}{m}}}=${formatSig(w0, 3)}\\text{ rad/s}`}
            block
          />
          <p className="pg-leg">
            <b className="pg-k">k</b> is the spring stiffness, <b className="pg-m">m</b> is the
            mass, and ω₀ (angular frequency) counts how quickly the motion repeats. One full
            back-and-forth is 2π radians, so it takes 2π/ω₀ seconds.
          </p>
          <p>
            {swings
              ? `With the friction you have set, one back-and-forth takes about ${formatSig((2 * Math.PI) / wd, 3)} seconds.`
              : "It does not swing, so there is no time for one back-and-forth."}
          </p>
        </div>
        <div>
          <p>
            Friction that grows with speed makes each swing a fixed fraction smaller than the one
            before. A constant rubbing force would not do that, so think of drag in air or oil.
          </p>
          <Tex
            tex={`\\gamma=\\dfrac{\\textcolor{#a2443a}{b}}{2\\textcolor{#35637f}{m}}=${formatSig(gamma, 2)}\\text{ s}^{-1}`}
            block
          />
          <p className="pg-leg">
            <b className="pg-b">b</b> is the friction, and γ is the fade rate: the bigger it is, the
            faster the swings shrink. Its unit, per second, means the fraction lost each second.
          </p>
          <p>
            {!swings
              ? "It does not swing, so there are no swing heights to halve."
              : half === null
                ? "With no friction the swings stay the same height."
                : `The swings shrink to half their height about every ${formatSig(half, 2)} seconds.`}
          </p>
        </div>
      </div>
      <p className="pg-try">
        Try this. Double the mass and leave everything else alone. Will one back-and-forth take more
        time or less? Decide first, then test it with the mass slider.
      </p>

      <h3>Checking the answer a second way</h3>
      <p>
        The figure above comes from a formula that solves the motion exactly. The numerical run
        below solves it again in tiny time steps and compares the two. If they agree, we can trust
        the figure.
      </p>
      {check ? (
        <dl className="pg-check">
          <div>
            <dt>Largest difference in position, as a share of how far the block was pulled</dt>
            <dd>{formatExp(check.displacement)}</dd>
          </div>
          <div>
            <dt>Largest error in the energy balance, as a share of the starting spring energy</dt>
            <dd>{formatExp(check.energy)}</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}
