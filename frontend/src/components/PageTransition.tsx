"use client";

import { type ReactNode, useLayoutEffect, useRef, useState, ViewTransition } from "react";

import { pageDrawn, watchClicks } from "@/lib/motion/journey";

if (typeof window !== "undefined") watchClicks();

/**
 * Goes round everything a page draws. The old page fades as the new one's pieces rise into place,
 * and what was clicked grows into the simulator (`lib/motion/journey.ts`; the look is in
 * app/motion.css). `ModelPage` and `LabIndex` bring it; any other page adds its own. It belongs in
 * the page, not in a layout: a layout that swapped it would also drop what the layout keeps, such
 * as a data file someone has opened. The new page loads underneath from the start, so its results
 * do not wait for the animation.
 */
export function PageTransition({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const page = useRef<HTMLDivElement>(null);
  const [, startWork] = useState(0);

  // Before the browser takes its picture of the new page. React leaves Back and Forward out of its
  // transitions; there the pieces rising are the whole animation.
  useLayoutEffect(() => {
    if (page.current) pageDrawn(page.current);
  }, []);

  return (
    <ViewTransition
      enter="page"
      exit="page"
      default="none"
      // React holds a page's effects (loading its first result) until the animation is over,
      // unless something updates. This update lets them start at once.
      onEnter={() => startWork((n) => n + 1)}
    >
      <div ref={page} className={`page ${className}`.trim()}>
        {children}
      </div>
    </ViewTransition>
  );
}
