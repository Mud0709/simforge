import { expect, test } from "@playwright/test";

// Roadmap 5.1, full stack: profile a sample, build a three-step recipe, apply it, read the log.
test("clean a profiled sample with a recipe and read what each step did", async ({ page }) => {
  await page.goto("/quant/clean");
  // The page opens on the survey as it came.
  await expect(page.getByTestId("clean-before")).toContainText("7 cells are empty");
  await page.goto("/quant/datasets");

  // The messy survey sample is the default source.
  await page.getByRole("button", { name: /^Profile/ }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("10");
  await page.getByTestId("to-clean").click();
  await expect(page.getByTestId("clean-dataset")).toContainText("messy survey");

  await page.getByLabel("New step").selectOption("drop_duplicates");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByLabel("New step").selectOption("drop_missing");
  await page.getByRole("button", { name: "Add step" }).click();
  await page
    .getByRole("group", { name: "Columns (none ticked means all) (step 2)" })
    .getByRole("checkbox", { name: "age" })
    .check();
  await page.getByLabel("New step").selectOption("sort");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByLabel("Column (step 3)").selectOption("age");
  await page.getByRole("button", { name: "Apply recipe" }).click();

  // By hand from messy_survey.csv: 10 rows; one exact duplicate (row 7 repeats row 3); then
  // age is missing ("" or "NA") in rows 2, 4 and 9, so 6 rows remain.
  const log = page.getByTestId("recipe-log");
  await expect(log.getByRole("row")).toHaveCount(4);
  await expect(log.getByRole("row").nth(1)).toContainText("10");
  await expect(log.getByRole("row").nth(1)).toContainText("9");
  await expect(log.getByRole("row").nth(2)).toContainText("6");
  await expect(page.getByTestId("clean-rows")).toHaveText("10 rows read, 6 kept.");
  await expect(page.getByTestId("recipe-sha256")).toHaveText(/^[0-9a-f]{64}$/);
});
