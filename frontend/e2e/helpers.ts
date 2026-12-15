import { type Locator, type Page, expect } from "@playwright/test";

/** The id of the run just shown, read from the workspace's status line. */
export async function shownRunId(page: Page): Promise<string> {
  const status = page.getByRole("status").filter({ hasText: "Showing run" });
  await expect(status).toBeAttached();
  return (await status.textContent())!.match(/Showing run ([0-9a-f-]+)/)![1]!;
}

/** This run's row in the experiment log. E2E tests share one database and run in parallel,
 *  so a test must find its own run by id, never "the newest row". */
export function logRow(page: Page, runId: string): Locator {
  return page.getByRole("row").filter({ has: page.locator(`code[title="${runId}"]`) });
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
