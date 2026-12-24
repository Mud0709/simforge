/** Q2: the line turns about the mean point. The squares on its misses are smallest at the best fit. */
import { useMemo } from "react";

import { COLOURS, compact } from "@/lib/foundations/kit/build";
import { roles } from "@/lib/foundations/kit/regression";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { steady } from "@/lib/animation/steady";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { INK, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["quant.foundations.regression"];
const SECONDS = 6;

/** How far the line has turned after a fraction `s` of the film: from flat (0) past the best fit
 *  (1) to 1.6 times its gradient, and back to the best fit, where it stops. */
export const turned = (s: number) => {
  const ease = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;
  return s < 0.6 ? 1.6 * ease(s / 0.6) : 1.6 - 0.6 * ease((s - 0.6) / 0.4);
};

/** The total of the squares on the misses of a line through the mean point. */
export function squares(run: R, gradient: number): number {
  const { x, y } = run.parameters as { x: number[]; y: number[] };
  const { mean_x, mean_y } = run.result;
  const [ks, ws, mk, mw] =
    run.parameters.predict === "y" ? [x, y, mean_x, mean_y] : [y, x, mean_y, mean_x];
  return ks.reduce((sum, k, i) => sum + (ws[i]! - mw - gradient * (k - mk)) ** 2, 0);
}

export function LeastSquaresScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const tracks = useMemo(() => [{ t: evenTimes(SECONDS, 240) }], []);
  const { line, wanted } = roles(run);
  const [xs, ys] = [p.x!, p.y!];
  const byY = p.predict === "y";
  // Room around the data on both axes; a set of equal values sits in the middle.
  const reach = (vs: readonly number[]) => {
    const [a, b] = [Math.min(...vs), Math.max(...vs)];
    const room = (b - a || 1) * 0.12;
    return [a - room, b + room] as const;
  };
  const [x0, x1] = reach(xs);
  const [y0, y1] = reach(ys);
  const smallest = r.n * r.typical_miss ** 2;
  // Below this a total is only the rounding of points that lie on the line.
  const nothing = 1e-12 * squares(run, 0);
  const gradientAt = (tau: number) => line.gradient * turned(tau / SECONDS);
  const totalAt = (tau: number) => {
    const found = squares(run, gradientAt(tau));
    return found > nothing ? found : 0;
  };
  // The line turns towards the best one, so no total is larger than the first.
  const totals = steady([totalAt(0)]);
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau, index, read }) => {
        const gradient = gradientAt(tau);
        const done = index === 240;
        const flat = line.gradient === 0;
        const live = flat ? null : done ? (
          `The best line: the squares add up to ${compact(totalAt(tau))}, the smallest total there is.`
        ) : (
          <>
            The squares on the misses add up to{" "}
            <Reading widest={totals.widest}>{totals.text(totalAt(read.tau))}</Reading>. The best
            line makes this {compact(smallest)}.
          </>
        );
        return (
          <Stage
            label={`A line turning until it fits the points best, for predicting ${wanted}`}
            live={live}
            note={flat ? "The best line is flat." : null}
          >
            {(W, H) => {
              const toX = (v: number) => px(24 + ((v - x0) / (x1 - x0)) * (W - 48));
              const toY = (v: number) => px(H - 14 - ((v - y0) / (y1 - y0)) * (H - 28));
              const fit = (k: number) =>
                (byY ? r.mean_y : r.mean_x) + gradient * (k - (byY ? r.mean_x : r.mean_y));
              const [k0, k1] = byY ? [x0, x1] : [y0, y1];
              const ends = byY
                ? [toX(k0), toY(fit(k0)), toX(k1), toY(fit(k1))]
                : [toX(fit(k0)), toY(k0), toX(fit(k1)), toY(k1)];
              return (
                <>
                  <g fill={COLOURS.orange} fillOpacity={0.22} stroke={COLOURS.orange}>
                    {xs.map((x, i) => {
                      const y = ys[i]!;
                      // A square on the miss. It goes to the right of a vertical miss and below a
                      // level one, or to the other side where it would leave the picture.
                      const [a, b] = byY ? [toY(y), toY(fit(x))] : [toX(x), toX(fit(y))];
                      const side = px(Math.abs(a - b));
                      const [from, edge] = byY ? [toX(x), W] : [toY(y), H];
                      const across = px(from + side > edge && from >= side ? from - side : from);
                      const along = Math.min(a, b);
                      return (
                        <rect
                          key={i}
                          x={byY ? across : along}
                          y={byY ? along : across}
                          width={side}
                          height={side}
                        />
                      );
                    })}
                  </g>
                  <line
                    x1={ends[0]}
                    y1={ends[1]}
                    x2={ends[2]}
                    y2={ends[3]}
                    stroke={byY ? COLOURS.orange : COLOURS.green}
                    strokeWidth={4}
                    data-testid="fit"
                  />
                  <g fill={COLOURS.blue}>
                    {xs.map((x, i) => (
                      <circle key={i} cx={toX(x)} cy={toY(ys[i]!)} r={xs.length > 60 ? 3.5 : 6} />
                    ))}
                  </g>
                  <circle cx={toX(r.mean_x)} cy={toY(r.mean_y)} r={5} fill={INK} />
                  <Label x={toX(r.mean_x)} y={toY(r.mean_y) + 24} size={12}>
                    Mean point
                  </Label>
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
