/**
 * Units a person can picture, for settings and answers whose SI numbers are very large or very
 * small. A form still holds and sends SI: only what is shown and typed is converted.
 */
export interface Unit {
  label: string;
  /** How many SI units one of these is. */
  per: number;
  /** Shown by itself from this many upwards; a smaller number gets the next unit down. */
  from: number;
}
/** From the smallest unit to the largest. */
export type Units = readonly Unit[];

/** CODATA 2018 atomic mass constant. */
const U = 1.6605390666e-27;

export const MASSES: Units = [
  { label: "kg", per: 1, from: 0 },
  // The two masses the server's presets use: GM (IAU 2015) ÷ G (CODATA 2018) for the Sun.
  { label: "Earth masses", per: 5.9722e24, from: 0.01 },
  { label: "Sun masses", per: 1.988409870698051e30, from: 0.01 },
];
export const DISTANCES: Units = [
  { label: "m", per: 1, from: 0 },
  { label: "km", per: 1e3, from: 1 },
  // The Earth-Sun distance, exact by definition (IAU 2012).
  { label: "AU", per: 149_597_870_700, from: 0.01 },
];
export const SPEEDS: Units = [
  { label: "m/s", per: 1, from: 0 },
  { label: "km/s", per: 1e3, from: 0.1 },
];
export const TIMES: Units = [
  { label: "s", per: 1, from: 0 },
  { label: "hours", per: 3600, from: 1 },
  { label: "days", per: 86_400, from: 2 },
  // The Julian year of astronomy.
  { label: "years", per: 365.25 * 86_400, from: 10 },
];
export const ATOM_SIZES: Units = [
  { label: "nm", per: 1e-9, from: 0 },
  { label: "m", per: 1, from: 1e-3 },
];
export const ATOM_MASSES: Units = [
  { label: "u", per: U, from: 0 },
  { label: "kg", per: 1, from: 1e-20 },
];

/** The unit an SI value reads best in; 0 reads the same in all of them and takes the largest. */
export function unitFor(units: Units, si: number): Unit {
  const size = Math.abs(si);
  const fits = size === 0 ? units.at(-1) : units.findLast((u) => size >= u.from * u.per);
  return fits ?? units[0]!;
}

/** An SI value in a unit, without the last-digit noise of the division. */
export const inUnit = (si: number, { per }: Unit) => Number((si / per).toPrecision(12));

/** An SI value with the unit it reads best in. */
export function readable(units: Units, si: number): { value: number; unit: string; si: number } {
  const unit = unitFor(units, si);
  return { value: inUnit(si, unit), unit: unit.label, si };
}

/** Typed text in a unit as the SI text a form holds; text that is no number is left as it is. */
export function toSi(text: string, { per }: Unit): string {
  const value = Number(text);
  if (per === 1 || text.trim() === "" || !Number.isFinite(value)) return text;
  return String(Number((value * per).toPrecision(15)));
}
