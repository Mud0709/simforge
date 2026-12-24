"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";

import { cancelRunsElsewhere } from "@/lib/api/running";
import { forgetOtherPages } from "@/lib/runs/keptRun";
import { replayEarly } from "@/lib/early";

/** A wide table's own name: its caption, or else the nearest heading above it. */
function nameOf(box: Element): string {
  const caption = box.querySelector("caption")?.textContent?.trim();
  if (caption) return caption;
  const above = [...document.querySelectorAll("main :is(h1, h2, h3, h4, summary)")].filter(
    (h) => h.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  return above.at(-1)?.textContent?.trim() || "Table";
}

/**
 * A table wider than its box scrolls sideways. A mouse can drag it; the arrow keys only can once
 * the box itself takes the focus, which some browsers never allow on their own. A table that
 * fits is left out, so Tab does not stop at it for nothing.
 */
export function markScrollBoxes() {
  document.querySelectorAll<HTMLElement>("main .table-scroll").forEach((box) => {
    const scrolls =
      box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;
    if (scrolls === box.hasAttribute("tabindex")) return;
    if (scrolls) {
      box.tabIndex = 0;
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", `${nameOf(box)} (scrolls sideways)`);
    } else {
      ["tabindex", "role", "aria-label"].forEach((a) => box.removeAttribute(a));
    }
  });
}

/** After a refused submit, the first setting that needs changing gets the focus. */
function focusFirstProblem(e: Event) {
  const form = e.target as HTMLElement;
  // The page marks its own errors while it handles the event, so look one moment later.
  setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
}

/** A new error below the bottom of the window, or above its top, is brought into view. */
function showErrors(changes: MutationRecord[]) {
  for (const node of changes.flatMap((c) => [...c.addedNodes])) {
    if (!(node instanceof HTMLElement)) continue;
    const error = node.matches('[role="alert"]') ? node : node.querySelector('[role="alert"]');
    const box = error?.getBoundingClientRect();
    if (error && box && (box.top < 0 || box.bottom > window.innerHeight)) {
      const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      error.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
      return;
    }
  }
}

/** What every page needs for the keyboard and for leaving it; it draws nothing. */
export function PageKeyboard() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) cancelRunsElsewhere(pathname);
  }, [pathname]);

  // As the page changes, not after: React holds other effects until the page transition is over,
  // and someone can press Back before that.
  useLayoutEffect(forgetOtherPages, [pathname]);

  useEffect(replayEarly, []);

  useEffect(() => {
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(markScrollBoxes);
    };
    soon();
    const main = document.querySelector("main");
    const changes = new MutationObserver((records) => {
      soon();
      showErrors(records);
    });
    if (main) changes.observe(main, { childList: true, subtree: true });
    window.addEventListener("resize", soon);
    // A folded table has no width until it is opened. "toggle" does not bubble, so capture it.
    document.addEventListener("toggle", soon, true);
    document.addEventListener("submit", focusFirstProblem);
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      window.removeEventListener("resize", soon);
      document.removeEventListener("toggle", soon, true);
      document.removeEventListener("submit", focusFirstProblem);
    };
  }, []);
  return null;
}
