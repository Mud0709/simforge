import { expect, test, type Page } from "@playwright/test";

import { FOUNDATIONS_PAGES, LAB_PAGES } from "./pages";

type Watched = Window & { moved?: string[]; ready?: number; ended?: number };

/** Note what the browser animates while pages change, and when the last change began and ended. */
async function watchTransitions(page: Page) {
  await page.addInitScript(() => {
    const w = window as Watched;
    w.moved = [];
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      void transition.ready.then(() => {
        w.ready = performance.now();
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

const ended = (page: Page) =>
  expect.poll(() => page.evaluate(() => (window as Watched).ended)).toBeTruthy();
/** How long the last move was on screen. The browser cuts it short if a moving piece is replaced. */
const lasted = async (page: Page) => {
  await ended(page);
  return page.evaluate(() => (window as Watched).ended! - (window as Watched).ready!);
};
/** The simulator's own move takes 550 ms, the longest of all. */
const WHOLE_MOVE_MS = 500;

const title = (page: Page) => page.getByRole("heading", { level: 1 });

const SURFACE = "::view-transition-group(surface)";
const WORDS = "::view-transition-group(words)";

// Every kind of page that lists questions, and simulators with a picture, with only graphs and
// with a bench.
for (const [from, to] of [
  ["/", "/physics/orbits"],
  ["/guide", "/economy/solow"],
  ["/economy", "/economy/ad-as"],
  ["/physics", "/physics/oscillator/resonance"],
  ["/foundations", "/foundations/physics/shm"],
  ["/foundations/physics", "/foundations/physics/gravity"],
] as const) {
  test(`what is chosen on ${from} grows into ${to}`, async ({ page }) => {
    await watchTransitions(page);
    await page.goto(from);
    const link = page.locator(`main a[href="${to}"]`).last();
    // The guide keeps its list folded until asked.
    await link.evaluate((a) => a.closest("details")?.setAttribute("open", ""));
    await link.click();
    await expect(page).toHaveURL(to);
    expect(await lasted(page)).toBeGreaterThan(WHOLE_MOVE_MS);
    const pieces = await moved(page);
    expect(pieces).toContain(SURFACE);
    expect(pieces).toContain(WORDS);
  });
}

test("on a phone the simulator grows to its full size too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await watchTransitions(page);
  await page.goto("/foundations/physics");
  await page.locator('main a[href="/foundations/physics/shm"]').click();
  expect(await lasted(page)).toBeGreaterThan(WHOLE_MOVE_MS);
  expect(await moved(page)).toContain(SURFACE);
});

test("a card pressed beside its link grows too", async ({ page }) => {
  await watchTransitions(page);
  await page.goto("/foundations/physics");
  const card = page.locator(".module", { hasText: "Simple harmonic motion" });
  await card.scrollIntoViewIfNeeded();
  await card.locator(".lab-figure").click({ force: true });
  await expect(page).toHaveURL("/foundations/physics/shm");
  expect(await lasted(page)).toBeGreaterThan(WHOLE_MOVE_MS);
  expect(await moved(page)).toContain(SURFACE);
});

test("a simulator shrinks into the row that leads back to it", async ({ page }) => {
  await watchTransitions(page);
  await page.goto("/physics/projectile");
  await page.locator(".nav-menu > summary", { hasText: "Physics" }).click();
  await page.getByRole("link", { name: "All physics simulations" }).click();
  await expect(page).toHaveURL("/physics");
  expect(await lasted(page)).toBeGreaterThan(WHOLE_MOVE_MS);
  expect(await moved(page)).toContain(SURFACE);
  await expect(page.locator(".nav-menu[open]")).toHaveCount(0);
  // The names are only there for the move: left behind, they would clash with the next one.
  await expect(page.locator('[style*="view-transition-name"]')).toHaveCount(0);
});

/** Open the orbits page and stop its move half way: now only a press can end it. */
async function holdMove(page: Page) {
  await watchTransitions(page);
  await page.goto("/physics");
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      void transition.ready.then(() => {
        for (const a of document.getAnimations()) {
          const effect = a.effect as KeyframeEffect | null;
          if (effect?.pseudoElement === "::view-transition-group(surface)") a.pause();
        }
      });
      return transition;
    };
  });
  await page.locator('main a[href="/physics/orbits"]').click();
  await page.waitForFunction(() => (window as Watched).ready);
  // The page's own pieces rise meanwhile; wait until they stand still.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          (a.effect as KeyframeEffect).pseudoElement ||
          a.playState !== "running" ||
          a.timeline !== document.timeline,
      ),
  );
}

test("a press during the move ends it and still counts", async ({ page }) => {
  await holdMove(page);
  const button = await page.getByRole("button", { name: "Show me how it works" }).boundingBox();
  await page.mouse.click(button!.x + 20, button!.y + 10);
  await expect(page.getByRole("button", { name: "Show me how it works" })).toHaveCount(0);
  await ended(page);
});

test("a menu pressed during the move opens and stays open", async ({ page }) => {
  await holdMove(page);
  const menu = await page.locator(".nav-menu > summary", { hasText: "Economics" }).boundingBox();
  await page.mouse.click(menu!.x + 10, menu!.y + 10);
  await expect(page.locator(".nav-menu[open]")).toHaveCount(1);
  await ended(page);
});

test("letting go of a drag over a link during the move does not follow it", async ({ page }) => {
  await holdMove(page);
  const link = await page.getByRole("link", { name: "Experiments" }).boundingBox();
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(link!.x + 10, link!.y + 10);
  await page.mouse.up();
  await ended(page);
  await expect(title(page)).toHaveText("Two-body orbits");
  await expect(page).toHaveURL("/physics/orbits");
});

test("a button pressed while the page scrolls under it still counts", async ({ page }) => {
  await page.goto("/economy/solow");
  await expect(page.getByRole("region", { name: "Key numbers" })).toBeVisible();
  const tab = page.getByRole("tab").nth(1);
  await tab.scrollIntoViewIfNeeded();
  const box = (await tab.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.evaluate(() => scrollBy({ top: 90, behavior: "instant" }));
  await page.mouse.up();
  await expect(tab).toHaveAttribute("aria-selected", "true");

  // Moving the pointer off a button before letting go still takes the press back.
  const first = page.getByRole("tab").first();
  const at = (await first.boundingBox())!;
  await page.mouse.move(at.x + 10, at.y + 10);
  await page.mouse.down();
  await page.mouse.move(at.x + 10, at.y - 60);
  await page.mouse.up();
  await expect(tab).toHaveAttribute("aria-selected", "true");
});

test("a graph's lines are uncovered once, and are whole afterwards", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Watched;
    w.moved = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.closest(".js-plotly-plot")) w.moved!.push("graph");
      return animate.apply(this, args);
    };
  });
  await page.goto("/economy/solow");
  await expect.poll(() => moved(page)).toContain("graph");
  const covered = () =>
    page.evaluate(
      () =>
        document.getAnimations().filter((a) => {
          const on = (a.effect as KeyframeEffect | null)?.target;
          return on?.closest(".js-plotly-plot");
        }).length,
    );
  await expect.poll(covered).toBe(0);
  const first = await moved(page);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  await expect(page.getByText("Run complete", { exact: false }).first()).toBeAttached();
  expect(await moved(page)).toBe(first);
});

test("a new page starts work before its animation is over", async ({ page }) => {
  await watchTransitions(page);
  await page.goto("/physics");
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect(page.getByRole("region", { name: "Key numbers" })).toBeVisible();
  await ended(page);
  const { asked, done } = await page.evaluate(() => ({
    asked: performance.getEntriesByType("resource").find((r) => r.name.includes("/starting/"))!
      .startTime,
    done: (window as Watched).ended!,
  }));
  expect(asked).toBeLessThan(done);
});

/** Note each piece of a page that is made to rise into place. */
async function watchPieces(page: Page) {
  await page.addInitScript(() => {
    const w = window as Watched;
    w.moved = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.closest(".page") && this instanceof HTMLElement) w.moved!.push(this.tagName);
      return animate.apply(this, args);
    };
  });
}

const forget = (page: Page) => page.evaluate(() => ((window as Watched).moved = []));

test("the first page is simply there, later ones rise in, also on Back", async ({ page }) => {
  await watchPieces(page);
  await page.goto("/physics");
  await expect(title(page)).toHaveText("Physics simulations");
  expect(await moved(page)).toBe("");
  await page.locator('main a[href="/physics/orbits"]').click();
  await expect(title(page)).toHaveText("Two-body orbits");
  await expect.poll(() => moved(page)).toContain("H1");
  await forget(page);
  await page.goBack();
  await expect(title(page)).toHaveText("Physics simulations");
  await expect.poll(() => moved(page)).toContain("H1");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await forget(page);
  await page.goForward();
  await expect(title(page)).toHaveText("Two-body orbits");
  await expect(page.getByRole("region", { name: "Key numbers" })).toBeVisible();
  expect(await moved(page)).toBe("");
});

test("with reduced motion a chosen page appears at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watchTransitions(page);
  await page.goto("/physics");
  await page.locator('main a[href="/physics/orbits"]').click();
  await ended(page);
  // React itself touches the outer two layers; the page and what was chosen must not move.
  expect(await moved(page)).not.toMatch(/-(old|new)\(|surface|words/);
});

test("every page has the transition round it, once", async ({ request }) => {
  for (const path of [...LAB_PAGES, ...FOUNDATIONS_PAGES]) {
    const html = await (await request.get(path)).text();
    expect(html.match(/<div[^>]*class="page[ "]/g), path).toHaveLength(1);
  }
});
