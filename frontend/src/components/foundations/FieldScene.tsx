/** P9: the field lines (SL) and equipotentials (HL) round one body, or two. */
import type { ReactNode } from "react";

import type { FoundationsGravityResponse } from "@/lib/api/client";
import {
  type Body,
  type Spot,
  contour,
  fieldLine,
  potential,
} from "@/lib/foundations/gravity/field";
import { COLOURS } from "@/lib/foundations/kit/build";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage } from "./Stage";

const LINES = 16;
const EQUIPOTENTIAL = COLOURS.purple;

const path = (points: readonly Spot[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${px(x)} ${px(y)}`).join("");

/** An arrowhead on a line, pointing the way a mass would be pulled: back to the line's start. */
function Head({ line, at }: { line: readonly Spot[]; at: number }) {
  const [p, q] = [line[at], line[at + 1]];
  if (!p || !q) return null;
  const a = (Math.atan2(p[1] - q[1], p[0] - q[0]) * 180) / Math.PI;
  return (
    <path
      d="M5 0L-5 4.5V-4.5Z"
      transform={`translate(${px(p[0])} ${px(p[1])}) rotate(${px(a)})`}
      fill={COLOURS.blue}
    />
  );
}

function Lines({
  bodies,
  shown,
  starts,
  W,
  H,
}: {
  bodies: Body[];
  /** Which bodies get lines of their own. */
  shown: number[];
  starts: number[];
  W: number;
  H: number;
}) {
  const frame = { xMin: -10, xMax: W + 10, yMin: -10, yMax: H + 10 };
  return (
    <g>
      {shown.flatMap((n) => {
        const b = bodies[n]!;
        return Array.from({ length: LINES }, (_, i) => {
          const angle = (2 * Math.PI * (i + 0.5)) / LINES;
          const from: Spot = [
            b.x + starts[n]! * Math.cos(angle),
            b.y + starts[n]! * Math.sin(angle),
          ];
          const line = fieldLine(bodies, from, 3, frame);
          return (
            <g key={`${n},${i}`} data-testid="field-line">
              <path d={path(line)} fill="none" stroke={COLOURS.blue} strokeWidth={1.4} />
              <Head line={line} at={Math.min(16, Math.floor(line.length / 2))} />
            </g>
          );
        });
      })}
    </g>
  );
}

function Planet({ body, r, name }: { body: Body; r: number; name: string }) {
  return (
    <>
      <circle cx={px(body.x)} cy={px(body.y)} r={r} fill={INK} />
      <Label x={body.x} y={body.y + r + 18}>
        {name}
      </Label>
    </>
  );
}

/** The two-body case: the field and the equipotentials, and the place where the pulls cancel. */
export function TwoBodyFieldScene({ run }: { run: FoundationsGravityResponse }) {
  const m = run.setup;
  const o = run.line;
  if (m.kind !== "field_on_line" || !o) return null;
  const [m1, m2, d] = [m.m1!, m.m2!, m.d!];
  // How far along the line the pulls cancel. Very close to a small body, its own part of the map
  // is too small to draw, and its lines would show only the big body's pull.
  const along = o.null_point / d;
  const clear = o.null_between_surfaces && along > 0.03 && along < 0.97;
  const small = clear ? null : along > 0.5 ? 1 : 0;
  return (
    <Stage
      label="Field lines and equipotentials round two bodies"
      note={
        "Blue lines show which way a small mass is pulled. Purple lines join places of equal " +
        "potential (HL): they cross the field lines at right angles, and crowd together where the " +
        "field is strong. " +
        (small === null
          ? "Each body gets 16 lines whatever its mass, so compare spacing round one body only."
          : `The pulls cancel so close to body ${small + 1} that its own field is too small to draw here.`)
      }
    >
      {(W, H) => {
        // Distances to scale; a body too small to see is drawn larger.
        const scale = (W * 0.56) / d;
        const bodies: Body[] = [
          { x: W * 0.22, y: H / 2, mass: m1 / (m1 + m2) },
          { x: W * 0.78, y: H / 2, mass: m2 / (m1 + m2) },
        ];
        const radii = [m.r1!, m.r2!].map((r) => Math.max(6, r * scale));
        const gap: Spot = [bodies[0]!.x + o.null_point * scale, H / 2];
        const level = potential(bodies, gap);
        const frame = { xMin: 0, xMax: W, yMin: 0, yMax: H };
        // Equal steps of potential, with one through the place where the pulls cancel.
        const levels = [-3, -2, -1, 0, 1, 2, 3, 4, 6, 8, 12].map((k) => level * (1 + k / 5));
        // The bodies whose lines are drawn; both still pull on every line.
        const shown = [0, 1].filter((n) => n !== small);
        return (
          <>
            <path
              data-testid="equipotentials"
              d={levels
                .flatMap((v) => contour(bodies, v, frame, Math.round(W / 4)))
                .map(path)
                .join("")}
              fill="none"
              stroke={EQUIPOTENTIAL}
              strokeWidth={1.6}
            />
            <Lines bodies={bodies} shown={shown} starts={radii} W={W} H={H} />
            <Planet body={bodies[0]!} r={radii[0]!} name="Body 1" />
            <Planet body={bodies[1]!} r={radii[1]!} name="Body 2" />
            {clear && (
              <>
                <path
                  d={`M${px(gap[0] - 6)} ${H / 2 - 6}l12 12m0 -12l-12 12`}
                  stroke={COLOURS.orange}
                  strokeWidth={3}
                />
                <Label x={gap[0]} y={H / 2 - 14} colour={COLOURS.orange}>
                  Pulls cancel
                </Label>
              </>
            )}
          </>
        );
      }}
    </Stage>
  );
}

/** The one-body case, as a graph beside the others: V falls in equal steps from circle to circle. */
export function OneBodyFieldMap({ run }: { run: FoundationsGravityResponse }): ReactNode {
  const m = run.setup;
  if (m.kind !== "circular_orbit") return null;
  const ratio = m.r! / m.radius!;
  return (
    <Stage
      id="field-map"
      label="Field lines and equipotentials round the central body"
      note={
        "Blue lines point the way a small mass is pulled: straight at the centre, and further " +
        "apart where the field is weaker. The purple circles are equipotentials (HL), equal steps " +
        "of potential apart. They spread out because the field gets weaker." +
        (ratio > 30 ? " Your orbit is too far out to fit in this picture." : "")
      }
    >
      {(W, H) => {
        const centre: Body = { x: W / 2, y: H / 2, mass: 1 };
        const half = Math.min(W, H) / 2;
        // Smaller when that brings the orbit inside the picture, but never below 5 pixels.
        const planet = Math.max(5, Math.min(0.18 * half, (0.85 * half) / ratio));
        const far = Math.hypot(W, H) / 2;
        // V(r) = −GM/r, so V falls to (1 − k/10) of its surface value at r = R/(1 − k/10).
        const circles = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => planet / (1 - k / 10));
        const orbit = planet * ratio;
        return (
          <>
            <Lines bodies={[centre]} shown={[0]} starts={[planet]} W={W} H={H} />
            <g fill="none" stroke={EQUIPOTENTIAL} strokeWidth={1.6}>
              {circles
                .filter((r) => r < far)
                .map((r) => (
                  <circle key={r} data-testid="equipotential" cx={W / 2} cy={H / 2} r={px(r)} />
                ))}
            </g>
            {orbit < Math.min(W, H) / 2 - 4 && (
              <>
                <circle
                  cx={W / 2}
                  cy={H / 2}
                  r={px(orbit)}
                  fill="none"
                  stroke={SOFT}
                  strokeWidth={2.5}
                  strokeDasharray="6 5"
                />
                <Label x={W / 2} y={H / 2 - orbit - 6} size={12}>
                  Your orbit
                </Label>
              </>
            )}
            <circle cx={W / 2} cy={H / 2} r={px(planet)} fill={INK} />
          </>
        );
      }}
    </Stage>
  );
}
