"use client";

import { useEffect, useRef, useState } from "react";

import { simulateProjectile } from "@/lib/api/client";
import { formatExp } from "@/lib/format";
import { SOLVER_FIELDS } from "@/lib/projectile/fields";
import {
  type PlateHandle,
  type Throw,
  type ThrowSettings,
  bestAngle,
  createPlate,
  fmt,
  handHeight,
} from "./strobe/plate";

const G = 9.80665; // standard gravity, the lab's default
const START: ThrowSettings = {
  speed: 13,
  angle: 50,
  drag: 0.08,
  mass: 0.43,
  flash: 0.1,
  gravity: G,
};
const tol = (name: string) => SOLVER_FIELDS.find((f) => f.name === name)?.default ?? 1e-10;

interface Slider {
  key: "speed" | "angle" | "drag" | "mass" | "flash";
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  tone?: "ochre" | "red";
}
const SLIDERS: Slider[] = [
  { key: "speed", label: "Speed", unit: " m/s", min: 3, max: 35, step: 0.5, tone: "ochre" },
  {
    key: "angle",
    label: "Angle above horizontal",
    unit: "°",
    min: 0,
    max: 85,
    step: 1,
    tone: "ochre",
  },
  {
    key: "drag",
    label: "Air resistance b",
    unit: " kg/s",
    min: 0,
    max: 0.6,
    step: 0.01,
    tone: "red",
  },
  { key: "mass", label: "Ball's mass", unit: " kg", min: 0.05, max: 5, step: 0.01 },
  { key: "flash", label: "Time between flashes", unit: " s", min: 0.05, max: 0.2, step: 0.05 },
];

/** The server's adaptive Runge–Kutta run for one throw, against the exact solution. */
interface Check {
  n: number;
  position: number | null;
  error: string | null;
}

export interface StrobeLabProps {
  /** Copy a throw's settings into the full lab below and run it there (saved). */
  onOpenInLab: (s: ThrowSettings & { height: number }) => void;
}

export function StrobeLab({ onOpenInLab }: StrobeLabProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plate = useRef<PlateHandle | null>(null);
  const [st, setSt] = useState<ThrowSettings>(START);
  const stRef = useRef(st);
  useEffect(() => {
    stRef.current = st;
  }, [st]);
  const [runs, setRuns] = useState<Throw[]>([]);
  const [landed, setLanded] = useState<number>(0);
  const [vac, setVac] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const count = useRef(0);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function throwNow(s: ThrowSettings) {
    const p = plate.current;
    if (!p) return;
    const n = ++count.current;
    const T = p.throwWith(s, n);
    setRuns((r) => [T, ...r].slice(0, 12));
    setCheck({ n, position: null, error: null });
    simulateProjectile({
      parameters: {
        initial_speed: s.speed,
        launch_angle_deg: s.angle,
        launch_height: handHeight(s.angle),
        mass: s.mass,
        drag_coefficient: s.drag,
        gravity: s.gravity,
      },
      solver: { method: "DOP853", rtol: tol("rtol"), atol: tol("atol") },
      save_experiment: false,
    })
      .then((res) =>
        setCheck((c) =>
          c && c.n === n
            ? { n, position: res.comparison?.max_position_error ?? null, error: null }
            : c,
        ),
      )
      .catch(() =>
        setCheck((c) =>
          c && c.n === n ? { n, position: null, error: "The server check did not run." } : c,
        ),
      );
  }
  const throwRef = useRef(throwNow);
  useEffect(() => {
    throwRef.current = throwNow;
  });

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const p = createPlate(cv, {
      onAim: (speed, angle) => {
        const s = { ...stRef.current, speed, angle };
        setSt(s);
        throwRef.current(s);
      },
      onAimChange: (speed, angle) => {
        const s = { ...stRef.current, speed, angle };
        setSt(s);
        p.setSettings(s);
      },
      onThrowKey: () => throwRef.current(stRef.current),
      onLanded: (n) => setLanded(n),
    });
    plate.current = p;
    throwRef.current(stRef.current);
    return () => {
      p.destroy();
      plate.current = null;
      count.current = 0;
      setRuns([]);
    };
  }, []);

  const T = runs[0];
  const inAir = T && landed !== T.n;
  const best = T ? bestAngle(T.s) : null;

  return (
    <section className="strobe" aria-labelledby="strobe-title">
      <h2 id="strobe-title" className="sr-only">
        Strobe photograph of a throw
      </h2>
      <div className="strobe-lab">
        <figure className="strobe-photo">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="img"
            aria-label="Strobe photograph of a throw: a dark wall with a metre grid, a person throwing a ball to the right, and one image of the ball for each flash. Drag from the hand to aim, or use the arrow keys and Enter."
          />
          {T && (
            <figcaption className="strobe-caption">
              <span>
                Throw {T.n}. {fmt(T.s.speed)} m/s at {T.s.angle}°, b = {T.s.drag} kg/s, a flash
                every {fmt(T.s.flash)} s.
              </span>
              <span>
                {inAir ? (
                  "in the air…"
                ) : (
                  <>
                    Lands <b>{fmt(T.land)} m</b> away after <b>{fmt(T.T)} s</b>.
                  </>
                )}
              </span>
            </figcaption>
          )}
        </figure>

        <aside className="strobe-rail" aria-label="Throw settings and readings">
          <h3>Throw</h3>
          {SLIDERS.map((sl) => (
            <div key={sl.key} className={`strobe-field ${sl.tone ?? ""}`}>
              <label htmlFor={`strobe-${sl.key}`}>
                <span>{sl.label}</span>
                <output htmlFor={`strobe-${sl.key}`}>
                  {fmt(+st[sl.key].toFixed(3))}
                  {sl.unit}
                </output>
              </label>
              <input
                id={`strobe-${sl.key}`}
                type="range"
                min={sl.min}
                max={sl.max}
                step={sl.step}
                value={st[sl.key]}
                onChange={(e) => {
                  const s = { ...st, [sl.key]: Number(e.target.value) };
                  setSt(s);
                  plate.current?.setSettings(s);
                }}
                onPointerUp={() => throwNow(stRef.current)}
                onKeyUp={(e) => {
                  if (!(e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End")) return;
                  // throw once the keys have been still for a moment, not on every step
                  if (keyTimer.current) clearTimeout(keyTimer.current);
                  keyTimer.current = setTimeout(() => throwNow(stRef.current), 400);
                }}
              />
              {sl.key === "drag" && <p className="strobe-note">0 is a vacuum.</p>}
            </div>
          ))}
          <div className="strobe-buttons">
            <button type="button" className="primary" onClick={() => throwNow(st)}>
              Throw
            </button>
            <button type="button" onClick={() => plate.current?.clear()}>
              Clear photograph
            </button>
          </div>
          <label className="strobe-check">
            <input
              type="checkbox"
              checked={vac}
              onChange={(e) => {
                setVac(e.target.checked);
                plate.current?.setVacuum(e.target.checked);
              }}
            />
            Show the same throw with no air
          </label>
          <p className="strobe-note">Or drag from the thrower&apos;s hand on the photograph.</p>

          <h3>This throw</h3>
          <p className="strobe-note">From the exact solution unless marked.</p>
          {T && (
            <dl className="strobe-read">
              <dt>Lands at</dt>
              <dd>{fmt(T.land)} m</dd>
              <dt>In the air for</dt>
              <dd>{fmt(T.T)} s</dd>
              <dt>Highest point</dt>
              <dd>{fmt(T.apex)} m</dd>
              <dt>Sideways speed lost</dt>
              <dd>
                {T.lost === null ? "–" : `${fmt(T.lost * 100, 2)}%`}
                <small>read off the photograph</small>
              </dd>
              <dt>Same throw, no air</dt>
              <dd>{fmt(T.landVac)} m</dd>
              <dt>Server check</dt>
              <dd>
                {check?.position != null
                  ? `within ${formatExp(check.position)} m`
                  : (check?.error ?? "running…")}
                <small>adaptive Runge–Kutta</small>
              </dd>
            </dl>
          )}
          {T && (
            <button
              type="button"
              className="strobe-open"
              onClick={() => onOpenInLab({ ...T.s, height: handHeight(T.s.angle) })}
            >
              Open this throw in the full lab
            </button>
          )}
        </aside>
      </div>

      <h3 className="strobe-h">Runs</h3>
      <p className="strobe-sub">
        Every throw is kept here. The last three stay faint on the photograph, numbered where they
        landed.
      </p>
      <div className="strobe-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Throw</th>
              <th scope="col">Speed</th>
              <th scope="col">Angle</th>
              <th scope="col">b</th>
              <th scope="col">Mass</th>
              <th scope="col">Range</th>
              <th scope="col">Time</th>
              <th scope="col">Top</th>
              <th scope="col">Range, no air</th>
              <th scope="col">Range lost to air</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.n} className={r === T ? "current" : undefined}>
                <td>
                  {r.n}
                  {r === T && <span className="tag"> on the photograph</span>}
                </td>
                <td>{fmt(r.s.speed)} m/s</td>
                <td>{r.s.angle}°</td>
                <td>{r.s.drag} kg/s</td>
                <td>{r.s.mass} kg</td>
                <td>{fmt(r.land)} m</td>
                <td>{fmt(r.T)} s</td>
                <td>{fmt(r.apex)} m</td>
                <td>{fmt(r.landVac)} m</td>
                <td>{fmt((1 - r.land / r.landVac) * 100, 2)}%</td>
                <td>
                  {r !== T && (
                    <button
                      type="button"
                      aria-label={`Throw ${r.n} again`}
                      onClick={() => {
                        setSt(r.s);
                        throwNow(r.s);
                      }}
                    >
                      Throw again
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="strobe-two">
        <div>
          <h3 className="strobe-h">Reading the photograph</h3>
          <p className="strobe-sub">
            The flashes are equal times apart, so read the photograph across and up separately.
          </p>
          <table className="strobe-prose">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Row</span>
                </th>
                <th scope="col">Across</th>
                <th scope="col">Up and down</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Force</th>
                <td>air resistance only, pushing back</td>
                <td>weight, plus air resistance</td>
              </tr>
              <tr>
                <th scope="row">In a vacuum</th>
                <td>constant velocity: equal gaps</td>
                <td>
                  constant acceleration, <var>g</var> = 9.81 m/s² down
                </td>
              </tr>
              <tr>
                <th scope="row">On this throw</th>
                <td>
                  {T && T.firstGap !== null && T.lastGap !== null ? (
                    T.s.drag === 0 ? (
                      <>
                        every gap is <span className="pencil">{fmt(T.firstGap)} m</span>: no force
                        across
                      </>
                    ) : (
                      <>
                        first gap <span className="pencil">{fmt(T.firstGap)} m</span>, last{" "}
                        <span className="pencil">{fmt(T.lastGap)} m</span>: the air took{" "}
                        {fmt((T.lost ?? 0) * 100, 2)}% of the sideways speed
                      </>
                    )
                  ) : (
                    "too few flashes to compare"
                  )}
                </td>
                <td>
                  the balls bunch up near the top, where the ball moves slowly, and spread out on
                  the way down
                </td>
              </tr>
            </tbody>
          </table>
          <h4>Is 45° the best angle?</h4>
          <p>
            With no air, from the ground, 45° goes farthest. Throw 30°, 45° and 60°, then turn{" "}
            <var>b</var> up and throw them again. Does 45° stay the best?
          </p>
          {T && best && (
            <details>
              <summary>Answer for the current settings</summary>
              <p>
                {T.s.drag === 0
                  ? `Not quite, even with no air. At ${fmt(T.s.speed)} m/s from about 2 m up, the longest throw is at ${best.angle}° (${fmt(best.range)} m). From the ground it would be exactly 45°.`
                  : `No. At ${fmt(T.s.speed)} m/s with b = ${T.s.drag} kg/s, the longest throw is at about ${best.angle}° and goes ${fmt(best.range)} m. Steep throws stay in the air longer, so the air takes more from them.`}
              </p>
            </details>
          )}
        </div>

        <div>
          <h3 className="strobe-h">How the numbers are found</h3>
          <p className="strobe-sub">
            SimForge works each throw out twice and shows how far apart the two answers are.
          </p>
          <table className="strobe-prose">
            <tbody>
              <tr>
                <th scope="row">Exact solution</th>
                <td>
                  <var>x</var>(<var>t</var>) = (<var>v</var>
                  <sub>x</sub>/<var>k</var>)(1 − e<sup>−kt</sup>), with <var>k</var> = <var>b</var>/
                  <var>m</var>, and the matching formula for <var>y</var>. The landing time is found
                  by bisection. This is what the photograph draws.
                </td>
              </tr>
              <tr>
                <th scope="row">Server check</th>
                <td>
                  The same throw solved step by step on the server with an adaptive Runge–Kutta
                  method (DOP853), without the formula. It is not saved.
                </td>
              </tr>
              <tr>
                <th scope="row">Agreement</th>
                <td>
                  {check?.position != null
                    ? `Positions agree within ${formatExp(check.position)} m over the whole flight, far below what the photograph can show.`
                    : (check?.error ?? "Waiting for the server…")}
                </td>
              </tr>
            </tbody>
          </table>
          <h4>Assumptions</h4>
          <ul>
            <li>
              Air resistance proportional to speed. A real ball at these speeds feels closer to{" "}
              <var>v</var>², which is the quadratic drag page.
            </li>
            <li>
              Flat ground, no wind, no spin, <var>g</var> = 9.81 m/s².
            </li>
            <li>
              The ball leaves the hand 0.62 m from a shoulder 1.45 m up, so a 50° throw starts about
              1.9 m above the ground. Distances are measured from the point below the hand.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
