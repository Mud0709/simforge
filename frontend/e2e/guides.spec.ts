import { expect, test } from "@playwright/test";

/**
 * "How to use this" quotes what a reader will see with the starting settings, so the numbers it
 * promises are checked against real runs of the page.
 */
const guide = (page: import("@playwright/test").Page) =>
  page.locator("details", { has: page.getByText("How to use this", { exact: true }) });

test("the Solow guide's story is what the model does", async ({ page }) => {
  await page.goto("/economy/solow", { waitUntil: "networkidle" });
  await expect(guide(page).getByText("What it is for")).toBeHidden();
  await guide(page).locator("summary").click();
  await expect(guide(page).getByText("Where it stops being realistic")).toBeVisible();
  await expect(guide(page)).toContainText("overtake the grey line in year 42");

  const run = async () => {
    const [reply] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/solow/simulate")),
      page.getByRole("button", { name: "Run model" }).click(),
    ]);
    const { policy, scenario, baseline } = await reply.json();
    expect(policy.policy_year).toBe(20);
    const gap = scenario.consumption.map((c: number, t: number) => c - baseline.consumption[t]);
    expect(gap[21]).toBeLessThan(0);
    return gap.findIndex((g: number, t: number) => t > 20 && g > 0);
  };
  expect(await run()).toBe(42);
  await page
    .getByLabel(/^New savings rate/)
    .first()
    .fill("0.5");
  expect(await run()).toBe(-1);
});

test("the Monte Carlo guide's story is what the model does", async ({ page }) => {
  await page.goto("/economy/nk3/monte-carlo", { waitUntil: "networkidle" });
  await guide(page).locator("summary").click();
  await expect(guide(page)).toContainText("2,000 possible futures");

  const run = async () => {
    const [reply] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/monte-carlo/simulate")),
      page.getByRole("button", { name: "Run Monte Carlo" }).click(),
    ]);
    const r = await reply.json();
    expect(r.n_paths).toBe(2000);
    const b = r.series.output_gap;
    const width = (hi: number[], lo: number[]) => hi.at(-1)! - lo.at(-1)!;
    return {
      estimate: width(b.q95, b.q05),
      exact: width(b.exact_upper_90, b.exact_lower_90),
      path: r.sample_paths.output_gap[0].at(-1) as number,
    };
  };
  const first = await run();
  await page
    .getByLabel(/^Standard deviation/)
    .first()
    .fill("2");
  const doubled = await run();
  // The model is linear in the shocks, so both widths double exactly, up to rounding.
  expect(doubled.exact / first.exact).toBeCloseTo(2, 9);
  expect(doubled.estimate / first.estimate).toBeCloseTo(2, 9);

  await page.getByLabel(/^Seed/).fill("7");
  const reseeded = await run();
  expect(reseeded.path).not.toBe(doubled.path);
  // "Hardly moves": the sampling error of a 5% quantile of 2000 normal draws is about 0.047 sd,
  // so a 3.29 sd width moves by about 2% between seeds; 8% is four times that.
  expect(Math.abs(reseeded.estimate / doubled.estimate - 1)).toBeLessThan(0.08);
});
