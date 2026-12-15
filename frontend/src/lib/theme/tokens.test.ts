import { readFileSync } from "node:fs";
import path from "node:path";

import { alpha, resolveColor, resolveTokens } from "./tokens";

// WCAG 2.x relative luminance and contrast ratio (independent of the code under test).
// Thresholds, WCAG 2.2 AA: 4.5:1 for normal text (SC 1.4.3), 3:1 for graphical objects such as
// chart lines and markers (SC 1.4.11).
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

const css = readFileSync(path.join(__dirname, "../../app/tokens.css"), "utf8");
function block(dark: boolean): Record<string, string> {
  const start = dark ? css.indexOf("@media (prefers-color-scheme: dark)") : css.indexOf(":root {");
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1]!, m[2]!]),
  );
}

describe.each([
  ["light", block(false)],
  ["dark", block(true)],
])("tokens.css, %s scheme", (_name, t) => {
  const backgrounds = ["--bg", "--surface"];
  it.each(["--fg", "--muted", "--accent", "--danger"])("%s is readable text (≥ 4.5:1)", (k) => {
    for (const bg of backgrounds) expect(contrast(t[k]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it("the accent's text colour is readable on the accent (≥ 4.5:1)", () => {
    expect(contrast(t["--accent-fg"]!, t["--accent"]!)).toBeGreaterThanOrEqual(4.5);
  });
  const series = [1, 2, 3, 4, 5, 6, 7].map((i) => `--series-${i}`).concat("--series-muted");
  it.each(series)("%s stands out from the plot (≥ 3:1)", (k) => {
    for (const bg of backgrounds) expect(contrast(t[k]!, t[bg]!)).toBeGreaterThanOrEqual(3);
  });
  it("--series-faded (a pinned reference or 'before' line) is still visible (≥ 3:1)", () => {
    for (const bg of backgrounds)
      expect(contrast(t["--series-faded"]!, t[bg]!)).toBeGreaterThanOrEqual(3);
  });
  it("labels on a coloured disc are readable text (≥ 4.5:1 on every series colour)", () => {
    for (const k of series) expect(contrast(t["--on-series"]!, t[k]!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("resolveTokens", () => {
  beforeEach(() => {
    document.documentElement.style.setProperty("--series-1", "#1f5fbf");
  });
  afterEach(() => {
    document.documentElement.style.removeProperty("--series-1");
  });

  it("turns token references into colours, with opacity", () => {
    expect(resolveColor("var(--series-1)")).toBe("#1f5fbf");
    expect(resolveColor(alpha("var(--series-1)", 0.25))).toBe("rgba(31, 95, 191, 0.25)");
    expect(resolveColor("dash")).toBe("dash");
  });

  it("resolves colours inside a colorscale (arrays that mix numbers and strings)", () => {
    const out = resolveTokens({
      colorscale: [
        [0, "var(--series-1)"],
        [1, "var(--series-1)/0.5"],
      ],
    });
    expect(out.colorscale).toEqual([
      [0, "#1f5fbf"],
      [1, "rgba(31, 95, 191, 0.5)"],
    ]);
  });

  it("walks nested data but leaves number arrays and other strings alone", () => {
    const x = [1, 2, 3];
    const out = resolveTokens({ x, line: { color: "var(--series-1)", dash: "dot" }, name: "a" });
    expect(out.x).toBe(x);
    expect(out.line).toEqual({ color: "#1f5fbf", dash: "dot" });
    expect(out.name).toBe("a");
  });

  it("leaves an unknown token as written (Plotly then uses its default)", () => {
    expect(resolveColor("var(--no-such-token)")).toBe("var(--no-such-token)");
  });
});
