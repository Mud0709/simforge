import { useEffect, useRef } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { isStartingRun } from "@/lib/starting/starting";

/**
 * Settings can sit a screen away from the answer, most of all on a phone. When someone's run
 * arrives and its answer is out of view, scroll to `ref`; the run a page opens on moves nothing.
 */
export function useShowAnswer<T extends HTMLElement>(run: ModelResponse | null) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!run || isStartingRun(run) || !ref.current) return;
    const answer = ref.current.querySelector(".what-happened") ?? ref.current;
    const { top, bottom } = answer.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView?.({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [run]);
  return ref;
}
