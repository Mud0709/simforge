/**
 * The oscillator scene (docs/plans/ROADMAP_2_6_PLAN.md, D9-D11): a wall, a schematic spring, an
 * equilibrium mark at x = 0 and two markers on a horizontal track, the numerical x (solid) and the
 * exact x (hollow). Positions are the series' samples, to scale (the scale is set by the larger
 * |x| of both tracks); the spring's coils are only a drawing. Markers carry data-x in metres.
 */
import { memo, useMemo } from "react";

import { formatSig } from "@/lib/format";
import { fitTransform } from "@/lib/animation/timeline";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";

interface Props {
  t: readonly number[];
  x: readonly number[];
  xExact: readonly number[];
  /** The response's `cycles`: turns on the D9 under-resolved-motion warning. */
  cycles: number;
}

const W = 600;
const H = 120;
const MID = H / 2;
const WALL = 20;
const MARGIN = 50;
const NUMERICAL = "var(--series-2)";
const EXACT = "var(--series-1)";

/** A zig-zag from x0 to x1 on the track's line: schematic, not to scale in its coils. */
function springPath(x0: number, x1: number): string {
  const coils = 12;
  const pts = [`${x0},${MID}`];
  for (let k = 0; k < 2 * coils; k++) {
    const px = x0 + ((k + 0.5) / (2 * coils)) * (x1 - x0);
    pts.push(`${px},${MID + (k % 2 === 0 ? -10 : 10)}`);
  }
  pts.push(`${x1},${MID}`);
  return pts.join(" ");
}

function OscillatorSceneView({ t, x, xExact, cycles }: Props) {
  const tracks = useMemo(() => [{ t }, { t }], [t]);
  const scene = useMemo(() => {
    const amp = Math.max(...x.map(Math.abs), ...xExact.map(Math.abs)) || 1;
    const { toX } = fitTransform(
      { xMin: -amp, xMax: amp, yMin: -1, yMax: 1 },
      { x: MARGIN, y: 0, width: W - 2 * MARGIN, height: H },
      false,
    );
    const frame = (
      <>
        <rect x={0} y={MID - 30} width={WALL} height={60} fill="var(--series-muted)" />
        <line
          x1={toX(0)}
          x2={toX(0)}
          y1={MID - 28}
          y2={MID + 28}
          stroke="var(--series-muted)"
          strokeDasharray="4"
          data-testid="equilibrium"
        />
      </>
    );
    return { toX, frame };
  }, [x, xExact]);

  const draw = ({ places }: Frame) => {
    const [num, ref] = places as [Frame["places"][number], Frame["places"][number]];
    const xn = x[num.sample] as number;
    const xe = xExact[ref.sample] as number;
    return (
      <div data-testid="scene">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated oscillator: a mass on a spring"
          style={{ width: "100%", maxWidth: W }}
        >
          <title>
            Mass on a spring; solid marker numerical, hollow marker exact; dashed line is x = 0
          </title>
          {scene.frame}
          <polyline
            points={springPath(WALL, scene.toX(xn))}
            fill="none"
            stroke="var(--series-muted)"
          />
          <circle
            data-testid="marker-reference"
            data-x={String(xe)}
            data-sample={ref.sample}
            cx={scene.toX(xe)}
            cy={MID}
            r={13}
            fill="none"
            stroke={EXACT}
            strokeWidth={2}
          />
          <circle
            data-testid="marker-numerical"
            data-x={String(xn)}
            data-sample={num.sample}
            cx={scene.toX(xn)}
            cy={MID}
            r={9}
            fill={NUMERICAL}
          />
        </svg>
        <p className="note" data-testid="scene-caption">
          Filled dot: the computer&apos;s answer, x = {formatSig(xn, 3)} m. Ring: the exact formula,
          x = {formatSig(xe, 3)} m. Spring coils are only a drawing; positions are to scale.
          {num.ended ? " Ended." : ""}
        </p>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} cycles={cycles}>
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const OscillatorScene = memo(OscillatorSceneView);
