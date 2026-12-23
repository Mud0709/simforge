/**
 * Two blocks, a wall and a running count of their collisions. Half the frames are evenly spaced in
 * time and half in collisions (backend `pi_model`), and each frame is shown for the same time, so
 * the picture slows down by itself while the collisions crowd together.
 */
import { memo, useMemo } from "react";

import type { PiResponse } from "@/lib/api/client";
import { fitTransform } from "@/lib/animation/timeline";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Arrow, INK, Ruler, SOFT } from "./stage";

const FRAMES_A_SECOND = 45;
/** When each frame is shown, in seconds of playback. */
export const frameTimes = (n: number) => Array.from({ length: n }, (_, k) => k / FRAMES_A_SECOND);
const SMALL = "#e4570f";
const BIG = "#2563eb";

/** How much heavier, as people write it: 1, 100, 10,000. */
export const times = (ratio: number) => ratio.toLocaleString("en");

function PiSceneView({ result: r }: { result: PiResponse }) {
  const f = r.frames;
  const tracks = useMemo(() => [{ t: frameTimes(f.t.length) }], [f.t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const floor = H - 44;
  // Taller than they are wide on a wide screen; the widths are the ones used in the run.
  const [small, big] = [Math.min(64, H * 0.17), Math.min(132, H * 0.36)];
  const fastest = Math.max(...f.v_small.map(Math.abs), ...f.v_big.map(Math.abs));

  const draw = ({ index: k }: Frame) => {
    // The view is close while the blocks are near the wall and widens as they leave.
    const wide = Math.max(3, f.x_big[k]! + r.big_width + 0.3);
    const { toX } = fitTransform(
      { xMin: 0, xMax: wide, yMin: 0, yMax: 1 },
      { x: 26, y: 0, width: W - 40, height: H },
      false,
    );
    const scale = toX(1) - toX(0);
    const blocks = [
      { x: f.x_small[k]!, w: r.small_width, v: f.v_small[k]!, h: small, fill: SMALL, name: "1" },
      { x: f.x_big[k]!, w: r.big_width, v: f.v_big[k]!, h: big, fill: BIG, name: times(r.mass_ratio) }, // prettier-ignore
    ];
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Two blocks colliding beside a wall, with a count of the collisions"
        >
          <title>Two blocks colliding beside a wall, positions to scale</title>
          <rect width={W} height={H} fill="var(--field)" />
          <text
            x={W - 20}
            y={Math.min(96, H * 0.27)}
            textAnchor="end"
            fontSize={Math.min(84, W * 0.13)}
            fontWeight={700}
            fill={INK}
            data-testid="count"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {f.count[k]!.toLocaleString("en")}
          </text>
          <text
            x={W - 22}
            y={Math.min(96, H * 0.27) + 24}
            textAnchor="end"
            fontSize={15}
            fill={SOFT}
          >
            {f.count[k] === 1 ? "collision" : "collisions"}
          </text>
          <rect x={0} y={24} width={toX(0)} height={floor - 24} fill={SOFT} />
          <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
          <Ruler toX={toX} width={W} y={floor} />
          {blocks.map((b) => {
            const [x, w] = [toX(b.x), b.w * scale];
            const mid = x + w / 2;
            const v = (b.v / fastest) * 90;
            return (
              <g key={b.fill}>
                <rect
                  x={x}
                  y={floor - b.h}
                  width={w}
                  height={b.h}
                  rx={3}
                  fill={b.fill}
                  data-testid={b.fill === SMALL ? "small" : "big"}
                  data-x={b.x}
                />
                <text
                  x={mid}
                  y={floor - b.h / 2 + 5}
                  textAnchor="middle"
                  fontSize={14}
                  fontWeight={650}
                  fill="#fff"
                >
                  {b.name}
                </text>
                <Arrow
                  from={[mid, floor - b.h - 16]}
                  to={[mid + v, floor - b.h - 16]}
                  colour={b.fill}
                />
              </g>
            );
          })}
        </svg>
        <p className="stage-note" data-testid="scene-caption">
          The numbers on the blocks compare their masses. The picture slows down by itself while the
          collisions come thick and fast.
        </p>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} say={(k) => `${f.t[k]!.toFixed(r.speed > 5 ? 3 : 2)} s`}>
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const PiScene = memo(PiSceneView);
