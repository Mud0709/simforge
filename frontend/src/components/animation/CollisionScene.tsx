/**
 * The collision scene (roadmap 4.1, plan slice 3): the blocks and walls on a line, drawn to
 * scale from the response's exact samples (the even grid, joined with every collision time when
 * there are at most 2,000 collisions). The caption counts the collisions up to the time shown,
 * so a collision that falls between two frames is still counted. Blocks carry data-x in metres.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { formatSig } from "@/lib/format";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";

interface Props {
  t: readonly number[];
  /** Left edges, one list per block, on the grid `t`. */
  x: readonly (readonly number[])[];
  widths: readonly number[];
  leftWall: number | null;
  rightWall: number | null;
  /** Times of the collisions (the response's event rows) and the total. */
  eventTimes: readonly number[];
  eventsTotal: number;
  /** True when the frames are the even grid only (more collisions than are drawn). */
  framesSkipCollisions: boolean;
}

const W = 600;
const H = 110;
const MID = 60;
const MARGIN = 20;
const COLOURS = ["var(--series-2)", "var(--series-1)", "var(--series-3)", "var(--series-5)"];

/** How many of the sorted times are at or before `tau`. */
export function countUpTo(times: readonly number[], tau: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((times[mid] as number) <= tau) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function CollisionSceneView({
  t,
  x,
  widths,
  leftWall,
  rightWall,
  eventTimes,
  eventsTotal,
  framesSkipCollisions,
}: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const toX = useMemo(() => {
    const lefts = x.flat();
    const rights = x.flatMap((xs, j) => xs.map((v) => v + (widths[j] ?? 0)));
    let lo = Math.min(...lefts, ...(leftWall === null ? [] : [leftWall]));
    let hi = Math.max(...rights, ...(rightWall === null ? [] : [rightWall]));
    if (!(hi > lo)) hi = lo + 1;
    const pad = 0.02 * (hi - lo);
    lo -= pad;
    hi += pad;
    return fitTransform(
      { xMin: lo, xMax: hi, yMin: 0, yMax: 1 },
      { x: MARGIN, y: 0, width: W - 2 * MARGIN, height: H },
      false,
    ).toX;
  }, [x, widths, leftWall, rightWall]);

  const draw = ({ places }: Frame) => {
    const k = (places[0] as Frame["places"][number]).sample;
    const now = t[k] as number;
    const seen = countUpTo(eventTimes, now);
    return (
      <div data-testid="scene">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated blocks on a line"
          style={{ width: "100%", maxWidth: W }}
        >
          <title>Blocks on a line, positions to scale; grey bars are walls</title>
          <line x1={0} x2={W} y1={MID + 20} y2={MID + 20} stroke="var(--series-muted)" />
          {leftWall !== null && (
            <rect
              data-testid="left-wall"
              x={toX(leftWall) - 6}
              y={MID - 40}
              width={6}
              height={60}
              fill="var(--series-muted)"
            />
          )}
          {rightWall !== null && (
            <rect
              data-testid="right-wall"
              x={toX(rightWall)}
              y={MID - 40}
              width={6}
              height={60}
              fill="var(--series-muted)"
            />
          )}
          {x.map((xs, j) => {
            const left = xs[k] as number;
            const w = widths[j] ?? 0;
            return (
              <g key={j}>
                <rect
                  data-testid={`block-${j + 1}`}
                  data-x={String(left)}
                  x={toX(left)}
                  y={MID - 20}
                  width={Math.max(toX(left + w) - toX(left), 1)}
                  height={40}
                  fill={COLOURS[j % COLOURS.length]}
                  fillOpacity={0.85}
                />
                <text
                  x={toX(left + w / 2)}
                  y={MID + 5}
                  textAnchor="middle"
                  fill="var(--on-series)"
                  fontSize={14}
                >
                  {j + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="note" data-testid="scene-caption">
          t = {formatSig(now, 6)} s (sample {k + 1} of {t.length}). Collisions so far:{" "}
          {eventTimes.length < eventsTotal && seen === eventTimes.length
            ? `at least ${seen}`
            : seen}{" "}
          of {eventsTotal}. Positions to scale, from the exact motion.
          {framesSkipCollisions ? " Frames are the even grid only and may skip collisions." : ""}
          {(places[0] as Frame["places"][number]).ended ? " Ended." : ""}
        </p>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const CollisionScene = memo(CollisionSceneView);
