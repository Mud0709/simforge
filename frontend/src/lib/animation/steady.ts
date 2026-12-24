/**
 * Numbers that change while a picture plays, written so that they keep their size: every value of
 * one series has the same number of decimals, and its widest text is known before it starts.
 */
import { compact } from "@/lib/foundations/kit/build";
import { TIMES, unitFor } from "@/lib/units";

/** Units shorter than a second, each with the shortest run it is used for. */
const SHORT = [
  { label: "ms", per: 1e-3, from: 1e-4 },
  { label: "µs", per: 1e-6, from: 1e-7 },
  { label: "ns", per: 1e-9, from: 1e-10 },
];

/** The time in a run that ends at tEnd, as the clock on the bar and the captions both say it. */
export const clockText = (tau: number, tEnd: number) => {
  // An orbit counts in days and a gas in nanoseconds: nobody reads 3.16e7 s or 0.00 s.
  const unit =
    tEnd < 0.1
      ? (SHORT.find((u) => tEnd >= u.from) ?? null)
      : tEnd >= 3600
        ? unitFor(TIMES, tEnd)
        : { label: "s", per: 1 };
  if (!unit) return `${tau.toExponential(2)} s`;
  const end = tEnd / unit.per;
  return `${(tau / unit.per).toFixed(end >= 1000 ? 0 : end >= 100 ? 1 : end >= 1 ? 2 : 3)} ${unit.label}`;
};

/** The longest of some texts. Digits are all drawn equally wide, so the longest is the widest. */
export const widestOf = (texts: readonly string[]) =>
  texts.reduce((a, b) => (b.length > a.length ? b : a), "");

/** The widest clock text of a run on the time grid t: its end, or a start with a longer power. */
export const widestClock = (t: readonly number[]) => {
  const end = t.at(-1) ?? 0;
  return widestOf([end, t[1] ?? 0].map((v) => clockText(v, end)));
};

export interface Steady {
  /** One value of the series, with the series' own number of decimals. */
  text: (v: number) => string;
  widest: string;
}

/**
 * One way to write every value of a series: as many decimals as its largest value needs for `sig`
 * figures. A series too large or too small for plain decimals keeps powers of ten.
 */
export function steady(values: readonly number[], unit = "", sig = 3): Steady {
  const most = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const plain = most === 0 || (most >= 1e-3 && most < 1e6);
  const decimals = most === 0 ? 0 : Math.max(0, sig - 1 - Math.floor(Math.log10(most)));
  const number = (v: number) => {
    if (!plain) return compact(v, sig);
    const s = v.toFixed(decimals);
    return Number(s) === 0 ? s.replace("-", "") : s.replace("-", "−");
  };
  const text = (v: number) => number(v) + unit;
  return { text, widest: widestOf(values.map(text)) };
}
