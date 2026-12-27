import { expect, test } from "@playwright/test";

import { runSaved, shownRunId } from "./helpers";

// A phone can reload a page by itself. The last run, its settings and the speed must come back.
for (const { path, box, start, run } of [
  { path: "/physics/projectile", box: "#field-initial_speed", start: "20", run: "Launch" },
  { path: "/foundations/physics/kinematics", box: "#field-u", start: null, run: "Run" },
])
  test(`${path} comes back after a reload, and goes to its defaults on request`, async ({
    page,
  }) => {
    await page.goto(path);
    const setting = page.locator(box);
    const speed = page.getByLabel("Playback rate");
    await expect(speed).toBeVisible();
    const first = await setting.inputValue();
    if (start) expect(first).toBe(start);
    await setting.fill("13");
    await runSaved(page, page.getByRole("button", { name: run, exact: true }).first());
    await speed.selectOption("0.5");

    for (let i = 0; i < 2; i++) {
      await page.reload();
      await expect(page.getByText("your last saved run and its settings are back")).toBeVisible();
      await expect(setting).toHaveValue("13");
      await expect(speed).toHaveValue("0.5");
      await expect(page.locator(".stale")).toHaveCount(0);
    }

    await page.getByRole("button", { name: "Start from the defaults" }).click();
    await expect(speed).toBeVisible();
    await expect(setting).toHaveValue(first);
    await expect(speed).toHaveValue("1");
    await expect(page.getByRole("button", { name: "Start from the defaults" })).toHaveCount(0);
  });

test("Back brings a page back as it was, and a link to it starts on its defaults", async ({
  page,
}) => {
  await page.goto("/physics/projectile");
  const setting = page.locator("#field-initial_speed");
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await setting.fill("13");
  await runSaved(page, page.getByRole("button", { name: "Launch", exact: true }));
  await page.getByRole("link", { name: "SimForge", exact: true }).first().click();
  await page.waitForURL("/");
  await expect(setting).toHaveCount(0); // the address changes a moment before the page does
  await page.goBack();
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await expect(setting).toHaveValue("13");
  await page.getByRole("link", { name: "SimForge", exact: true }).first().click();
  await page.waitForURL("/");
  await expect(setting).toHaveCount(0);
  await page.locator('main a[href="/physics/projectile"]').first().click();
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await expect(setting).toHaveValue("20");
});

test("a run deleted meanwhile leaves the page on its defaults", async ({ page, request }) => {
  await page.goto("/physics/projectile");
  const setting = page.locator("#field-initial_speed");
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await setting.fill("13");
  await runSaved(page, page.getByRole("button", { name: "Launch", exact: true }));
  const id = await shownRunId(page);
  expect((await request.delete(`/api/v1/experiments/${id}`)).status()).toBe(204);
  await page.reload();
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await expect(setting).toHaveValue("20");
  await expect(page.locator(".api-error")).toHaveCount(0);
});

// A lesson's runs aren't saved, so a reload brings back the visitor's own run, not the exercise.
test("a lesson starts from the defaults after a reload, and a reload leaves it", async ({
  page,
}) => {
  await page.goto("/foundations/physics/kinematics");
  const setting = page.locator("#field-u");
  await expect(page.getByLabel("Playback rate")).toBeVisible();
  await setting.fill("13");
  await runSaved(page, page.getByRole("button", { name: "Run", exact: true }));
  await page.reload();
  const back = page.getByText("your last saved run and its settings are back");
  await expect(back).toBeVisible();

  await page.getByRole("button", { name: "Show me how it works" }).click();
  await expect(setting).not.toHaveValue("13");
  await expect(page.locator(".stale")).toHaveCount(0);
  await expect(back).toHaveCount(0);

  await page.reload();
  await expect(back).toBeVisible();
  await expect(setting).toHaveValue("13");
  await expect(page.getByRole("button", { name: "Show me how it works" })).toBeVisible();
});
