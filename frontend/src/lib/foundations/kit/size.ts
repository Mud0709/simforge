/** Units that fit the size of a number: 0.0102 m/s reads "1.02 cm/s". */
import { compact, whole } from "./build";

export interface Scale {
  unit: string;
  /** How many of this unit make one of the base unit. */
  times: number;
}

const pick = (v: number, scales: readonly Scale[]) =>
  scales.find((s) => Math.abs(v) * s.times >= 1) ?? scales.at(-1)!;

export const forces = (v: number) =>
  pick(v, [
    { unit: "N", times: 1 },
    { unit: "mN", times: 1e3 },
    { unit: "µN", times: 1e6 },
    { unit: "nN", times: 1e9 },
  ]);
export const speeds = (v: number) =>
  pick(v, [
    { unit: "m/s", times: 1 },
    { unit: "cm/s", times: 1e2 },
    { unit: "mm/s", times: 1e3 },
    { unit: "µm/s", times: 1e6 },
  ]);
export const times = (v: number) =>
  pick(v, [
    { unit: "s", times: 1 },
    { unit: "ms", times: 1e3 },
    { unit: "µs", times: 1e6 },
    { unit: "ns", times: 1e9 },
  ]);
export const ohms = (v: number): Scale =>
  v >= 1e6
    ? { unit: "MΩ", times: 1e-6 }
    : v >= 1e4
      ? { unit: "kΩ", times: 1e-3 }
      : v >= 0.1 || v === 0
        ? { unit: "Ω", times: 1 }
        : v >= 1e-4
          ? { unit: "mΩ", times: 1e3 }
          : { unit: "µΩ", times: 1e6 };

/** The number in its unit; 0 keeps the base unit. */
export const sized = (v: number, scale: (v: number) => Scale) => {
  const { unit, times: by } = scale(v === 0 ? 1 : v);
  const shown = v * by;
  return `${Math.abs(shown) >= 0.001 && Math.abs(shown) < 1e6 ? whole(shown) : compact(shown)} ${unit}`;
};

/** A run's lines in other units, for a graph. */
export const rescale = <L extends { x: number[]; y: number[] }>(
  lines: readonly L[],
  x = 1,
  y = 1,
) => lines.map((l) => ({ ...l, x: l.x.map((v) => v * x), y: l.y.map((v) => v * y) }));
