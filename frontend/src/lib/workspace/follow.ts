/** How a chart follows the picture above it: which point of the chart is the moment on screen. */
import type { Follow } from "@/components/Playhead";
import { sampleIndexAt } from "@/lib/animation/timeline";

/** For a chart against time in seconds: the animation's own clock. */
export const followTime: Follow = ({ tau }) => ({ x: tau });

/** For a path (y against x): the body's own sample at the moment on screen. */
export const followPath =
  (t: readonly number[], x: readonly number[], y: readonly number[]): Follow =>
  ({ tau }) => {
    const i = sampleIndexAt(t, tau);
    return { x: x[i] as number, y: y[i] as number };
  };
