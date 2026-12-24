/**
 * A charged particle going round in a magnetic field, with the force that turns it, and the same
 * particle at twice the speed: a circle twice as big that takes just as long.
 */
import { memo, useMemo } from "react";

import type { ChargedResponse } from "@/lib/api/client";
import { fitTransform } from "@/lib/animation/timeline";
import { quantity } from "@/lib/physics/quantity";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Arrow, SOFT, px } from "./stage";

const POSITIVE = "#dc2626";
const NEGATIVE = "#2563eb";
const VELOCITY = "#17803d";
const FORCE = "#e4570f";
const SECONDS_A_CIRCLE = 5;

function ChargedSceneView({ result: r }: { result: ChargedResponse }) {
  const c = r.curves;
  const { radius, period } = r.motion;
  const tracks = useMemo(
    () => [{ t: c.t.map((t) => (t / period) * SECONDS_A_CIRCLE) }],
    [c.t, period],
  );
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 420 });
  const { toX, toY } = useMemo(
    () =>
      fitTransform(
        { xMin: Math.min(...c.x_fast), xMax: Math.max(...c.x_fast), yMin: Math.min(...c.y_fast), yMax: Math.max(...c.y_fast) }, // prettier-ignore
        { x: 36, y: 36, width: W - 72, height: H - 72 },
        true,
      ),
    [c, W, H],
  );
  const line = (x: readonly number[], y: readonly number[]) =>
    x.map((v, i) => `${px(toX(v))},${px(toY(y[i]!))}`).join(" ");
  const path = useMemo(() => line(c.x_exact, c.y_exact), [c, toX, toY]); // eslint-disable-line react-hooks/exhaustive-deps
  const wide = useMemo(() => line(c.x_fast, c.y_fast), [c, toX, toY]); // eslint-disable-line react-hooks/exhaustive-deps
  const centre = (r.motion.direction === "clockwise" ? 1 : -1) * radius;

  // Dots point out of the screen and crosses into it, as in a textbook.
  const marks = useMemo(() => {
    const step = 46;
    const out = [];
    for (let x = (W % step) / 2 + step / 2; x < W; x += step)
      for (let y = (H % step) / 2 + step / 2; y < H; y += step) out.push([px(x), px(y)] as const);
    return out.map(([x, y]) =>
      r.field > 0 ? (
        <circle key={`${x},${y}`} cx={x} cy={y} r={2} fill={SOFT} />
      ) : (
        <path key={`${x},${y}`} d={`M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`} stroke={SOFT} />
      ),
    );
  }, [W, H, r.field]);

  const slower = SECONDS_A_CIRCLE / period;
  const pace = slower > 1.5 ? "Shown in slow motion." : slower < 0.67 ? "Shown speeded up." : "";

  const draw = ({ index: k }: Frame) => {
    const [x, y] = [toX(c.x[k]!), toY(c.y[k]!)];
    const [fx, fy] = [toX(c.x_fast[k]!), toY(c.y_fast[k]!)];
    const [ox, oy] = [toX(centre), toY(0)];
    const reach = Math.hypot(ox - x, oy - y) || 1;
    const [ux, uy] = [c.vx[k]! / r.speed, c.vy[k]! / r.speed];
    const force = reach * 0.55;
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Charged particle circling in a magnetic field"
        >
          <title>A charged particle circling in a magnetic field, to scale</title>
          <rect width={W} height={H} fill="var(--field)" />
          <g aria-hidden="true" opacity={0.45}>
            {marks}
          </g>
          <polyline
            points={wide}
            fill="none"
            stroke={SOFT}
            strokeWidth={1.5}
            strokeDasharray="5 5"
          />
          <polyline
            points={path}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={2}
            strokeOpacity={0.55}
          />
          <circle
            cx={fx}
            cy={fy}
            r={9}
            fill="var(--field)"
            stroke={SOFT}
            strokeWidth={2}
            data-testid="faster"
          />
          <text
            x={Math.min(fx + 14, W - 116)}
            y={Math.max(fy - 12, 16)}
            fontSize={13}
            fill={SOFT}
            stroke="var(--field)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            twice the speed
          </text>
          <Arrow
            from={[x, y]}
            to={[x + ((ox - x) / reach) * force, y + ((oy - y) / reach) * force]}
            colour={FORCE}
          />
          <Arrow from={[x, y]} to={[x + ux * 66, y - uy * 66]} colour={VELOCITY} />
          <circle
            cx={x}
            cy={y}
            r={13}
            fill={r.charge > 0 ? POSITIVE : NEGATIVE}
            data-testid="particle"
            data-x={c.x[k]}
            data-y={c.y[k]}
          />
          <text x={x} y={y + 6} textAnchor="middle" fontSize={18} fontWeight={700} fill="#fff">
            {r.charge > 0 ? "+" : "−"}
          </text>
          <circle cx={ox} cy={oy} r={3} fill="var(--fg)" />
        </svg>
        <p className="stage-note" data-testid="scene-caption">
          <span style={{ color: FORCE }}>Orange</span>: the magnetic force, always towards the
          centre. <span style={{ color: VELOCITY }}>Green</span>: the velocity.{" "}
          {r.field > 0
            ? "Dots: the field points out of the screen."
            : "Crosses: the field points into the screen."}{" "}
          The dashed circle is the same particle at twice the speed. {pace}
        </p>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} say={(k) => quantity(c.t[k]!, "s")}>
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const ChargedScene = memo(ChargedSceneView);
