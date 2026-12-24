/**
 * The gas scene (roadmap 4.5): every disc in its box, drawn to scale with one scale for both
 * axes, coloured by species. The frames are 100 snapshots evenly spread in time, so the many
 * collisions between two frames are not drawn: the caption says so. Discs carry data-x and
 * data-y in metres, as the discs scene's do.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { useSize } from "@/lib/workspace/useSize";
import { clockText, widestClock } from "@/lib/animation/steady";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";

interface Props {
  t: readonly number[];
  /** Centres, one list per frame (each with one value per disc). */
  x: readonly (readonly number[])[];
  y: readonly (readonly number[])[];
  /** Species index of each disc. */
  species: readonly number[];
  radius: number;
  boxWidth: number;
  boxHeight: number;
  /** Total events in the run, for the caption. */
  events: number;
}

const MARGIN = 12;
export const SPECIES_COLOURS = ["#2563eb", "#ea580c"];

function GasSceneView({ t, x, y, species, radius, boxWidth, boxHeight, events }: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 500 });
  const { toX, toY } = useMemo(
    () =>
      fitTransform(
        { xMin: 0, xMax: boxWidth, yMin: 0, yMax: boxHeight },
        { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
        true,
      ),
    [boxWidth, boxHeight, W, H],
  );
  // Discs far smaller than the box would vanish, so they are drawn at least 1 px across; the
  // caption then says the sizes are not to scale (plan D8).
  const rTrue = radius * (toX(1) - toX(0));
  const r = Math.max(rTrue, 1);
  const sizes =
    rTrue >= 1
      ? "Positions and sizes to scale."
      : "Positions to scale; the discs are drawn larger than scale (too small to see).";

  const draw = ({ places, read }: Frame) => {
    const k = places[0]!.sample;
    const xs = x[k] ?? [];
    const ys = y[k] ?? [];
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated gas of discs in a box"
        >
          <title>Gas of discs in a box</title>
          <rect
            data-testid="box"
            x={toX(0)}
            y={toY(boxHeight)}
            width={toX(boxWidth) - toX(0)}
            height={toY(0) - toY(boxHeight)}
            fill="var(--field)"
            stroke="#6b7280"
            strokeWidth={3}
          />
          {xs.map((cx, j) => {
            const cy = ys[j] as number;
            return (
              <circle
                key={j}
                data-testid="gas-disc"
                data-species={species[j] ?? 0}
                data-x={String(cx)}
                data-y={String(cy)}
                cx={toX(cx)}
                cy={toY(cy)}
                r={r}
                fill={SPECIES_COLOURS[(species[j] ?? 0) % SPECIES_COLOURS.length]}
              />
            );
          })}
        </svg>
        <SceneNote
          live={
            <>
              t ={" "}
              <Reading widest={widestClock(t)}>
                {clockText(t[read.index] as number, t.at(-1) as number)}
              </Reading>{" "}
              (frame <Reading widest={String(t.length)}>{String(read.index + 1)}</Reading> of{" "}
              {t.length}), {xs.length} discs, {events} events in the run.
            </>
          }
        >
          {sizes} The frames skip collisions: many happen between two frames and are not drawn.
        </SceneNote>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const GasScene = memo(GasSceneView);
