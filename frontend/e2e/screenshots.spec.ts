import { expect, test } from "@playwright/test";

// The screenshot checklist (docs/DESIGN.md §9): a fixed list of pages in light and dark, saved
// for review and uploaded by CI as the `screenshots` artifact. Not a pixel-diff gate: it only
// asserts that each page rendered its heading.
const PAGES: [string, string][] = [
  ["home", "/"],
  ["market", "/foundations/economy/market"],
  ["solow", "/economy/solow"],
  ["collisions", "/physics/collisions"],
  ["regression", "/quant/regression"],
  ["foundations", "/foundations"],
  ["experiments", "/experiments"],
];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} scheme`, () => {
    test.use({ colorScheme: scheme, viewport: { width: 1280, height: 900 } });
    for (const [name, url] of PAGES) {
      test(`${name}`, async ({ page }) => {
        await page.goto(url);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.screenshot({ path: `screenshots/${scheme}/${name}.png`, fullPage: true });
      });
    }
    // Phase 7.2: the textbook oscillator page, after its first (unsaved) run is back.
    for (const [name, width] of [
      ["oscillator", 1280],
      ["oscillator-375", 375],
    ] as const) {
      test(name, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/physics/oscillator");
        await expect(page.getByTestId("result-sentence")).toBeVisible();
        await expect(page.locator(".chart .main-svg").first()).toBeVisible();
        await page.screenshot({ path: `screenshots/${scheme}/${name}.png`, fullPage: true });
      });
    }
    test("the open Physics menu", async ({ page }) => {
      await page.goto("/");
      await page
        .getByRole("navigation", { name: "Main" })
        .locator("summary", { hasText: "Physics" })
        .click();
      await page.screenshot({ path: `screenshots/${scheme}/menu-physics.png` });
    });
    test("the open Physics menu on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto("/");
      await page
        .getByRole("navigation", { name: "Main" })
        .locator("summary", { hasText: "Physics" })
        .click();
      await page.screenshot({ path: `screenshots/${scheme}/menu-physics-375.png` });
    });
  });
}
