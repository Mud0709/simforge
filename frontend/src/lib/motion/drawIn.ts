import { stillPlease } from "./journey";

/**
 * A graph's first appearance: its lines and bars are uncovered from left to right. The finished
 * graph is there from the first moment and only a cover moves, so no value between is made up.
 */
export function drawIn(chart: HTMLElement) {
  if (stillPlease()) return;
  chart.querySelectorAll<SVGElement>(".cartesianlayer .plot > g").forEach((layer) =>
    layer.animate?.([{ clipPath: "inset(-20% 100% -20% -5%)" }, { clipPath: "inset(-20% -5%)" }], {
      duration: 700,
      easing: "cubic-bezier(0.45, 0, 0.2, 1)",
    }),
  );
}
