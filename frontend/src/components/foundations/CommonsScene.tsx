/** E11: the shared sea, year by year: how many fish are left and how many boats come for them. */
import { COLOURS, whole } from "@/lib/foundations/kit/build";
import { unsettled } from "@/lib/foundations/kit/commons";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px } from "../animation/stage";
import { Label, Stage } from "./Stage";

type R = KitResponses["economy.foundations.commons"];
const FISH = 100;
const MOST_BOATS = 40;
/** A steady but irregular place for every fish: steps of the golden ratio, and of another one. */
const PLACES = Array.from({ length: FISH }, (_, i) => [
  (0.5 + i * 0.7548776662) % 1,
  (0.5 + i * 0.5698402909) % 1,
]) as [number, number][];

/** One drawn boat stands for this many, so that no more than 40 have to fit. */
export const boatsEach = (most: number) => {
  let each = 1;
  for (const next of [2, 5, 10, 20, 50]) if (most / each > MOST_BOATS) each = next;
  while (most / each > MOST_BOATS) each *= 10;
  return each;
};

export function CommonsScene({ run }: { run: R }) {
  const fish = run.lines.find((l) => l.id === "fish")!;
  const boats = run.lines.find((l) => l.id === "boats")!;
  const tracks = [{ t: fish.x }];
  const full = run.parameters.fish_at_first!;
  const each = boatsEach(Math.max(...boats.y));
  return (
    <AnimationPlayer tracks={tracks} unit="years" say={(i) => `year ${Math.floor(fish.x[i]!)}`}>
      {({ index: i, read }) => {
        // Year by year in words, so that they can be read while the picture plays.
        const year = Math.floor(fish.x[read.index]!);
        const at = fish.x.findIndex((t) => t >= year);
        return (
          <Stage
            label="Boats on the water and the fish that are left under them"
            live={`Year ${year}: ${whole(Math.round(boats.y[at]!))} boats and ${whole(Math.round(fish.y[at]!))} t of fish.`}
            note={`Each fish stands for 1% of the ${whole(full)} t there would be without fishing${each > 1 ? `, and each boat for ${each}` : ""}.${unsettled(run) ? ` Later it settles at ${whole(run.result.settled.boats)} boats and ${whole(run.result.settled.fish)} t.` : ""}`}
          >
            {(W, H) => {
              const surface = 0.34 * H;
              const left = Math.round((FISH * fish.y[i]!) / full);
              const shown = Math.round(boats.y[i]! / each);
              const across = Math.min(20, Math.max(8, Math.floor(W / 44)));
              const gap = (W - 24) / across;
              const size = Math.min(1, gap / 44);
              return (
                <>
                  <rect
                    y={surface}
                    width={W}
                    height={H - surface}
                    fill={COLOURS.blue}
                    opacity={0.12}
                  />
                  <line
                    x1={0}
                    x2={W}
                    y1={surface}
                    y2={surface}
                    stroke={COLOURS.blue}
                    strokeWidth={2}
                  />
                  <g data-testid="boats">
                    {Array.from({ length: Math.min(shown, MOST_BOATS) }, (_, k) => {
                      const row = Math.floor(k / across);
                      const x = 12 + ((k % across) + 0.5) * gap;
                      const y = surface - 3 - row * 26 * size;
                      return (
                        <path
                          key={k}
                          transform={`translate(${px(x)} ${px(y)}) scale(${px(size)})`}
                          d="M-16-7H16L10 3H-10ZM-1-8V-21L11-9Z"
                          fill={COLOURS.orange}
                          stroke="var(--field)"
                        />
                      );
                    })}
                  </g>
                  <g data-testid="fish">
                    {PLACES.slice(0, left).map(([u, v], k) => {
                      // Each fish swims to and fro about its own place.
                      const sway = 9 * Math.sin(fish.x[i]! * 0.9 + k);
                      const back = Math.cos(fish.x[i]! * 0.9 + k) < 0;
                      const x = 22 + u * (W - 44) + sway;
                      const y = surface + 20 + v * (H - surface - 34);
                      return (
                        <path
                          key={k}
                          transform={`translate(${px(x)} ${px(y)})${back ? " scale(-1 1)" : ""}`}
                          d="M9 0Q1-7-6 0L-11-4V4L-6 0Q1 7 9 0Z"
                          fill={COLOURS.blue}
                        />
                      );
                    })}
                  </g>
                  {left === 0 && (
                    <Label x={W / 2} y={(surface + H) / 2} colour={INK}>
                      Less than 1 fish in 100 is left
                    </Label>
                  )}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
