/** P8: the circuit diagram, with charge moving at a speed that follows each current. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.circuits"];
type Point = readonly [number, number];

const GAP = 26;
const RESISTOR_COLOURS = [COLOURS.blue, COLOURS.orange, COLOURS.green];

const lengthOf = (path: readonly Point[]) =>
  path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i]![0], y - path[i]![1]), 0);

/** The point `d` along a path of straight wires. */
function along(path: readonly Point[], d: number): Point {
  let left = d;
  for (let i = 1; i < path.length; i++) {
    const [[x0, y0], [x1, y1]] = [path[i - 1]!, path[i]!];
    const size = Math.hypot(x1 - x0, y1 - y0);
    if (left <= size && size > 0)
      return [x0 + ((x1 - x0) * left) / size, y0 + ((y1 - y0) * left) / size];
    left -= size;
  }
  return path.at(-1)!;
}

export function CircuitScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const tracks = useMemo(() => [{ t: evenTimes(12, 720) }], []);
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => (
        <Stage
          label="Circuit diagram with moving charge"
          note="The dots are charge going round. Twice the current is twice the speed. Real charges drift far more slowly."
        >
          {(W, H) => {
            const narrow = W < 560;
            const [left, right] = [px(W * 0.1), px(W * 0.9)];
            const [top, bottom] = [px(H * 0.2), px(H * 0.84)];
            const [i1, i2, i3] = r.resistors.map((x) => x.current) as [number, number, number];
            const mid = W / 2;
            /** Where each resistor sits, and the wires with the current in them. */
            const wires: { path: Point[]; current: number }[] = [];
            let places: Point[];
            if (p.layout === "series") {
              places = [0.27, 0.5, 0.73].map((f) => [px(W * f), top]);
              wires.push({
                path: [
                  [mid, bottom],
                  [left, bottom],
                  [left, top],
                  [right, top],
                  [right, bottom],
                  [mid, bottom],
                ],
                current: r.current,
              });
            } else if (p.layout === "parallel") {
              const rows = [0.14, 0.36, 0.58].map((f) => px(H * f));
              const [a, b] = [px(W * 0.22), px(W * 0.78)];
              places = rows.map((y) => [mid, y]);
              // Each branch carries its own current all the way round, so junctions add up by eye.
              wires.push(
                {
                  path: [
                    [mid, bottom],
                    [left, bottom],
                    [left, rows[2]!],
                    [a, rows[2]!],
                  ],
                  current: r.current,
                },
                {
                  path: [
                    [b, rows[2]!],
                    [right, rows[2]!],
                    [right, bottom],
                    [mid, bottom],
                  ],
                  current: r.current,
                },
                {
                  path: [
                    [a, rows[2]!],
                    [b, rows[2]!],
                  ],
                  current: i3,
                },
                {
                  path: [
                    [a, rows[2]!],
                    [a, rows[1]!],
                    [b, rows[1]!],
                    [b, rows[2]!],
                  ],
                  current: i2,
                },
                {
                  path: [
                    [a, rows[2]!],
                    [a, rows[0]!],
                    [b, rows[0]!],
                    [b, rows[2]!],
                  ],
                  current: i1,
                },
              );
            } else {
              const [a, b] = [px(W * 0.5), px(W * 0.86)];
              const [up, down] = [px(H * 0.17), px(H * 0.52)];
              const middle = px((up + down) / 2);
              places = [
                [px(W * 0.29), middle],
                [px((a + b) / 2), up],
                [px((a + b) / 2), down],
              ];
              const end = px(W * 0.94);
              wires.push(
                {
                  path: [
                    [mid, bottom],
                    [px(W * 0.08), bottom],
                    [px(W * 0.08), middle],
                    [a, middle],
                  ],
                  current: i1,
                },
                {
                  path: [
                    [b, middle],
                    [end, middle],
                    [end, bottom],
                    [mid, bottom],
                  ],
                  current: i1,
                },
                {
                  path: [
                    [a, middle],
                    [a, up],
                    [b, up],
                    [b, middle],
                  ],
                  current: i2,
                },
                {
                  path: [
                    [a, middle],
                    [a, down],
                    [b, down],
                    [b, middle],
                  ],
                  current: i3,
                },
              );
            }
            const box = narrow ? 44 : 64;
            const speed = 70 / Math.max(r.current, 1e-300);
            return (
              <>
                {wires.map((w, i) => (
                  <polyline
                    key={i}
                    points={w.path.join(" ")}
                    fill="none"
                    stroke={INK}
                    strokeWidth={2.5}
                  />
                ))}
                <g fill="#e4570f" data-testid="charge">
                  {wires.flatMap((w, i) => {
                    const total = lengthOf(w.path);
                    const n = Math.max(1, Math.round(total / GAP));
                    const step = total / n;
                    const moved = (speed * w.current * tau) % step;
                    return Array.from({ length: n }, (_, k) => {
                      const [x, y] = along(w.path, k * step + moved);
                      return <circle key={`${i},${k}`} cx={px(x)} cy={px(y)} r={4} />;
                    });
                  })}
                </g>
                {r.resistors.map((x, i) => {
                  const [cx, cy] = places[i]!;
                  return (
                    <g key={x.name}>
                      <rect
                        x={cx - box / 2}
                        y={cy - 13}
                        width={box}
                        height={26}
                        fill={RESISTOR_COLOURS[i]}
                        stroke={INK}
                        strokeWidth={2}
                      />
                      <text
                        x={cx}
                        y={cy + 5}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={600}
                        fill="#fff"
                      >
                        {x.name}
                      </text>
                      <Label x={cx} y={cy + 30} size={12}>
                        {whole(x.current)} A, {whole(x.voltage)} V
                      </Label>
                    </g>
                  );
                })}
                <rect x={mid - 9} y={bottom - 24} width={18} height={48} fill="var(--field)" />
                <path d={`M${mid - 8} ${bottom - 22}v44`} stroke={INK} strokeWidth={2.5} />
                <path d={`M${mid + 8} ${bottom - 12}v24`} stroke={INK} strokeWidth={7} />
                <Label x={mid} y={bottom - 30} size={12}>
                  Cell {whole(p.emf!)} V
                </Label>
                <Label x={mid + 22} y={bottom + 22} size={12} anchor="start">
                  {whole(r.current)} A
                </Label>
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
