/**
 * The multiplier, period by period: how much of the extra output is the change itself, and how
 * much is last period's extra income being spent again. The two parts are the run's own rule,
 * ΔY(t) = ΔA(t) + b·ΔY(t − 1), read back from the path it computed.
 */
import { memo, useMemo } from "react";

import { widestOf } from "@/lib/animation/steady";
import type { MultiplierResponse } from "@/lib/api/client";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { INK, SOFT, niceStep, plain, px } from "./stage";

const CHANGE = "#e4570f";
const AGAIN = "#2563eb";

const said = (v: number) => plain(Number(Math.abs(v).toPrecision(3)));

/** Each period's extra output in its two parts. b, the share spent again, is 1 − 1/k. */
export function spendingParts({ deviation, summary }: MultiplierResponse) {
  const b = 1 - 1 / summary.multiplier;
  const most = Math.max(...deviation.map(Math.abs));
  return deviation.map((total, t) => {
    const again = t > 0 ? b * deviation[t - 1]! : 0;
    const change = total - again;
    // What is left after subtracting equal numbers is rounding, not spending.
    return { total, again, change: Math.abs(change) < 1e-9 * most ? 0 : change };
  });
}

function MultiplierSceneView({ result: r }: { result: MultiplierResponse }) {
  const { periods } = r;
  const tracks = useMemo(() => [{ t: periods }], [periods]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const box = { left: 52, right: W - 14, top: 16, bottom: H - 40 };
  const parts = useMemo(() => spendingParts(r), [r]);

  const view = useMemo(() => {
    const all = [0, ...parts.flatMap((p) => [p.total, p.again, p.change])];
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    const room = 0.08 * (hi - lo || 1);
    return { lo: lo < 0 ? lo - room : 0, hi: hi > 0 || lo === 0 ? hi + room : 0 };
  }, [parts]);
  const widest = useMemo(
    () => ({
      total: widestOf(parts.map((p) => said(p.total))),
      change: widestOf(parts.map((p) => said(p.change))),
      again: widestOf(parts.map((p) => said(p.again))),
    }),
    [parts],
  );

  const wide = (box.right - box.left) / periods.length;
  const toY = (v: number) =>
    px(box.top + ((view.hi - v) / (view.hi - view.lo)) * (box.bottom - box.top));
  const step = niceStep(view.hi - view.lo, H > 320 ? 6 : 4);
  const marks: number[] = [];
  for (let k = Math.ceil(view.lo / step); k * step <= view.hi; k++)
    marks.push(Number((k * step).toPrecision(9)) || 0);
  const every = Math.max(1, Math.round(niceStep(periods.length, W > 600 ? 10 : 5)));

  const draw = ({ index: k, read }: Frame) => {
    const now = parts[read.index]!;
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage multiplier-scene"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Extra output, one period at a time"
        >
          <title>Extra output each period: the change itself, and income spent again</title>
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
            {periods.map(
              (p, i) =>
                i % every === 0 && (
                  <text
                    key={p}
                    x={px(box.left + wide * (i + 0.5))}
                    y={box.bottom + 16}
                    textAnchor="middle"
                  >
                    {p}
                  </text>
                ),
            )}
            <text x={(box.left + box.right) / 2} y={H - 8} textAnchor="middle" fontSize={13}>
              Period
            </text>
          </g>
          {parts.slice(0, k + 1).map((p, i) => {
            const x = px(box.left + wide * (i + 0.12));
            const w = px(Math.max(1, wide * 0.76));
            const piece = (from: number, to: number, fill: string, id: string) =>
              from !== to && (
                <rect
                  x={x}
                  y={Math.min(toY(from), toY(to))}
                  width={w}
                  height={px(Math.abs(toY(from) - toY(to)))}
                  fill={fill}
                  data-testid={i === k ? id : undefined}
                />
              );
            // When the parts pull opposite ways each has its own side of 0, and a line marks the total.
            const against = p.again * p.change < 0;
            const from = against ? 0 : p.again;
            return (
              <g key={i} opacity={i === k ? 1 : 0.55}>
                {piece(0, p.again, AGAIN, "again")}
                {piece(from, from + p.change, CHANGE, "change")}
                {against && (
                  <path
                    d={`M${px(x - 2)} ${toY(p.total)}h${px(w + 4)}`}
                    stroke={INK}
                    strokeWidth={3}
                    data-testid={i === k ? "total" : undefined}
                  />
                )}
              </g>
            );
          })}
          <path d={`M${box.left} ${toY(0)}H${box.right}`} stroke={INK} strokeWidth={1.5} />
        </svg>
        <SceneNote
          live={
            <>
              Period{" "}
              <Reading widest={String(periods.at(-1))}>{String(periods[read.index])}</Reading>:
              output is{" "}
              {now.total === 0 ? (
                "where it started"
              ) : (
                <>
                  <Reading widest={widest.total}>{said(now.total)}</Reading>{" "}
                  {now.total > 0 ? "higher" : "lower"} than without the change
                </>
              )}
              .
            </>
          }
        >
          <b style={{ color: CHANGE }}>Orange</b> is the change itself.{" "}
          <b style={{ color: AGAIN }}>Blue</b> is last period&apos;s extra income being spent again.
          {parts.some((p) => p.again * p.change < 0) &&
            " Where they pull opposite ways, the thick line is the total."}
        </SceneNote>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} unit="period">
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const MultiplierScene = memo(MultiplierSceneView);
