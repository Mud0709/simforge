/**
 * The flight scene (docs/plans/ROADMAP_2_6_PLAN.md, D3, D10, D11). Two tracks, each on its own
 * time grid: the body and a reference. Every position drawn is a sample of the API's series
 * (sample-and-hold, nothing interpolated); markers carry the series numbers in model units (m)
 * as data-x/data-y, written with String(value). One scale serves both axes. The linear page's
 * reference is the exact position at the numerical grid's times, drawn as the ball's outline;
 * the quadratic page's is the drag-free flight on its own grid, drawn as a second ball.
 */
import { memo, useMemo, useState } from "react";

import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { type Launch, LaunchStage, type Path } from "./LaunchStage";

interface Props {
  t: readonly number[];
  x: readonly number[];
  y: readonly number[];
  refT: readonly number[];
  refX: readonly number[];
  refY: readonly number[];
  /** What the ghost is, e.g. "Vacuum, exact". */
  referenceLabel: string;
  /** The words beside the ghost in the picture, e.g. "no air"; omitted when both coincide. */
  ghostLabel?: string;
  /** What the solid body is, when not a solver's dense output (e.g. "closed form (suvat)"). */
  bodyLabel?: string;
  /** The settings this run was launched with. */
  launch?: Launch;
  range?: number;
  maxHeight?: number;
  /** Speed at every sample, for the velocity arrows. */
  speed?: readonly number[];
  /** The run before this one. */
  before?: (Path & { range?: number }) | null;
}

function ProjectileSceneView({
  t,
  x,
  y,
  refT,
  refX,
  refY,
  referenceLabel,
  ghostLabel = "",
  bodyLabel,
  launch,
  range,
  maxHeight,
  speed,
  before,
}: Props) {
  const tracks = useMemo(() => [{ t }, { t: refT }], [t, refT]);
  const [arrows, setArrows] = useState(true);

  const draw = ({ places }: Frame) => {
    const [num, ref] = places as [Frame["places"][number], Frame["places"][number]];
    return (
      <div data-testid="scene">
        <LaunchStage
          label="Animated flight: x against y, equal scales"
          title={`Animated flight in the x-y plane, one scale on both axes; the ball is ${bodyLabel ?? "the numerical solution"}, the ring is ${referenceLabel}`}
          launch={launch ?? { speed: 0, angle: 0, height: y[0] ?? 0, gravity: 9.81 }}
          flight={{
            t,
            x,
            y,
            sample: num.sample,
            landed: num.ended,
            ...(arrows && speed ? { speed } : {}),
            ...(range === undefined ? {} : { range }),
            ...(maxHeight === undefined ? {} : { maxHeight }),
          }}
          ghost={{ x: refX, y: refY, sample: ref.sample, label: ghostLabel }}
          before={before ?? null}
        />
        <ul className="sr-only">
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

  return (
    <AnimationPlayer
      tracks={tracks}
      extra={
        speed && (
          <label className="checkbox">
            <input type="checkbox" checked={arrows} onChange={(e) => setArrows(e.target.checked)} />
            Velocity arrows
          </label>
        )
      }
    >
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const ProjectileScene = memo(ProjectileSceneView);
