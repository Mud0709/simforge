import { type RefObject, useEffect, useRef, useState } from "react";

export interface Size {
  width: number;
  height: number;
}

/**
 * The drawn size of an element in CSS pixels, so a picture can use the space it has and keep its
 * text readable on a phone. Starts from `initial` (also what a server render or a browser
 * without ResizeObserver uses).
 */
export function useSize<T extends Element>(initial: Size): [RefObject<T | null>, Size] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      if (box && box.width > 0 && box.height > 0)
        setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [ref, size];
}
