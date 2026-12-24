import { flushSync } from "react-dom";

const label = (b: Element) => b.getAttribute("aria-label") ?? b.textContent ?? "";

/**
 * Removing a row takes its button away, and the keyboard focus with it: the next Tab would start
 * again at the top of the page. So focus the row that took its place, or the last one left, or
 * the button that adds a row.
 */
export function removeRow(button: HTMLElement, remove: () => void) {
  const form = button.closest("form") ?? button.closest("section") ?? document.body;
  // "Remove shock 2" and "Remove step 1" are different lists, should one form hold both.
  const kind = label(button).replace(/\s*\d+.*$/, "");
  const buttons = (starts: string) =>
    [...form.querySelectorAll("button")].filter((b) => !b.disabled && label(b).startsWith(starts));
  const at = buttons(kind).indexOf(button as HTMLButtonElement);
  flushSync(remove);
  const left = buttons(kind);
  (left[Math.min(at, left.length - 1)] ?? buttons("Add")[0])?.focus();
}
