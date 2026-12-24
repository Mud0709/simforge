"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useLayoutEffect, useRef, useState, ViewTransition } from "react";

/** Links that open a page by its question tag the click with this, so only they carry it over. */
export const OPEN_QUESTION = "open-question";
/** The same for a lab's drawing, from its card to its own page. */
export const OPEN_LAB = "open-lab";

/** Set while the browser handles Back or Forward to a page it has ready. */
let wentBack = false;
if (typeof window !== "undefined") {
  // One listener for the whole visit, and `capture` so that it runs before Next's own, which swaps
  // the page. The flag is dropped straight after: a move within a page swaps nothing, and a page that
  // has to be fetched first arrives with React's animation.
  window.addEventListener(
    "popstate",
    (e: PopStateEvent) => {
      // Safari draws its own slide for a swipe back; a second animation would flash.
      wentBack = !(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
      setTimeout(() => (wentBack = false), 0);
    },
    { capture: true },
  );
}

/**
 * Goes round everything a page draws, so that it rises into place as the old page fades out.
 * `ModelPage` and `LabIndex` bring it; any other page adds its own. It belongs in the page, not in
 * a layout: a layout that swapped it would also drop what the layout keeps, such as a data file
 * someone has opened. The new page loads underneath from the start, so its results do not wait for the
 * animation. The timings, and what reduced motion turns off, are in globals.css ("Moving between
 * pages").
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

  // React leaves the browser's Back and Forward buttons unanimated, so they get a plain fade.
  useLayoutEffect(() => {
    if (!wentBack) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    page.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180,
      easing: "ease-out",
    });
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

/** Glides from where it was on the old page to its place on the new one. */
function Carried({ name, on, children }: { name: string; on: string; children: ReactNode }) {
  return (
    <ViewTransition name={name} share={{ [on]: "carried", default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}

/** A page's question, in a list or under the page's title. `children` is one element. */
export function CarriedQuestion({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Carried name={`question${href.replaceAll("/", "-")}`} on={OPEN_QUESTION}>
      {children}
    </Carried>
  );
}

/** The question under a model page's title. */
export function PageQuestion({ children }: { children: ReactNode }) {
  return (
    <CarriedQuestion href={usePathname() ?? ""}>
      <p>{children}</p>
    </CarriedQuestion>
  );
}

/** A lab's drawing, on its card or at the top of its page. */
export function CarriedFigure({ lab, children }: { lab: string; children: ReactNode }) {
  return (
    <Carried name={`figure-${lab}`} on={OPEN_LAB}>
      <div className="carried-figure">{children}</div>
    </Carried>
  );
}
