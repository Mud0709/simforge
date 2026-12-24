/** P16: field lines and equipotentials of two charges, the place without a field, and your point. */
import {
  type Body,
  type Spot,
  contour,
  fieldLine,
  potential,
} from "@/lib/foundations/gravity/field";
import { COLOURS } from "@/lib/foundations/kit/build";
import { atPoint } from "@/lib/foundations/kit/charges";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { Arrow, INK, px } from "../animation/stage";
import { Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.charges"];
const MOST = 16;
const RADIUS = 13;
const path = (points: readonly Spot[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${px(x)} ${px(y)}`).join("");

/**
 * The lines to draw: `MOST` from the larger charge and a fair share from the other. Between
 * unlike charges the smaller one's lines are the ones that arrive, so it needs none of its own.
 */
export function linesOf(q: readonly [number, number]): [number, number] {
  const largest = Math.max(Math.abs(q[0]), Math.abs(q[1]));
  const share = (v: number) => Math.max(2, 2 * Math.round((MOST * Math.abs(v)) / largest / 2));
  if (q[0] > 0 === q[1] > 0) return [share(q[0]), share(q[1])];
  return Math.abs(q[0]) >= Math.abs(q[1]) ? [MOST, 0] : [0, MOST];
}

export function ChargesScene({ run: { parameters: p, result: r } }: { run: R }) {
  const q = [p.charge_1!, p.charge_2!] as const;
  const d = p.distance!;
  const zero = r.zero_at;
  const here = atPoint({ parameters: p, result: r });
  // What the picture has room for, in cm.
  const zeroShown = zero !== null && zero > -4 * d && zero < 5 * d;
  const pointShown = Math.hypot(p.point_x! - d / 2, p.point_y!) < 4 * d;
  const xs = [0, d, ...(zeroShown ? [zero] : []), ...(pointShown ? [p.point_x!] : [])];
  const [low, high] = [Math.min(...xs), Math.max(...xs)];
  return (
    <Stage
      label="Field lines and equipotentials round two charges"
      note={
        "Blue lines show which way a small positive charge is pushed. Purple lines join places of " +
        "equal potential (HL) and cross the field lines at right angles." +
        (!pointShown
          ? " Your point is too far away for this picture."
          : here.strength > 0
            ? " The black arrow shows only the direction of the field at P."
            : " At P there is no field.")
      }
    >
      {(W, H) => {
        const scale = Math.min(
          (W * 0.62) / Math.max(high - low, d),
          pointShown ? (H / 2 - 74) / Math.max(Math.abs(p.point_y!), 1e-9) : Infinity,
          (W * 0.36) / d,
        );
        const at = (x: number, y: number): Spot => [
          W / 2 + (x - (low + high) / 2) * scale,
          H / 2 - y * scale,
        ];
        const spots = [at(0, 0), at(d, 0)] as const;
        // `fieldLine` runs against the pull of masses, which is along the push of charges.
        const bodies = (sign: number): Body[] =>
          spots.map(([x, y], i) => ({ x, y, mass: sign * q[i]! }));
        const frame = { xMin: -10, xMax: W + 10, yMin: -10, yMax: H + 10 };
        const counts = linesOf(q);
        const start = Math.min(RADIUS, 0.25 * d * scale);
        const lines = [0, 1].flatMap((n) => {
          const sign = q[n]! > 0 ? 1 : -1;
          return Array.from({ length: counts[n]! }, (_, i) => {
            const angle = (2 * Math.PI * (i + 0.5)) / counts[n]!;
            const [x, y] = spots[n]!;
            const whole = fieldLine(
              bodies(sign),
              [x + start * Math.cos(angle), y + start * Math.sin(angle)],
              3,
              frame,
            );
            // A line that arrives at the other charge ends there.
            const [ox, oy] = spots[1 - n]!;
            const end = whole.findIndex(([a, b]) => Math.hypot(a - ox, b - oy) < start);
            return { key: `${n},${i}`, out: sign > 0, line: end < 0 ? whole : whole.slice(0, end) };
          });
        });
        // Steps of potential that fit the stronger charge, on both sides of zero.
        const size = Math.max(Math.abs(q[0]), Math.abs(q[1])) / (d * scale);
        const levels = [0.6, 1, 1.5, 2.2, 3.5, 6].flatMap((k) => [k * size, -k * size]);
        const mark = zeroShown ? at(zero, 0) : null;
        const point = pointShown ? at(p.point_x!, p.point_y!) : null;
        const arrow = here.strength > 0 ? 46 / here.strength : 0;
        const view = { xMin: 0, xMax: W, yMin: 0, yMax: H };
        const all = bodies(-1);
        return (
          <>
            <path
              data-testid="equipotentials"
              d={[0, ...levels]
                .filter((v) => all.some((b) => b.mass * v < 0) || r.attract)
                .flatMap((v) => contour(all, v, view, Math.round(W / 4)))
                .map(path)
                .join("")}
              fill="none"
              stroke={COLOURS.purple}
              strokeWidth={1.3}
              opacity={0.7}
            />
            {lines.map(({ key, line, out }) => {
              const i = Math.min(18, Math.floor(line.length / 2));
              const [a, b] = [line[i], line[i + 1]];
              const turn =
                a && b
                  ? (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + (out ? 0 : 180)
                  : 0;
              return (
                <g key={key} data-testid="field-line">
                  <path d={path(line)} fill="none" stroke={COLOURS.blue} strokeWidth={1.4} />
                  {a && b && (
                    <path
                      d="M5 0L-5 4.5V-4.5Z"
                      transform={`translate(${px(a[0])} ${px(a[1])}) rotate(${px(turn)})`}
                      fill={COLOURS.blue}
                    />
                  )}
                </g>
              );
            })}
            {spots.map(([x, y], n) => (
              <g key={n}>
                <circle
                  cx={px(x)}
                  cy={px(y)}
                  r={RADIUS}
                  fill={q[n]! > 0 ? "#dc2626" : "#1d4ed8"}
                  stroke="var(--field)"
                  strokeWidth={2}
                />
                <path
                  d={`M${px(x - 6)} ${px(y)}h12${q[n]! > 0 ? `M${px(x)} ${px(y - 6)}v12` : ""}`}
                  stroke="#fff"
                  strokeWidth={2.5}
                />
                <Label x={x} y={y + RADIUS + 17}>
                  Charge {n + 1}
                </Label>
              </g>
            ))}
            {mark && (
              <>
                <path
                  d={`M${px(mark[0] - 6)} ${px(mark[1] - 6)}l12 12m0 -12l-12 12`}
                  stroke={COLOURS.orange}
                  strokeWidth={3}
                />
                <Label x={mark[0]} y={mark[1] - 14} colour={COLOURS.orange}>
                  No field
                </Label>
              </>
            )}
            {point && (
              <>
                {here.strength > 0 && (
                  <g data-testid="field-at-point">
                    <Arrow
                      from={point}
                      to={[point[0] + here.field[0]! * arrow, point[1] - here.field[1]! * arrow]}
                      colour={INK}
                      width={3.5}
                    />
                  </g>
                )}
                <circle cx={px(point[0])} cy={px(point[1])} r={5} fill={INK} />
                <Label x={point[0] - 10} y={point[1] + 16} anchor="end">
                  P
                </Label>
              </>
            )}
          </>
        );
      }}
    </Stage>
  );
}
