/**
 * The two-body scene (roadmap 4.3, plan O11): both bodies as dots on one scale for both axes,
 * with their trails so far and the barycentre as a cross, from the response's exact samples.
 * Bodies carry data-x and data-y in metres about the barycentre.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import type { OrbitPath } from "@/lib/orbits/path";
import { useSize } from "@/lib/workspace/useSize";
import { formatSig } from "@/lib/format";
import { px } from "./stage";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";

interface Props {
  t: readonly number[];
  /** Positions about the barycentre, on the grid `t`. */
  x1: readonly number[];
  y1: readonly number[];
  x2: readonly number[];
  y2: readonly number[];
  /** The same paths with points between the samples, for drawing; omitted: straight lines. */
  path?: OrbitPath | null;
  /** True when the run has fewer than 50 samples per period: the frames skip through the orbit. */
  fewSamples: boolean;
}

const MARGIN = 26;
const COLOURS = ["#f6b73c", "#7eaaff"];
/** Backdrop only: a fixed scatter, not real stars. */
const STARS = Array.from({ length: 90 }, (_, i) => [
  px(((i + 1) * 0.61803) % 1),
  px(((i + 1) * 0.75488) % 1),
  i % 9 === 0 ? 1.4 : 0.8,
]);
const DAY = 86400;
/** A time in the unit people would use for it. */
const people = (s: number) =>
  s < 2 * DAY ? `${formatSig(s / 3600, 4)} hours` : `${formatSig(s / DAY, 6)} days`;

function OrbitSceneView({ t, x1, y1, x2, y2, path, fewSamples }: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const scene = useMemo(() => {
    // One scale on both axes, around everything drawn and the barycentre (the origin).
    const [xs, ys] = [
      [0, ...x1, ...x2],
      [0, ...y1, ...y2],
    ];
    const b = { xMin: Math.min(...xs), xMax: Math.max(...xs), yMin: Math.min(...ys), yMax: Math.max(...ys) }; // prettier-ignore
    const flat = Math.max(b.xMax - b.xMin, b.yMax - b.yMin) || 1;
    if (b.xMax - b.xMin < 0.02 * flat) [b.xMin, b.xMax] = [b.xMin - flat / 50, b.xMax + flat / 50];
    if (b.yMax - b.yMin < 0.02 * flat) [b.yMin, b.yMax] = [b.yMin - flat / 50, b.yMax + flat / 50];
    const { toX, toY } = fitTransform(
      b,
      { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN },
      true,
    );
    const far = (x: readonly number[], y: readonly number[]) =>
      x.reduce((m, v, i) => Math.max(m, Math.hypot(v, y[i] as number)), 0);
    // The body that moves less is the heavier one, so it is drawn larger (not to scale).
    const [f1, f2] = [far(x1, y1), far(x2, y2)];
    const size = (own: number, other: number) => (own < 0.5 * other ? 13 : own > 2 * other ? 6 : 9);
    return {
      toX,
      toY,
      bodies: [
        { x: x1, y: y1, r: size(f1, f2), line: [path?.x1 ?? x1, path?.y1 ?? y1] as const },
        { x: x2, y: y2, r: size(f2, f1), line: [path?.x2 ?? x2, path?.y2 ?? y2] as const },
      ].map(({ line: [xs, ys], ...o }) => ({
        ...o,
        points: xs.map((v, i) => `${px(toX(v))},${px(toY(ys[i] as number))}`),
      })),
    };
  }, [x1, y1, x2, y2, path, W, H]);
  const { toX, toY, bodies } = scene;

  const draw = ({ places }: Frame) => {
    const place = places[0] as Frame["places"][number];
    const k = place.sample;
    const now = t[k] as number;
    const cx = toX(0);
    const cy = toY(0);
    const [p1, p2] = bodies.map((b) => [toX(b.x[k] as number), toY(b.y[k] as number)] as const);
    // Close together, the second name goes under its body, so both can be read.
    const close = Math.abs(p1![0] - p2![0]) < 64 && Math.abs(p1![1] - p2![1]) < 34;
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated two-body orbit"
        >
          <title>Two bodies orbiting their barycentre, positions to scale</title>
          <rect width={W} height={H} fill="#0d1220" />
          <g fill="#dfe7ff" opacity={0.45} aria-hidden="true">
            {STARS.map(([sx, sy, sr], i) => (
              <circle key={i} cx={px((sx as number) * W)} cy={px((sy as number) * H)} r={sr} />
            ))}
          </g>
          {bodies.map((b, j) => (
            <polyline
              key={j}
              points={b.points.join(" ")}
              fill="none"
              stroke={COLOURS[j]}
              strokeOpacity={0.3}
              strokeDasharray="2 5"
            />
          ))}
          <path
            data-testid="barycentre"
            d={`M ${cx - 6} ${cy} H ${cx + 6} M ${cx} ${cy - 6} V ${cy + 6}`}
            stroke="#dfe7ff"
            strokeOpacity={0.7}
            strokeWidth={1.5}
          />
          {bodies.map((b, j) => (
            <g key={j}>
              <polyline
                data-testid={`trail-${j + 1}`}
                points={b.points.slice(0, (path?.at[k] ?? k) + 1).join(" ")}
                fill="none"
                stroke={COLOURS[j]}
                strokeOpacity={0.9}
                strokeWidth={2}
              />
              <circle
                data-testid={`body-${j + 1}`}
                data-x={String(b.x[k])}
                data-y={String(b.y[k])}
                cx={toX(b.x[k] as number)}
                cy={toY(b.y[k] as number)}
                r={b.r}
                fill={COLOURS[j]}
              />
              <text
                x={Math.min(px(toX(b.x[k] as number)) + b.r + 6, W - 46)}
                y={px(toY(b.y[k] as number)) + (close && j === 1 ? b.r + 24 : -b.r - 2)}
                fontSize={12}
                fill="#dfe7ff"
              >
                Body {j + 1}
              </text>
            </g>
          ))}
        </svg>
        <p className="stage-note" data-testid="scene-caption">
          t = {formatSig(now, 6)} s = {people(now)} (sample {k + 1} of {t.length}). Positions to
          scale, from the exact solution; the bodies&apos; sizes are not.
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
