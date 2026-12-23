/** P2: the block on its slope with every force to scale; it moves with the run's acceleration. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.slope"];

/** Metres of slope from the top of the picture to the bottom. */
const LENGTH = 5;
const TRAVEL = 3;

export function SlopeScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const a = r.acceleration;
  const moving = r.state !== "rests";
  const tracks = useMemo(
    () => [{ t: evenTimes(moving ? Math.sqrt((2 * TRAVEL) / Math.abs(a)) : 1) }],
    [a, moving],
  );
  const angle = (p.slope_angle! * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];

  const draw = (t: number) => {
    const moved = 0.5 * a * t * t;
    // Up the slope counts as positive. The block starts where it has room to move.
    const place = (r.state === "slides_up" ? -TRAVEL / 2 : moving ? TRAVEL / 2 - 0.4 : 0) + moved;
    const note = moving
      ? `After ${whole(t, 2)} s it has moved ${whole(Math.abs(moved), 2)} m and is going at ${whole(Math.abs(a) * t, 2)} m/s. Arrows are to scale.`
      : "The forces balance, so the block stays where it is. Arrows are to scale.";
    return (
      <Stage label="Block on a slope with the forces on it" note={note}>
        {(W, H) => {
          const floor = H - 34;
          const scale = Math.min(
            (W - 40) / (LENGTH * cos + 0.8),
            (floor - 74) / (LENGTH * sin + 0.4),
          );
          const [cx, cy] = [W / 2, floor - (LENGTH / 2) * sin * scale];
          const at = (along: number, out = 0): [number, number] => [
            px(cx + (along * cos - out * sin) * scale),
            px(cy - (along * sin + out * cos) * scale),
          ];
          const [foot, top] = [at(-LENGTH / 2), at(LENGTH / 2)];
          const box = Math.min(0.55, 44 / scale);
          const centre = at(place, box / 2);
          const biggest = Math.max(r.weight, r.normal_force, p.push!, Math.abs(r.friction));
          const reach = Math.min(H * 0.3, W * 0.24) / biggest;
          const push = angle + (p.push_angle! * Math.PI) / 180;
          const forces = [
            { name: "Weight", size: r.weight, dir: [0, 1], colour: COLOURS.purple },
            { name: "Normal", size: r.normal_force, dir: [-sin, -cos], colour: COLOURS.blue },
            {
              name: "Friction",
              size: Math.abs(r.friction),
              dir: r.friction > 0 ? [cos, -sin] : [-cos, sin],
              colour: COLOURS.orange,
            },
            {
              name: "Push",
              size: p.push!,
              dir: [Math.cos(push), -Math.sin(push)],
              colour: COLOURS.green,
            },
          ].filter((f) => f.size > 0.005 * biggest);
          const ground = `${foot[0]},${foot[1]} ${top[0]},${top[1]} ${top[0]},${floor} ${foot[0]},${floor}`;
          return (
            <>
              <rect y={floor} width={W} height={H - floor} fill="var(--surface)" />
              <path d={`M0 ${floor}H${W}`} stroke={SOFT} strokeWidth={2} />
              <polygon points={ground} fill="var(--surface)" stroke={SOFT} strokeWidth={2} />
              {p.slope_angle! > 0 && (
                <Label x={px(foot[0] + 58)} y={floor + 20} anchor="start">
                  Slope {whole(p.slope_angle!)}°
                </Label>
              )}
              <polygon
                points={[
                  at(place - box / 2),
                  at(place + box / 2),
                  at(place + box / 2, box),
                  at(place - box / 2, box),
                ].join(" ")}
                fill="#e4570f"
                data-testid="block"
              />
              {forces.map((f) => {
                const [dx, dy] = f.dir as [number, number];
                // Friction lies along the surface, so its name goes above it.
                const lift = f.name === "Friction" ? 20 : 0;
                const end = [
                  centre[0] + dx * f.size * reach,
                  centre[1] + dy * f.size * reach,
                ] as const;
                const side = dx > 0.3 ? "start" : dx < -0.3 ? "end" : "middle";
                return (
                  <g key={f.name}>
                    <Arrow from={centre} to={end} colour={f.colour} width={4} />
                    <Label
                      x={px(end[0] + dx * 8 - sin * lift)}
                      y={px(
                        end[1] +
                          (dy > 0.3 && lift === 0 ? 16 : dy < -0.3 && lift === 0 ? -8 : 5) -
                          cos * lift,
                      )}
                      anchor={side}
                      colour={f.colour}
                    >
                      {f.name} {whole(f.size)} N
                    </Label>
                  </g>
                );
              })}
              <circle cx={centre[0]} cy={centre[1]} r={3.5} fill={INK} />
            </>
          );
        }}
      </Stage>
    );
  };
  return moving ? (
    <AnimationPlayer tracks={tracks}>{({ tau }) => draw(tau)}</AnimationPlayer>
  ) : (
    draw(0)
  );
}
