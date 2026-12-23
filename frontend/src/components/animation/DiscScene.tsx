/**
 * The discs scene (roadmap 4.2, plan D11): the discs in their box, drawn to scale with one scale
 * for both axes, from the response's exact samples (the even grid, joined with every collision
 * time when there are at most 2,000 collisions). As in the line scene, the caption counts the
 * collisions up to the time shown, so one that falls between two frames is still counted.
 * Discs carry data-x and data-y in metres.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { useSize } from "@/lib/workspace/useSize";
import { formatSig } from "@/lib/format";
import { Arrow, BODY_COLOURS, INK, SOFT } from "./stage";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { countUpTo } from "./CollisionScene";

interface Props {
  t: readonly number[];
  /** Centres, one list per disc, on the grid `t`. */
  x: readonly (readonly number[])[];
  y: readonly (readonly number[])[];
  /** Velocities on the same grid, for the arrows; omitted: no arrows. */
  vx?: readonly (readonly number[])[];
  vy?: readonly (readonly number[])[];
  radii: readonly number[];
  boxWidth: number;
  boxHeight: number;
  /** Times of the collisions (the response's event rows) and the total. */
  eventTimes: readonly number[];
  eventsTotal: number;
  /** True when the frames are the even grid only (more collisions than are drawn). */
  framesSkipCollisions: boolean;
}

const MARGIN = 14;

function DiscSceneView({
  t,
  x,
  y,
  vx,
  vy,
  radii,
  boxWidth,
  boxHeight,
  eventTimes,
  eventsTotal,
  framesSkipCollisions,
}: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const fastest = useMemo(
    () =>
      Math.max(
        0,
        ...(vx ?? []).flatMap((u, j) => u.map((a, i) => Math.hypot(a, vy?.[j]?.[i] ?? 0))),
      ),
    [vx, vy],
  );
  const { toX, toY } = useMemo(
    () =>
      fitTransform(
        { xMin: 0, xMax: boxWidth, yMin: 0, yMax: boxHeight },
        { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
        true,
      ),
    [boxWidth, boxHeight, W, H],
  );
  const scale = toX(1) - toX(0);

  const draw = ({ places }: Frame) => {
    const k = (places[0] as Frame["places"][number]).sample;
    const now = t[k] as number;
    const seen = countUpTo(eventTimes, now);
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated discs in a box"
        >
          <title>Discs in a box, positions and sizes to scale</title>
          <rect
            data-testid="box"
            x={toX(0)}
            y={toY(boxHeight)}
            width={toX(boxWidth) - toX(0)}
            height={toY(0) - toY(boxHeight)}
            fill="var(--field)"
            stroke={SOFT}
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
                  fill={BODY_COLOURS[j % BODY_COLOURS.length]}
                />
                {vx && vy && fastest > 0 && (
                  <Arrow
                    from={[toX(cx), toY(cy)]}
                    to={[
                      toX(cx) + ((vx[j]?.[k] ?? 0) / fastest) * 70,
                      toY(cy) - ((vy[j]?.[k] ?? 0) / fastest) * 70,
                    ]}
                    colour={INK}
                    width={2.5}
                  />
                )}
                <text x={toX(cx)} y={toY(cy) + 5} textAnchor="middle" fill="#fff" fontSize={14}>
                  {j + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="stage-note" data-testid="scene-caption">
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
