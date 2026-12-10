/**
 * The animation player (docs/plans/ROADMAP_2_6_PLAN.md, D6-D8, D10, D11). It owns the clock and
 * the controls and hands the scene the current frame; the scene draws. Every frame shows samples
 * the API computed (sample-and-hold, `lib/animation/timeline.ts`); nothing is interpolated.
 *
 * React state holds only the master sample index (plus the controls' own state); wall-clock time
 * and the anchor live in refs, so a frame that lands on the same sample renders nothing (D10).
 * `children` is keyed by the page: a new run mounts a new player with `key`.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  RATES,
  clockAt,
  defaultRate,
  displayedSamplesPerPeriod,
  masterTimeline,
  sampleIndexAt,
  type ClockAnchor,
} from "@/lib/animation/timeline";

/** The injected time source: wall seconds and frame requests (a test drives it by hand). */
export interface Clock {
  now: () => number;
  requestFrame: (cb: () => void) => number;
  cancelFrame: (id: number) => void;
}

const browserClock: Clock = {
  now: () => performance.now() / 1000,
  requestFrame: (cb) => requestAnimationFrame(() => cb()),
  cancelFrame: (id) => cancelAnimationFrame(id),
};

/** What the scene is handed: the master sample, its time and each track's placed sample. */
export interface Frame {
  index: number;
  tau: number;
  places: { sample: number; ended: boolean }[];
}

type MatchMedia = (
  query: string,
) => Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener"> | undefined;

// Module scope so its identity is stable (the effect below depends on it); looked up at call
// time so a test that replaces window.matchMedia is honoured. Undefined during server render.
const browserMatchMedia: MatchMedia = (q) =>
  typeof window === "undefined" ? undefined : window.matchMedia?.(q);

interface Props {
  /** One time grid per track (non-empty, non-decreasing, ending after 0). */
  tracks: readonly { t: readonly number[] }[];
  /** Oscillator only: the response's `cycles`, which turns on the D9 resolution warning. */
  cycles?: number;
  clock?: Clock;
  matchMedia?: MatchMedia;
  children: (frame: Frame) => ReactNode;
}

const F_FRAME = 60; // Hz, an assumed nominal frame rate (D9)
const REDUCED = "(prefers-reduced-motion: reduce)";
const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
};
const fmt = (x: number) => String(Number(x.toPrecision(6)));

export function AnimationPlayer({
  tracks,
  cycles,
  clock = browserClock,
  matchMedia = browserMatchMedia,
  children,
}: Props) {
  const { master, placeAt } = useMemo(() => masterTimeline(tracks), [tracks]);
  const masterT = (tracks[master] as { t: readonly number[] }).t;
  const n = masterT.length;
  const tEnd = masterT[n - 1] as number;
  const initial = useMemo(() => defaultRate(tEnd), [tEnd]);

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  // While the slider has focus a screen reader already reads its aria-valuetext, so the live
  // readout stays quiet then (else every step is announced twice).
  const [sliderFocused, setSliderFocused] = useState(false);
  const [rate, setRate] = useState(initial.rate);
  const [reduced, setReduced] = useState(() => matchMedia(REDUCED)?.matches ?? false);
  const anchor = useRef<ClockAnchor>({ wall0: 0, tau0: 0, rate: initial.rate, tEnd });

  useEffect(() => {
    const mq = matchMedia(REDUCED);
    if (!mq) return;
    const onChange = (e: { matches: boolean }) => {
      setReduced(e.matches);
      if (e.matches) setPlaying(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [matchMedia]);

  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    const tick = () => {
      const tau = clockAt(anchor.current, clock.now());
      setIndex(sampleIndexAt(masterT, tau));
      if (tau >= tEnd) setPlaying(false);
      else handle = clock.requestFrame(tick);
    };
    handle = clock.requestFrame(tick);
    return () => clock.cancelFrame(handle);
  }, [playing, clock, masterT, tEnd]);

  /** Select master sample i; while playing this re-anchors the clock there (D6). */
  const goTo = (i: number) => {
    const next = Math.min(n - 1, Math.max(0, i));
    setIndex(next);
    if (playing)
      anchor.current = { ...anchor.current, wall0: clock.now(), tau0: masterT[next] as number };
  };
  const step = (by: number) => {
    setPlaying(false);
    goTo(index + by);
  };
  const play = () => {
    const from = index === n - 1 ? 0 : index;
    setIndex(from);
    anchor.current = { wall0: clock.now(), tau0: masterT[from] as number, rate, tEnd };
    setPlaying(true);
  };
  const changeRate = (r: number) => {
    const now = clock.now();
    if (playing)
      anchor.current = {
        ...anchor.current,
        wall0: now,
        tau0: clockAt(anchor.current, now),
        rate: r,
      };
    setRate(r);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const tenth = Math.max(1, Math.round((n - 1) / 10));
    const to =
      e.key in KEY_STEP
        ? index + (KEY_STEP[e.key] as number)
        : e.key === "PageUp"
          ? index + tenth
          : e.key === "PageDown"
            ? index - tenth
            : e.key === "Home"
              ? 0
              : e.key === "End"
                ? n - 1
                : null;
    if (to === null) return;
    e.preventDefault(); // one source of truth for the key; the native range step would double it
    goTo(to);
  };

  const tau = masterT[index] as number;
  const text = `t = ${fmt(tau)} s, sample ${index + 1} of ${n}`;
  const resolution =
    cycles === undefined
      ? null
      : displayedSamplesPerPeriod(n, cycles, tEnd / cycles, rate, F_FRAME);
  const rateLabel =
    rate === 1 ? "real time (approximate)" : `${String(rate)}× (model seconds per second)`;

  return (
    <div>
      {children({ index, tau, places: placeAt(tau) })}
      <div>
        <button type="button" onClick={() => step(-1)}>
          Step back
        </button>
        <button type="button" disabled={reduced} onClick={playing ? () => setPlaying(false) : play}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={() => step(1)}>
          Step forward
        </button>
        <label>
          Playback rate
          <select value={String(rate)} onChange={(e) => changeRate(Number(e.target.value))}>
            {RATES.map((r) => (
              <option key={r} value={String(r)}>
                {String(r)}&times;
              </option>
            ))}
          </select>
        </label>
        <span data-testid="rate-label">
          {rateLabel}
          {rate === initial.rate && initial.label ? `; ${initial.label}` : ""}
        </span>
      </div>
      {reduced && (
        <p>
          Playback is off because your device asks for reduced motion. Use the slider or the step
          buttons to move through the run; every sample stays reachable.
        </p>
      )}
      <input
        type="range"
        aria-label="Time"
        min={0}
        max={n - 1}
        step={1}
        value={index}
        aria-valuetext={text}
        onChange={(e) => goTo(Number(e.target.value))}
        onKeyDown={onKeyDown}
        onFocus={() => setSliderFocused(true)}
        onBlur={() => setSliderFocused(false)}
      />
      <p data-testid="readout" aria-live={playing || sliderFocused ? "off" : "polite"}>
        {text}
      </p>
      {resolution?.warn && (
        <p role="note">
          Under-resolved motion: about {resolution.value.toPrecision(2)} displayed samples per
          period (below 8, a display choice; the frame rate is an assumed nominal 60 Hz).{" "}
          {resolution.binding === "series"
            ? "The computed series is the limit: use a shorter duration."
            : "The screen is the limit at this rate: use a slower rate."}
        </p>
      )}
    </div>
  );
}
