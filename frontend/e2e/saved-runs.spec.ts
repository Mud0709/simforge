import { readFileSync } from "node:fs";

import { type APIRequestContext, expect, test } from "@playwright/test";

import { PAGES } from "../scripts/starting-pages.mjs";
import { logRow } from "./helpers";

/** Saves a run of a page's default settings, through the server and not the page. */
async function save(request: APIRequestContext, model: string, change: object = {}) {
  const { url, request: body } = JSON.parse(readFileSync(`public/starting/${model}.json`, "utf8"));
  const res = await request.post(url, {
    data: { ...body, ...change, save_experiment: true },
    timeout: 60_000,
  });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()).metadata.run_id as string;
}

// Every page that saves runs must show a saved one's result with nothing pressed, and the
// settings in its form must be the ones that result belongs to.
for (const { model, path } of PAGES)
  test(`${path} opens a saved run with its result, and prints it on one page`, async ({
    page,
    request,
  }) => {
    const id = await save(request, model);
    await page.goto(`${path}?run=${id}`);
    await expect(
      page.getByText(/worked out again and is identical to the saved one/).first(),
    ).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole("region", { name: "Key numbers" }).first()).toBeVisible();
    await expect(page.locator(".chart .main-svg").first()).toBeAttached();
    await expect(page.locator(".stale")).toHaveCount(0);

    // Its report: the same run on one sheet of A4, with its graph.
    await page.getByRole("button", { name: "One-page report" }).first().click();
    const report = page.getByRole("article");
    await expect(report.locator(".chart .main-svg").first()).toBeVisible();
    await expect(report.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("main")).toBeHidden();
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("button", { name: "One-page report" }).first()).toBeFocused();
  });

// Fonts differ between computers. The page with the most settings must fit in a wide one too, so
// spaced-out letters stand in for it here, whichever fonts this machine has.
test("the longest report stays on one page in a wide font", async ({ page }) => {
  await page.goto("/economy/nk3/sensitivity");
  await page.addStyleTag({ content: ".report { letter-spacing: 0.08em; }" });
  await page.getByRole("button", { name: "One-page report" }).first().click();
  const report = page.getByRole("article");
  await expect(report.locator(".chart .main-svg").first()).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
  // Smaller than usual (12.67px), still readable: 7.5pt is 10px.
  const size = await report.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(10);
  expect(size).toBeLessThan(12.6);
});

test("a run deleted in Experiments is gone after a reload", async ({ page, request }) => {
  const [id, kept] = [await save(request, "economy.solow"), await save(request, "economy.solow")];
  await page.goto("/experiments");
  await logRow(page, id).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete run" }).click();
  await expect(logRow(page, id)).toHaveCount(0);
  await page.reload();
  await expect(logRow(page, kept)).toBeVisible();
  await expect(logRow(page, id)).toHaveCount(0);
  await page.goto(`/economy/solow?run=${id}`);
  await expect(page.getByRole("alert").filter({ hasText: "No experiment" })).toBeVisible();
});
