import { expect, test } from "@playwright/test";

/** Axis names that run off their graph, or meet another one. */
const misplaced = () => {
  const out: string[] = [];
  for (const chart of document.querySelectorAll(".js-plotly-plot")) {
    const box = chart.getBoundingClientRect();
    if (box.width === 0) continue;
    const names = [...chart.querySelectorAll("[class^=g-x] text, [class^=g-y] text")].map((t) => ({
      text: t.textContent,
      box: t.getBoundingClientRect(),
    }));
    if (names.length < 2) out.push("no axis names");
    for (const [i, { text, box: b }] of names.entries()) {
      if (b.top < box.top - 1 || b.bottom > box.bottom + 1) out.push(`cut: ${text}`);
      if (b.left < box.left - 1 || b.right > box.right + 1) out.push(`cut: ${text}`);
      for (const { text: other, box: o } of names.slice(i + 1))
        if (b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom)
          out.push(`${text} meets ${other}`);
    }
  }
  return out;
};

for (const [width, height] of [
  [1366, 900],
  [390, 844],
] as const) {
  for (const [route, button, name] of [
    ["/economy/solow", "Run model", /^Consumption\s*per\s*effective\s*worker$/],
    ["/foundations/physics/shm", /^(Run|Calculate|Start)/, /^Acceleration\s*a\s*\(m\/s²\)$/],
  ] as const) {
    test(`the axis names of ${route} are in words and fit at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(route);
      await page.getByRole("button", { name: button }).first().click();
      const names = page.locator(".js-plotly-plot [class^=g-y] text");
      await expect(names.filter({ hasText: name }).first()).toBeVisible();
      await expect.poll(() => page.evaluate(misplaced)).toEqual([]);
    });
  }
}
