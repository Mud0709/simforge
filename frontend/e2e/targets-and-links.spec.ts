import { type Page, expect, test } from "@playwright/test";

import { runSaved } from "./helpers";

/**
 * Targets, links that carry settings, and "measure it, then graph it". The numbers are worked out
 * by hand: 6 m/s at −2 m/s² turns at 3 s, and T² = (4π²/g)L.
 */
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const KINEMATICS = "/foundations/physics/kinematics";
const run = (page: Page) =>
  page.getByRole("button", { name: /^(Run|Run model|Run simulation|Launch)$/ }).first();
const target = (page: Page) => page.getByRole("region", { name: /^Target / });

/** Presses a copy button and returns the address it copied, as a path of this site. */
async function copied(page: Page, name: string) {
  await page.getByRole("button", { name }).click();
  await expect(page.getByText("Link copied.")).toBeVisible();
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  return url.pathname + url.search;
}

const setupLink = (model: string, inputs: unknown) =>
  Buffer.from(JSON.stringify([model, inputs])).toString("base64url");

test("a run's link opens the same settings for someone else, who presses Run", async ({
  page,
  browser,
}) => {
  await page.goto(KINEMATICS);
  await page.getByRole("textbox", { name: /Initial velocity/ }).fill("7");
  await runSaved(page, run(page));
  const link = await copied(page, "Copy link to this setup");

  // Another browser: nothing saved, nothing shared but the address.
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(new URL(link, page.url()).href);
  await expect(friend.getByText("A link filled in these settings")).toBeVisible();
  await expect(friend.getByRole("textbox", { name: /Initial velocity/ })).toHaveValue("7");
  await runSaved(friend, run(friend));
  // 7 × 5 − 25 = 10 m after 5 s.
  await expect(friend.getByRole("region", { name: "Key numbers" })).toContainText("10 m");
  await friend.reload();
  await expect(friend.getByRole("textbox", { name: /Initial velocity/ })).toHaveValue("7");
});

test("a link never carries on what an earlier link left", async ({ page }) => {
  const line = (u: number) =>
    `${KINEMATICS}?setup=${setupLink("physics.foundations.kinematics", { setup: { kind: "line", u, a: -2, duration: 5 } })}`;
  await page.goto(line(8));
  const u = page.getByRole("textbox", { name: /Initial velocity/ });
  await expect(u).toHaveValue("8");
  await runSaved(page, run(page));
  await page.goto(line(9));
  await expect(u).toHaveValue("9");
});

test("a damaged link, or one for another page, opens the page as usual and says so", async ({
  page,
}) => {
  await page.goto(`${KINEMATICS}?setup=%25%25`);
  await expect(page.getByRole("alert").filter({ hasText: "This link is damaged" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Initial velocity/ })).toHaveValue("4");
  const other = setupLink("physics.collisions.pi", { digits: 2, speed: 1 });
  await page.goto(`${KINEMATICS}?setup=${other}`);
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "This link is for the Collisions that count π page" }),
  ).toBeVisible();
});

test("settings of the wrong kind in a link can't break a page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cases: [string, string, unknown][] = [
    [KINEMATICS, "physics.foundations.kinematics", { setup: { kind: "nonsense", u: [1] } }],
    [KINEMATICS, "physics.foundations.kinematics", { setup: null }],
    ["/physics/projectile", "physics.projectile", { parameters: { initial_speed: { a: 1 } } }],
    ["/physics/projectile", "physics.projectile", {}],
    ["/physics/collisions", "physics.collisions.line", { blocks: "none" }],
    ["/physics/collisions/discs", "physics.collisions.discs", { discs: [null, 3] }],
    ["/foundations/physics/circuits", "physics.foundations.circuits", { layout: 7, emf: "<b>" }],
    ["/foundations/physics/graphing", "physics.foundations.graphing", { points: [null] }],
    ["/economy/solow", "economy.solow", { parameters: [] }],
    ["/economy/ad-as", "economy.ad_as", { shocks: [{}], parameters: {} }],
  ];
  for (const [at, model, inputs] of cases) {
    await page.goto(`${at}?setup=${setupLink(model, inputs)}`);
    await expect(
      page.getByText(/A link filled in these settings|This link is damaged/),
      `${model} ${JSON.stringify(inputs)}`,
    ).toBeVisible();
    await expect(run(page)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the opening picture never passes for the result of a link's settings", async ({ page }) => {
  // These pages build their form anew for a link, so the opening run arrives after the settings.
  const cases: [string, string, (inputs: never) => void][] = [
    [
      "/physics/collisions",
      "physics.collisions.line",
      (i: { blocks: { mass: number }[] }) => (i.blocks[0]!.mass = 7.5),
    ],
    [
      "/physics/collisions/discs",
      "physics.collisions.discs",
      (i: { discs: { mass: number }[] }) => (i.discs[0]!.mass = 1.7),
    ],
    [
      "/physics/oscillator/resonance",
      "physics.oscillator.resonance_sweep",
      (i: { parameters: { mass: number } }) => (i.parameters.mass = 1.7),
    ],
    [
      "/physics/projectile/quadratic-drag/best-angle",
      "physics.projectile.quadratic_angle_sweep",
      (i: { parameters: { initial_speed: number } }) => (i.parameters.initial_speed = 33),
    ],
  ];
  for (const [at, model, change] of cases) {
    const inputs = (await (await page.request.get(`/starting/${model}.json`)).json()).request;
    change(inputs as never);
    await page.goto(`${at}?setup=${setupLink(model, inputs)}`);
    await expect(page.getByText("A link filled in these settings")).toBeVisible();
    await expect(
      page.getByText(/^The inputs have changed since|^This sweep is for earlier/).first(),
      model,
    ).toBeVisible();
  }
});

test("a link that breaks off halfway leaves none of its settings behind", async ({ page }) => {
  const at = "/economy/multiplier";
  await page.goto(at);
  const first = page.getByRole("form").getByRole("textbox").first();
  const usual = await first.inputValue();
  const file = await page.request.get("/starting/economy.multiplier.json");
  const { parameters } = (await file.json()).request;
  const odd = Object.fromEntries(Object.keys(parameters).map((k) => [k, 0.123]));
  // No shocks: the page fails on them after it has filled in the parameters.
  await page.goto(`${at}?setup=${setupLink("economy.multiplier", { parameters: odd })}`);
  await expect(page.getByRole("alert").filter({ hasText: "This link is damaged" })).toBeVisible();
  await expect(first).toHaveValue(usual);
});

test("runs that a lesson makes are not tries at the target", async ({ page }) => {
  await page.goto(KINEMATICS);
  await expect(target(page)).toContainText("Each run is one try.");
  await page.getByRole("button", { name: "Show me how it works" }).click();
  const next = page.getByRole("button", { name: "Next step" });
  await next.click(); // it waits while the step's own run is on its way
  await next.click();
  await expect(next).toBeEnabled();
  await page.getByRole("button", { name: "Leave the lesson" }).click();
  await expect(target(page)).toContainText("Each run is one try.");
});

test("a target says how far off a run is, counts the tries and knows a hit", async ({ page }) => {
  await page.goto(KINEMATICS);
  await expect(target(page)).toContainText("Each run is one try");
  const u = page.getByRole("textbox", { name: /Initial velocity/ });
  await u.fill("5");
  await runSaved(page, run(page));
  await expect(target(page)).toContainText("the turning time is 2.5 s, 0.5 s too early. 1 try");
  await u.fill("6");
  await runSaved(page, run(page));
  await expect(target(page)).toContainText("You hit it on try 2.");
  await page.getByRole("button", { name: "Next target" }).click();
  await expect(target(page)).toContainText("Each run is one try");
});

test("a target's link opens that target without its answer, and plants its flag", async ({
  page,
}) => {
  await page.goto("/physics/projectile");
  await page.getByRole("button", { name: "Another target" }).click();
  const link = await copied(page, "Send this target to a friend");
  expect(link).toBe("/physics/projectile?target=flag-high");
  await page.goto(link);
  await expect(target(page)).toContainText("at least 12 m high");
  await expect(page.getByTestId("target-flag")).toBeVisible();
  // The right place, reached by changing the speed instead of the angle.
  await page.getByRole("textbox", { name: /Launch angle/ }).fill("58");
  await runSaved(page, run(page));
  await expect(target(page)).toContainText("You hit it on your first try.");
});

test("timed swings become points, and the graph gives g back", async ({ page }) => {
  await page.goto("/physics/pendulum");
  await page.getByRole("textbox", { name: /angle/i }).first().fill("5");
  const card = page.getByRole("region", { name: "Measure it, then graph it" });
  for (const length of ["0.5", "1", "1.5", "2"]) {
    await page.getByRole("textbox", { name: /Rod length/ }).fill(length);
    await runSaved(page, run(page));
    await card.getByRole("button", { name: /Time 10 swings/ }).click();
  }
  await expect(card.getByRole("row")).toHaveCount(5);
  await card.getByRole("link", { name: "Send to the graph" }).click();
  await expect(page).toHaveURL(/graphing\?setup=/);
  await expect(page.getByLabel(/Points: one per line/)).toHaveValue(/^0\.5, /);
  const [answer] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/graphing/simulate")),
    run(page).click(),
  ]);
  const { result } = (await answer.json()) as { result: { least_squares: { gradient: number } } };
  // T² moves by about 0.03 s² per point, over lengths 1.5 m apart: g is right to a few per cent.
  const g = (4 * Math.PI ** 2) / result.least_squares.gradient;
  expect(Math.abs(g - 9.81)).toBeLessThan(0.8);
});
