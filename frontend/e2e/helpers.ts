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

/**
 * Textbook lab pages (Phase 7.2): type exact numbers in the "every input as a number" box,
 * opening it first. Live numbers in the prose are sliders with the same names, so the boxes
 * are found by role.
 */
export async function fillExact(page: Page, inputs: Record<string, string>): Promise<void> {
  const box = page.locator("details.tb-details");
  if ((await box.getAttribute("open")) === null) await box.locator("summary").click();
  for (const [label, value] of Object.entries(inputs)) {
    await box.getByRole("textbox", { name: new RegExp(`^${label}`) }).fill(value);
  }
}

/**
 * Run the typed numbers (unsaved), then keep the run, as a reader would; returns the saved
 * run's id. "Keep this run" is enabled only once the run for these inputs is on screen.
 */
export async function runAndKeep(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Run with these numbers" }).click();
  await page.getByRole("button", { name: "Keep this run" }).click();
  const status = page.getByRole("status").filter({ hasText: /, saved\./ });
  await expect(status).toBeAttached();
  return (await status.textContent())!.match(/Showing run ([0-9a-f-]+)/)![1]!;
}
