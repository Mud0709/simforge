/**
 * The AD-AS diagram, period by period: the curves, and the economy where they cross. Every position
 * is one the run computed for that period; the picture only glides from one period to the next.
 */
import { memo, useMemo } from "react";

import type { AdAsResponse } from "@/lib/api/client";
import { useSize } from "@/lib/workspace/useSize";
import { widestOf } from "@/lib/animation/steady";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { SOFT, niceStep, plain, px } from "./stage";

const AD = "#2563eb";
const SRAS = "#17803d";
const PATH = "#e4570f";

/** The size of an output gap, to two figures. */
const share = (v: number) => `${plain(Number(Math.abs(v).toPrecision(2)))}%`;

function AdAsSceneView({ result: r }: { result: AdAsResponse }) {
  const { periods, output_gap: gap, price, ad_position: ad, sras_position: sras } = r;
  const { eta = 1, kappa = 0.5 } = r.parameters; // always present in a response
  const tracks = useMemo(() => [{ t: periods }], [periods]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const box = { left: 62, right: W - 14, top: 14, bottom: H - 44 };

  const view = useMemo(() => {
    const far = Math.max(...gap.map(Math.abs)) || 1;
    const heights = [0, ...price, ...ad, ...sras];
    const [lo, hi] = [Math.min(...heights), Math.max(...heights)];
    const room = 0.35 * (hi - lo || 1);
    return { x: 1.5 * far, lo: lo - room, hi: hi + room };
  }, [gap, price, ad, sras]);

  const toX = (x: number) => px(box.left + ((x + view.x) / (2 * view.x)) * (box.right - box.left));
  const toY = (p: number) =>
    px(box.top + ((view.hi - p) / (view.hi - view.lo)) * (box.bottom - box.top));

  /** Where the line p = at + slope·x leaves the picture, on its left (−1) or right (1) side. */
  const end = (at: number, slope: number, side: -1 | 1) => {
    const x = side * view.x;
    const p = at + slope * x;
    if (p > view.hi) return { x: (view.hi - at) / slope, p: view.hi };
    if (p < view.lo) return { x: (view.lo - at) / slope, p: view.lo };
    return { x, p };
  };
  const path = (at: number, slope: number) => {
    const [a, b] = [end(at, slope, -1), end(at, slope, 1)];
    return `M${toX(a.x)} ${toY(a.p)}L${toX(b.x)} ${toY(b.p)}`;
  };
  const name = (
    at: number,
    slope: number,
    side: -1 | 1,
    text: string,
    sub: string,
    colour: string,
  ) => {
    const e = end(at, slope, side);
    const [x, y] = [toX(e.x), toY(e.p)];
    return (
      <text
        x={side < 0 ? Math.max(x + 8, box.left + 8) : Math.min(x - 8, box.right - 6)}
        y={Math.min(Math.max(y - 9, box.top + 14), box.bottom - 8)}
        textAnchor={side < 0 ? "start" : "end"}
        fontSize={15}
        fontWeight={650}
        fill={colour}
        stroke="var(--field)"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {text}
        <tspan fontSize={11} dy={4}>
          {sub}
        </tspan>
      </text>
    );
  };

  const steps = (lo: number, hi: number, n: number) => {
    const step = niceStep(hi - lo, n);
    const out: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step)
      out.push(Number(v.toPrecision(9)));
    return out.map((v) => (v === 0 ? 0 : v));
  };

  const widestShare = useMemo(() => widestOf(gap.map(share)), [gap]);

  const draw = ({ index: k, read }: Frame) => {
    const [a, s, x, p] = [ad[k]!, sras[k]!, gap[k]!, price[k]!];
    const said = gap[read.index]!;
    const [a0, s0] = [ad[0]!, sras[0]!];
    const [adMoved, srasMoved] = [a !== a0, s !== s0];
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage ad-as-scene"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="AD-AS diagram, one period at a time"
        >
          <title>Aggregate demand and short-run aggregate supply, and where they cross</title>
          <rect width={W} height={H} fill="var(--field)" />
          <g aria-hidden="true" fontSize={12} fill={SOFT}>
            {steps(view.lo, view.hi, H > 320 ? 6 : 4).map((v) => (
              <g key={v}>
                <path d={`M${box.left} ${toY(v)}H${box.right}`} stroke="var(--grid)" />
                <text x={box.left - 7} y={toY(v) + 4} textAnchor="end">
                  {plain(v)}
                </text>
              </g>
            ))}
            {steps(-view.x, view.x, W > 600 ? 8 : 4).map((v) => (
              <text key={v} x={toX(v)} y={box.bottom + 17} textAnchor="middle">
                {plain(v)}
              </text>
            ))}
            <text x={(box.left + box.right) / 2} y={H - 8} textAnchor="middle" fontSize={13}>
              Output gap (about % above or below normal)
            </text>
            <text
              transform={`translate(15 ${(box.top + box.bottom) / 2}) rotate(-90)`}
              textAnchor="middle"
              fontSize={13}
            >
              Price level (change, about %)
            </text>
          </g>
          <path d={`M${toX(0)} ${box.top}V${box.bottom}`} stroke={SOFT} strokeWidth={2.5} />
          <text
            x={toX(0) + 7}
            y={box.bottom - 8}
            fontSize={14}
            fontWeight={650}
            fill={SOFT}
            stroke="var(--field)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            LRAS
          </text>
          {adMoved && (
            <path
              d={path(a0, -1 / eta)}
              stroke={AD}
              strokeOpacity={0.45}
              strokeDasharray="6 5"
              strokeWidth={2}
              data-testid="ad-start"
            />
          )}
          {srasMoved && (
            <path
              d={path(s0, kappa)}
              stroke={SRAS}
              strokeOpacity={0.45}
              strokeDasharray="6 5"
              strokeWidth={2}
              data-testid="sras-start"
            />
          )}
          <polyline
            points={gap
              .slice(0, k + 1)
              .map((g, i) => `${toX(g)},${toY(price[i]!)}`)
              .join(" ")}
            fill="none"
            stroke={PATH}
            strokeWidth={2}
            strokeOpacity={0.7}
            strokeLinejoin="round"
          />
          <path
            className="glide"
            style={{ d: `path("${path(a, -1 / eta)}")` } as React.CSSProperties}
            d={path(a, -1 / eta)}
            stroke={AD}
            strokeWidth={3}
            data-testid="ad"
            data-at={a}
          />
          <path
            className="glide"
            style={{ d: `path("${path(s, kappa)}")` } as React.CSSProperties}
            d={path(s, kappa)}
            stroke={SRAS}
            strokeWidth={3}
            data-testid="sras"
            data-at={s}
          />
          <circle
            className="glide"
            style={{ transform: `translate(${toX(x)}px, ${toY(p)}px)` }}
            r={7}
            fill={PATH}
            stroke="var(--field)"
            strokeWidth={2}
            data-testid="economy"
            data-x={x}
            data-p={p}
          />
          {name(a0, -1 / eta, -1, "AD", "1", AD)}
          {name(s0, kappa, -1, "SRAS", "1", SRAS)}
          {adMoved && name(a, -1 / eta, 1, "AD", "2", AD)}
          {srasMoved && name(s, kappa, 1, "SRAS", "2", SRAS)}
        </svg>
        <SceneNote
          live={
            <>
              Period{" "}
              <Reading widest={String(periods.at(-1))}>{String(periods[read.index])}</Reading>:
              output is{" "}
              {Math.abs(said) < 0.005 ? (
                "at its normal level"
              ) : (
                <>
                  <Reading widest={widestShare}>{share(said)}</Reading>{" "}
                  {said > 0 ? "above" : "below"} normal
                </>
              )}
              .
            </>
          }
        >
          The orange dot is the economy, where AD and SRAS cross. Dashed lines are where the curves
          started.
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
export const AdAsScene = memo(AdAsSceneView);
