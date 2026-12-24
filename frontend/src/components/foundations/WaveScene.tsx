/** P6: a wave passing through the medium, with one point of it marked. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.waves"];
const CYCLES = 4;

export function WaveScene({ run }: { run: R }) {
  const { parameters: p, result: r, lines } = run;
  const tracks = useMemo(() => [{ t: evenTimes(CYCLES * r.period, 400) }], [r.period]);
  const reach = lines.find((l) => l.id === "now")!.x.at(-1)!;
  const along = p.kind === "longitudinal";
  /** Displacement as a fraction of the amplitude. */
  const swing = (x: number, t: number) => Math.sin(2 * Math.PI * (t / r.period - x / r.wavelength));
  // Enough for a smooth curve; fewer slices when each one is drawn as its own line.
  const pieces = Math.min(800, Math.ceil(((along ? 24 : 48) * reach) / r.wavelength));
  const places = Array.from({ length: pieces + 1 }, (_, i) => (reach * i) / pieces);

  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => (
        <Stage
          label={
            along
              ? "Slices of a medium swinging along the wave's direction"
              : "Points of a medium swinging across the wave's direction"
          }
          note={
            "The arrow travels with the wave. The orange point only swings about its own place. " +
            (along ? "How far things swing is not to scale." : "The height is not to scale.")
          }
        >
          {(W, H) => {
            const [left, wide, mid] = [36, W - 72, H / 2 + 8];
            const toX = (x: number) => px(left + (x / reach) * wide);
            // In a longitudinal wave the slices must not pass through each other.
            const throwX = Math.min(24, ((r.wavelength / reach) * wide) / 8);
            const tall = H * 0.27;
            const at = (x: number) => {
              const s = swing(x, tau);
              return along ? [px(toX(x) + s * throwX), mid] : [toX(x), px(mid - s * tall)];
            };
            const [markX, markY] = at(p.place!) as [number, number];
            // Rides on one crest, and starts again on a later one once it has left the picture.
            const lap = Math.ceil(reach / r.wavelength);
            const ridden = (((tau / r.period - 0.25) % lap) + lap) % lap;
            const crest = toX(ridden * r.wavelength);
            const top = mid - tall - 26;
            return (
              <>
                {along ? (
                  <path
                    d={places.map((x) => `M${at(x)[0]} ${px(mid - tall)}v${px(2 * tall)}`).join("")}
                    stroke={COLOURS.blue}
                    strokeWidth={2}
                    data-testid="medium"
                  />
                ) : (
                  <>
                    <path d={`M${left} ${mid}h${wide}`} stroke={SOFT} strokeDasharray="3 5" />
                    <polyline
                      points={places.map((x) => at(x).join(",")).join(" ")}
                      fill="none"
                      stroke={COLOURS.blue}
                      strokeWidth={4}
                      strokeLinejoin="round"
                      data-testid="medium"
                    />
                  </>
                )}
                <path
                  d={`M${toX(p.place!)} ${mid - tall - 6}v${2 * tall + 12}`}
                  stroke={COLOURS.orange}
                  strokeDasharray="4 5"
                />
                {along && (
                  <path
                    d={`M${markX} ${px(mid - tall)}v${px(2 * tall)}`}
                    stroke={COLOURS.orange}
                    strokeWidth={4}
                  />
                )}
                <circle cx={markX} cy={markY} r={9} fill={COLOURS.orange} data-testid="point" />
                {ridden * r.wavelength <= reach && (
                  <path
                    d={`M${px(crest - 9)} ${top - 6}l12 6l-12 6z`}
                    fill={INK}
                    data-testid="front"
                  />
                )}
                <Label x={left} y={H - 14} anchor="start">
                  Source
                </Label>
                <Label x={W - left} y={H - 14} anchor="end">
                  {`${whole(reach)} m`}
                </Label>
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
