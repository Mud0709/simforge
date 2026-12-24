import { type Page, expect, test } from "@playwright/test";

import { KIT_PAGES } from "../src/lib/foundations/kit/ids";
import {
  COLLISION_LESSONS,
  DECAY_LESSON,
  DESCRIPTIVE_LESSON,
  GRAPHING_LESSON,
  GRAVITY_LESSONS,
  INEQUALITY_LESSON,
  INTERVENTION_LESSON,
  MARKET_LESSON,
  SHM_LESSONS,
  UNCERTAINTY_LESSON,
} from "../src/lib/lessons/ibOlder";
import { KINEMATICS_LESSONS } from "../src/lib/lessons/kinematics";
import { KIT_LESSONS } from "../src/lib/lessons/kit";
import type { LessonPlan, LessonStep } from "../src/lib/lessons/types";

/** Every lesson with its page, and the button that opens its case where a page has several. */
const LESSONS = (
  [
    ...Object.entries(KIT_LESSONS).map(([id, plan]) => [
      KIT_PAGES[id as keyof typeof KIT_PAGES],
      plan,
    ]),
    ["/foundations/physics/kinematics", KINEMATICS_LESSONS.line],
    ["/foundations/physics/kinematics", KINEMATICS_LESSONS.projectile, "Projectile"],
    ["/foundations/physics/shm", SHM_LESSONS.spring],
    ["/foundations/physics/shm", SHM_LESSONS.pendulum, /pendulum/i],
    ["/foundations/physics/collisions", COLLISION_LESSONS.collision_1d],
    ["/foundations/physics/collisions", COLLISION_LESSONS.explosion_1d, /^Explosion/],
    ["/foundations/physics/collisions", COLLISION_LESSONS.collision_2d, /2-D|plane/i],
    ["/foundations/physics/gravity", GRAVITY_LESSONS.circular_orbit],
    ["/foundations/physics/gravity", GRAVITY_LESSONS.field_on_line, /field/i],
    ["/foundations/physics/decay", DECAY_LESSON],
    ["/foundations/physics/uncertainty", UNCERTAINTY_LESSON],
    ["/foundations/physics/graphing", GRAPHING_LESSON],
    ["/foundations/quant/descriptive", DESCRIPTIVE_LESSON],
    ["/foundations/economy/market", MARKET_LESSON],
    ["/foundations/economy/intervention", INTERVENTION_LESSON],
    ["/foundations/economy/inequality", INEQUALITY_LESSON],
  ] as [string, LessonPlan<never>, (string | RegExp)?][]
).map(([path, plan, tab]) => ({ path, tab, steps: plan.steps as readonly LessonStep<never>[] }));

/** Gives the setting a step asks for a value, the way its control takes it. */
async function put(page: Page, value: string) {
  const field = page.locator(".asked").locator("input[type=text], select, textarea");
  await expect(field).toHaveCount(1);
  if ((await field.evaluate((e) => e.tagName)) === "SELECT") await field.selectOption(value);
  else await field.fill(value);
}

for (const { path, tab, steps } of LESSONS)
  test(`the lesson of ${path}${tab ? ` (${tab})` : ""} answers every step it sets`, async ({
    page,
  }, info) => {
    const told: string[] = [];
    await page.goto(path);
    const lesson = page.locator(".lesson");
    const reply = page.locator(".lesson-reply");
    const run = page.locator(".lesson-run");
    if (tab)
      await page.getByRole("group", { name: "Case" }).getByRole("button", { name: tab }).click();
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

      await put(page, step.to);
      await run.click();
      await expect(reply).not.toBeEmpty();
      await expect(reply).not.toContainText("That is a different change");
      told.push(`  = ${await reply.textContent()}`);
      await page
        .getByRole("button", { name: i < steps.length - 1 ? "Next step" : "Finish" })
        .click();
    }
    await expect(page.getByRole("button", { name: "Show me how it works" })).toBeVisible();
    await info.attach("what it says", { body: told.join("\n"), contentType: "text/plain" });
    if (process.env.LESSON_TEXTS) console.log(`\n## ${path}\n${told.join("\n")}`);
  });
