import { expect, test } from "@playwright/test";
import { runAndWait, runSaved, showGraph } from "./helpers";

// Faults found by a third review of the whole site, each repeated here on the page it was seen on.

const RUN = /^Run/;
type Drawn = { data: { name?: string }[]; _fullLayout: Record<string, { range: number[] }> };

test("impulse responses: the biggest inflation gap agrees with the graph", async ({ page }) => {
  await page.goto("/economy/nk3/impulse-responses", { waitUntil: "networkidle" });
  await page.getByLabel("Shock preset").selectOption("monetary.permanent");
  await runAndWait(page, page.getByRole("button", { name: "Run impulse responses" }));
  // Inflation ends at −1/(a φ_π) = −2 points for the page's a = 1 and φ_π = 0.5.
  await expect(page.getByTestId("why")).toContainText("about 2 percentage points below target");
  await expect(page.getByRole("region", { name: "Key numbers" })).toContainText(
    /Biggest inflation gap\s*(1\.9\d*|2) points below target/,
  );
});

test("a market says which comparison is with the last run", async ({ page }) => {
  await page.goto("/foundations/economy/market", { waitUntil: "networkidle" });
  await page.locator("#field-demand_shift").fill("-100");
  await runSaved(page, page.getByRole("button", { name: RUN }));
  await expect(page.getByTestId("change-sentence")).toContainText("since your last run.");
  await expect(page.getByTestId("why")).toContainText(/^In this run: Less demand moved the price/);
});

for (const path of ["phillips", "externalities", "commons", "ad-as"])
  test(`${path}: the dots keep the colours of the legend`, async ({ page }) => {
    await page.goto(`/foundations/economy/${path}`, { waitUntil: "networkidle" });
    const letters = page.locator(".js-plotly-plot .annotation-text").filter({ hasText: /^[A-Z]$/ });
    await expect(letters.first()).toBeVisible();
    const covering = await page
      .locator(".js-plotly-plot")
      .first()
      .evaluate((el) => (el as unknown as Drawn).data.map((t) => t.name));
    expect(covering).not.toContain("Points in the answer");
  });

test("pendulum: the angle beside the rod is the bob's while it swings", async ({ page }) => {
  await page.goto("/physics/pendulum", { waitUntil: "networkidle" });
  await page.locator("#field-theta0_deg").fill("120");
  await runSaved(page, page.getByRole("button", { name: /^(Run|Release)/ }));
  const worst = await page.evaluate(async () => {
    let most = 0;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const label = [...document.querySelectorAll("svg.stage text")].find((t) =>
        /^\d+°$/.test(t.textContent!),
      );
      const bob = document.querySelector<SVGElement>("[data-testid=bob]")!;
      if (label)
        most = Math.max(
          most,
          Math.abs(parseFloat(label.textContent!) - Math.abs(Number(bob.dataset.angle))),
        );
    }
    return most;
  });
  expect(worst).toBeLessThanOrEqual(0.5); // it is written to the nearest degree
});

test("discs: an energy that only rounding moves is drawn level", async ({ page }) => {
  await page.goto("/physics/collisions/discs", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "box of eight" }).click();
  await runSaved(page, page.getByRole("button", { name: RUN }));
  const graph = await showGraph(page, /^Momentum and kinetic energy/);
  const [low, high] = await graph.evaluate(
    (el) => (el as unknown as Drawn)._fullLayout.yaxis2!.range,
  );
  expect(high! / low!).toBeCloseTo(1.05 / 0.95, 6);
});

test("gas: every number of discs on the slider can be run", async ({ page }) => {
  await page.goto("/physics/gas", { waitUntil: "networkidle" });
  await page.getByRole("slider", { name: "Slider: Number of discs" }).fill("200");
  await expect(page.locator("#field-g-max_events")).toHaveValue("33800");
  await page.getByRole("button", { name: RUN }).click();
  await expect(page.getByTestId("change-sentence")).toContainText("number of discs", {
    timeout: 50_000,
  });
  await expect(page.locator("#lab-form .api-error")).toHaveCount(0);
});

test("a name typed after a run is in Experiments without pressing anything", async ({ page }) => {
  const name = `Left behind ${Date.now()}`;
  await page.goto("/physics/pendulum", { waitUntil: "networkidle" });
  await page.locator("#field-theta0_deg").fill("50");
  await runSaved(page, page.getByRole("button", { name: /^(Run|Release)/ }));
  await page.getByLabel("Name this run").fill(name);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Experiments" })
    .click();
  await page.waitForURL("**/experiments");
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
});

test("other data: no guess about a column it lacks, and no run that must fail", async ({
  page,
}) => {
  await page.goto("/quant/explore", { waitUntil: "networkidle" });
  const data = page.locator(".dataset-picker select");
  const guess = page.getByRole("group", { name: "Guess first" });
  await page.getByLabel("Date column").selectOption("");
  await expect(guess).toContainText("trial");
  await data.selectOption("messy_survey");
  await expect(data).toHaveValue("messy_survey");
  await expect(guess).toHaveCount(0);

  await page.goto("/quant/correlation", { waitUntil: "networkidle" });
  const run = page.getByRole("button", { name: "Compute correlations" });
  await expect(run).toBeEnabled();
  await data.selectOption("messy_survey");
  await expect(run).toBeDisabled();
  await expect(page.locator(".run-bar .api-error")).toContainText("needs two columns of numbers");
});

test("New Keynesian: a refusal goes once its settings change", async ({ page }) => {
  await page.goto("/economy/nk3", { waitUntil: "networkidle" });
  await page.getByText("All settings").click();
  // κ a φ_π must stay below 2(1 − a φ_x): 5 is as far as the box goes.
  await page.locator("#field-kappa").fill("2");
  await page.locator("#field-phi_pi").fill("5");
  await page.getByRole("button", { name: "Run model" }).click();
  const refusal = page.locator("#lab-form .api-error");
  await expect(refusal).toBeVisible();
  await page.locator("#field-phi_pi").fill("-3");
  await expect(refusal).toHaveCount(0);
});
