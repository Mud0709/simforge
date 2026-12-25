import type { CSSProperties } from "react";

import type { NumericFieldSpec } from "@/lib/fields";

/** How far along its track a slider is, for the stylesheet to fill the track up to there. */
export function sliderAt(value: number, min: number, max: number): CSSProperties {
  return { "--at": max > min ? (value - min) / (max - min) : 0 } as CSSProperties;
}

export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

/** 1, 2 or 5 times a power of ten, nearest to x from above. */
function niceUp(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  // Rounded first: 2.0000000000000004 is a 2, and browsers differ in that last digit.
  const m = Number((x / p).toPrecision(9));
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/** Settings of the computation, not of the situation: typed, never slid. */
const TYPED_ONLY = /tol|^seed$|^max_|samples$|^dt|^energy_dt$/;

/**
 * The slider beside a number box covers a useful teaching range, not everything the API
 * accepts: the box stays the source of truth, and any valid value can still be typed there.
 * A field may set its own range; otherwise the schema's limits are used when they are close
 * to the default, and about three times the default when they are not. Null means no slider.
 */
export function sliderRange(f: NumericFieldSpec): SliderRange | null {
  if (f.slider !== undefined) return f.slider;
  if (TYPED_ONLY.test(f.name)) return null;
  const d = f.default;
  const lo = f.min ?? f.exclusiveMin;
  const hi = f.max ?? f.exclusiveMax;
  const size = Math.abs(d);
  let min: number;
  let max: number;
  if (lo !== undefined && hi !== undefined && hi - lo <= (size > 0 ? 8 * size : 100)) {
    [min, max] = [lo, hi];
  } else if (size > 0) {
    const reach = niceUp(2.5 * size);
    min = d < 0 ? -reach : lo !== undefined && lo >= 0 ? 0 : -reach;
    max = reach;
    if (lo !== undefined) min = Math.max(min, lo);
    if (hi !== undefined) max = Math.min(max, hi);
  } else return null;
  if (!(max > min)) return null;
  let step = niceUp((max - min) / 100);
  if (f.integer) step = Math.max(1, Math.round(step));
  // A slider must not rest on a value the field refuses, and a tiny lower limit (a mass above
  // zero, say) would shift every stop off the round numbers: start one step up instead.
  if (f.exclusiveMin !== undefined && min <= f.exclusiveMin) min = f.exclusiveMin + step;
  else if (min > 0 && min < step) min = step;
  if (f.exclusiveMax !== undefined && max >= f.exclusiveMax) max = f.exclusiveMax - step;
  const tidy = (v: number) => Number(v.toPrecision(12));
  return max > min ? { min: tidy(min), max: tidy(max), step: tidy(step) } : null;
}
