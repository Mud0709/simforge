/**
 * The Solow diagram, year by year: what the economy saves, what it needs just to keep capital
 * level, and where it is now. The dot is the run's own capital and investment for that year.
 */
import { memo, useMemo } from "react";

import { widestOf } from "@/lib/animation/steady";
import type { SolowResponse } from "@/lib/api/client";
import { useSize } from "@/lib/workspace/useSize";
import { AnimationPlayer, type Frame } from "./AnimationPlayer";
import { Reading, SceneNote } from "./SceneNote";
import { Arrow, SOFT, niceStep, plain, px } from "./stage";

const SAVED = "#e4570f";
const NEEDED = "#2563eb";
const POINTS = 80;

const said = (v: number) => v.toFixed(2);

/** The capital a worker needs each year to stay level, per unit of capital: n + g + ng + δ. */
export const needed = (p: SolowResponse["parameters"]) => {
  const [n, g, d] = [p.population_growth ?? 0, p.technology_growth ?? 0, p.depreciation ?? 0];
  return n + g + n * g + d;
};

function SolowSceneView({ result: r }: { result: SolowResponse }) {
  const { years, scenario } = r;
  const { capital, investment, savings_rate: saving } = scenario;
  const alpha = r.parameters.capital_share ?? 0.3; // always present in a response
  const slope = needed(r.parameters);
  const tracks = useMemo(() => [{ t: years }], [years]);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const box = { left: 56, right: W - 14, top: 14, bottom: H - 44 };

  const view = useMemo(() => {
    const k =
      1.3 * Math.max(...capital, r.baseline_steady_state.capital, r.scenario_steady_state.capital);
    return { k, y: 1.12 * Math.max(slope * k, Math.max(...saving) * k ** alpha) };
  }, [r, capital, saving, slope, alpha]);
  const widest = useMemo(() => widestOf(capital.map(said)), [capital]);

  const toX = (k: number) => px(box.left + (k / view.k) * (box.right - box.left));
  const toY = (y: number) => px(box.bottom - (y / view.y) * (box.bottom - box.top));
  const curve = (s: number) =>
    Array.from({ length: POINTS + 1 }, (_, i) => {
      // Closer together near 0, where the curve is steepest.
      const k = view.k * (i / POINTS) ** 2;
      return `${i ? "L" : "M"}${toX(k)} ${toY(s * k ** alpha)}`;
    }).join("");
  const marks = (span: number, n: number) => {
    const step = niceStep(span, n);
    return Array.from({ length: Math.floor(span / step) + 1 }, (_, i) =>
      Number((i * step).toPrecision(9)),
    );
  };
  const name = (at: number, y: number, text: string, colour: string, above: boolean) => (
    <text
      x={toX(at)}
      y={toY(y) + (above ? -10 : 20)}
      textAnchor="end"
      fontSize={14}
      fontWeight={650}
      fill={colour}
      stroke="var(--field)"
      strokeWidth={4}
      paintOrder="stroke"
    >
      {text}
    </text>
  );

  const draw = ({ index: i, read }: Frame) => {
    const [k, put, s] = [capital[i]!, investment[i]!, saving[i]!];
    const [k1, put1] = [capital[read.index]!, investment[read.index]!];
    const spare = (put1 - slope * k1) / (slope * k1);
    return (
      <div data-testid="scene">
        <svg
          ref={ref}
          className="stage solow-scene"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Solow diagram, one year at a time"
        >
          <title>What is saved and what is needed to keep capital level, against capital</title>
          <rect width={W} height={H} fill="var(--field)" />
          <g aria-hidden="true" fontSize={12} fill={SOFT}>
            {marks(view.y, H > 320 ? 5 : 3).map((v) => (
              <g key={v}>
                <path d={`M${box.left} ${toY(v)}H${box.right}`} stroke="var(--grid)" />
                <text x={box.left - 7} y={toY(v) + 4} textAnchor="end">
                  {plain(v)}
                </text>
              </g>
            ))}
            {marks(view.k, W > 600 ? 8 : 4).map((v) => (
              <text key={v} x={toX(v)} y={box.bottom + 17} textAnchor="middle">
                {plain(v)}
              </text>
            ))}
            <text x={(box.left + box.right) / 2} y={H - 8} textAnchor="middle" fontSize={13}>
              Capital per effective worker
            </text>
            <text
              transform={`translate(14 ${(box.top + box.bottom) / 2}) rotate(-90)`}
              textAnchor="middle"
              fontSize={13}
            >
              Per year
            </text>
          </g>
          {s !== saving[0] && (
            <path
              d={curve(saving[0]!)}
              fill="none"
              stroke={SAVED}
              strokeOpacity={0.5}
              strokeDasharray="6 5"
              strokeWidth={2}
              data-testid="saved-before"
            />
          )}
          <path
            d={`M${toX(0)} ${toY(0)}L${toX(view.k)} ${toY(slope * view.k)}`}
            stroke={NEEDED}
            strokeWidth={3}
          />
          <path
            className="glide"
            style={{ d: `path("${curve(s)}")` } as React.CSSProperties}
            d={curve(s)}
            fill="none"
            stroke={SAVED}
            strokeWidth={3}
            data-testid="saved"
          />
          <Arrow from={[toX(k), toY(slope * k)]} to={[toX(k), toY(put)]} colour={SOFT} />
          <circle
            className="glide"
            style={{ transform: `translate(${toX(k)}px, ${toY(put)}px)` }}
            r={7}
            fill={SAVED}
            stroke="var(--field)"
            strokeWidth={2}
            data-testid="economy"
          />
          {name(view.k * 0.98, s * (view.k * 0.98) ** alpha, "Saved", SAVED, false)}
          {name(view.k * 0.9, slope * view.k * 0.9, "Needed to stay level", NEEDED, true)}
        </svg>
        <SceneNote
          live={
            <>
              Year <Reading widest={String(years.at(-1))}>{String(years[read.index])}</Reading>:
              capital per effective worker is <Reading widest={widest}>{said(k1)}</Reading> and{" "}
              {Math.abs(spare) < 0.005 ? "steady" : spare > 0 ? "growing" : "shrinking"}.
            </>
          }
        >
          The dot is the economy. While it saves more than it needs to replace worn-out capital and
          equip new workers, capital grows. It settles where the two lines cross.
        </SceneNote>
      </div>
    );
  };

  return (
    <AnimationPlayer tracks={tracks} unit="year">
      {draw}
    </AnimationPlayer>
  );
}

/** Keyed by the page with the run's id: a new run needs a new player. */
export const SolowScene = memo(SolowSceneView);
