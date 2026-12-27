/** What a screen reader gets of an element: `Maths` draws each formula a second time, hidden from it. */
export function typed(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('.maths > [aria-hidden="true"]').forEach((drawn) => drawn.remove());
  return copy.textContent ?? "";
}
