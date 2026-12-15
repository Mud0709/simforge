/**
 * The discs scene (roadmap 4.2, plan D11): the discs in their box, drawn to scale with one scale
 * for both axes, from the response's exact samples (the even grid, joined with every collision
 * time when there are at most 2,000 collisions). As in the line scene, the caption counts the
 * collisions up to the time shown, so one that falls between two frames is still counted.
 * Discs carry data-x and data-y in metres.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { formatSig } from "@/lib/format";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { countUpTo } from "./CollisionScene";

interface Props {
  t: readonly number[];
  /** Centres, one list per disc, on the grid `t`. */
  x: readonly (readonly number[])[];
  y: readonly (readonly number[])[];
  radii: readonly number[];
  boxWidth: number;
  boxHeight: number;
  /** Times of the collisions (the response's event rows) and the total. */
  eventTimes: readonly number[];
  eventsTotal: number;
  /** True when the frames are the even grid only (more collisions than are drawn). */
  framesSkipCollisions: boolean;
}

const W = 600;
const H = 400;
const MARGIN = 10;
const COLOURS = [
  "var(--series-2)",
  "var(--series-1)",
  "var(--series-3)",
  "var(--series-5)",
  "var(--series-5)",
  "var(--series-7)",
  "var(--series-6)",
  "var(--series-muted)",
];

function DiscSceneView({
  t,
  x,
  y,
  radii,
  boxWidth,
  boxHeight,
  eventTimes,
  eventsTotal,
  framesSkipCollisions,
}: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const { toX, toY } = useMemo(
    () =>
      fitTransform(
        { xMin: 0, xMax: boxWidth, yMin: 0, yMax: boxHeight },
        { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
        true,
      ),
    [boxWidth, boxHeight],
  );
  const scale = toX(1) - toX(0);

  const draw = ({ places }: Frame) => {
    const k = (places[0] as Frame["places"][number]).sample;
    const now = t[k] as number;
    const seen = countUpTo(eventTimes, now);
    return (
      <div data-testid="scene">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated discs in a box"
          style={{ width: "100%", maxWidth: W }}
        >
          <title>Discs in a box, positions and sizes to scale</title>
          <rect
            data-testid="box"
            x={toX(0)}
            y={toY(boxHeight)}
            width={toX(boxWidth) - toX(0)}
            height={toY(0) - toY(boxHeight)}
            fill="none"
            stroke="var(--series-muted)"
            strokeWidth={3}
          />
          {x.map((xs, j) => {
            const cx = xs[k] as number;
            const cy = y[j]?.[k] as number;
            const r = radii[j] ?? 0;
            return (
              <g key={j}>
                <circle
                  data-testid={`disc-${j + 1}`}
                  data-x={String(cx)}
                  data-y={String(cy)}
                  cx={toX(cx)}
                  cy={toY(cy)}
                  r={Math.max(r * scale, 1)}
                  fill={COLOURS[j % COLOURS.length]}
                  fillOpacity={0.85}
                />
                <text
                  x={toX(cx)}
                  y={toY(cy) + 5}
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
          of {eventsTotal}. Positions and sizes to scale, from the exact motion.
          {framesSkipCollisions ? " Frames are the even grid only and may skip collisions." : ""}
          {(places[0] as Frame["places"][number]).ended ? " Ended." : ""}
        </p>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const DiscScene = memo(DiscSceneView);
