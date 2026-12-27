import { expect, test, type Page } from "@playwright/test";

import { runSaved, showGraph } from "./helpers";

// The complete review's faults, each on the page where it was found.

const RUN = /^(Run|Release|Simulate)/;
type Drawn = { data: { name?: string; x: number[]; y: number[] }[] };
const lines = async (page: Page, title: RegExp) =>
  (await showGraph(page, title)).evaluate((el) =>
    (el as unknown as Drawn).data.map((d) => ({ name: d.name, y: Array.from(d.y) })),
  );

test("gold foil: typing a nucleon number key by key keeps the protons", async ({ page }) => {
  await page.goto("/foundations/physics/gold-foil", { waitUntil: "networkidle" });
  const protons = page.getByRole("textbox", { name: /^Protons$/ });
  const before = await protons.inputValue();
  const nucleons = page.getByRole("textbox", { name: /^Protons and neutrons/ });
  await nucleons.click();
  await nucleons.press("ControlOrMeta+a");
  await nucleons.pressSequentially("200", { delay: 30 });
  await expect(nucleons).toHaveValue("200");
  await expect(protons).toHaveValue(before);
});

test("oscillator methods: every method has a line in the energy drift graph", async ({ page }) => {
  await page.goto("/physics/oscillator/integrators", { waitUntil: "networkidle" });
  const drawn = await lines(page, /^Energy drift/);
  expect(drawn.length).toBeGreaterThanOrEqual(3);
  for (const line of drawn)
    expect(line.y.filter((v) => v > 0).length, line.name).toBeGreaterThan(line.y.length / 2);
});

test("a fast spring over a long time still draws every swing", async ({ page }) => {
  await page.goto("/physics/oscillator", { waitUntil: "networkidle" });
  await page.locator("#field-duration").fill("200");
  await page.locator("#field-damping_coefficient").fill("0");
  await runSaved(page, page.getByRole("button", { name: RUN }).first());
  // 5 rad/s for 200 s is 159.2 swings, each crossing the middle twice.
  await expect(async () => {
    const x = (await lines(page, /^Displacement/)).find((d) => d.name === "Displacement");
    const crossings = x!.y.filter((v, i) => i > 0 && v * x!.y[i - 1]! < 0).length;
    expect(crossings).toBeGreaterThanOrEqual(317);
    expect(crossings).toBeLessThanOrEqual(320);
  }).toPass({ timeout: 15_000 });
});

test("collisions: momentum and kinetic energy have a graph and a scale each", async ({ page }) => {
  await page.goto("/physics/collisions", { waitUntil: "networkidle" });
  expect(await lines(page, /^Total momentum/)).toHaveLength(1);
  expect(await lines(page, /^Total kinetic energy/)).toHaveLength(1);
});

test("inequality: a switch to tax bands is called one change", async ({ page }) => {
  await page.goto("/foundations/economy/inequality", { waitUntil: "networkidle" });
  await page.getByLabel("Income tax").selectOption("bands");
  await runSaved(page, page.getByRole("button", { name: RUN }).first());
  await expect(page.getByTestId("change-sentence")).toContainText("You switched to tax bands.");
});

test("the settings can be put back, and a run made from under them", async ({ page }) => {
  await page.goto("/physics/oscillator", { waitUntil: "networkidle" });
  const mass = page.locator("#field-mass");
  const first = await mass.inputValue();
  await mass.fill("3");
  await runSaved(page, page.getByRole("button", { name: "See the result" }));
  await page.getByRole("button", { name: "Reset the settings" }).click();
  await expect(mass).toHaveValue(first);
  await expect(page.locator(".chart .main-svg").first()).toBeVisible();
  await page.reload();
  await expect(mass).toHaveValue(first);
});

test("a refused setting is named beside Run", async ({ page }) => {
  await page.goto("/foundations/physics/slope", { waitUntil: "networkidle" });
  const field = page.locator(".ws-parameters input[type=text], .ws-parameters input[type=number]");
  await field.first().fill("-1000000");
  await page.getByRole("button", { name: RUN }).first().click();
  await expect(page.locator(".run-bar .api-error")).toContainText("needs changing");
});

test("a saved graph is a PNG named after it", async ({ page }) => {
  await page.goto("/physics/oscillator", { waitUntil: "networkidle" });
  const chart = page.locator(".js-plotly-plot").first();
  await chart.hover();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    chart.locator('[data-title="Download plot as a PNG"]').click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^[a-z0-9-]+\.png$/);
  expect(file.suggestedFilename()).not.toBe("newplot.png");
});

test("a phone shows the picture and Run first, with a way to the settings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/foundations/physics/slope", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-view svg, .ws-view canvas").first()).toBeInViewport();
  await expect(page.getByRole("button", { name: RUN }).first()).toBeInViewport();
  const settings = page.locator(".ws-parameters");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settings.locator("input").first()).toBeInViewport();
});

test("the syllabus menu goes to one part of a subject and closes", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.locator("summary", { hasText: "IB Foundations" }).click();
  await nav.getByRole("link", { name: "C. Wave behaviour" }).click();
  await expect(page).toHaveURL(/foundations\/physics#part-c$/);
  await expect(page.getByRole("heading", { name: "C. Wave behaviour" })).toBeInViewport();
});

test("a setting changed while the last run is still being fetched stays changed", async ({
  page,
}) => {
  await page.goto("/physics/oscillator", { waitUntil: "networkidle" });
  const mass = page.locator("#field-mass");
  await mass.fill("3");
  await runSaved(page, page.getByRole("button", { name: RUN }).first());
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/experiments\/[0-9a-f-]+$/, async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest(/\/experiments\/[0-9a-f-]+$/);
  await page.reload();
  await asked;
  await mass.fill("4");
  const answered = page.waitForResponse(/\/experiments\/[0-9a-f-]+$/);
  release();
  await answered;
  await page.waitForTimeout(500); // the time it took to fill the form in before
  await expect(mass).toHaveValue("4");
});
