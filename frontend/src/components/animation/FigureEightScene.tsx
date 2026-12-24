/**
 * Three stars on their computed paths, over the figure eight that three equal stars would follow.
 * Positions are to scale and come from the run (backend `three_body`); the stars' sizes are not.
 */
import { memo, useMemo } from "react";

import type { FigureEightResponse } from "@/lib/api/client";
import { steady } from "@/lib/animation/steady";
import { fitTransform } from "@/lib/animation/timeline";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { px } from "./stage";

export const STAR_COLOURS = ["#5cb3ff", "#ff9142", "#3ddba4"] as const;
const PALE = "#dfe7ff";
/** A star further from the middle than this many sizes is off the picture. */
const VIEW = 2;
/** The trail behind each star, in loops: long enough to see its curve, short of the next star. */
const TRAIL = 0.28;

const ENDINGS = {
  completed: "",
  flew_apart:
    "The run stops when a star is five sizes from the middle. Beyond two sizes the stars are off the picture.",
  too_close: "The run stops where two stars nearly hit each other.",
  unpredictable:
    "The run stops where two calculations, one more accurate than the other, no longer agree.",
} as const;

function FigureEightSceneView({ result: r }: { result: FigureEightResponse }) {
  const { curves: c, motion: m } = r;
  const loops = useMemo(() => c.t.map((t) => t / m.period), [c.t, m.period]);
  const tracks = useMemo(() => [{ t: loops }], [loops]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });

  const { stars, eight } = useMemo(() => {
    const paths = [
      { x: c.x1, y: c.y1 },
      { x: c.x2, y: c.y2 },
      { x: c.x3, y: c.y3 },
    ];
    const far = VIEW * r.size;
    const b = {
      xMin: Math.min(...c.eight_x),
      xMax: Math.max(...c.eight_x),
      yMin: Math.min(...c.eight_y),
      yMax: Math.max(...c.eight_y),
    };
    for (const { x, y } of paths)
      x.forEach((v, k) => {
        const u = y[k]!;
        if (Math.hypot(v, u) > far) return;
        b.xMin = Math.min(b.xMin, v);
        b.xMax = Math.max(b.xMax, v);
        b.yMin = Math.min(b.yMin, u);
        b.yMax = Math.max(b.yMax, u);
      });
    const { toX, toY } = fitTransform(b, { x: 32, y: 32, width: W - 64, height: H - 64 }, true);
    const drawn = (x: readonly number[], y: readonly number[]) =>
      x.map((v, k) => [px(toX(v)), px(toY(y[k]!))] as const);
    return {
      stars: paths.map(({ x, y }) => ({ x, y, points: drawn(x, y) })),
      eight: drawn(c.eight_x, c.eight_y).join(" "),
    };
  }, [c, r.size, W, H]);

  const years = useMemo(() => steady(c.t, " years"), [c.t]);
  const turns = useMemo(() => steady(loops), [loops]);
  const gap = useMemo(() => steady(c.closest, " au"), [c.closest]);
  const trail = Math.round(TRAIL / (loops[1]! - loops[0]!));

  const draw = ({ index: k, read }: Frame) => (
    <div data-testid="scene">
      <svg
        ref={ref}
        className="stage"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Three stars moving under each other's gravity"
      >
        <title>Three stars moving under each other&apos;s gravity, positions to scale</title>
        <rect width={W} height={H} fill="#0d1220" />
        <polyline
          data-testid="eight"
          points={eight}
          fill="none"
          stroke={PALE}
          strokeOpacity={0.45}
          strokeWidth={1.5}
          strokeDasharray="3 5"
        />
        {stars.map((s, j) => (
          <polyline
            key={j}
            points={s.points.slice(Math.max(0, k - trail), k + 1).join(" ")}
            fill="none"
            stroke={STAR_COLOURS[j]}
            strokeWidth={3}
            strokeOpacity={0.75}
            strokeLinecap="round"
          />
        ))}
        {stars.map((s, j) => {
          const [x, y] = s.points[k]!;
          return (
            <g key={j}>
              <circle
                data-testid={`star-${j + 1}`}
                data-x={String(s.x[k])}
                data-y={String(s.y[k])}
                cx={x}
                cy={y}
                r={j === 0 && r.mass_ratio > 1 ? 14 : j === 0 && r.mass_ratio < 1 ? 8 : 11}
                fill={STAR_COLOURS[j]}
              />
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill="#0d1220"
                aria-hidden="true"
              >
                {j + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <SceneNote
        live={
          <>
            After <Reading widest={years.widest}>{years.text(c.t[read.index]!)}</Reading>, or{" "}
            <Reading widest={turns.widest}>{turns.text(loops[read.index]!)}</Reading> loops, the
            closest two stars are{" "}
            <Reading widest={gap.widest}>{gap.text(c.closest[read.index]!)}</Reading> apart.
          </>
        }
      >
        The dashed line is the path of three equal stars started exactly right. Positions are to
        scale; the stars&apos; sizes are not. {ENDINGS[m.ending]}
      </SceneNote>
    </div>
  );

  return (
    <AnimationPlayer tracks={tracks} unit="loop" say={(k) => `loop ${loops[k]!.toFixed(1)}`}>
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const FigureEightScene = memo(FigureEightSceneView);
