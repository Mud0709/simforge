/** P3 (HL): two round bodies before, at and after a collision in a plane. */
import { useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import type { FoundationsCollisionsResponse } from "@/lib/api/client";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, BODY_COLOURS, INK, SOFT, px } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type Vec = readonly [number, number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const pair = (v: readonly number[]): Vec => [v[0]!, v[1]!];
const SECONDS = 1; // shown before the collision, and again after it
const STEPS = 240;

/**
 * Where the bodies are, from the run's velocities. They touch at t = 0. Smooth round bodies push
 * each other along the line between their centres, so that line is the direction of the impulse;
 * `r` is a size chosen for the drawing. `possible` is false when no such touch fits the numbers:
 * the bodies would have to be moving apart before it, or through each other after it.
 */
export function plane(run: FoundationsCollisionsResponse) {
  const [b1, b2] = run.bodies as [(typeof run.bodies)[0], (typeof run.bodies)[0]];
  const [u1, u2, v1, v2] = [pair(b1.u), pair(b2.u), pair(b1.v), pair(b2.v)];
  const fastest = Math.max(...[u1, u2, v1, v2].map((v) => Math.hypot(...v)));
  const r = 0.12 * (fastest || 1) * SECONDS;
  const closing = minus(u1, u2);
  const push = pair(b2.impulse);
  const size = Math.hypot(...push);
  const meet = Math.hypot(...closing);
  let n: Vec = size > 0 ? [push[0] / size, push[1] / size] : [1, 0];
  const slack = 1e-9 * fastest;
  const possible = size > 0 && dot(closing, n) > slack && dot(minus(v1, v2), n) <= slack;
  const changed = size > 1e-9 * fastest * Math.max(b1.mass, b2.mass);
  if (!possible && meet > 0) n = [closing[0] / meet, closing[1] / meet];
  const at = (side: number, u: Vec, v: Vec) => (t: number) => {
    const w = t < 0 ? u : v;
    return [side * r * n[0] + w[0] * t, side * r * n[1] + w[1] * t] as Vec;
  };
  return {
    r,
    changed,
    possible,
    fastest,
    bodies: [
      { mass: b1.mass, before: u1, after: v1, at: at(-1, u1, v1) },
      { mass: b2.mass, before: u2, after: v2, at: at(1, u2, v2) },
    ],
  };
}

export function CollisionPlaneScene({ run }: { run: FoundationsCollisionsResponse }) {
  const tracks = useMemo(() => [{ t: evenTimes(2 * SECONDS, STEPS) }], []);
  const { r, changed, possible, fastest, bodies } = useMemo(() => plane(run), [run]);
  const total = bodies[0]!.mass + bodies[1]!.mass;
  const centre = (t: number): Vec => {
    const [p, q] = bodies.map((b) => b.at(t)) as [Vec, Vec];
    const f = bodies[1]!.mass / total;
    return [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
  };
  const spots = bodies.flatMap((b) => [-SECONDS, 0, SECONDS].map(b.at));
  const xs = spots.map((p) => p[0]);
  const ys = spots.map((p) => p[1]);
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau, read }) => {
        const t = tau - SECONDS;
        const said = read.tau - SECONDS;
        const when =
          said < 0 ? "Before the collision." : said > 0 ? "After the collision." : "Contact.";
        return (
          <Stage
            label="Two bodies colliding in a plane"
            live={possible || changed ? when : null}
            note={
              possible
                ? `The arrows are velocities. The small dot is the centre of mass, which never changes course. The bodies are drawn as equal discs.`
                : !changed
                  ? "Neither velocity changed, so these bodies did not collide."
                  : `With these velocities two smooth round bodies would have to pass through each other, so no such collision could give this result. Momentum is still conserved.`
            }
          >
            {(W, H) => {
              const { toX, toY } = fitTransform(
                {
                  xMin: Math.min(...xs) - 1.3 * r,
                  xMax: Math.max(...xs) + 1.3 * r,
                  yMin: Math.min(...ys) - 1.3 * r,
                  yMax: Math.max(...ys) + 1.3 * r,
                },
                { x: 10, y: 10, width: W - 20, height: H - 20 },
                true,
              );
              const scale = toX(1) - toX(0);
              const spot = (p: Vec) => `${px(toX(p[0]))} ${px(toY(p[1]))}`;
              const way = (at: (t: number) => Vec) =>
                t <= 0
                  ? `M${spot(at(-SECONDS))}L${spot(at(t))}`
                  : `M${spot(at(-SECONDS))}L${spot(at(-1e-12))}L${spot(at(t))}`;
              return (
                <>
                  {bodies.map((b, i) => (
                    <path
                      key={i}
                      d={way(b.at)}
                      fill="none"
                      stroke={BODY_COLOURS[i]}
                      strokeWidth={2}
                      strokeDasharray="3 6"
                    />
                  ))}
                  <path d={way(centre)} fill="none" stroke={SOFT} strokeWidth={1.5} />
                  {bodies.map((b, i) => {
                    const [x, y] = b.at(t);
                    const w = t < 0 ? b.before : b.after;
                    const long = 1.6 * r * scale + 34;
                    return (
                      <g key={i}>
                        <circle
                          data-testid={`body-${i + 1}`}
                          data-x={String(x)}
                          data-y={String(y)}
                          cx={px(toX(x))}
                          cy={px(toY(y))}
                          r={px(r * scale)}
                          fill={BODY_COLOURS[i]}
                        />
                        <Arrow
                          from={[toX(x), toY(y)]}
                          to={[
                            toX(x) + (w[0] / (fastest || 1)) * long,
                            toY(y) - (w[1] / (fastest || 1)) * long,
                          ]}
                          colour={INK}
                        />
                        <Label x={toX(x)} y={toY(y) + r * scale + 16}>
                          {i + 1}
                        </Label>
                      </g>
                    );
                  })}
                  <circle
                    data-testid="centre"
                    cx={px(toX(centre(t)[0]))}
                    cy={px(toY(centre(t)[1]))}
                    r={4}
                    fill={INK}
                    stroke="var(--field)"
                    strokeWidth={1.5}
                  />
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
