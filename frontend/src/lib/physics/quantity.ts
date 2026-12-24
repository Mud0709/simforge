import { num } from "@/lib/workspace/answers/words";

const PREFIXES = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "μ"],
  [1e-9, "n"],
  [1e-12, "p"],
  [1e-15, "f"],
] as const;

/** An SI amount with the prefix that keeps its number between 1 and 1000: "131 ns", "20.9 mm". */
export function quantity(v: number, unit: string, sig = 3): string {
  if (v === 0) return `0 ${unit}`;
  const size = Number(Math.abs(v).toPrecision(sig));
  const [scale, prefix] = PREFIXES.find(([s]) => size >= s * (1 - 1e-12)) ?? PREFIXES.at(-1)!;
  return `${num(v / scale, sig)} ${prefix}${unit}`;
}
