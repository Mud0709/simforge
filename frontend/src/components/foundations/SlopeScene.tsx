/** P2: the block on its slope with every force to scale; it moves with the run's acceleration. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { clockText, steady, widestClock } from "@/lib/animation/steady";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { Arrow, INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.slope"];

/** Metres of slope from the top of the picture to the bottom. */
const LENGTH = 5;
const TRAVEL = 2.4;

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

  // Up the slope counts as positive. The block starts where it has room to move.
  const start = r.state === "slides_up" ? -TRAVEL / 2 : moving ? TRAVEL / 2 + 0.1 : 0;

  const times = tracks[0]!.t;
  const distance = useMemo(
    () =>
      steady(
        times.map((s) => 0.5 * a * s * s),
        " m",
      ),
    [times, a],
  );
  const speed = useMemo(
    () =>
      steady(
        times.map((s) => a * s),
        " m/s",
      ),
    [times, a],
  );

  /** The picture at time t; its words at time `said`. */
  const draw = (t: number, said: number) => {
    const moved = 0.5 * a * t * t;
    const place = start + moved;
    const live = moving && (
      <>
        After{" "}
        <Reading widest={widestClock(times)}>{clockText(said, times.at(-1) as number)}</Reading> it
        has moved{" "}
        <Reading widest={distance.widest}>{distance.text(Math.abs(0.5 * a * said * said))}</Reading>{" "}
        and is going at <Reading widest={speed.widest}>{speed.text(Math.abs(a) * said)}</Reading>.
      </>
    );
    const note = moving
      ? "Arrows are to scale."
      : "The forces balance, so the block stays where it is. Arrows are to scale.";
    return (
      <Stage label="Block on a slope with the forces on it" live={live} note={note}>
        {(W, H) => {
          const deepest = H - 34;
          const scale = Math.min(
            (W - 40) / (LENGTH * cos + 0.8),
            (deepest - 74) / (LENGTH * sin + 0.4),
          );
          // A shallow slope needs little height: raise it, so there is room under it for the weight.
          const floor = px(deepest - Math.max(0, H * 0.3 - LENGTH * sin * scale));
          const [cx, cy] = [W / 2, floor - (LENGTH / 2) * sin * scale];
          const at = (along: number, out = 0): [number, number] => [
            px(cx + (along * cos - out * sin) * scale),
            px(cy - (along * sin + out * cos) * scale),
          ];
          const [foot, top] = [at(-LENGTH / 2), at(LENGTH / 2)];
          const box = Math.min(0.55, 44 / scale);
          const centre = at(place, box / 2);
          const biggest = Math.max(r.weight, r.normal_force, p.push!, Math.abs(r.friction));
          // Measured at the lowest place of the whole run, so the arrows keep one scale.
          const lowest = at(r.state === "slides_down" ? start - TRAVEL : start, box / 2)[1];
          // The longest arrow that fits, and room under the block for the weight and its name.
          const reach = Math.min(
            Math.min(H * 0.3, W * 0.24) / biggest,
            Math.max(30, H - 24 - lowest) / r.weight,
          );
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
                <Label x={14} y={floor + 21} anchor="start">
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
                // Friction acts at the surface: its arrow starts at the edge of the block, low down.
                const from =
                  f.name === "Friction"
                    ? at(place + (Math.sign(r.friction) * box) / 2, box * 0.15)
                    : centre;
                const end = [from[0] + dx * f.size * reach, from[1] + dy * f.size * reach] as const;
                const side = dx > 0.3 ? "start" : dx < -0.3 ? "end" : "middle";
                const text = `${f.name} ${whole(f.size)} N`;
                // About 7.5 px a letter: keep the whole name on the picture.
                const wide = 7.5 * text.length;
                const [before, after] = {
                  start: [0, wide],
                  end: [wide, 0],
                  middle: [wide / 2, wide / 2],
                }[side] as [number, number];
                const x = end[0] + dx * 8 - sin * lift;
                return (
                  <g key={f.name}>
                    <Arrow from={from} to={end} colour={f.colour} width={4} />
                    <Label
                      x={px(Math.max(6 + before, Math.min(W - 6 - after, x)))}
                      y={px(
                        end[1] +
                          (dy > 0.3 && lift === 0 ? 16 : dy < -0.3 && lift === 0 ? -8 : 5) -
                          cos * lift,
                      )}
                      anchor={side}
                      colour={f.colour}
                    >
                      {text}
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
    <AnimationPlayer tracks={tracks}>{({ tau, read }) => draw(tau, read.tau)}</AnimationPlayer>
  ) : (
    draw(0, 0)
  );
}
