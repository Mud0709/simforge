/**
 * The animation timeline (docs/plans/ROADMAP_2_6_PLAN.md, D3, D5, D6, D9, D11). Pure functions,
 * no React, no DOM. Every frame shows a sample the API computed (sample-and-hold); nothing here
 * interpolates, so a drawn position is always "numerical, solver dense output" or the exact
 * reference at its own grid's time, never a browser estimate.
 */

/**
 * Sample-and-hold (D3): the largest i with t[i] <= tau, clamped to [0, N - 1]; binary search on
 * the non-decreasing grid t. The frame then shows sample i as computed, not a value between i
 * and i + 1.
 */
export function sampleIndexAt(t: readonly number[], tau: number): number {
  if (t.length === 0) throw new RangeError("sampleIndexAt needs a non-empty time grid");
  let lo = 0;
  let hi = t.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((t[mid] as number) <= tau) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** A Play, scrub or rate change stores one anchor; wall times in seconds, tau in model seconds. */
export interface ClockAnchor {
  wall0: number;
  tau0: number;
  rate: number;
  tEnd: number;
}

/**
 * Anchored clock (D6): tau = min(tau0 + rate * (now - wall0), tEnd). Computed from the anchor each
 * frame (no summed per-frame steps, so no drift); returns tEnd itself once past the end (no loop).
 */
export function clockAt(anchor: ClockAnchor, now: number): number {
  return Math.min(anchor.tau0 + anchor.rate * (now - anchor.wall0), anchor.tEnd);
}

/**
 * The 1-2-5 rate list 1e-12 .. 1e10 (model seconds per wall second), ascending (D5, widened so
 * a gas of nanoseconds and an orbit of decades both play in seconds).
 */
export const RATES: readonly number[] = Array.from({ length: 23 }, (_, k) => k - 12)
  .flatMap((e) => [1, 2, 5].map((m) => Number(`${m}e${e}`)))
  .filter((r) => r <= 1e10);

/** The rates worth offering for a run: up to about 100 times slower or faster than its default. */
export const ratesNear = (rate: number): readonly number[] =>
  RATES.filter((r) => r >= rate / 101 && r <= rate * 101);

const TARGET_PLAYBACK_S = 8;

/**
 * Default playback rate (D5). Runs of 2-20 s play at 1x ("real time", approximate: frame timing
 * is observed, not guaranteed). Otherwise the listed rate log-nearest to duration / 8 s (a tie
 * takes the slower). label is null unless the list's end is used and playback still falls
 * outside 4-16 s; then it says so and states the playback time.
 */
export function defaultRate(duration: number): { rate: number; label: string | null } {
  if (!(duration > 0) || !Number.isFinite(duration)) {
    throw new RangeError(`duration must be a positive finite number, got ${duration}`);
  }
  if (duration >= 2 && duration <= 20) return { rate: 1, label: null };
  const target = Math.log(duration / TARGET_PLAYBACK_S);
  let rate = RATES[0] as number;
  for (const r of RATES) {
    // Strict < keeps the earlier (slower) rate on a tie.
    if (Math.abs(Math.log(r) - target) < Math.abs(Math.log(rate) - target)) rate = r;
  }
  const playback = duration / rate;
  if (playback >= 4 && playback <= 16) return { rate, label: null };
  const which = rate === RATES[RATES.length - 1] ? "fastest" : "slowest";
  const seconds = String(Number(playback.toPrecision(2)));
  return { rate, label: `${which} available rate: plays in ${seconds} s` };
}

/** The speed a page plays at, and whether a person picked it. */
export interface PageSpeed {
  rate: number;
  picked: boolean;
}

/** A run that plays in this many seconds can be followed without anyone waiting for it. */
const WATCHABLE_S: readonly [number, number] = [1, 30];

/**
 * The speed a new run starts at. The page keeps the one it had, so changing a setting does not
 * change the speed as well. Only a run that would flash by or drag on at that speed gets its own
 * default instead, for that run only, and `replaced` then holds the page's speed so it can say so. A speed someone
 * picked is kept even then, unless it is no longer in the list for a run this long.
 */
export function startingRate(
  duration: number,
  page: PageSpeed | null,
): PageSpeed & { replaced: number | null } {
  const { rate } = defaultRate(duration);
  if (!page || page.rate === rate) return { rate, picked: page?.picked ?? false, replaced: null };
  const plays = duration / page.rate;
  const keep = page.picked
    ? ratesNear(rate).includes(page.rate)
    : plays >= WATCHABLE_S[0] && plays <= WATCHABLE_S[1];
  return keep ? { ...page, replaced: null } : { rate, picked: false, replaced: page.rate };
}

/**
 * Master timeline (D11). The master is the track with the largest t_end (a tie takes the first
 * listed); the slider runs over its samples. placeAt(tau) places every track by its own grid
 * (sample-and-hold); a track whose t_end < tau holds its last sample and is flagged ended.
 */
export function masterTimeline(tracks: readonly { t: readonly number[] }[]): {
  master: number;
  placeAt: (tau: number) => { sample: number; ended: boolean }[];
} {
  if (tracks.length === 0 || tracks.some(({ t }) => t.length === 0)) {
    throw new RangeError("masterTimeline needs at least one track and no empty track");
  }
  const ends = tracks.map(({ t }) => t[t.length - 1] as number);
  let master = 0;
  ends.forEach((end, k) => {
    if (end > (ends[master] as number)) master = k;
  });
  return {
    master,
    placeAt: (tau) =>
      tracks.map(({ t }, k) => ({
        sample: sampleIndexAt(t, tau),
        ended: (ends[k] as number) < tau,
      })),
  };
}

/** Below this many displayed samples per period the motion is called under-resolved (a display choice, not a theorem). */
const MIN_SAMPLES_PER_PERIOD = 8;

/**
 * Displayed samples per period (D9): S = min((n - 1) / cycles, fFrame * T / r). The series term
 * is what the computed series holds; the frame term is what an assumed nominal frame rate fFrame
 * can show at rate r. binding names the smaller term; warn is S < 8.
 */
export function displayedSamplesPerPeriod(
  n: number,
  cycles: number,
  period: number,
  rate: number,
  fFrame: number,
): { value: number; binding: "series" | "frame"; warn: boolean } {
  for (const [name, v] of Object.entries({ n, cycles, period, rate, fFrame })) {
    if (!(v > 0) || !Number.isFinite(v)) {
      throw new RangeError(`${name} must be a positive finite number, got ${v}`);
    }
  }
  const series = (n - 1) / cycles;
  const frame = (fFrame * period) / rate;
  const binding = series <= frame ? "series" : "frame";
  const value = Math.min(series, frame);
  return { value, binding, warn: value < MIN_SAMPLES_PER_PERIOD };
}

export interface Bounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Linear map from model bounds to an SVG box (D11), model y up to SVG y down. With equal, one
 * scale (the smaller) serves both axes, so distances are to scale, and the bounds are centred in
 * the box. Bounds must have non-zero extent on both axes.
 */
export function fitTransform(
  bounds: Bounds,
  box: Box,
  equal: boolean,
): { toX: (x: number) => number; toY: (y: number) => number } {
  const dx = bounds.xMax - bounds.xMin;
  const dy = bounds.yMax - bounds.yMin;
  if (!(dx > 0) || !(dy > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) {
    throw new RangeError(`bounds need a positive finite extent on both axes, got ${dx} x ${dy}`);
  }
  let sx = box.width / dx;
  let sy = box.height / dy;
  if (equal) sx = sy = Math.min(sx, sy);
  const padX = (box.width - sx * dx) / 2;
  const padY = (box.height - sy * dy) / 2;
  return {
    toX: (x) => box.x + padX + sx * (x - bounds.xMin),
    toY: (y) => box.y + padY + sy * (bounds.yMax - y),
  };
}
