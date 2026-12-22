/** Numbers as people say them, shared by the answers. */

/** Up to `sig` significant figures, no padding zeros, a true minus sign, thousands separated. */
export function num(v: number, sig = 3): string {
  const rounded = Number(v.toPrecision(sig));
  return rounded
    .toLocaleString("en", { maximumSignificantDigits: sig, useGrouping: Math.abs(rounded) >= 1e4 })
    .replace("-", "−");
}

/** A fraction as a percentage, to two figures: 0.0767 reads "7.7%". */
export const percent = (fraction: number, sig = 2) => `${num(fraction * 100, sig)}%`;

/** "1 cell", "3 cells". */
export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** "a", "a and b", "a, b and c". */
export const list = (items: readonly string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
