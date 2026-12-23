import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { PAGES } from "../scripts/starting-pages.mjs";

// Each page opens on a stored run of its own default settings and shows it as up to date. If a
// default changes and the file is not remade, that is false, so the request the page sends must
// be the stored one. The request is caught before it reaches the server: nothing is computed.
for (const { model, path, button } of PAGES)
  test(`${path} opens on a run of the settings in its form`, async ({ page }) => {
    const stored = JSON.parse(readFileSync(`public/starting/${model}.json`, "utf8")).request;
    let sent: unknown = null;
    await page.goto(path, { waitUntil: "networkidle" });
    await page.route("**/api/v1/**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      sent = route.request().postDataJSON();
      await route.abort();
    });
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect.poll(() => sent).toEqual(stored);
  });
