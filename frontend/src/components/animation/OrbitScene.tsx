/**
 * The two-body scene (roadmap 4.3, plan O11): both bodies as dots on one scale for both axes,
 * with their trails so far and the barycentre as a cross, from the response's exact samples.
 * Bodies carry data-x and data-y in metres about the barycentre.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";

interface Props {
  t: readonly number[];
  /** Positions about the barycentre, on the grid `t`. */
  x1: readonly number[];
  y1: readonly number[];
  x2: readonly number[];
  y2: readonly number[];
  /** True when the run has fewer than 50 samples per period: the frames skip through the orbit. */
  fewSamples: boolean;
}

const W = 600;
const H = 400;
const MARGIN = 20;
const COLOURS = ["#ea580c", "#2563eb"];
const DAY = 86400;

function OrbitSceneView({ t, x1, y1, x2, y2, fewSamples }: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const { toX, toY } = useMemo(() => {
    // Equal scale, centred on the barycentre (the origin), so both orbits fit.
    const half = Math.max(...[x1, y1, x2, y2].map((v) => Math.max(...v.map(Math.abs)))) || 1;
    return fitTransform(
      { xMin: -half, xMax: half, yMin: -half, yMax: half },
      { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
      true,
    );
  }, [x1, y1, x2, y2]);
  const bodies = [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];

  const draw = ({ places }: Frame) => {
    const place = places[0] as Frame["places"][number];
    const k = place.sample;
    const now = t[k] as number;
    const cx = toX(0);
    const cy = toY(0);
    return (
      <div data-testid="scene">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated two-body orbit"
          style={{ width: "100%", maxWidth: W }}
        >
          <title>Two bodies orbiting their barycentre, positions to scale</title>
          <path
            data-testid="barycentre"
            d={`M ${cx - 6} ${cy} H ${cx + 6} M ${cx} ${cy - 6} V ${cy + 6}`}
            stroke={INK}
            strokeWidth={2}
          />
          {bodies.map((b, j) => (
            <g key={j}>
              <polyline
                data-testid={`trail-${j + 1}`}
                points={b.x
                  .slice(0, k + 1)
                  .map((xv, i) => `${toX(xv)},${toY(b.y[i] as number)}`)
                  .join(" ")}
                fill="none"
                stroke={COLOURS[j]}
                strokeOpacity={0.5}
                strokeWidth={1.5}
              />
              <circle
                data-testid={`body-${j + 1}`}
                data-x={String(b.x[k])}
                data-y={String(b.y[k])}
                cx={toX(b.x[k] as number)}
                cy={toY(b.y[k] as number)}
                r={6}
                fill={COLOURS[j]}
              />
            </g>
          ))}
        </svg>
        <p className="note" data-testid="scene-caption">
          t = {formatSig(now, 6)} s = {formatSig(now / DAY, 6)} days (sample {k + 1} of {t.length}).
          Positions to scale about the barycentre, from the exact solution; the dots are drawn at
          one size, not the bodies&apos; sizes.
          {fewSamples ? " Few samples per period: the frames skip through the orbit." : ""}
          {place.ended ? " Ended." : ""}
        </p>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const OrbitScene = memo(OrbitSceneView);
