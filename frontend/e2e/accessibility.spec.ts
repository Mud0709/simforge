import { type Page, expect, test } from "@playwright/test";

import { FOUNDATIONS_PAGES, LAB_PAGES } from "./pages";

// Phase 7.3: every page without a mouse, without sight, and on a small phone.

/** Headings a listener uses as a table of contents: no level may be skipped on the way down. */
const skippedHeadings = (page: Page) =>
  page.evaluate(() => {
    const seen = [...document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3, h4)")]
      .filter((h) => h.checkVisibility())
      .map((h) => ({ level: Number(h.tagName[1]), text: h.textContent }));
    return seen.filter((h, i) => h.level > (seen[i - 1]?.level ?? 0) + 1).map((h) => h.text);
  });

/** Settings and buttons that a screen reader would announce without a name. */
const nameless = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement>("main :is(input, select, textarea, button)")]
      .filter((el) => el.checkVisibility())
      .filter(
        (el) =>
          !el.labels?.length &&
          !el.getAttribute("aria-label") &&
          !el.getAttribute("aria-labelledby") &&
          !el.textContent?.trim(),
      )
      .map((el) => el.outerHTML.slice(0, 120)),
  );

for (const [area, pages] of [
  ["labs", LAB_PAGES],
  ["IB Foundations", FOUNDATIONS_PAGES],
] as const) {
  test(`the ${area} pages have orderly headings, named controls and fit 320 px`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 700 }); // WCAG 1.4.10
    for (const url of pages) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await skippedHeadings(page), url).toEqual([]);
      expect(await nameless(page), url).toEqual([]);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, url).toBeLessThanOrEqual(0);
    }
  });
}

test("a run can be cancelled: it stops, is not saved, and the button keeps the focus", async ({
  page,
}) => {
  await page.goto("/physics/gas");
  const seed = 700_000 + Math.floor(Math.random() * 99_999); // this run's own mark in the log
  await page.getByLabel(/^Random seed/).fill(String(seed));
  const run = page.getByRole("button", { name: "Run simulation" });
  await run.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Cancel run" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Run cancelled." })).toBeVisible();
  await expect(run).toBeEnabled();
  await expect(run).toBeFocused();
  // The default gas run takes 10 s or more; a cancelled one ends on the server within a moment.
  // Another run of the same model then answers, and only that one is in the log.
  await page.getByLabel(/^Events/).fill("10000");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Showing run" })).toBeAttached();
  const saved = (await (
    await page.request.get("/api/v1/experiments?lab=physics&limit=200")
  ).json()) as { model_id: string; inputs: { seed?: number; max_events?: number } }[];
  const mine = saved.filter((r) => r.model_id === "physics.kinetic.gas" && r.inputs.seed === seed);
  expect(mine.map((r) => r.inputs.max_events)).toEqual([10_000]);
});

test("a graph is described in words, and its toolbar can be reached", async ({ page }) => {
  await page.goto("/economy/solow");
  await page.getByRole("button", { name: /^Run/ }).click();
  const graph = page.getByRole("figure").first();
  await expect(graph.locator(".main-svg").first()).toBeVisible();
  await expect(graph).toHaveAccessibleDescription(/^Across: .*Up: .*starts at .*ends at /);
  await expect(graph.locator(".main-svg").first()).toHaveAttribute("aria-hidden", "true");
  await expect(graph.getByRole("button", { name: "Zoom in" })).toBeAttached();
  // Uploading a chart to another company's site is not something to offer by accident.
  await expect(graph.getByRole("button", { name: /Share/ })).toHaveCount(0);
});

test("an error below the screen is brought into view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/physics/collisions/discs");
  await page
    .getByLabel(/^Radius/)
    .first()
    .fill("5");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeInViewport();
});

test("the arrow keys scroll a table wider than a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/economy/solow");
  await page.getByRole("button", { name: /^Run/ }).click();
  const table = page.getByRole("group", { name: /\(scrolls sideways\)$/ }).first();
  await table.focus();
  await expect(table).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => table.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("Halley's comet passes the Sun on a curve", async ({ page }) => {
  await page.goto("/physics/orbits");
  await page.getByRole("button", { name: /halley/i }).click();
  await page.getByRole("button", { name: /^Run/ }).click();
  const drawn = page.getByTestId("scene").locator("polyline").nth(1); // body 2's whole path
  await expect(drawn).toBeAttached();
  // The sharpest corner between pieces at least a pixel long, in degrees.
  const corner = await drawn.evaluate((line) => {
    const all = line
      .getAttribute("points")!
      .split(" ")
      .map((p) => p.split(",").map(Number));
    const points = all.filter((p, i) => i === 0 || p.join() !== all[i - 1]!.join());
    let last = points[0]!;
    const far = points.filter((p) => {
      const keep = Math.hypot(p[0]! - last[0]!, p[1]! - last[1]!) >= 4 || p === points[0];
      if (keep) last = p;
      return keep;
    });
    let most = 0;
    for (let i = 1; i < far.length - 1; i++) {
      const [a, b, c] = [far[i - 1]!, far[i]!, far[i + 1]!];
      const turn =
        Math.atan2(c[1]! - b[1]!, c[0]! - b[0]!) - Math.atan2(b[1]! - a[1]!, b[0]! - a[0]!);
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
    }
    return (most * 180) / Math.PI;
  });
  expect(corner).toBeLessThan(35);
});

test.describe("on a slow connection, before the page's code has arrived", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/*.js*", async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
  });

  test("Run uses the setting typed, and does not reload the page", async ({ page }) => {
    const sent = page.waitForRequest((r) => r.url().endsWith("/projectile/simulate"));
    await page.goto("/physics/projectile", { waitUntil: "commit" });
    await page.getByLabel(/^Initial speed/).fill("23");
    await page.getByRole("button", { name: "Launch" }).click();
    const body = (await sent).postDataJSON() as { parameters: { initial_speed: number } };
    expect(body.parameters.initial_speed).toBe(23);
    expect(new URL(page.url()).search).toBe("");
  });

  test("a tick box keeps what was chosen", async ({ page }) => {
    const sent = page.waitForRequest((r) =>
      r.url().endsWith("/api/v1/physics/projectile/integrators"),
    );
    await page.goto("/physics/projectile/integrators", { waitUntil: "commit" });
    await page.getByRole("checkbox", { name: /Euler/ }).first().uncheck();
    await page.getByRole("button", { name: /^Run/ }).click();
    const body = (await sent).postDataJSON() as { methods: string[] };
    expect(body.methods).not.toContain("euler");
    expect(body.methods.length).toBeGreaterThan(0);
  });
});
