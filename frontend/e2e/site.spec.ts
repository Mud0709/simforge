import { expect, test } from "@playwright/test";

// The pages around the simulators: home, guide, questions, about and the way between them.

test("the home page's launcher answers, then compares the next launch", async ({ page }) => {
  await page.goto("/");
  const launcher = page.getByRole("form", { name: "Launch a ball" });
  await launcher.getByRole("button", { name: "Launch" }).click();
  // v² sin 2θ / g = 400 × sin 60° / 9.80665 = 35.3 m.
  await expect(launcher.getByRole("status")).toContainText("The ball landed 35.3 m away");
  await launcher.getByRole("slider", { name: /Angle/ }).fill("45");
  await launcher.getByRole("button", { name: "Launch" }).click();
  await expect(launcher.getByRole("status")).toContainText("40.8 m instead of 35.3 m");
});

test("the guide's first run gives the distances it promises", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How to use SimForge" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "How to use SimForge" })).toBeVisible();
  await expect(page.getByText("the ball lands about 34 m away")).toBeVisible();
  await page.getByRole("link", { name: "projectile page" }).click();
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(page.getByTestId("why")).toContainText("34.1 m");
  await page.getByLabel(/^Drag coefficient/).fill("0");
  await page.getByRole("button", { name: "Launch" }).click();
  await expect(page.getByTestId("change-sentence")).toContainText("40.8 m instead of 34.1 m");
});

test("every page has the footer, and its links work", async ({ page }) => {
  await page.goto("/economy/solow");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "Questions" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Questions" })).toBeVisible();
  await page.getByText("Are the economies real countries?").click();
  await expect(page.getByText(/don't describe or predict a real country/)).toBeVisible();
  await footer.getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "About SimForge" })).toBeVisible();
});

test("a Quant page opens on its sample, and still offers it if that can't be loaded", async ({
  page,
}) => {
  await page.goto("/quant/regression");
  await expect(page.getByTestId("regression-dataset")).toHaveText("sample: unequal spread");
  await expect(page.getByTestId("why")).toBeVisible();
  await page.route("**/starting/*.json", (r) => r.fulfill({ status: 404 }));
  await page.reload();
  await page.getByRole("button", { name: "Use the sample" }).click();
  await expect(page.getByTestId("regression-dataset")).toHaveText("sample: unequal spread");
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(page.getByTestId("why")).toBeVisible();
});

for (const width of [375, 1280]) {
  test(`the new pages fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const url of ["/", "/guide", "/faq", "/about", "/experiments", "/foundations"]) {
      await page.goto(url);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, url).toBeLessThanOrEqual(0);
    }
  });
}
