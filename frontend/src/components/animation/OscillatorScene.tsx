/**
 * The oscillator scene (docs/plans/ROADMAP_2_6_PLAN.md, D9-D11): a wall, a schematic spring, an
 * equilibrium mark at x = 0 and two markers on a horizontal track, the numerical x (solid) and the
 * exact x (hollow). Positions are the series' samples, to scale (the scale is set by the larger
 * |x| of both tracks); the spring's coils are only a drawing. Markers carry data-x in metres.
 */
import { memo, useMemo } from "react";

import { fitTransform } from "@/lib/animation/timeline";
import { steady } from "@/lib/animation/steady";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Arrow, BODY_COLOURS, INK, Ruler, SOFT, px } from "./stage";

interface Props {
  t: readonly number[];
  x: readonly number[];
  xExact: readonly number[];
  /** The response's `cycles`: turns on the D9 under-resolved-motion warning. */
  cycles: number;
  /** False when the block only settles: with no period there is nothing to under-resolve. */
  repeats?: boolean;
  /** What the ring shows, in words. */
  reference?: string;
}

const BLOCK = 56;
const WALL = 26;
const NUMERICAL = BODY_COLOURS[0] as string;
const TRACE = BODY_COLOURS[1] as string;

/** A coil spring from x0 to x1 along the line y: schematic, not to scale in its coils. */
function springPath(x0: number, x1: number, y: number): string {
  const coils = 13;
  const [a, b] = [x0 + 12, x1 - 12];
  const pts = [`${x0},${y}`, `${a},${y}`];
  for (let k = 0; k < 2 * coils; k++)
    pts.push(`${px(a + ((k + 0.5) / (2 * coils)) * (b - a))},${y + (k % 2 === 0 ? -11 : 11)}`);
  pts.push(`${b},${y}`, `${x1},${y}`);
  return pts.join(" ");
}

function OscillatorSceneView({
  t,
  x,
  xExact,
  cycles,
  repeats = true,
  reference = "the exact solution",
}: Props) {
  const tracks = useMemo(() => [{ t }, { t }], [t]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 340 });
  const amp = useMemo(
    () => Math.max(...x.map(Math.abs), ...xExact.map(Math.abs)) || 1,
    [x, xExact],
  );
  const floor = H - 40;
  const mid = floor - BLOCK / 2;
  const { toX } = fitTransform(
    { xMin: -amp, xMax: amp, yMin: -1, yMax: 1 },
    // Room for the wall and a squeezed spring on the left, and half a block at both ends.
    { x: W * 0.3, y: 0, width: W * 0.7 - BLOCK, height: H },
    false,
  );
  const rest = px(toX(0));
  const tEnd = t[t.length - 1] as number;
  // The pen trace shows about three swings, the newest at the block, older ones further up.
  const top = mid - BLOCK / 2 - 26;
  const span = Math.min(tEnd, (3 * tEnd) / Math.max(cycles, 1e-9));

  const inMetres = useMemo(() => steady(x, " m", 2), [x]);

  const draw = ({ places, index, read }: Frame) => {
    const [num, exact] = places as [Frame["places"][number], Frame["places"][number]];
    const xn = x[num.sample] as number;
    const xe = xExact[exact.sample] as number;
    const at = px(toX(xn));
    const now = t[index] as number;
    const trace: string[] = [];
    for (let i = num.sample; i >= 0 && now - (t[i] as number) <= span; i--)
      trace.push(
        `${px(toX(x[i] as number))},${px(top - ((now - (t[i] as number)) / span) * (top - 8))}`,
      );
    const right = at > rest;
    // Near the edge the label goes above its arrow, where it still fits.
    const tight = right && at > W - 110;
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Animated oscillator: a mass on a spring"
        >
          <title>
            Mass on a spring; solid block numerical, its white mark exact; dashed line is x = 0
          </title>
          <rect width={W} height={H} fill="var(--field)" />
          <polyline
            points={trace.join(" ")}
            fill="none"
            stroke={TRACE}
            strokeWidth={2}
            strokeOpacity={0.55}
          />
          {W > 600 && (
            <text x={14} y={22} fontSize={12} fill={SOFT}>
              The blue line is where the block has been: the newest part is at the bottom
            </text>
          )}
          <line
            x1={toX(0)}
            x2={toX(0)}
            y1={8}
            y2={floor}
            stroke={SOFT}
            strokeDasharray="4 4"
            data-testid="equilibrium"
          />
          <rect x={0} y={floor} width={W} height={H - floor} fill="var(--surface)" />
          <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
          <rect x={0} y={mid - 62} width={WALL} height={floor - mid + 62} fill="#6b7280" />
          <Ruler toX={toX} width={W} y={floor} />
          <polyline
            points={springPath(WALL, at - BLOCK / 2, mid)}
            fill="none"
            stroke={SOFT}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <rect
            x={at - BLOCK / 2}
            y={floor - BLOCK}
            width={BLOCK}
            height={BLOCK}
            rx={5}
            fill={NUMERICAL}
          />
          <circle
            data-testid="marker-numerical"
            data-x={String(xn)}
            data-sample={num.sample}
            cx={toX(xn)}
            cy={mid}
            r={4}
            fill="#fff"
          />
          <circle
            data-testid="marker-reference"
            data-x={String(xe)}
            data-sample={exact.sample}
            cx={toX(xe)}
            cy={mid}
            r={9}
            fill="none"
            stroke="#fff"
            strokeWidth={2}
          />
          <Arrow from={[rest, top + 13]} to={[at, top + 13]} colour={INK} width={2} />
          <text
            x={tight ? at : right ? at + 8 : at - 8}
            y={tight ? top + 4 : top + 17}
            textAnchor={right && !tight ? "start" : "end"}
            fontSize={14}
            fontWeight={650}
            fill={INK}
            stroke="var(--field)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            x = {inMetres.text(x[read.places[0]!.sample] as number)}
          </text>
        </svg>
        <p className="stage-note" data-testid="scene-caption">
          The block is the numerical solution and the ring on it {reference}; spring drawn
          schematically; position to scale.{num.ended ? " Ended." : ""}
        </p>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} cycles={repeats ? cycles : undefined}>
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const OscillatorScene = memo(OscillatorSceneView);
