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
  ratesNear,
  clockAt,
  defaultRate,
  displayedSamplesPerPeriod,
  masterTimeline,
  sampleIndexAt,
  type ClockAnchor,
} from "@/lib/animation/timeline";
import { RunBar, useLab } from "../playback";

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
  /** What one step of the grid is, when it is not seconds: the clock then counts these. */
  unit?: string;
  /** What the clock reads at a sample, where that is not its place on the grid. */
  say?: (index: number) => string;
  /** A control of this scene's own, at the end of the bar. */
  extra?: ReactNode;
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
/** The clock on the bar: a steady number of digits for this run's length, so it does not jump. */
const fmtClock = (tau: number, tEnd: number) =>
  // A run of a few milliseconds would read 0.00 s from start to end.
  tEnd < 0.1 && tEnd >= 1e-5
    ? tEnd < 1e-4
      ? `${(tau * 1e6).toFixed(1)} µs`
      : `${(tau * 1e3).toFixed(tEnd < 1e-2 ? 2 : 1)} ms`
    : fmtSeconds(tau, tEnd);
const fmtSeconds = (tau: number, tEnd: number) =>
  tEnd >= 1e5 || tEnd < 0.01
    ? `${tau.toExponential(2)} s`
    : `${tau.toFixed(tEnd >= 1000 ? 0 : tEnd >= 100 ? 1 : 2)} s`;

export function AnimationPlayer({
  tracks,
  cycles,
  clock = browserClock,
  matchMedia = browserMatchMedia,
  unit,
  say,
  extra,
  children,
}: Props) {
  const { master, placeAt } = useMemo(() => masterTimeline(tracks), [tracks]);
  const masterT = (tracks[master] as { t: readonly number[] }).t;
  const n = masterT.length;
  const tEnd = masterT[n - 1] as number;
  const initial = useMemo(() => defaultRate(tEnd), [tEnd]);

  // In a workspace a new run plays at once: pressing Run is the go. A person who asks for reduced
  // motion gets the finished picture instead, with every sample still reachable.
  const lab = useLab();
  const [index, setIndex] = useState(() => (lab && matchMedia(REDUCED)?.matches ? n - 1 : 0));
  const [playing, setPlaying] = useState(
    () => lab !== null && !(matchMedia(REDUCED)?.matches ?? false),
  );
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

  // The clock of a run that plays at once starts when it is on screen, not when it was built.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (playing) anchor.current = { ...anchor.current, wall0: clock.now() };
  }, [playing, clock]);

  // Tell the graphs where the picture is.
  const playback = lab?.playback;
  useEffect(() => {
    playback?.set({ index, tau: masterT[index] as number, ended: index === n - 1 });
  }, [playback, index, masterT, n]);
  useEffect(() => () => playback?.set(null), [playback]);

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
  const text = say
    ? say(index)
    : unit
      ? `${unit} ${fmt(tau)}`
      : `t = ${fmt(tau)} s, sample ${index + 1} of ${n}`;
  const resolution =
    cycles === undefined
      ? null
      : displayedSamplesPerPeriod(n, cycles, tEnd / cycles, rate, F_FRAME);
  const rateLabel = unit
    ? `${fmt(rate)} ${unit}${rate === 1 ? "" : "s"} per second`
    : say
      ? `${String(rate)}× playback (not real time)`
      : rate === 1
        ? "real time (approximate)"
        : `${String(rate)}× (model seconds per second)`;

  return (
    <div className="player">
      {children({ index, tau, places: placeAt(tau) })}
      <RunBar>
        <button
          type="button"
          className="secondary"
          disabled={reduced}
          onClick={playing ? () => setPlaying(false) : play}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="secondary step"
          aria-label="Step back"
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="secondary step"
          aria-label="Step forward"
          onClick={() => step(1)}
        >
          ›
        </button>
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
        <span className="clock" aria-hidden="true">
          {say || unit ? text : fmtClock(tau, tEnd)}
        </span>
        <select
          aria-label="Playback rate"
          title={`${rateLabel}${rate === initial.rate && initial.label ? `; ${initial.label}` : ""}`}
          value={String(rate)}
          onChange={(e) => changeRate(Number(e.target.value))}
        >
          {ratesNear(initial.rate).map((r) => (
            <option key={r} value={String(r)}>
              {unit
                ? `${fmt(r)} per second`
                : r === 1
                  ? say
                    ? "Normal speed"
                    : "Real time"
                  : `${r >= 1e4 ? r.toLocaleString("en") : r < 1e-3 ? r.toExponential(0) : String(r)}×`}
            </option>
          ))}
        </select>
        {extra}
      </RunBar>
      <p className="sr-only" data-testid="rate-label">
        {rateLabel}
        {rate === initial.rate && initial.label ? `; ${initial.label}` : ""}
      </p>
      <p
        className="sr-only"
        data-testid="readout"
        aria-live={playing || sliderFocused ? "off" : "polite"}
      >
        {text}
      </p>
      {reduced && (
        <p className="note">
          Playback is off because your device asks for reduced motion. Use the slider or the step
          buttons to move through the run; every sample stays reachable.
        </p>
      )}
      {resolution?.warn && (
        <p role="note" className="note">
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
