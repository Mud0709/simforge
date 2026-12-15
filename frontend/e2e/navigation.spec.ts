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
