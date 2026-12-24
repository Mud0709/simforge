/**
 * Every method's planet on one picture, with a ring where the planet really is. All of them leave
 * together, so what separates them is each method's error. Positions come from the run's `frames`
 * (backend `integrator_study.positions_at`); a planet that stopped early stays where it stopped.
 */
import { memo, useMemo, useState } from "react";

import type { OrbitIntegratorMethod, OrbitIntegratorResponse } from "@/lib/api/client";
import { fitTransform } from "@/lib/animation/timeline";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { plain, px } from "./stage";

/** Largest first: planets in the same place show as rings of colour, so none hides another. */
const PLANETS: { method: OrbitIntegratorMethod; name: string; colour: string; r: number }[] = [
  { method: "rk4", name: "RK4", colour: "#5cb3ff", r: 10 },
  { method: "symplectic_euler", name: "Symplectic Euler", colour: "#f3a5cf", r: 7.5 },
  { method: "velocity_verlet", name: "Velocity Verlet", colour: "#3ddba4", r: 5 },
  { method: "euler", name: "Euler", colour: "#ff9142", r: 6.5 },
];
const TRUE = "#ffffff";
/** Planets this many times further out than the true orbit reaches are off the picture. */
const VIEW = 2.2;
const STOPPED = {
  escape: "flew away",
  close_encounter: "fell into the centre",
  diverged: "blew up",
} as const;

/** A distance as a share of the orbit's size, in words a person would use. */
const share = (d: number) =>
  d < 0.0005 ? "less than 0.1%" : `${plain(Number((100 * d).toPrecision(2)))}%`;

function OrbitRaceSceneView({ result }: { result: OrbitIntegratorResponse }) {
  const { frames, exact_planet: exact, steps_per_orbit: choices } = result;
  // The fewest steps first: there the methods differ most.
  const [steps, setSteps] = useState(() => Math.min(...choices));
  const perOrbit = 1 / (frames[1]! - frames[0]!);
  const tracks = useMemo(() => [{ t: frames.map((_, k) => k / perOrbit) }], [frames, perOrbit]);
  // Where a long run skips from its first orbits to its last.
  const skip = useMemo(
    () => frames.findIndex((f, k) => k > 0 && f - frames[k - 1]! > 1.5 / perOrbit),
    [frames, perOrbit],
  );
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });

  const runs = useMemo(
    () =>
      PLANETS.flatMap((p) => {
        const run = result.runs.find((r) => r.method === p.method && r.steps_per_orbit === steps);
        return run ? [{ ...p, run }] : [];
      }),
    [result, steps],
  );
  const { toX, toY } = useMemo(() => {
    // Room for every planet drawn, up to VIEW times as far out as the true one.
    const far = VIEW * result.orbit.apoapsis;
    const b = {
      xMin: Math.min(...exact.x),
      xMax: Math.max(...exact.x),
      yMin: Math.min(...exact.y),
      yMax: Math.max(...exact.y),
    };
    for (const { run } of runs)
      run.planet.x.forEach((x, k) => {
        const y = run.planet.y[k]!;
        if (Math.hypot(x, y) > far) return;
        b.xMin = Math.min(b.xMin, x);
        b.xMax = Math.max(b.xMax, x);
        b.yMin = Math.min(b.yMin, y);
        b.yMax = Math.max(b.yMax, y);
      });
    return fitTransform(b, { x: 24, y: 24, width: W - 48, height: H - 48 }, true);
  }, [exact, runs, result, W, H]);

  const at = (p: { x: number[]; y: number[] }, k: number) =>
    [px(toX(p.x[k]!)), px(toY(p.y[k]!))] as const;
  const ring = useMemo(
    () =>
      exact.x
        .slice(0, perOrbit + 1)
        .map((x, k) => `${px(toX(x))},${px(toY(exact.y[k]!))}`)
        .join(" "),
    [exact, perOrbit, toX, toY],
  );

  const draw = ({ index: k, read }: Frame) => {
    // The last orbit of each planet's path, never across the skip.
    const from = Math.max(k - perOrbit, skip > 0 && k >= skip ? skip : 0);
    const place = (p: (typeof runs)[number], k: number) => {
      const last = p.run.planet.x.length - 1;
      const i = Math.min(k, last);
      const gone = k > last && p.run.stop_reason;
      const [dx, dy] = [p.run.planet.x[i]! - exact.x[i]!, p.run.planet.y[i]! - exact.y[i]!];
      const [x, y] = at(p.run.planet, i);
      const out = x < 0 || x > W || y < 0 || y > H;
      return { ...p, i, gone, out, away: Math.hypot(dx, dy) / result.orbit.a };
    };
    const shown = runs.map((p) => place(p, k));
    const [ex, ey] = at(exact, k);
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Every method's planet and the true planet, moving together"
        >
          <title>Every method&apos;s planet and the true planet, moving together</title>
          <rect width={W} height={H} fill="#0d1220" />
          <polyline
            points={ring}
            fill="none"
            stroke={TRUE}
            strokeOpacity={0.35}
            strokeDasharray="2 5"
          />
          <circle cx={toX(0)} cy={toY(0)} r={11} fill="#f6b73c" data-testid="centre" />
          {shown.map((p) => (
            <polyline
              key={p.method}
              points={p.run.planet.x
                .slice(from, p.i + 1)
                .map((_, j) => at(p.run.planet, from + j).join(","))
                .join(" ")}
              fill="none"
              stroke={p.colour}
              strokeWidth={1.75}
              strokeOpacity={0.6}
            />
          ))}
          {shown.map((p) => {
            const [x, y] = at(p.run.planet, p.i);
            return (
              <circle
                key={p.method}
                data-testid={`planet-${p.method}`}
                cx={x}
                cy={y}
                r={p.r}
                fill={p.gone ? "none" : p.colour}
                stroke={p.gone ? p.colour : "#0d1220"}
                strokeWidth={p.gone ? 2 : 1}
              />
            );
          })}
          <circle
            data-testid="planet-true"
            cx={ex}
            cy={ey}
            r={14}
            fill="none"
            stroke={TRUE}
            strokeWidth={2}
          />
        </svg>
        <ul className="race-key" data-testid="race-key">
          <li>
            <i style={{ borderColor: TRUE }} className="ring" /> Where the planet really is
          </li>
          {runs
            .map((r) => place(r, read.index))
            .map((p) => (
              <li key={p.method} data-testid={`away-${p.method}`}>
                <i style={{ background: p.colour }} /> {p.name}:{" "}
                {p.gone
                  ? `${STOPPED[p.gone]} in orbit ${Math.floor(p.run.n_completed / steps) + 1}`
                  : `${share(p.away)} away${p.out ? ", off the picture" : ""}`}
              </li>
            ))}
        </ul>
        <p className="stage-note" data-testid="scene-caption">
          Distances are from the true planet, as a share of the orbit&apos;s size
          {skip > 0 &&
            `. The picture skips from orbit ${frames[skip - 1]} to orbit ${frames[skip]}`}
          . Between two steps a planet follows a smooth curve through them. The centre is the first
          body.
        </p>
      </div>
    );
  };

  return (
    <AnimationPlayer
      tracks={tracks}
      unit="orbit"
      say={(k) => `orbit ${frames[k]!.toFixed(1)}`}
      extra={
        choices.length > 1 && (
          <select
            aria-label="Picture: steps per orbit"
            value={steps}
            onChange={(e) => setSteps(Number(e.target.value))}
          >
            {[...choices]
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {n} steps an orbit
                </option>
              ))}
          </select>
        )
      }
    >
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const OrbitRaceScene = memo(OrbitRaceSceneView);
