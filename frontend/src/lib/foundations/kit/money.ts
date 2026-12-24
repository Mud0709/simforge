/** Numbers as the kit writes them: money, whole counts, and several told apart. */
import { num } from "@/lib/workspace/answers/words";

/** Money: whole dollars in full, cents below $100: "$3", "$2025", "$12,400", "$66.67". */
export const money = (v: number, sig = 3) => {
  const a = Math.abs(v);
  const text =
    a >= 1 && a < 100 ? a.toFixed(sig - 1).replace(/\.0+$/, "") : num(a, Math.max(sig, digits(a)));
  return `${v < 0 ? "−" : ""}$${text}`;
};
/** Every whole-number digit counts: 2025 never reads 2030. */
export const whole = (v: number, sig = 3) => num(v, Math.max(sig, digits(v)));
const digits = (v: number) => Math.min(6, Math.floor(Math.log10(Math.max(1, Math.abs(v)))) + 1);

/** The same, with a power of ten where the zeros would run on: "1.05 × 10⁻¹⁵". */
export function compact(v: number, sig = 3): string {
  const size = Math.abs(v);
  if (size === 0 || (size >= 1e-5 && size < 1e10)) return whole(v, sig);
  const [digits, power] = v.toExponential(sig - 1).split("e") as [string, string];
  const raised = [...String(Number(power))].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] ?? "⁻").join("");
  return `${String(Number(digits)).replace("-", "−")} × 10${raised}`;
}

/** Two different numbers with enough figures to look different; the same text when they are equal. */
export const apart = (a: number, b: number, text: Text = whole) =>
  distinct([a, b], text) as [string, string];
type Text = (v: number, sig: number) => string;

/** The same for several: numbers that differ never read the same. */
export function distinct(values: readonly number[], text: Text = whole): string[] {
  for (let sig = 3; sig < 12; sig++) {
    const said = values.map((v) => text(v, sig));
    if (values.every((v, i) => values.every((w, j) => near(v, w) || said[i] !== said[j])))
      return said;
  }
  return values.map((v) => text(v, 6));
}
/** Equal up to rounding, on the scale of the numbers themselves. */
export const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** "1 wavelength", "1.5 wavelengths". */
export const wavelengths = (n: number) => `${num(n)} wavelength${num(n) === "1" ? "" : "s"}`;
