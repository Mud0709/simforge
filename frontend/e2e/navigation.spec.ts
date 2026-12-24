import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// The main navigation (Phase 7.1): five top-level items, each lab a native <details> menu.

test("five top-level items: four menus and the experiment log", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.locator(":scope > details > summary")).toHaveText([
    "Physics",
    "Economics",
    "Quant",
    "IB Foundations",
  ]);
  await expect(nav.locator(":scope > a")).toHaveText(["Experiments"]);
});

test("a page is reached by keyboard alone, and Escape closes a menu", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const physics = nav.locator("summary", { hasText: "Physics" });
  await physics.focus();
  await page.keyboard.press("Enter");
  await expect(nav.getByRole("link", { name: "Orbits", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nav.getByRole("link", { name: "Orbits", exact: true })).toBeHidden();
  await expect(physics).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab"); // the first link in the menu
  await expect(nav.getByRole("link", { name: "Projectile", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/physics\/projectile$/);
  // The menu closes on the new page and marks where you are.
  await expect(nav.getByRole("link", { name: "Projectile", exact: true })).toBeHidden();
  await expect(physics).toHaveAttribute("aria-current", "true");
});

test("opening one menu closes the other", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.locator("summary", { hasText: "Physics" }).click();
  await nav.locator("summary", { hasText: "Quant" }).click();
  await expect(nav.locator("details[open]")).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Regression", exact: true })).toBeVisible();
});

// Every page in src/app is reachable by following links from the home page, so moving the old
// flat links into menus lost none of them.
function routes(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...routes(full, `${prefix}/${name}`));
    else if (name === "page.tsx") out.push(prefix || "/");
  }
  return out;
}

test("every page is reachable by links from the home page", async ({ page }) => {
  const all = routes(path.resolve("src/app")).sort();
  const seen = new Set<string>(["/"]);
  const queue = ["/"];
  while (queue.length > 0) {
    const url = queue.shift()!;
    await page.goto(url);
    const hrefs = await page
      .locator("a[href^='/']")
      .evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    for (const h of hrefs) {
      if (all.includes(h) && !seen.has(h)) {
        seen.add(h);
        queue.push(h);
      }
    }
  }
  expect([...seen].sort()).toEqual(all);
});

test("tabbing out of an open menu closes it", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const ib = nav.locator("summary", { hasText: "IB Foundations" });
  await ib.click();
  const last = nav.getByRole("link", { name: "All IB modules", exact: true });
  await last.focus();
  await page.keyboard.press("Tab"); // leaves the menu for the Experiments link
  await expect(nav.locator("details[open]")).toHaveCount(0);
});

for (const width of [360, 768, 900]) {
  test(`every menu fits on a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const label of ["Physics", "Economics", "Quant", "IB Foundations"]) {
      await nav.locator("summary", { hasText: label }).click();
      const box = await nav.locator("details[open] .nav-panel").boundingBox();
      expect(box, label).not.toBeNull();
      expect(box!.x, `${label} left edge`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${label} right edge`).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, "nothing runs off the side").toBeLessThanOrEqual(width);
  });
}

test("pointing at a page in a menu shows the question it asks", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.locator("summary", { hasText: "Physics" }).click();
  await nav.getByRole("link", { name: "Pendulum", exact: true }).hover();
  await expect(nav.getByText("Does a bigger swing take longer?")).toBeVisible();
});

test("the dark mode button changes the page and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const back = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await back();
  await page.getByRole("button", { name: "Dark mode" }).click();
  const dark = await back();
  expect(dark).not.toBe(light);
  await page.goto("/guide");
  expect(await back()).toBe(dark);
  await expect(page.locator(".theme-image .in-light").first()).toBeHidden();
  await expect(page.locator(".theme-image .in-dark").first()).toBeVisible();
});
