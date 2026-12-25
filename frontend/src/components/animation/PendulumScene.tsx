/**
 * A real pendulum: a rod, a bob and the arc it swings through, drawn from the run's own angles.
 * A hollow bob shows where another formula puts it at the same moment.
 */
import { memo, useMemo } from "react";

import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { Arrow, INK, SOFT, plain, px } from "./stage";

interface Props {
  t: readonly number[];
  /** Angle from straight down, in degrees. */
  theta: readonly number[];
  /** Speed along the arc, for the arrow. */
  speed?: readonly number[];
  /** Another prediction of the angle, drawn hollow. */
  other?: { theta: readonly number[]; label: string };
  caption: string;
}

const BOB = "#e4570f";
const RAD = Math.PI / 180;

function PendulumSceneView({ t, theta, speed, other, caption }: Props) {
  const tracks = useMemo(() => [{ t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const widest = useMemo(
    () => Math.max(...theta.map(Math.abs), ...(other?.theta ?? []).map(Math.abs)),
    [theta, other],
  );
  const fastest = useMemo(() => Math.max(0, ...(speed ?? []).map(Math.abs)), [speed]);

  // The rod is as long as the box allows: a swing above the pivot needs room over it too.
  const above = Math.max(0, -Math.cos(widest * RAD));
  const across = widest >= 90 ? 1 : Math.max(Math.sin(widest * RAD), 0.2);
  const L = Math.min((H - 62) / (1 + above), (W - 80) / (2 * across));
  const [cx, cy] = [W / 2, 26 + L * above];
  const at = (deg: number, r = L) =>
    [px(cx + r * Math.sin(deg * RAD)), px(cy + r * Math.cos(deg * RAD))] as const;
  const arc = (from: number, to: number, r: number) => {
    const [a, b] = [at(from, r), at(to, r)];
    const large = Math.abs(to - from) > 180 ? 1 : 0;
    return `M${a[0]} ${a[1]}A${px(r)} ${px(r)} 0 ${large} ${to > from ? 0 : 1} ${b[0]} ${b[1]}`;
  };

  const draw = ({ index: k, read }: Frame) => {
    const now = theta[k]!;
    const [x, y] = at(now);
    const ghost = other && at(other.theta[k]!);
    const v = speed && fastest > 0 ? (speed[k]! / fastest) * Math.min(90, L * 0.45) : 0;
    const label = at(now / 2, Math.min(74, L * 0.45));
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Swinging pendulum"
        >
          <title>A pendulum swinging, its angle to scale</title>
          <rect width={W} height={H} fill="var(--field)" />
          <path
            d={arc(-widest, widest, L)}
            fill="none"
            stroke={SOFT}
            strokeOpacity={0.5}
            strokeWidth={1.5}
            strokeDasharray="2 6"
          />
          <path d={`M${cx} ${cy}V${cy + L + 14}`} stroke={SOFT} strokeDasharray="5 5" />
          {Math.abs(now) > 3 && (
            <>
              <path
                d={arc(0, now, Math.min(46, L * 0.3))}
                fill="none"
                stroke={INK}
                strokeWidth={1.5}
              />
              <text
                x={label[0]}
                y={label[1] + 5}
                textAnchor="middle"
                fontSize={15}
                fontWeight={650}
                fill={INK}
                stroke="var(--field)"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {/* Beside the moving rod, so it is this moment's angle and not the caption's. */}
                {Math.round(Math.abs(now))}°
              </text>
            </>
          )}
          {ghost && (
            <g data-testid="other-bob">
              <path
                d={`M${cx} ${cy}L${ghost[0]} ${ghost[1]}`}
                stroke={SOFT}
                strokeWidth={2}
                strokeDasharray="6 5"
              />
              <circle
                cx={ghost[0]}
                cy={ghost[1]}
                r={15}
                fill="var(--field)"
                stroke={SOFT}
                strokeWidth={2}
                strokeDasharray="4 3"
              />
            </g>
          )}
          <path d={`M${cx} ${cy}L${x} ${y}`} stroke={INK} strokeWidth={4} strokeLinecap="round" />
          <Arrow
            from={[x, y]}
            to={[x + v * Math.cos(now * RAD), y - v * Math.sin(now * RAD)]}
            colour="#2563eb"
          />
          <circle cx={x} cy={y} r={17} fill={BOB} data-testid="bob" data-angle={now} />
          <circle cx={cx} cy={cy} r={6} fill={INK} />
        </svg>
        <SceneNote>
          {caption}
          {other && (
            <>
              {" "}
              The dashed bob is {other.label}: now at{" "}
              <Reading widest={widest >= 99.5 ? "−100°" : "−10°"}>
                {`${plain(Math.round(other.theta[read.index]!))}°`}
              </Reading>
              .
            </>
          )}
        </SceneNote>
      </div>
    );
  };

  return <AnimationPlayer tracks={tracks}>{draw}</AnimationPlayer>;
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const PendulumScene = memo(PendulumSceneView);
