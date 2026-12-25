/**
 * The first 100 intervals of a coverage simulation, landing one at a time against the true value.
 * Every bar is an interval the run computed, and red is the same "missed" that the run counted.
 */
import { useEffect, useState } from "react";

import type { IntervalTrack as Track } from "@/lib/api/client";
import { sliderAt } from "@/lib/workspace/slider";
import { useSize } from "@/lib/workspace/useSize";
import { INK, SOFT, niceStep, plain, px } from "./stage";

const HIT = "#2563eb";
const MISS = "#dc2626";
const REDUCED = "(prefers-reduced-motion: reduce)";
/** All 100 in about six seconds: quick enough to wait for, slow enough to see the misses. */
const EVERY_MS = 60;

export function IntervalScene({
  tracks,
  names,
  start,
  yTitle,
  truth,
}: {
  tracks: readonly Track[];
  /** Each method's name on this page. */
  names: Record<string, string>;
  /** The method shown first: the one the page's answer is about. */
  start: string;
  /** What the height of a bar measures, with its unit. */
  yTitle: string;
  /** The true value in words, such as "the true slope". */
  truth: string;
}) {
  const [method, setMethod] = useState(start);
  const track = tracks.find((t) => t.method === method) ?? tracks[0];
  const n = track?.low.length ?? 0;
  const [still] = useState(() => window.matchMedia?.(REDUCED).matches ?? false);
  const [shown, setShown] = useState(still ? n : 0);
  const [playing, setPlaying] = useState(!still);
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 760, height: 300 });

  useEffect(() => {
    if (!playing) return;
    const from = performance.now() - shown * EVERY_MS;
    let frame = 0;
    const tick = () => {
      const k = Math.min(n, Math.floor((performance.now() - from) / EVERY_MS));
      setShown(k);
      if (k >= n) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `shown` is only where this stretch of play starts from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, n]);

  if (!track || n === 0) return null;

  const lo = Math.min(track.truth, ...track.low);
  const hi = Math.max(track.truth, ...track.high);
  const pad = 0.06 * (hi - lo || 1);
  const [left, right, top, bottom] = [54, 10, 12, 30];
  const toX = (k: number) => left + ((k + 0.5) / n) * (W - left - right);
  const toY = (v: number) => top + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - top - bottom);
  const step = niceStep(hi - lo + 2 * pad, 5);
  const ticks: number[] = [];
  for (let v = Math.ceil((lo - pad) / step) * step; v <= hi + pad; v += step)
    ticks.push(Number(v.toPrecision(9)));
  const bar = Math.max(1.5, Math.min(4, ((W - left - right) / n) * 0.5));
  const caught = track.contains.slice(0, shown).filter(Boolean).length;
  const missed = shown - caught;
  const say = `${caught} of ${shown} caught ${truth}, ${missed} missed`;

  return (
    <figure className="intervals" data-testid="interval-scene">
      {tracks.length > 1 && (
        <div className="presets" role="group" aria-label="Interval shown">
          {tracks.map((t) => (
            <button
              key={t.method}
              type="button"
              aria-pressed={t.method === track.method}
              onClick={() => setMethod(t.method)}
            >
              {names[t.method] ?? t.method}
            </button>
          ))}
        </div>
      )}
      <svg
        ref={ref}
        className="stage intervals-stage"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`The first ${n} intervals: ${say}`}
      >
        <rect width={W} height={H} fill="var(--field)" />
        {ticks.map((v) => (
          <g key={v}>
            <path d={`M${left} ${px(toY(v))}H${W - right}`} stroke="var(--grid)" />
            <text x={left - 7} y={px(toY(v)) + 4} textAnchor="end" fontSize={12} fill={SOFT}>
              {plain(v)}
            </text>
          </g>
        ))}
        {track.low.slice(0, shown).map((low, k) => {
          const [x, y1, y2] = [px(toX(k)), px(toY(track.high[k]!)), px(toY(low))];
          const hit = track.contains[k];
          return (
            <g key={k} data-testid={hit ? "interval-hit" : "interval-miss"}>
              <path
                d={`M${x} ${y1}V${y2}`}
                stroke={hit ? HIT : MISS}
                strokeWidth={hit ? bar : bar + 1.5}
                strokeOpacity={hit ? 0.55 : 1}
                strokeLinecap="round"
              />
              {!hit && <circle cx={x} cy={px((y1 + y2) / 2)} r={bar + 1.5} fill={MISS} />}
            </g>
          );
        })}
        <path
          d={`M${left} ${px(toY(track.truth))}H${W - right}`}
          stroke={INK}
          strokeWidth={2}
          data-testid="interval-truth"
        />
        <text x={(left + W - right) / 2} y={H - 9} textAnchor="middle" fontSize={13} fill={SOFT}>
          Each bar is the interval from one sample
        </text>
      </svg>
      <figcaption>
        <p className="intervals-count" data-testid="interval-count">
          <strong>{caught}</strong> of {shown} caught {truth}, the level line.{" "}
          <span className="intervals-missed">
            {missed} missed{missed > 0 ? ", in red with a dot" : ""}.
          </span>
        </p>
        <p className="note">
          These are the first {n} of the run. Up and down: {yTitle}.
        </p>
      </figcaption>
      <div className="run-bar">
        <button
          type="button"
          className="secondary"
          disabled={still}
          onClick={() => {
            if (playing) return setPlaying(false);
            if (shown >= n) setShown(0);
            setPlaying(true);
          }}
        >
          {playing ? "Pause" : shown >= n ? "Play again" : "Play"}
        </button>
        <input
          type="range"
          aria-label="Intervals shown"
          min={0}
          max={n}
          value={shown}
          style={sliderAt(shown, 0, n)}
          aria-valuetext={say}
          onChange={(e) => {
            setPlaying(false);
            setShown(Number(e.target.value));
          }}
        />
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setPlaying(false);
            setShown(n);
          }}
        >
          Show all
        </button>
      </div>
    </figure>
  );
}
