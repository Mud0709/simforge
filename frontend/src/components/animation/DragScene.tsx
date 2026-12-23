/** One throw in three kinds of air, all three balls leaving together. */
import { memo, useMemo } from "react";

import type { DragComparisonResponse } from "@/lib/api/client";
import { fitTransform } from "@/lib/animation/timeline";
import { AIR, metres } from "@/lib/physics/air";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Ruler, SOFT, px } from "./stage";

const GROUND = 44;

function DragSceneView({ result: r }: { result: DragComparisonResponse }) {
  const tracks = useMemo(() => r.flights.map((f) => ({ t: f.t })), [r]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const floor = H - GROUND;
  const { toX, toY } = useMemo(() => {
    const far = Math.max(...r.flights.map((f) => f.range));
    const high = Math.max(...r.flights.map((f) => f.max_height), far / 8);
    return fitTransform(
      { xMin: 0, xMax: far, yMin: 0, yMax: high },
      { x: 30, y: 34, width: W - 96, height: floor - 34 },
      true,
    );
  }, [r, W, floor]);
  // The transform centres the drawing; the ground belongs at the bottom.
  const drop = floor - toY(0);
  const Y = (y: number) => px(toY(y) + drop);

  const draw = ({ places }: Frame) => (
    <div data-testid="scene">
      <svg
        ref={ref}
        className="stage"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="The same throw with no air, linear drag and quadratic drag"
      >
        <title>The same throw in three kinds of air, to scale</title>
        <rect width={W} height={floor} fill="var(--field)" />
        <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
        <Ruler toX={toX} width={W} y={floor} />
        {r.launch_height > 0 && (
          <path d={`M${toX(0)} ${floor}V${Y(r.launch_height)}`} stroke={SOFT} strokeWidth={5} />
        )}
        {r.flights.map((f, i) => {
          const { sample: k, ended } = places[i]!;
          const { colour } = AIR[f.air];
          const [x, y] = [px(toX(f.x[k]!)), Y(f.y[k]!)];
          return (
            <g key={f.air}>
              <polyline
                points={f.x
                  .slice(0, k + 1)
                  .map((v, j) => `${px(toX(v))},${Y(f.y[j]!)}`)
                  .join(" ")}
                fill="none"
                stroke={colour}
                strokeWidth={3}
                strokeLinejoin="round"
              />
              <circle
                cx={x}
                cy={y}
                r={8}
                fill={colour}
                data-testid={`ball-${f.air}`}
                data-x={f.x[k]}
              />
              {(ended || k === f.x.length - 1) && (
                <text
                  x={x}
                  y={y - 16}
                  textAnchor="middle"
                  fontSize={14}
                  fontWeight={650}
                  fill={colour}
                  stroke="var(--field)"
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {metres(f.range)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <ul className="air-key">
        {r.flights.map((f) => (
          <li key={f.air}>
            <i style={{ background: AIR[f.air].colour }} /> {AIR[f.air].name}
          </li>
        ))}
      </ul>
    </div>
  );

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const DragScene = memo(DragSceneView);
