/**
 * Design tokens for code that cannot use CSS directly (Phase 7.1). Colours live only in
 * `src/app/tokens.css`; components name them as `var(--…)` strings. CSS and SVG resolve those
 * themselves; Plotly cannot, so `PlotlyChart` passes data and layout through `resolveTokens`
 * at draw time (and again when the colour scheme changes).
 */

/** The chart colours, as CSS variable references (resolved at draw time). */
export const SERIES = {
  s1: "var(--series-1)",
  s2: "var(--series-2)",
  s3: "var(--series-3)",
  s4: "var(--series-4)",
  s5: "var(--series-5)",
  s6: "var(--series-6)",
  s7: "var(--series-7)",
  muted: "var(--series-muted)",
  faded: "var(--series-faded)",
  ink: "var(--fg)",
  onSeries: "var(--on-series)",
} as const;

/** The ordered categorical palette, for charts that colour items by index. */
export const PALETTE = [
  SERIES.s1,
  SERIES.s2,
  SERIES.s3,
  SERIES.s4,
  SERIES.s5,
  SERIES.s6,
  SERIES.s7,
  SERIES.muted,
] as const;

/** A token at a given opacity, e.g. `alpha(SERIES.s1, 0.15)` for a band fill. */
export function alpha(token: string, a: number): string {
  return `${token}/${a}`;
}

const VAR = /^var\((--[\w-]+)\)(?:\/([\d.]+))?$/;

/** The computed value of one custom property, e.g. `readToken("--fg")` gives "#15171c". */
export function readToken(name: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** "var(--x)" or "var(--x)/0.2" to a concrete colour; any other string is returned unchanged. */
export function resolveColor(value: string, read: (name: string) => string = readToken): string {
  const m = VAR.exec(value);
  if (!m) return value;
  const raw = read(m[1]!);
  if (!raw) return value;
  return m[2] === undefined ? raw : hexToRgba(raw, Number(m[2]));
}

/** A deep copy of a Plotly data or layout object with every token string resolved. */
export function resolveTokens<T>(value: T): T {
  const cache = new Map<string, string>();
  const read = (name: string) => {
    let v = cache.get(name);
    if (v === undefined) cache.set(name, (v = readToken(name)));
    return v;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return resolveColor(v, read);
    if (Array.isArray(v)) {
      // Data arrays (thousands of numbers) hold no tokens: skip them whole.
      return v.length > 0 && typeof v[0] === "number" ? v : v.map(walk);
    }
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(value) as T;
}
