/** P13: a ball let go in a fluid, with its three forces, while the fluid streams past it. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, SOFT, px } from "../animation/stage";
import { Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.fluid"];

export function FluidScene({ run: { result: r, lines } }: { run: R }) {
  const drag = lines.find((l) => l.id === "drag")!;
  const tracks = useMemo(() => [{ t: drag.x }], [drag.x]);
  const largest = Math.max(r.weight, r.buoyancy);
  const way = r.direction === "rises" ? -1 : r.direction === "sinks" ? 1 : 0; // down is 1
  const end = drag.x.at(-1)!;
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau, index: i }) => {
        // How far it has gone, as a share of the whole run at its terminal speed.
        const settled = r.time_constant / end;
        const gone = tau / end + settled * Math.expm1(-tau / r.time_constant);
        return (
          <Stage
            label={
              way === 0
                ? "A ball that stays where it is in a fluid"
                : `A ball that ${r.direction} through a fluid, with the forces on it`
            }
            note="The view moves along with the ball. The arrows are to scale; the size of the ball and the distance it moves are not."
          >
            {(W, H) => {
              const [x, y, ball] = [W * 0.5, H / 2, Math.min(30, H * 0.09)];
              const scale = (H / 2 - ball - 26) / largest;
              const dragging = drag.y[i]! * scale;
              // Specks of dust in the fluid, spread evenly but not in rows.
              const specks = Array.from({ length: 46 }, (_, k) => {
                const speckY = ((((k * 0.618) % 1) - way * gone * 2.2) % 1) + 1;
                return [px(((k + 0.5) / 46) * W), px((speckY % 1) * H)] as const;
              });
              // Weight down, buoyancy up, drag against the motion and beside the force it helps.
              const from = way > 0 ? y - ball : y + ball;
              return (
                <>
                  <rect width={W} height={H} fill={COLOURS.blue} fillOpacity={0.1} />
                  {specks.map(([sx, sy], k) => (
                    <circle key={k} cx={sx} cy={sy} r={2.5} fill={SOFT} fillOpacity={0.6} />
                  ))}
                  <circle cx={x} cy={y} r={ball} fill={COLOURS.grey} stroke={INK} strokeWidth={2} />
                  <Arrow
                    from={[x, y + ball]}
                    to={[x, y + ball + r.weight * scale]}
                    colour={COLOURS.purple}
                    width={4}
                  />
                  <Arrow
                    from={[x, y - ball]}
                    to={[x, y - ball - r.buoyancy * scale]}
                    colour={COLOURS.green}
                    width={4}
                  />
                  <Arrow
                    from={[x + 26, from]}
                    to={[x + 26, from - way * dragging]}
                    colour={COLOURS.orange}
                    width={4}
                  />
                  <Label x={x - 12} y={y + ball + 22} anchor="end" colour={COLOURS.purple}>
                    Weight
                  </Label>
                  <Label x={x - 12} y={y - ball - 14} anchor="end" colour={COLOURS.green}>
                    Buoyancy
                  </Label>
                  {dragging > 5 && (
                    <Label
                      x={x + 40}
                      y={px(from - way * 16 + 5)}
                      anchor="start"
                      colour={COLOURS.orange}
                    >
                      Drag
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
