import { expect, test } from "@playwright/test";
import { runSaved } from "./helpers";

// Faults found by a review of the whole site, each repeated here on the page it was seen on.

const RUN = /^Run$/;

for (const [name, path, change] of [
  ["slope", "physics/slope", { field: "slope_angle", value: "21" }],
  ["doppler", "physics/doppler", { field: "case", option: "light" }],
  ["gravity", "physics/gravity", { field: null, button: "Earth to Moon line" }],
  ["energy", "physics/energy", { field: "resistance", value: "60" }],
] as const)
  test(`${name}: the run button stays when the picture has nothing to play`, async ({ page }) => {
    await page.goto(`/foundations/${path}`, { waitUntil: "networkidle" });
    if ("button" in change) await page.getByRole("button", { name: change.button }).click();
    else if ("option" in change)
      await page.locator(`#field-${change.field}`).selectOption(change.option);
    else await page.locator(`#field-${change.field}`).fill(change.value);
    const run = page.getByRole("button", { name: RUN });
    await runSaved(page, run);
    await expect(run).toHaveCount(1);
    await expect(run).toBeVisible();
  });

test("a wrong address offers a way back, and each lab has a page of its own", async ({ page }) => {
  const lost = await page.goto("/nowhere");
  expect(lost!.status()).toBe(404);
  await page.getByRole("main").getByRole("link", { name: "Quant simulations" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quant simulations");
  for (const [path, title] of [
    ["/physics", "Physics simulations"],
    ["/economy", "Economics simulations"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
});

test("a pipe closed at one end runs from the starting settings", async ({ page }) => {
  await page.goto("/foundations/physics/standing-waves", { waitUntil: "networkidle" });
  await page.getByLabel("What vibrates").selectOption("closed_pipe");
  await runSaved(page, page.getByRole("button", { name: RUN }));
  await expect(page.locator(".what-happened")).toContainText("Harmonic 1 is");
});

test("a refusal goes away once the settings it was about change", async ({ page }) => {
  await page.goto("/foundations/quant/distributions", { waitUntil: "networkidle" });
  await page.locator("#field-least").fill("8");
  await page.locator("#field-most").fill("3");
  await page.getByRole("button", { name: RUN }).click();
  const refusal = page.locator(".run-bar .api-error");
  await expect(refusal).toBeVisible();
  await page.locator("#field-kind").selectOption("normal");
  await expect(refusal).toHaveCount(0);
});
