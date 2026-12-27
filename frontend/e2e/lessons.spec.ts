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
import * as economy from "../src/lib/lessons/labEconomy";
import * as physics from "../src/lib/lessons/labPhysics";
import * as quant from "../src/lib/lessons/labQuant";
import type { LessonPlan, LessonStep } from "../src/lib/lessons/types";
import * as units from "../src/lib/units";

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
    ["/physics/projectile", physics.PROJECTILE_LESSON],
    ["/physics/projectile/quadratic-drag", physics.QUADRATIC_LESSON],
    ["/physics/projectile/best-angle", physics.BEST_ANGLE_LESSON],
    ["/physics/projectile/quadratic-drag/best-angle", physics.BEST_ANGLE_AIR_LESSON],
    ["/physics/projectile/drag-comparison", physics.DRAG_COMPARISON_LESSON],
    ["/physics/projectile/integrators", physics.INTEGRATOR_LESSON],
    ["/physics/pendulum", physics.PENDULUM_LESSON],
    ["/physics/oscillator", physics.OSCILLATOR_LESSON],
    ["/physics/oscillator/resonance", physics.RESONANCE_LESSON],
    ["/physics/oscillator/integrators", physics.OSCILLATOR_INTEGRATOR_LESSON],
    ["/physics/collisions", physics.LINE_LESSON],
    ["/physics/collisions/discs", physics.DISCS_LESSON],
    ["/physics/collisions/pi", physics.PI_LESSON],
    ["/physics/orbits", physics.ORBIT_LESSON],
    ["/physics/orbits/integrators", physics.ORBIT_INTEGRATOR_LESSON],
    ["/physics/three-body", physics.FIGURE_EIGHT_LESSON],
    ["/physics/charged-particle", physics.CHARGED_LESSON],
    ["/physics/gas", physics.GAS_LESSON],
    ["/economy/multiplier", economy.MULTIPLIER_LESSON],
    ["/economy/ad-as", economy.AD_AS_LESSON],
    ["/economy/solow", economy.SOLOW_LESSON],
    ["/economy/nk3", economy.NK3_LESSON],
    ["/economy/nk3/impulse-responses", economy.IMPULSE_LESSON],
    ["/economy/nk3/schools", economy.SCHOOLS_LESSON],
    ["/economy/nk3/monte-carlo", economy.MONTE_CARLO_LESSON],
    ["/economy/nk3/sensitivity", economy.SENSITIVITY_LESSON],
    ["/quant/datasets", quant.DATASETS_LESSON],
    ["/quant/clean", quant.CLEAN_LESSON],
    ["/quant/explore", quant.EXPLORE_LESSON],
    ["/quant/correlation", quant.CORRELATION_LESSON],
    ["/quant/correlation/coverage", quant.CORRELATION_COVERAGE_LESSON],
    ["/quant/regression", quant.REGRESSION_LESSON],
    ["/quant/regression/coverage", quant.REGRESSION_COVERAGE_LESSON],
    ["/quant/series", quant.SERIES_LESSON],
    ["/quant/forecast", quant.FORECAST_LESSON],
    ["/quant/forecast/coverage", quant.FORECAST_COVERAGE_LESSON],
    ["/quant/backtest", quant.BACKTEST_LESSON],
    ["/quant/backtest/out-of-sample", quant.OUT_OF_SAMPLE_LESSON],
    ["/quant/backtest/sharpe-coverage", quant.SHARPE_COVERAGE_LESSON],
    ["/quant/overfitting", quant.OVERFITTING_LESSON],
  ] as [string, LessonPlan<never>, (string | RegExp)?][]
).map(([path, plan, tab]) => ({ path, tab, steps: plan.steps as readonly LessonStep<never>[] }));

/** Every unit a setting can be shown in. */
const UNITS = Object.values(units).flatMap((u) => (Array.isArray(u) ? (u as units.Unit[]) : []));

/** Gives the setting a step asks for a value, the way its control takes it. */
async function put(page: Page, value: string) {
  const asked = page.locator(".asked");
  if (await asked.locator(".recipe-editor").count()) {
    // Cleaning steps go in through the editor's own box for a written recipe.
    const json = asked.getByRole("textbox", { name: "Recipe JSON" });
    if (!(await json.isVisible())) await asked.getByText("Recipe as JSON").click();
    // The box fills itself just after it opens, over anything typed before that.
    await expect(json).not.toHaveValue("");
    await json.fill(value);
    await asked.getByRole("button", { name: "Load JSON" }).click();
    return;
  }
  const tick = asked.locator("input[type=checkbox]");
  if (await tick.count()) {
    await tick.setChecked(value === "yes");
    return;
  }
  const box = asked.locator("input:not([type=range]), select:not(.unit-choice), textarea");
  const field = (await box.count()) ? box : asked.locator("input[type=range]");
  await expect(field).toHaveCount(1);
  // A setting with units is typed in the one on screen.
  const unit = asked.locator(".unit-choice");
  if (await unit.count()) {
    const label = await unit.inputValue();
    value = String(
      units.inUnit(
        Number(value),
        UNITS.find((u) => u.label === label)!,
      ),
    );
  }
  if ((await field.evaluate((e) => e.tagName)) === "SELECT") {
    await field.selectOption(value);
    // A table of data shows as chosen once it has loaded.
    await expect(field).toHaveValue(value);
  } else await field.fill(value);
}

/** A sweep works for several seconds, and longer when other runs share the server. */
const RUNS = { timeout: 30_000 };

for (const { path, tab, steps } of LESSONS)
  test(`the lesson of ${path}${tab ? ` (${tab})` : ""} answers every step it sets`, async ({
    page,
  }, info) => {
    test.slow();
    const told: string[] = [];
    await page.goto(path);
    const lesson = page.locator(".lesson");
    const reply = page.locator(".lesson-reply");
    const run = page.locator(".lesson-run, .bench-run .run-bar > button").first();
    if (tab)
      await page.getByRole("group", { name: "Case" }).getByRole("button", { name: tab }).click();
    await page.getByRole("button", { name: "Show me how it works" }).click();
    for (const [i, step] of steps.entries()) {
      await expect(lesson).toContainText(`Step ${i + 1} of ${steps.length}`);
      // The step's own run is in: nothing says that the results belong to other settings.
      await expect(run).toBeEnabled(RUNS);
      await expect(page.locator(".stale")).toHaveCount(0);
      await expect(page.locator(".field-error, .api-error")).toHaveCount(0);
      await expect(reply).toBeEmpty();
      told.push(`${step.title}\n  ${await lesson.locator("p").nth(1).textContent()}`);
      told.push(`  > ${step.ask}`);

      await put(page, step.to);
      await run.click();
      await expect(reply).not.toBeEmpty(RUNS);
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
