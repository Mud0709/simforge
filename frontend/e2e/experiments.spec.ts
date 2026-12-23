import { expect, test } from "@playwright/test";

import { logRow, shownRunId } from "./helpers";

// The experiment log end to end: run -> find it in the log -> replay it -> reopen it.
test("a saved run replays identically and reopens with its inputs", async ({ page }) => {
  await page.goto("/economy/solow");
  await page.getByLabel(/^New savings rate/).fill("0.33");
  await page.getByLabel(/^Policy year/).fill("7");
  await page.getByRole("button", { name: "Run model" }).click();
  const runId = await shownRunId(page);

  await page.goto("/experiments");
  await page.getByRole("button", { name: "Economics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("Long-run capital");
  await row.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByText("Identical.")).toBeVisible();
  await expect(page.getByText(/bit-identical/)).toBeVisible();

  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/economy/solow\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^New savings rate/)).toHaveValue("0.33");
  await expect(page.getByLabel(/^Policy year/)).toHaveValue("7");
});
