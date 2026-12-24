import { expect, test, type Page } from "@playwright/test";

import { FOUNDATIONS_PAGES, LAB_PAGES } from "./pages";

type Watched = Window & { moved?: string[]; ended?: number };

/** Note what the browser animates while pages change, and when the last change ended. */
async function watchTransitions(page: Page) {
  await page.addInitScript(() => {
    const w = window as Watched;
    w.moved = [];
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      void transition.ready.then(() => {
        for (const a of document.getAnimations()) {
          const effect = a.effect as KeyframeEffect | null;
          if (effect?.pseudoElement?.startsWith("::view-transition"))
            w.moved!.push(effect.pseudoElement);
        }
      });
      void transition.finished.then(() => (w.ended = performance.now()));
      return transition;
    };
  });
}

const moved = (page: Page) => page.evaluate(() => (window as Watched).moved!.join(" "));

// Every kind of page that lists questions. Two copies of one question on a page would clash, and
// the browser then drops the whole animation, so each list is tried for real.
for (const [from, to] of [
  ["/", "/physics/orbits"],
  ["/guide", "/economy/solow"],
  ["/economy", "/economy/ad-as"],
  ["/foundations", "/foundations/physics/shm"],
  ["/foundations/physics", "/foundations/physics/gravity"],
] as const) {
  test(`a question chosen on ${from} travels to its page`, async ({ page }) => {
    await watchTransitions(page);
    await page.goto(from);
    const link = page.locator(`main a[href="${to}"]`).last();
    // The guide keeps its list folded until asked.
    await link.evaluate((a) => a.closest("details")?.setAttribute("open", ""));
    await link.click();
    await expect(page).toHaveURL(to);
    await expect
      .poll(() => moved(page))
      .toContain(`::view-transition-group(question${to.replaceAll("/", "-")})`);
  });
}

test("a new page starts work before its animation is over", async ({ page }) => {
  await watchTransitions(page);
  await page.goto("/physics");
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect(page.getByRole("region", { name: "Key numbers" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as Watched).ended)).toBeTruthy();
  const { asked, ended } = await page.evaluate(() => ({
    asked: performance.getEntriesByType("resource").find((r) => r.name.includes("/starting/"))!
      .startTime,
    ended: (window as Watched).ended!,
  }));
  expect(asked).toBeLessThan(ended);
});

/** Note each time a page is given the plain fade. */
async function watchFades(page: Page) {
  await page.addInitScript(() => {
    const w = window as Watched;
    w.moved = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.classList.contains("page")) w.moved!.push("faded");
      return animate.apply(this, args);
    };
  });
}

const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("Back and Forward fade the page in, unless reduced motion is asked for", async ({ page }) => {
  await watchFades(page);
  await page.goto("/physics");
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect(title(page)).toHaveText("Two-body orbits");
  expect(await moved(page)).toBe("");
  await page.goBack();
  await expect(title(page)).toHaveText("Physics simulations");
  await expect.poll(() => moved(page)).toBe("faded");
  await page.goForward();
  await expect(title(page)).toHaveText("Two-body orbits");
  await expect.poll(() => moved(page)).toBe("faded faded");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goBack();
  await expect(title(page)).toHaveText("Physics simulations");
  expect(await moved(page)).toBe("faded faded");
});

test("a move within a page leaves the next page's animation alone", async ({ page }) => {
  await watchFades(page);
  await page.goto("/physics");
  await page.evaluate(() => (location.hash = "main"));
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect(title(page)).toHaveText("Two-body orbits");
  expect(await moved(page)).toBe("");
});

test("with reduced motion a chosen page appears at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watchTransitions(page);
  await page.goto("/physics");
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect.poll(() => page.evaluate(() => (window as Watched).ended)).toBeTruthy();
  // React itself touches the outer two layers; the page and the question must not move.
  expect(await moved(page)).not.toMatch(/-(old|new)\(|question/);
});

test("every page has the transition round it, once", async ({ request }) => {
  for (const path of [...LAB_PAGES, ...FOUNDATIONS_PAGES]) {
    const html = await (await request.get(path)).text();
    expect(html.match(/<div[^>]*class="page[ "]/g), path).toHaveLength(1);
  }
});
