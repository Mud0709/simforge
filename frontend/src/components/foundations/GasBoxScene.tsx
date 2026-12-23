/** P7: the same particles before and after, in boxes whose sizes follow the volumes. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.gas_laws"];
const COUNT = 40;
/** The narrowest box that can still be seen. */
const THINNEST = 4;
const GOLDEN = (Math.sqrt(5) - 1) / 2;

/** Where a particle is that bounces between 0 and `size`, having gone `distance` from `start`. */
const bounce = (start: number, distance: number, size: number) => {
  const at = (((start + distance) % (2 * size)) + 2 * size) % (2 * size);
  return at > size ? 2 * size - at : at;
};

export function GasBoxScene({ run }: { run: R }) {
  const { before, after } = run.result;
  const tracks = useMemo(() => [{ t: evenTimes(12, 720) }], []);
  const largest = Math.max(before.volume, after.volume);
  const hottest = Math.max(before.temperature, after.temperature);
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => (
        <Stage
          label="Gas particles in a box before and after the change"
          note={(W) =>
            `The same ${COUNT} particles stand for the gas in both boxes. ` +
            ((Math.min(before.volume, after.volume) / largest) * (W / 2 - 40) < THINNEST
              ? "The smaller box should be even narrower than drawn. "
              : "Volumes and speeds are to scale between the boxes. ") +
            "The motion is slowed down."
          }
        >
          {(W, H) => {
            const half = W / 2;
            const [top, tall] = [46, H - 92];
            const full = half - 40;
            return [
              { name: "Before", s: before, left: 24, colour: COLOURS.blue },
              { name: "After", s: after, left: half + 16, colour: COLOURS.orange },
            ].map(({ name, s, left, colour }) => {
              const wide = Math.max(THINNEST, (s.volume / largest) * full);
              const speed = 90 * Math.sqrt(s.temperature / hottest);
              const radius = Math.min(4, wide / 3);
              const [rx, ry] = [Math.max(1, wide - 2 * radius), tall - 2 * radius];
              return (
                <g key={name} data-testid={`box-${name.toLowerCase()}`}>
                  <rect x={left} y={top} width={full} height={tall} fill="var(--surface)" />
                  <rect
                    x={left}
                    y={top}
                    width={px(wide)}
                    height={tall}
                    fill="var(--field)"
                    stroke={INK}
                    strokeWidth={3}
                  />
                  {wide < full - 1 && (
                    <path
                      d={`M${px(left + wide)} ${top + tall / 2}H${left + full}`}
                      stroke={SOFT}
                      strokeWidth={6}
                    />
                  )}
                  <g fill={colour}>
                    {Array.from({ length: COUNT }, (_, i) => {
                      const angle = 2 * Math.PI * ((i * GOLDEN * 7.3) % 1);
                      return (
                        <circle
                          key={i}
                          cx={px(
                            left +
                              radius +
                              bounce(((i * GOLDEN) % 1) * rx, speed * tau * Math.cos(angle), rx),
                          )}
                          cy={px(
                            top +
                              radius +
                              bounce(((i + 0.5) / COUNT) * ry, speed * tau * Math.sin(angle), ry),
                          )}
                          r={radius}
                        />
                      );
                    })}
                  </g>
                  <Label x={left} y={26} anchor="start" size={14}>
                    {name}
                  </Label>
                  <Label x={left} y={top + tall + 20} anchor="start" size={12}>
                    {whole(s.pressure)} kPa
                  </Label>
                  <Label x={left + full / 2} y={top + tall + 20} size={12}>
                    {whole(s.volume)} L
                  </Label>
                  <Label x={left + full} y={top + tall + 20} anchor="end" size={12}>
                    {whole(s.temperature)} K
                  </Label>
                </g>
              );
            });
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
