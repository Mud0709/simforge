import { type Locator, type Page, expect } from "@playwright/test";

/** The id of the run just shown, read from the workspace's status line. */
export async function shownRunId(page: Page): Promise<string> {
  const status = page.getByRole("status").filter({ hasText: "Showing run" });
  await expect(status).toBeAttached();
  return (await status.textContent())!.match(/Showing run ([0-9a-f-]+)/)![1]!;
}

/**
 * Press a run button on a page whose results are not saved, and wait for that run's own answer: a
 * result alone proves nothing, because the page opens on one.
 */
export async function runAndWait(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/api/")),
    button.click(),
  ]);
  await expect(page.getByText("The results are on this page.", { exact: true })).toBeAttached();
}

/**
 * The same for a page whose results are saved: waits until the picture and numbers are the new
 * run's. The long wait is for the server, which slows every solver down while another test's
 * simulation is running.
 */
export async function runSaved(page: Page, button: Locator) {
  const status = page.getByRole("status").filter({ hasText: /^(Showing the run|Run complete)/ });
  const before = (await status.textContent())!;
  await button.click();
  await expect(status).toHaveText(/^Run complete/, { timeout: 30_000 });
  await expect(status).not.toHaveText(before);
}

/** This run's row in the experiment log. E2E tests share one database and run in parallel,
 *  so a test must find its own run by id, never "the newest row". */
export function logRow(page: Page, runId: string): Locator {
  return page.getByRole("row").filter({ has: page.locator(`time[title="Run ${runId}"]`) });
}

/**
 * A link in the main navigation (Phase 7.1): opens its menu first, as a person would. `menu` is
 * the menu's button ("Physics", "Economics", "Quant", "IB Foundations").
 */
export async function navLink(page: Page, menu: string, name: string): Promise<Locator> {
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.locator("summary", { hasText: menu }).click();
  return nav.getByRole("link", { name, exact: true });
}

/** The tabs that switch a page's graphs; none when it has a single graph. */
const graphTabs = (scope: Page | Locator) =>
  scope.getByRole("tablist", { name: "Graphs" }).getByRole("tab");

/** Opens every graph of a page in turn and checks that Plotly drew it: `n` graphs in all. */
export async function drawsGraphs(scope: Page | Locator, n: number) {
  const drawn = scope.locator(".chart");
  await expect(drawn.locator(".main-svg").first()).toBeVisible();
  await expect(graphTabs(scope)).toHaveCount(n === 1 ? 0 : n);
  for (let i = 0; i < n; i++) {
    if (n > 1) await graphTabs(scope).nth(i).click();
    await expect(drawn).toHaveCount(1);
    await expect(drawn.locator(".main-svg").first()).toBeVisible();
  }
}

/** The graph with this title, opening its tab if it is not the one on show. */
export async function showGraph(scope: Page | Locator, title: string | RegExp): Promise<Locator> {
  const graph = scope.getByRole("figure", { name: title });
  await expect(scope.locator(".chart .main-svg").first()).toBeVisible();
  const n = await graphTabs(scope).count();
  for (let i = 0; i < n && (await graph.count()) === 0; i++) await graphTabs(scope).nth(i).click();
  await expect(graph.locator(".main-svg").first()).toBeVisible();
  return graph;
}

/** Opens a folded part of a page by its title, if it is closed. */
export async function unfold(scope: Page | Locator, title: string) {
  const summary = scope.locator("summary", { hasText: title }).first();
  if (!(await summary.evaluate((el) => (el.parentElement as HTMLDetailsElement).open))) {
    await summary.click();
  }
}

/** Stops the animation, which plays by itself after a run, at whatever frame it has reached. */
export async function holdStill(page: Page) {
  const scene = page.getByRole("region", { name: "Animation" });
  await expect(scene.getByRole("slider", { name: "Time" })).toBeVisible();
  const pause = scene.getByRole("button", { name: "Pause" });
  if (await pause.isVisible()) await pause.click();
}
