import { stillPlease } from "./journey";

/**
 * A graph's first appearance: its lines and bars are uncovered from left to right. The finished
 * graph is there from the first moment and only a cover moves, so no value between is made up.
 */
export function drawIn(chart: HTMLElement) {
  if (stillPlease()) return;
  // Measured from the whole drawing: a flat line has no height of its own to measure from.
  const cover = (right: string) => ({ clipPath: `inset(-99px ${right} -99px -99px) view-box` });
  chart
    .querySelectorAll<SVGElement>(".cartesianlayer :is(.scatterlayer, .barlayer)")
    .forEach((layer) =>
      layer.animate?.([cover("100%"), cover("-99px")], {
        duration: 700,
        easing: "cubic-bezier(0.45, 0, 0.2, 1)",
      }),
    );
}
