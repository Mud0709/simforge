import { type Page, expect, test } from "@playwright/test";

import { KIT_PAGES } from "../src/lib/foundations/kit/ids";
import { KIT_LESSONS } from "../src/lib/lessons/kit";
import type { LessonStep } from "../src/lib/lessons/types";

/** Every lesson: its page, and the steps as the page shows them. */
const LESSONS = Object.entries(KIT_LESSONS).map(([id, plan]) => ({
  path: KIT_PAGES[id as keyof typeof KIT_PAGES],
  steps: plan.steps as readonly LessonStep<never>[],
}));

/** Gives a setting a value the way its control takes it. */
async function put(page: Page, name: string, value: string) {
  const field = page.locator(`#field-${name}`);
  await expect(field.locator("xpath=ancestor-or-self::*[contains(@class,'asked')]")).toBeVisible();
  if ((await field.evaluate((e) => e.tagName)) === "SELECT") await field.selectOption(value);
  else await field.fill(value);
}

for (const { path, steps } of LESSONS)
  test(`the lesson of ${path} answers every step it sets`, async ({ page }, info) => {
    const told: string[] = [];
    await page.goto(path);
    const lesson = page.locator(".lesson");
    const reply = page.locator(".lesson-reply");
    const run = page.locator(".lesson-run");
    await page.getByRole("button", { name: "Show me how it works" }).click();
    for (const [i, step] of steps.entries()) {
      await expect(lesson).toContainText(`Step ${i + 1} of ${steps.length}`);
      // The step's own run is in: nothing says that the results belong to other settings.
      await expect(run).toHaveText("Run");
      await expect(page.locator(".stale")).toHaveCount(0);
      await expect(page.locator(".field-error, .api-error")).toHaveCount(0);
      await expect(reply).toBeEmpty();
      told.push(`${step.title}\n  ${await lesson.locator("p").nth(1).textContent()}`);
      told.push(`  > ${step.ask}`);

      await put(page, step.change, step.to);
      await run.click();
      await expect(reply).not.toBeEmpty();
      await expect(reply).not.toContainText("That is a different change");
      told.push(`  = ${await reply.textContent()}`);
      await page.getByRole("button", { name: i < steps.length - 1 ? "Next step" : "Finish" }).click();
    }
    await expect(page.getByRole("button", { name: "Show me how it works" })).toBeVisible();
    await info.attach("what it says", { body: told.join("\n"), contentType: "text/plain" });
    if (process.env.LESSON_TEXTS) console.log(`\n## ${path}\n${told.join("\n")}`);
  });
