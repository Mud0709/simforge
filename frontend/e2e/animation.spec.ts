import { expect, test, type Page, type Response } from "@playwright/test";

import { holdStill, runSaved } from "./helpers";

// Full stack for the animation (roadmap 2.6): browser -> Next.js -> FastAPI -> SciPy. The
// expected numbers are the API's own series, read from the response the page received (the
// series are what the animation may show; no science is computed here), compared exactly with
// the markers' model-unit data attributes, never with pixels. The times are also compared with
// the Results/Validation rows the plan names, to their displayed figures.

const region = (page: Page, name: string) => page.getByRole("region", { name });
const slider = (page: Page) => region(page, "Animation").getByRole("slider", { name: "Time" });
const marker = (page: Page, id: "numerical" | "reference") =>
  region(page, "Animation").getByTestId(`marker-${id}`);
/** The readout's time: the player writes it with 6 significant figures. */
const fmt = (t: number) => String(Number(t.toPrecision(6)));

type Series = Record<string, number[]>;
const last = (a: number[]) => a[a.length - 1]!;

/** Press Run and return the series of the simulate response the page receives. */
async function runAndSeries(page: Page, endsWith: string): Promise<Series> {
  const isRun = (r: Response) => r.request().method() === "POST" && r.url().endsWith(endsWith);
  const [response] = await Promise.all([
    page.waitForResponse(isRun),
    page.getByRole("button", { name: /^(Run simulation|Launch)$/ }).click(),
  ]);
  const body = (await response.json()) as { series: Series };
  await holdStill(page);
  return body.series;
}

/** A displayed figure (8 significant figures in the tables) against the exact series number. */
function expectDisplayed(text: string | null, exact: number) {
  expect(Math.abs(Number.parseFloat(text!) - exact)).toBeLessThanOrEqual(1e-7 * Math.abs(exact));
}

test("linear page: End shows t = the last sample, markers on the last numerical and exact samples", async ({
  page,
}) => {
  await page.goto("/physics/projectile");
  await page.getByLabel(/^Initial speed/).fill("13.7");
  await page.getByLabel(/^Launch angle/).fill("52");
  await page.getByLabel(/^Drag coefficient/).fill("0.031");
  const s = await runAndSeries(page, "/physics/projectile/simulate");

  await slider(page).focus();
  await page.keyboard.press("End");
  const n = s.t!.length;
  await expect(region(page, "Animation").getByTestId("readout")).toHaveText(
    `t = ${fmt(last(s.t!))} s, sample ${n} of ${n}`,
  );
  const flight = region(page, "Validation")
    .getByRole("row", { name: /^Flight time/ })
    .getByRole("cell")
    .nth(1); // columns: Analytical, Numerical, ...: the numerical one
  expectDisplayed(await flight.textContent(), last(s.t!));

  await expect(marker(page, "numerical")).toHaveAttribute("data-x", String(last(s.x_numerical!)));
  await expect(marker(page, "numerical")).toHaveAttribute("data-y", String(last(s.y_numerical!)));
  await expect(marker(page, "reference")).toHaveAttribute("data-x", String(last(s.x_analytical!)));
  await expect(marker(page, "reference")).toHaveAttribute("data-y", String(last(s.y_analytical!)));
});

test("quadratic page: End shows the vacuum flight time, the drag body landed; between, it holds", async ({
  page,
}) => {
  await page.goto("/physics/projectile/quadratic-drag");
  await page.getByLabel(/^Initial speed/).fill("23.3");
  await page.getByLabel(/^Launch angle/).fill("41");
  await page.getByLabel(/^Drag constant c/).fill("0.0213");
  const s = await runAndSeries(page, "/physics/projectile/quadratic-drag/simulate");
  const n = s.vacuum_t!.length;
  expect(last(s.vacuum_t!)).toBeGreaterThan(last(s.t!)); // the vacuum track is the master

  const results = region(page, "Results");
  await slider(page).focus();
  await page.keyboard.press("End");
  await expect(region(page, "Animation").getByTestId("readout")).toHaveText(
    `t = ${fmt(last(s.vacuum_t!))} s, sample ${n} of ${n}`,
  );
  const noDrag = results
    .getByRole("table")
    .filter({ hasText: "No drag (exact)" })
    .getByRole("row", { name: /^Flight time/ })
    .getByRole("cell")
    .nth(1); // columns: Quadratic drag (numerical), No drag (exact)
  expectDisplayed(await noDrag.textContent(), last(s.vacuum_t!));
  // The drag body's own landing time is the Results row "Flight time (numerical)".
  const landing = results
    .getByText("Flight time (numerical)")
    .locator("xpath=ancestor-or-self::dt/following-sibling::dd");
  expectDisplayed(await landing.textContent(), last(s.t!));

  const drag = marker(page, "numerical");
  const label = region(page, "Animation").getByTestId("label-numerical");
  await expect(drag).toHaveAttribute("data-x", String(last(s.x!)));
  await expect(drag).toHaveAttribute("data-y", String(last(s.y!)));
  await expect(label).toContainText("landed");
  await expect(marker(page, "reference")).toHaveAttribute("data-x", String(last(s.vacuum_x!)));
  await expect(marker(page, "reference")).toHaveAttribute("data-y", String(last(s.vacuum_y!)));

  // Halfway between the drag landing and the end: the drag marker holds, the ghost moves.
  const landed = s.vacuum_t!.findIndex((t) => t > last(s.t!));
  const mid = Math.floor((landed + n - 1) / 2);
  await slider(page).fill(String(mid));
  await expect(drag).toHaveAttribute("data-x", String(last(s.x!)));
  await expect(drag).toHaveAttribute("data-y", String(last(s.y!)));
  await expect(label).toContainText("landed");
  await expect(marker(page, "reference")).toHaveAttribute("data-x", String(s.vacuum_x![mid]));
  await expect(marker(page, "reference")).toHaveAttribute("data-y", String(s.vacuum_y![mid]));
});

// k = m w0^2 with m = 1 and w0 = 2 pi: 4 pi^2 (typed to the double's 16 digits, hand-computed).
const K_2PI = "39.47841760435743";

test("oscillator page: End shows t = the typed duration; the D9 warning appears at 100x only", async ({
  page,
}) => {
  await page.goto("/physics/oscillator");
  await page.getByRole("button", { name: "Simple" }).click();
  await page.getByLabel(/^Mass/).fill("1");
  await page.getByLabel(/^Spring constant/).fill(K_2PI);
  await page.getByLabel(/^Duration/).fill("20");
  const s = await runAndSeries(page, "/physics/oscillator/simulate");

  await slider(page).focus();
  await page.keyboard.press("End");
  const n = s.t!.length;
  await expect(region(page, "Animation").getByTestId("readout")).toHaveText(
    `t = 20 s, sample ${n} of ${n}`,
  );
  expect(last(s.t!)).toBe(20);
  await expect(marker(page, "numerical")).toHaveAttribute("data-x", String(last(s.x!)));
  await expect(marker(page, "reference")).toHaveAttribute("data-x", String(last(s.x_exact!)));

  const vis = region(page, "Animation");
  await expect(vis.getByRole("note")).toHaveCount(0); // 1x: no warning
  await vis.getByLabel("Playback rate").selectOption("100");
  await expect(vis.getByRole("note")).toContainText("Under-resolved motion");
  await vis.getByLabel("Playback rate").selectOption("1");
  await expect(vis.getByRole("note")).toHaveCount(0);
});

test("ArrowRight on the slider moves exactly one sample (no double step from the key handler)", async ({
  page,
}) => {
  await page.goto("/physics/projectile");
  const s = await runAndSeries(page, "/physics/projectile/simulate");
  const n = s.t!.length;
  const readout = region(page, "Animation").getByTestId("readout");
  await slider(page).focus();
  await page.keyboard.press("Home");
  await expect(readout).toContainText(`sample 1 of ${n}`);
  await page.keyboard.press("ArrowRight");
  await expect(readout).toContainText(`sample 2 of ${n}`);
});

test("Play runs on the real clock to the last sample, then the button returns to Play", async ({
  page,
}) => {
  await page.goto("/physics/projectile");
  const s = await runAndSeries(page, "/physics/projectile/simulate");
  const n = s.t!.length;
  const vis = region(page, "Animation");
  await slider(page).press("Home");
  await vis.getByRole("button", { name: "Play" }).click();
  await expect(vis.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(vis.getByTestId("readout")).toContainText(`sample ${n} of ${n}`);
  await expect(vis.getByRole("button", { name: "Play" })).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const [name, path, endsWith] of [
    ["linear", "/physics/projectile", "/physics/projectile/simulate"],
    [
      "quadratic",
      "/physics/projectile/quadratic-drag",
      "/physics/projectile/quadratic-drag/simulate",
    ],
    ["oscillator", "/physics/oscillator", "/physics/oscillator/simulate"],
  ] as const) {
    test(`${name} page: Play is disabled, the slider and steps still work`, async ({ page }) => {
      await page.goto(path);
      await runAndSeries(page, endsWith);
      const vis = region(page, "Animation");
      await expect(vis.getByRole("button", { name: "Play" })).toBeDisabled();
      // With no playback the scene opens on the finished motion.
      await slider(page).press("Home");
      await vis.getByRole("button", { name: "Step forward" }).click();
      await expect(marker(page, "numerical")).toHaveAttribute("data-sample", "1");
    });
  }
});

test("a picked speed and the settings both stay through the next runs", async ({ page }) => {
  await page.goto("/physics/projectile");
  const speed = page.getByLabel("Playback rate");
  const initial = page.getByLabel("Initial speed", { exact: false }).first();
  const launch = page.getByRole("button", { name: "Launch", exact: true });
  await expect(speed).toHaveValue("1");

  // 2 * 6 * sin(45 deg) / 9.81 = 0.87 s in the air, less with drag: too short to follow in real time.
  await initial.fill("6");
  await runSaved(page, launch);
  await expect(speed).toHaveValue("0.1");
  await expect(page.getByTestId("speed-note")).toContainText("too short to follow");

  await speed.selectOption("1");
  await expect(initial).toHaveValue("6");
  await expect(page.getByTestId("speed-note")).toHaveCount(0);
  await initial.fill("7");
  await runSaved(page, launch);
  await expect(speed).toHaveValue("1");
  await expect(initial).toHaveValue("7");
});
