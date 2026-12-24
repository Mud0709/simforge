import { expect, type Page, test } from "@playwright/test";

/**
 * The sentences after a run, checked against the reply each run came from. The rules themselves
 * are tested over many settings in lib/workspace/explain.test.ts and whyProjectile.test.ts.
 */
const why = (page: Page) => page.getByTestId("why");

async function run(page: Page, button: string, path: string) {
  const [reply] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(path)),
    page.getByRole("button", { name: button, exact: true }).click(),
  ]);
  return reply.json();
}

test("projectile: every setting gets a reason, and two changes at once get none", async ({
  page,
}) => {
  await page.goto("/physics/projectile", { waitUntil: "networkidle" });
  const launch = () => run(page, "Launch", "/projectile/simulate");
  let last = await launch();
  await expect(why(page)).toHaveText(/^This throw went 34\.1 m/);

  const steps: [RegExp, string, 1 | -1, RegExp][] = [
    [/^Drag coefficient/, "0", 1, /keeps all of it until it lands/],
    [/^Drag coefficient/, "0.1", -1, /air pushes back the whole way/],
    [/^Launch angle/, "60", -1, /steeper throw stays up longer.*less than 60°/],
    [/^Mass/, "3", 1, /harder to slow down/],
    [/^Gravity/, "3.7", 1, /Weaker gravity/],
    [/^Launch height/, "10", 1, /starts higher/],
    [/^Initial speed/, "10", -1, /slower ball comes down sooner/],
  ];
  for (const [label, value, direction, reason] of steps) {
    await page.getByLabel(label).first().fill(value);
    const now = await launch();
    expect(Math.sign(now.analytical.range - last.analytical.range)).toBe(direction);
    await expect(why(page)).toHaveText(reason);
    last = now;
  }
  await page.getByLabel(/^Mass/).first().fill("1");
  await page
    .getByLabel(/^Gravity/)
    .first()
    .fill("9.8");
  await launch();
  await expect(page.getByTestId("change-sentence")).toContainText(
    "You changed mass and gravity g together.",
  );
  await expect(why(page)).toHaveCount(0);
  // An edited form no longer matches the run, so the old explanation goes.
  await page.getByLabel(/^Mass/).first().fill("2");
  await expect(page.getByTestId("change-sentence")).toHaveCount(0);
});

test("Solow: the answer is what the two consumption paths do", async ({ page }) => {
  await page.goto("/economy/solow", { waitUntil: "networkidle" });
  const gap = async () => {
    const { scenario, baseline } = await run(page, "Run model", "/solow/simulate");
    return scenario.consumption.map(
      (c: number, t: number) => c / baseline.consumption[t] - 1,
    ) as number[];
  };
  const first = await gap();
  const ahead = first.findIndex((g, t) => t > 20 && g > 0);
  expect(first[20]).toBeLessThan(0);
  await expect(why(page)).toContainText(`pull ahead in year ${ahead}`);

  await page
    .getByLabel(/^New savings rate/)
    .first()
    .fill("0.5");
  const second = await gap();
  expect(Math.max(...second.slice(20))).toBeLessThan(0);
  await expect(why(page)).toContainText(`${(-second.at(-1)! * 100).toPrecision(2)}% less`);
});

test("Monte Carlo: the band's width and its cause match the runs", async ({ page }) => {
  await page.goto("/economy/nk3/monte-carlo", { waitUntil: "networkidle" });
  const go = async () => {
    const r = await run(page, "Run Monte Carlo", "/monte-carlo/simulate");
    const b = r.series.output_gap;
    return {
      exact: b.exact_upper_90.at(-1) as number,
      estimate: b.q95.at(-1) - b.q05.at(-1),
      path: r.sample_paths.output_gap[0].at(-1) as number,
    };
  };
  const first = await go();
  await expect(why(page)).toContainText(`wrong by ${first.exact.toPrecision(2)}% either way`);

  await page
    .getByLabel(/^Standard deviation/)
    .first()
    .fill("2");
  const doubled = await go();
  // The model is linear in the shocks, so the width doubles exactly, up to rounding.
  expect(doubled.exact / first.exact).toBeCloseTo(2, 9);
  await expect(why(page)).toContainText("twice as much");

  await page.getByLabel(/^Seed/).fill("7");
  const reseeded = await go();
  expect(reseeded.path).not.toBe(doubled.path);
  // The sampling error of a 5% quantile of 2,000 normal draws is about 0.047 sd, so a 3.29 sd
  // width moves by about 2% between seeds; 8% is four times that.
  expect(Math.abs(reseeded.estimate / doubled.estimate - 1)).toBeLessThan(0.08);
  await expect(why(page)).toContainText("the band hardly moved");
});
