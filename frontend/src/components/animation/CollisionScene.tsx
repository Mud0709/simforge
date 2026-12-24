/**
 * The collision scene (roadmap 4.1, plan slice 3): the blocks and walls on a line, drawn to
 * scale from the response's exact samples (the even grid, joined with every collision time when
 * there are at most 2,000 collisions). The caption counts the collisions up to the time shown,
 * so a collision that falls between two frames is still counted. Blocks carry data-x in metres.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { readingText } from "@/lib/workspace/readings";
import { clockText, widestClock } from "@/lib/animation/steady";
import { useSize } from "@/lib/workspace/useSize";
import { formatSig } from "@/lib/format";
import { Arrow, BODY_COLOURS, INK, Ruler, SOFT } from "./stage";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";

interface Props {
  t: readonly number[];
  /** Left edges, one list per block, on the grid `t`. */
  x: readonly (readonly number[])[];
  /** Velocity of each block on the same grid, for its arrow; omitted: no arrows. */
  v?: readonly (readonly number[])[];
  widths: readonly number[];
  /** Mass of each block: a heavier block is drawn taller, by the cube root as a cube would be. */
  masses?: readonly number[];
  /** When the picture stops before the run does: the run's own end, in seconds. */
  runsTo?: number;
  leftWall: number | null;
  rightWall: number | null;
  /** Times of the collisions (the response's event rows) and the total. */
  eventTimes: readonly number[];
  eventsTotal: number;
  /** True when the frames are the even grid only (more collisions than are drawn). */
  framesSkipCollisions: boolean;
}

const MARGIN = 24;
const BLOCK = 72;
const TALLEST = 0.4;
const SHORTEST = 26;

/**
 * How many samples the picture needs. With an open side the blocks drift apart for ever, and
 * fitting all of that on screen would leave the collision a few pixels wide; so it stops at
 * three times the last collision's time, or a tenth of the run if that is later: a collision at
 * the very start would otherwise leave a picture of two or three samples.
 */
export function samplesToShow(
  t: readonly number[],
  lastCollision: number | null,
  open: boolean,
): number {
  if (!open || lastCollision === null || lastCollision <= 0) return t.length;
  const until = Math.max(3 * lastCollision, (t.at(-1) ?? 0) / 10);
  const end = t.findIndex((v) => v >= until);
  return end < 1 ? t.length : end + 1;
}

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

/** The line of readings under blocks and discs: the time, the sample and the collisions so far. */
export function CollisionCount({
  t,
  sample,
  times,
  total,
}: {
  t: readonly number[];
  sample: number;
  /** The listed collision times; fewer than `total` when the list was cut short. */
  times: readonly number[];
  total: number;
}) {
  const now = t[sample] as number;
  const seen = countUpTo(times, now);
  return (
    <>
      t = <Reading widest={widestClock(t)}>{clockText(now, t.at(-1) as number)}</Reading> (sample{" "}
      <Reading widest={String(t.length)}>{String(sample + 1)}</Reading> of {t.length}). Collisions
      so far: {times.length < total && seen === times.length ? "at least " : ""}
      <Reading widest={String(times.length)}>{String(seen)}</Reading> of {total}.
    </>
  );
}

function CollisionSceneView({
  t,
  x,
  v,
  widths,
  masses,
  runsTo,
  leftWall,
  rightWall,
  eventTimes,
  eventsTotal,
  framesSkipCollisions,
}: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 340 });
  const floor = Math.round(H * 0.68);
  const heights = useMemo(() => {
    if (!masses) return widths.map(() => BLOCK);
    const heaviest = Math.max(...masses);
    return masses.map((m) => Math.max(SHORTEST, H * TALLEST * Math.cbrt(m / heaviest)));
  }, [masses, widths, H]);
  const tallest = Math.max(...heights);
  const fastest = useMemo(() => Math.max(0, ...(v ?? []).flat().map(Math.abs)), [v]);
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
  }, [x, widths, leftWall, rightWall, W, H]);

  const draw = ({ places, read }: Frame) => {
    const k = (places[0] as Frame["places"][number]).sample;
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated blocks on a line"
        >
          <title>Blocks on a line, positions to scale; grey bars are walls</title>
          <rect width={W} height={floor} fill="var(--field)" />
          <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
          <Ruler toX={toX} width={W} y={floor} />
          {leftWall !== null && (
            <rect
              data-testid="left-wall"
              x={toX(leftWall) - 12}
              y={floor - 1.3 * tallest}
              width={12}
              height={1.3 * tallest}
              fill="#6b7280"
            />
          )}
          {rightWall !== null && (
            <rect
              data-testid="right-wall"
              x={toX(rightWall)}
              y={floor - 1.3 * tallest}
              width={12}
              height={1.3 * tallest}
              fill="#6b7280"
            />
          )}
          {x.map((xs, j) => {
            const left = xs[k] as number;
            const w = widths[j] ?? 0;
            const speed = v?.[j]?.[k];
            const centre = toX(left + w / 2);
            const colour = BODY_COLOURS[j % BODY_COLOURS.length] as string;
            // Labels of neighbouring blocks sit on two levels, so they do not run together.
            const level = floor - tallest - 20 - (j % 2) * 34;
            const h = heights[j] as number;
            return (
              <g key={j}>
                <rect
                  data-testid={`block-${j + 1}`}
                  data-x={String(left)}
                  x={toX(left)}
                  y={floor - h}
                  width={Math.max(toX(left + w) - toX(left), 1)}
                  height={h}
                  rx={3}
                  fill={colour}
                />
                <text
                  x={centre}
                  y={floor - h / 2 + 6}
                  textAnchor="middle"
                  fill="#fff"
                  fontSize={16}
                  fontWeight={650}
                >
                  {j + 1}
                </text>
                {speed !== undefined && (
                  <>
                    <Arrow
                      from={[centre, level]}
                      to={[centre + (fastest > 0 ? (speed / fastest) * 70 : 0), level]}
                      colour={colour}
                    />
                    <text
                      x={centre}
                      y={level - 9}
                      textAnchor="middle"
                      fontSize={13}
                      fontWeight={600}
                      fill={INK}
                    >
                      {readingText({
                        label: "",
                        value: v![j]![read.places[0]!.sample]!,
                        unit: "m/s",
                      })}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
        <SceneNote
          live={
            <CollisionCount
              t={t}
              sample={read.places[0]!.sample}
              times={eventTimes}
              total={eventsTotal}
            />
          }
        >
          Positions to scale, from the exact motion
          {masses && new Set(masses).size > 1 ? "; heavier blocks are taller" : ""}.
          {runsTo !== undefined &&
            ` The picture stops here at ${formatSig(t.at(-1) as number, 3)} s; the run goes on to ${formatSig(runsTo, 3)} s.`}
          {framesSkipCollisions ? " Frames are the even grid only and may skip collisions." : ""}
        </SceneNote>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const CollisionScene = memo(CollisionSceneView);
