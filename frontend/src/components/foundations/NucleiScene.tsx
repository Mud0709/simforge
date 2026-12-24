/** P15: dots that change as time passes: counts a minute, or the nuclei of a decay chain. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { px } from "../animation/stage";
import { Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.background"];
const DOTS = 500;
/** Every dot's turn to change: a shuffle that is the same each time. */
const TURN = (() => {
  const turns = Array.from({ length: DOTS }, (_, i) => i / DOTS);
  let seed = 1;
  for (let i = DOTS - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [turns[i], turns[j]] = [turns[j]!, turns[i]!];
  }
  return turns;
})();

export function NucleiScene({ run }: { run: R }) {
  const line = (id: string) => run.lines.find((l) => l.id === id)!;
  const chain = run.parameters.kind === "chain";
  const first = line(chain ? "parent" : "source");
  const tracks = useMemo(() => [{ t: first.x }], [first.x]);
  const say = (i: number) => `${Number(first.x[i]!.toPrecision(3))} min`;
  return (
    <AnimationPlayer tracks={tracks} unit="min" say={say}>
      {({ index: i }) => {
        // The two shares that are drawn: what is left of the first kind, then the second kind.
        const whole = chain
          ? run.parameters.nuclei!
          : run.parameters.source_rate! + run.parameters.background_rate!;
        const one = first.y[i]! / whole;
        const two = chain
          ? line("daughter").y[i]! / whole
          : run.parameters.background_rate! / whole;
        const kinds = chain
          ? [
              { name: "Parent", colour: COLOURS.orange, has: (u: number) => u < one },
              {
                name: "Daughter",
                colour: COLOURS.blue,
                has: (u: number) => u >= one && u < one + two,
              },
              { name: "Stable", colour: COLOURS.grey, has: (u: number) => u >= one + two },
            ]
          : [
              { name: "From the source", colour: COLOURS.orange, has: (u: number) => u < one },
              { name: "Background", colour: COLOURS.grey, has: (u: number) => u >= 1 - two },
            ];
        return (
          <Stage
            label={
              chain
                ? "Nuclei changing from parent to daughter to stable"
                : "The counts of each minute, from the source and from the background"
            }
            note={
              chain
                ? "Each dot stands for 1 in 500 of the nuclei. Which one decays next is up to chance; the shares are the averages."
                : "Each dot is 1 in 500 of the first minute's counts. A detector can't tell the two colours apart."
            }
          >
            {(W, H) => {
              const [left, top, wide, tall] = [16, 44, W - 32, H - 58];
              const columns = Math.ceil(Math.sqrt((DOTS * wide) / tall));
              const step = Math.min(wide / columns, tall / Math.ceil(DOTS / columns));
              const spot = (k: number) =>
                `M${px(left + ((k % columns) + 0.5) * step)} ${px(top + (Math.floor(k / columns) + 0.5) * step)}h0`;
              return (
                <>
                  {kinds.map(({ name, colour, has }, k) => (
                    <g key={name}>
                      <path
                        d={TURN.flatMap((u, d) => (has(u) ? [spot(d)] : [])).join("")}
                        stroke={colour}
                        strokeWidth={px(step * 0.7)}
                        strokeLinecap="round"
                        data-testid={`dots-${k}`}
                      />
                      <circle
                        cx={left + 8 + (k * Math.min(wide, 480)) / kinds.length}
                        cy={22}
                        r={6}
                        fill={colour}
                      />
                      <Label
                        x={left + 20 + (k * Math.min(wide, 480)) / kinds.length}
                        y={27}
                        anchor="start"
                      >
                        {name}
                      </Label>
                    </g>
                  ))}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
