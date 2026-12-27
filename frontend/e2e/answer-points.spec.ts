import { expect, test } from "@playwright/test";

// The letters in an answer are the letters on the graph beside it, on the right points.

type Letter = { text: string; x: number; y: number };

/** The letters drawn on the main graph, with where they point. */
const onGraph = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll(".js-plotly-plot")]
        .flatMap(
          (e) => (e as unknown as { layout: { annotations?: Letter[] } }).layout.annotations ?? [],
        )
        .map((a) => ({ text: a.text.replace(/<\/?b>/g, ""), x: a.x, y: a.y }))
        .filter((a) => /^[A-C]$/.test(a.text)), // S and D name curves
  );

for (const [url, button, letters] of [
  ["/economy/solow", "Run model", ["A", "B", "C"]],
  ["/economy/nk3/monte-carlo", /^Run/, ["A", "B"]],
  ["/foundations/economy/market", /^Run/, ["A", "B"]],
  ["/physics/orbits", /^Run/, ["A", "B"]],
  // Both ends lie on the ground, at the very edge of the graph.
  ["/physics/projectile/quadratic-drag", "Launch", ["A", "B"]],
  ["/physics/projectile/drag-comparison", /^Run/, ["A", "B"]],
  ["/physics/charged-particle", /^Run/, ["A"]],
  ["/physics/collisions/pi", /^Run/, ["A"]],
  // Letters on bars.
  ["/economy/nk3/sensitivity", /^Run/, ["A", "B"]],
] as const) {
  test(`${url} marks the points its answer mentions`, async ({ page }) => {
    await page.goto(url);
    await page.getByRole("button", { name: button }).first().click();
    const why = page.getByTestId("why");
    await expect(why).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => (await onGraph(page)).map((a) => a.text)).toEqual(letters);
    // Drawn, and not only asked for: Plotly leaves out a point outside the axes.
    const drawn = page.locator(".js-plotly-plot .annotation-text").filter({ hasText: /^[A-C]$/ });
    await expect(drawn).toHaveText([...letters]);
    await expect(why.locator(".point-letter")).toHaveText(letters.map((l) => new RegExp(l)));
    if (url === "/economy/solow") {
      const [, b] = await onGraph(page);
      await expect(why).toContainText(`in year ${b!.x}`);
    }
    if (url === "/physics/orbits") {
      // Earth: aphelion 152.1 and perihelion 147.1 million km.
      const [a, b] = await onGraph(page);
      expect(a!.y / 1e9).toBeCloseTo(152.1, 0);
      expect(b!.y / 1e9).toBeCloseTo(147.1, 0);
    }
  });
}

test("a run named on its page is listed in Experiments under that name", async ({ page }) => {
  const name = `Moon throw ${Date.now()}`;
  await page.goto("/physics/projectile");
  await page.getByLabel("Name this run").fill(name);
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(page.getByText(`Saved in Experiments as “${name}”.`)).toBeVisible();
  await page.goto("/experiments");
  await expect(page.getByRole("row").filter({ hasText: name })).toContainText("Landed 34.1 m away");
});
