import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the later IB Foundations pages: browser -> Next.js -> FastAPI -> SQLite. Every
// expected number is worked by hand from the page's starting settings.

const run = async (page: Page) => {
  await page.getByRole("button", { name: "Run", exact: true }).click();
  return shownRunId(page);
};

const PAGES: [path: string, answer: RegExp, letters: number][] = [
  // Qd = 1000 - 50P meets Qs = -200 + 100P at 600; $3 of harm per unit moves the best to 500.
  ["economy/externalities", /^500 units is best.*makes 600.*\$150 of welfare is lost/, 2],
  // Output 830 + 50 on the flat part, where the price level is 80.
  ["economy/ad-as", /^More spending means more output.*\$830 billion.*\$880 billion/, 2],
  // 128 more pounds over slopes of 480 + 800: ten cents.
  ["economy/exchange-rate", /\$1\.25.*\$1\.35.*up 8%/, 2],
  // Areas between P = 8 and P = 5: buyers 2025, firms 1350.
  ["economy/trade", /^Buyers win from trade.*\$2025.*\$1350.*\$675/, 1],
  // 1.06/1.04/1.03 = 0.9895.
  ["economy/gdp", /^People are worse off.*fell 1%/, 3],
];

for (const [path, answer, letters] of PAGES) {
  test(`/foundations/${path} answers its question and reopens`, async ({ page }) => {
    await page.goto(`/foundations/${path}`);
    const id = await run(page);
    const why = page.getByTestId("why");
    await expect(why.locator(".point-letter")).toHaveCount(letters);
    // The letters are read out as "(point A)"; without them the text is the answer itself.
    await expect
      .poll(async () => (await why.innerText()).replace(/\s*\(point\s+[A-D]\s*\)\s*/g, " "))
      .toMatch(answer);
    await expect(page.locator(".chart .main-svg").first()).toBeVisible();
    await page.goto(`/foundations/${path}?run=${id}`);
    await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  });
}

test("a choice brings its own setting, and the run follows it into the export", async ({
  page,
}) => {
  await page.goto("/foundations/economy/trade");
  await expect(page.getByLabel(/^Tariff per unit/)).toHaveCount(0);
  await expect(async () => {
    await page.getByLabel("Protection").selectOption("tariff");
    await expect(page.getByLabel(/^Tariff per unit/)).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByLabel(/^Tariff per unit/).fill("1.25");
  const id = await run(page);
  // Price 6.25: bought 687.5, made 425, so 262.5 x 1.25 = 328.125 of revenue.
  const table = page.getByRole("table", { name: "Three situations" });
  await expect(table.getByRole("row", { name: /^Government/ })).toContainText("328.1");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /every result/ }).click(),
  ]);
  expect(await readFile(await download.path(), "utf8")).toContain("after.government,328.125");
  await page.goto(`/foundations/economy/trade?run=${id}`);
  await expect(page.getByLabel(/^Tariff per unit/)).toHaveValue("1.25");
});

test("settings the model can't handle are explained, not run", async ({ page }) => {
  await page.goto("/foundations/economy/trade");
  await page.getByLabel(/^World price/).fill("25");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".api-error, .field-error").first()).toBeVisible();
});
