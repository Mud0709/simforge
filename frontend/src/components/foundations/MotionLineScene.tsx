/** P1: a trolley on a straight track, moved by the run's own s-t numbers. */
import { useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import type { FoundationsKinematicsResponse } from "@/lib/api/client";
import { COLOURS, whole } from "@/lib/foundations/kit/build";
import { clockText, steady, widestClock } from "@/lib/animation/steady";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { Arrow, INK, Ruler, SOFT } from "../animation/stage";
import { Label, Stage } from "./Stage";

type Curves = NonNullable<FoundationsKinematicsResponse["line_curves"]>;
const MARKS = 10;

export function MotionLineScene({ curves: c }: { curves: Curves }) {
  const tracks = useMemo(() => [{ t: c.t }], [c.t]);
  const last = c.t.length - 1;
  const metres = useMemo(() => steady(c.s, " m"), [c.s]);
  const speed = useMemo(() => steady(c.v, " m/s"), [c.v]);
  const fastest = Math.max(...c.v.map(Math.abs));
  const [low, high] = [Math.min(...c.s, 0), Math.max(...c.s, 0)];
  const room = 0.08 * (high - low || 1);
  // Where it was at equal times: far apart means fast.
  const stops = Array.from({ length: MARKS + 1 }, (_, i) => Math.round((i * last) / MARKS));
  const a = c.a[0] ?? 0;
  return (
    <AnimationPlayer tracks={tracks}>
      {({ index: k, read }) => {
        const [s, v] = [c.s[k]!, c.v[k]!];
        const said = read.index;
        return (
          <Stage
            label="A trolley moving along a straight track"
            live={
              <>
                After{" "}
                <Reading widest={widestClock(c.t)}>{clockText(c.t[said]!, c.t[last]!)}</Reading>:
                displacement <Reading widest={metres.widest}>{metres.text(c.s[said]!)}</Reading>,
                velocity <Reading widest={speed.widest}>{speed.text(c.v[said]!)}</Reading>.
              </>
            }
            note="The marks show where it was at equal times."
          >
            {(W, H) => {
              const { toX } = fitTransform(
                { xMin: low - room, xMax: high + room, yMin: 0, yMax: 1 },
                { x: 50, y: 0, width: W - 100, height: H },
                false,
              );
              const floor = Math.round(H * 0.7);
              const x = toX(s);
              const arrow = (value: number, most: number) =>
                most > 0 ? (value / most) * Math.min(90, W * 0.18) : 0;
              return (
                <>
                  <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
                  <Ruler toX={toX} width={W} y={floor} count={Math.max(3, W / 110)} />
                  <path d={`M${toX(0)} ${floor}v-120`} stroke={SOFT} strokeDasharray="4 5" />
                  <Label x={toX(0)} y={floor - 128} colour={SOFT} size={12}>
                    Start
                  </Label>
                  {stops
                    .filter((i) => i <= k)
                    .map((i) => (
                      <circle key={i} cx={toX(c.s[i]!)} cy={floor - 8} r={3.5} fill={SOFT} />
                    ))}
                  <rect
                    data-testid="trolley"
                    data-x={String(s)}
                    x={x - 27}
                    y={floor - 44}
                    width={54}
                    height={28}
                    rx={4}
                    fill={COLOURS.orange}
                  />
                  <g fill={INK}>
                    <circle cx={x - 15} cy={floor - 9} r={9} />
                    <circle cx={x + 15} cy={floor - 9} r={9} />
                  </g>
                  <Arrow from={[toX(0), floor + 38]} to={[x, floor + 38]} colour={COLOURS.orange} />
                  <Label x={(toX(0) + x) / 2} y={floor + 58} colour={COLOURS.orange}>
                    s = {metres.text(c.s[said]!)}
                  </Label>
                  <Arrow
                    from={[x, floor - 60]}
                    to={[x + arrow(v, fastest), floor - 60]}
                    colour={COLOURS.blue}
                  />
                  <Label x={x} y={floor - 70} colour={COLOURS.blue}>
                    v = {speed.text(c.v[said]!)}
                  </Label>
                  {a !== 0 && (
                    <>
                      <Arrow
                        from={[x, floor - 94]}
                        to={[x + Math.sign(a) * 45, floor - 94]}
                        colour={COLOURS.green}
                      />
                      <Label x={x} y={floor - 104} colour={COLOURS.green}>
                        a = {whole(a)} m/s²
                      </Label>
                    </>
                  )}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
