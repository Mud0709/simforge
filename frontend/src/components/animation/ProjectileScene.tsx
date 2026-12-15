/**
 * The x-y flight scene (docs/plans/ROADMAP_2_6_PLAN.md, D3, D10, D11). Two tracks, each on its own
 * time grid: the numerical body (solid marker) and a reference (hollow ghost). Every position drawn
 * is a sample of the API's series (sample-and-hold, nothing interpolated); markers carry the
 * series numbers in model units (m) as data-x/data-y, written with String(value). One scale
 * serves both axes. The linear page's reference is the exact position at the numerical grid's
 * times; the quadratic page's is the drag-free flight on its own grid.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";

interface Props {
  t: readonly number[];
  x: readonly number[];
  y: readonly number[];
  refT: readonly number[];
  refX: readonly number[];
  refY: readonly number[];
  /** What the ghost is, e.g. "Vacuum, exact". */
  referenceLabel: string;
  /** What the solid body is, when not a solver's dense output (e.g. "closed form (suvat)"). */
  bodyLabel?: string;
}

const W = 600;
const H = 300;
const MARGIN = 24;
const NUMERICAL = "var(--series-2)";
const EXACT = "var(--series-1)";

/** [lo, hi] of values and 0 (the ground and the launch point); a zero extent is widened. */
function bounds(values: readonly number[], otherSpan: number): [number, number] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  if (hi > lo) return [lo, hi];
  const h = otherSpan > 0 ? otherSpan / 4 : 1; // a vertical launch has no x extent
  return [lo - h, hi + h];
}

function ProjectileSceneView({ t, x, y, refT, refX, refY, referenceLabel, bodyLabel }: Props) {
  const tracks = useMemo(() => [{ t }, { t: refT }], [t, refT]);
  const scene = useMemo(() => {
    const xs = [...x, ...refX];
    const ys = [...y, ...refY];
    const spanX = Math.max(0, ...xs) - Math.min(0, ...xs);
    const spanY = Math.max(0, ...ys) - Math.min(0, ...ys);
    const [xMin, xMax] = bounds(xs, spanY);
    const [yMin, yMax] = bounds(ys, spanX);
    const { toX, toY } = fitTransform(
      { xMin, xMax, yMin, yMax },
      { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
      true,
    );
    const path = (px: readonly number[], py: readonly number[]) =>
      px.map((v, i) => `${toX(v).toFixed(2)},${toY(py[i] as number).toFixed(2)}`).join(" ");
    const faint = (
      <>
        <line x1={MARGIN} x2={W - MARGIN} y1={toY(0)} y2={toY(0)} stroke="var(--series-muted)" />
        <polyline points={path(refX, refY)} fill="none" stroke={EXACT} opacity={0.3} />
        <polyline points={path(x, y)} fill="none" stroke={NUMERICAL} opacity={0.3} />
      </>
    );
    return { toX, toY, faint };
  }, [x, y, refX, refY]);

  const draw = ({ places }: Frame) => {
    const [num, ref] = places as [Frame["places"][number], Frame["places"][number]];
    return (
      <div data-testid="scene">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated flight: x against y, equal scales"
          style={{ width: "100%", maxWidth: W }}
        >
          <title>
            Animated flight in the x-y plane, one scale on both axes; solid marker numerical, hollow
            marker {referenceLabel}
          </title>
          {scene.faint}
          <circle
            data-testid="marker-reference"
            data-x={String(refX[ref.sample])}
            data-y={String(refY[ref.sample])}
            data-sample={ref.sample}
            cx={scene.toX(refX[ref.sample] as number)}
            cy={scene.toY(refY[ref.sample] as number)}
            r={7}
            fill="none"
            stroke={EXACT}
            strokeWidth={2}
          />
          <circle
            data-testid="marker-numerical"
            data-x={String(x[num.sample])}
            data-y={String(y[num.sample])}
            data-sample={num.sample}
            cx={scene.toX(x[num.sample] as number)}
            cy={scene.toY(y[num.sample] as number)}
            r={5}
            fill={NUMERICAL}
          />
        </svg>
        <ul className="note">
          <li data-testid="label-numerical">
            {bodyLabel
              ? `Solid marker: sample ${num.sample + 1} of ${t.length} (${bodyLabel})`
              : `Solid marker, numerical: sample ${num.sample + 1} of ${t.length} (numerical, solver dense output)`}
            {num.ended ? "; landed" : ""}
          </li>
          <li data-testid="label-reference">
            Hollow marker: {referenceLabel}; sample {ref.sample + 1} of {refT.length}
            {ref.ended ? "; landed" : ""}
          </li>
        </ul>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const ProjectileScene = memo(ProjectileSceneView);
