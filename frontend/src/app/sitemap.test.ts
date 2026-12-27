import { expect, test } from "vitest";

import sitemap from "./sitemap";

test("lists the home page, a lab page and a nested page once each", () => {
  const urls = sitemap().map((entry) => entry.url);
  for (const path of ["/", "/physics/projectile", "/foundations/physics/shm"]) {
    expect(urls.filter((url) => new URL(url).pathname === path)).toHaveLength(1);
  }
  expect(urls.some((url) => url.includes("page.tsx") || url.includes("["))).toBe(false);
});
