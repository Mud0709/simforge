import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the IB inequality lab (Track A, E8): browser -> Next.js -> FastAPI -> SQLite.
// Expected values are worked here by hand, never read back from the page. Defaults: shares
// 6, 11, 16, 22, 45 give Y = 0, .06, .17, .33, .55, 1, so Σ(Y_k + Y_{k-1}) = 3.22 and
// G = 1 - 3.22/5 = 0.356. A 20 % tax returned in full: G' = 0.356 × 0.8/1.0 = 0.2848 (0.285 to
// 3 s.f.). The bottom group pays 1.2 and receives 4: net rate (1.2 - 4)/6 = -46.7 %.

test("the default quintiles: Gini 0.356 -> 0.285, bottom net rate -46.7 %", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("gini-before")).toHaveText("0.356");
  await expect(page.getByTestId("gini-after")).toHaveText("0.285");
  await expect(page.getByTestId("net-rate-1")).toHaveText("-46.7 %");
  const vis = page.getByRole("region", { name: "Visualisation" });
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
});

test("all income in the top group gives 0.8, and a zero group's rate is undefined", async ({
  page,
}) => {
  await page.goto("/foundations/economy/inequality");
  await page.getByRole("button", { name: "all to top group" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("gini-before")).toHaveText("0.8");
  await expect(page.getByTestId("net-rate-1")).toHaveText("undefined");
});

test("a tax with nothing returned leaves the Gini unchanged", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  await page.getByLabel(/^Share of revenue returned s/).fill("0");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("gini-after")).toHaveText("0.356");
  await expect(page.getByTestId("policy-note")).toContainText("unchanged");
  // One curve, though the two rounded Ginis can differ in the last bit (decided from the inputs).
  await expect(page.getByText(/only one curve is drawn/)).toBeVisible();
});

// Save -> reopen from ?run= -> CSV headers. Shares no other test uses (unsorted on purpose).
test("save, reopen from ?run=, and export the groups as CSV", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  // The presets load after the page hydrates: a fill before that can be lost to hydration.
  await expect(page.getByRole("button", { name: "equal shares" })).toBeVisible();
  await page.getByLabel(/^Group incomes/).fill("13, 4.5, 27, 9");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const runId = await shownRunId(page);
  await expect(page.getByText(/sorted from poorest to richest/)).toBeVisible();

  await page.goto(`/foundations/economy/inequality?run=${runId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^Group incomes/)).toHaveValue("13, 4.5, 27, 9");

  await page.getByRole("button", { name: "Run", exact: true }).click();
  const second = await shownRunId(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download groups, poorest first/ }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toBe(
    `economy.foundations.inequality_${second.slice(0, 8)}_groups.csv`,
  );
  const header = (await readFile((await csv.path())!, "utf8")).split("\n")[0];
  expect(header).toContain("net_rate [fraction of pre-tax income]");
});

test("the subject page links to the inequality lab", async ({ page }) => {
  await page.goto("/foundations/economy");
  await page.getByRole("link", { name: "Lorenz curve and Gini coefficient" }).click();
  await expect(page).toHaveURL(/\/foundations\/economy\/inequality$/);
});
