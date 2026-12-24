/**
 * The New Keynesian economy, period by period: output, inflation and the real interest rate as
 * three bars around normal. Every bar is a value the run computed for that period.
 */
import { memo, useMemo } from "react";

import { widestOf } from "@/lib/animation/steady";
import type { Nk3Response } from "@/lib/api/client";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { INK, SOFT, niceStep, plain, px } from "./stage";

const BARS = [
  { key: "output_gap", name: "Output", colour: "#e4570f" },
  { key: "inflation_gap", name: "Inflation", colour: "#2563eb" },
  { key: "rate_gap", name: "Interest rate", colour: "#17803d" },
] as const;

/** Always two decimals, so the numbers keep their width while it plays. */
const size = (v: number) => Math.abs(v).toFixed(2);
/** Too small to read as a gap: under a hundredth of a point. */
const level = (v: number) => Math.abs(v) < 0.005;

function Nk3SceneView({ result: r }: { result: Nk3Response }) {
  const { periods } = r;
  const tracks = useMemo(() => [{ t: periods }], [periods]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const box = { left: 46, right: W - 14, top: 34, bottom: H - 18 };

  const view = useMemo(() => {
    const all = [0, ...r.output_gap, ...r.inflation_gap, ...r.rate_gap];
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    const room = 0.12 * (hi - lo || 2);
    return { lo: lo - room, hi: hi + room };
  }, [r]);
  const widest = useMemo(
    () => ({
      output: widestOf(r.output_gap.map(size)),
      inflation: widestOf(r.inflation_gap.map(size)),
      rate: widestOf(r.rate_gap.map(size)),
      period: String(periods.at(-1)),
    }),
    [r, periods],
  );

  const toY = (v: number) =>
    px(box.top + ((view.hi - v) / (view.hi - view.lo)) * (box.bottom - box.top));
  const third = (box.right - box.left) / 3;
  const step = niceStep(view.hi - view.lo, H > 320 ? 6 : 4);
  const marks: number[] = [];
  for (let k = Math.ceil(view.lo / step); k * step <= view.hi; k++)
    marks.push(Number((k * step).toPrecision(9)) || 0);

  const gap = (v: number, unit: string, most: string, normal: string) =>
    level(v) ? (
      <>{normal === "normal" ? "normal" : "on target"}</>
    ) : (
      <>
        <Reading widest={most}>{size(v)}</Reading>
        {unit} {v > 0 ? "above" : "below"} {normal}
      </>
    );

  const draw = ({ index: k, read }: Frame) => (
    <div data-testid="scene">
      <svg
        ref={ref}
        className="stage nk3-scene"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Output, inflation and the interest rate, one period at a time"
      >
        <title>How far output, inflation and the real interest rate are from normal</title>
        <rect width={W} height={H} fill="var(--field)" />
        <g aria-hidden="true" fontSize={12} fill={SOFT}>
          {marks.map((v) => (
            <g key={v}>
              <path d={`M${box.left} ${toY(v)}H${box.right}`} stroke="var(--grid)" />
              <text x={box.left - 7} y={toY(v) + 4} textAnchor="end">
                {plain(v)}
              </text>
            </g>
          ))}
        </g>
        {BARS.map(({ key, name, colour }, i) => {
          const v = r[key][k]!;
          const x = box.left + third * (i + 0.5);
          const half = Math.min(44, third * 0.3);
          const bar = `M${px(x - half)} ${toY(0)}H${px(x + half)}V${toY(v)}H${px(x - half)}Z`;
          const before = k > 0 ? r[key][k - 1]! : null;
          return (
            <g key={key}>
              <text x={x} y={20} textAnchor="middle" fontSize={14} fontWeight={650} fill={colour}>
                {name}
              </text>
              <path
                className="glide"
                style={{ d: `path("${bar}")` } as React.CSSProperties}
                d={bar}
                fill={colour}
                data-testid={`bar-${key}`}
                data-value={v}
              />
              {before !== null && (
                <path
                  d={`M${px(x - half - 8)} ${toY(before)}H${px(x + half + 8)}`}
                  stroke={colour}
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  strokeOpacity={0.7}
                />
              )}
            </g>
          );
        })}
        <path d={`M${box.left} ${toY(0)}H${box.right}`} stroke={INK} strokeWidth={2} />
        <text
          x={box.right - 4}
          y={toY(0) - 6}
          textAnchor="end"
          fontSize={12}
          fill={SOFT}
          stroke="var(--field)"
          strokeWidth={4}
          paintOrder="stroke"
        >
          normal
        </text>
      </svg>
      <SceneNote
        live={
          <>
            Period <Reading widest={widest.period}>{String(periods[read.index])}</Reading>: output
            is {gap(r.output_gap[read.index]!, "%", widest.output, "normal")}, inflation is{" "}
            {gap(r.inflation_gap[read.index]!, " points", widest.inflation, "target")} and the
            interest rate is {gap(r.rate_gap[read.index]!, " points", widest.rate, "normal")}.
          </>
        }
      >
        The bank sets the interest rate from output and inflation, and spending reacts one period
        later. Dashed lines are the period before.
      </SceneNote>
    </div>
  );

  return (
    <AnimationPlayer tracks={tracks} unit="period">
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const Nk3Scene = memo(Nk3SceneView);
