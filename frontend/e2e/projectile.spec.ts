import { expect, test } from "@playwright/test";

import { drawsGraphs, logRow, shownRunId } from "./helpers";

// Full stack: browser -> Next.js -> FastAPI -> SciPy -> SQLite, and back.
test("run a projectile simulation and find it in the experiment log", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "What makes a throw go further?" }).click();
  await expect(
    page.getByRole("heading", { name: "Projectile motion with linear drag" }),
  ).toBeVisible();

  // Vacuum case so the result can be checked against R = v^2 sin(2θ) / g.
  await page.getByLabel(/^Initial speed/).fill("10");
  await page.getByLabel(/^Launch angle/).fill("30");
  await page.getByLabel(/^Drag coefficient/).fill("0");
  await page.getByRole("button", { name: "Launch" }).click();

  // The shared workspace: each part of the result is checked inside its own region, after
  // the run (the regions exist, with placeholders, before it).
  const region = (name: string) => page.getByRole("region", { name });
  const validation = region("Validation");
  const rangeRow = validation.getByRole("row", { name: /^Range \(m\)/ });
  const expectedRange = (10 ** 2 * Math.sin((60 * Math.PI) / 180)) / 9.80665; // 8.83100...
  await expect(rangeRow).toContainText(expectedRange.toPrecision(8));

  // Error is reported in scientific notation and is tiny.
  const maxError = await validation.getByTestId("max-position-error").innerText();
  expect(Number.parseFloat(maxError)).toBeLessThan(1e-6);
  await expect(region("Results").getByText("Range (analytical)")).toBeVisible();
  await expect(region("Assumptions").locator("li").first()).toBeVisible();

  // Plotly draws the path, the height and the error against time, in Visualisation.
  const vis = region("Visualisation");
  await drawsGraphs(vis, 3);

  const runId = await shownRunId(page);
  await page.getByRole("link", { name: "Experiments" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText(`Landed ${Number(expectedRange.toPrecision(3))} m away`);
});

test("the run button stays reachable on a short window after a run", async ({ page }) => {
  // A 768 px-high laptop window: the form is taller than the screen, and the panel is sticky.
  await page.setViewportSize({ width: 1280, height: 768 });
  await page.goto("/physics/projectile");
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(page.getByTestId("max-position-error")).toBeVisible();
  // While the page is still filling in, the browser can nudge the scroll position by itself.
  await expect(page.locator(".chart .main-svg").first()).toBeVisible();
  // Scrolled down, the settings stay beside the picture; a form taller than the window stops with
  // its end in sight, so nothing in it needs a scroll of its own.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const panel = page.locator(".ws-side");
  expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await page.locator(".settings-foot").scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "See the result" })).toBeInViewport();
});

test("invalid input is rejected without calling the API", async ({ page }) => {
  let apiCalls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/physics")) apiCalls++;
  });
  await page.goto("/physics/projectile");
  await page.getByLabel(/^Mass/).fill("NaN");
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(page.getByText("Must be a finite number")).toBeVisible();
  expect(apiCalls).toBe(0);
});

test("angle sweep finds 45 degrees in a vacuum from the ground", async ({ page }) => {
  await page.goto("/physics/projectile/best-angle");
  await page.getByLabel(/^Initial speed/).fill("10");
  await page.getByLabel(/^Drag coefficient/).fill("0");
  await page.getByRole("button", { name: "Sweep launch angle" }).click();
  await expect(page.getByTestId("best-angle")).toHaveText("45.00°");
  // R = v^2 / g = 100 / 9.80665 = 10.1972 m (6 significant figures)
  await expect(page.getByTestId("best-range")).toHaveText(
    `${Number((100 / 9.80665).toPrecision(6))} m`,
  );
  const chart = page.getByRole("figure", { name: "Range against launch angle" });
  await expect(chart.locator(".main-svg").first()).toBeVisible();
  await expect(chart).toContainText("Launch angle (°)");
});
