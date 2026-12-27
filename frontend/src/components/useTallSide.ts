import { type RefObject, useLayoutEffect } from "react";

const EDGE = 14;

/**
 * Keeps the settings beside the picture as the page scrolls. A form taller than the window sticks
 * by its lower edge, so the page scrolls through all of it and no box scrolls inside the page.
 */
export function useTallSide(page: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = page.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const side = () =>
      el.querySelector<HTMLElement>(":scope > :is(.ws-side, .ws-parameters, .bench-controls)");
    const place = () => {
      const height = side()?.offsetHeight ?? 0;
      const top = Math.min(EDGE, window.innerHeight - height - EDGE);
      el.style.setProperty("--side-top", `${top}px`);
    };
    place();
    const sizes = new ResizeObserver(place);
    const box = side();
    if (box) sizes.observe(box);
    window.addEventListener("resize", place);
    return () => {
      sizes.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [page]);
}
