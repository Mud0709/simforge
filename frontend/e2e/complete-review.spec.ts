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
