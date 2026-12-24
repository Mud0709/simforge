/** P6: two waves on their way to one place, and what they add up to when they get there. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import { chosen, isLight, throughSlits } from "@/lib/foundations/kit/interference";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.interference"];
const CYCLES = 6;
/** Waves shown at once in the little graphs of what arrives. */
const SHOWN = 2;
const STEPS = 48;

/** Roughly the colour of light of a wavelength in nm. */
export const lightColour = (nm: number) =>
  nm < 440
    ? "#7a2be2"
    : nm < 490
      ? "#2a5bff"
      : nm < 565
        ? "#1fbf3a"
        : nm < 595
          ? "#e0b400"
          : nm < 625
            ? "#ff7a00"
            : "#e01b1b";

export function InterferenceScene({ run }: { run: R }) {
  const { parameters: p, result: r, lines } = run;
  const tracks = useMemo(() => [{ t: evenTimes(CYCLES, 360) }], []);
  const light = isLight(run);
  const pattern = lines.find((l) => l.id === "pattern")!;
  const side = pattern.x.at(-1)!; // mm for light, m for sound
  const place = chosen(run);
  const colour = light ? lightColour(p.wavelength!) : COLOURS.purple;
  const strength = Math.sqrt(throughSlits(run)); // of each arriving wave
  const wave = (n: number) => strength * Math.cos(2 * Math.PI * n);
  // The wave from the nearer source is ahead by the path difference.
  const behind = place >= 0 ? [r.waves_difference, 0] : [0, r.waves_difference];

  return (
    <AnimationPlayer
      tracks={tracks}
      unit="wave"
      say={(i) => `wave ${Math.min(CYCLES, Math.floor(tracks[0]!.t[i]! + 1e-9) + 1)} of ${CYCLES}`}
    >
      {({ tau }) => (
        <Stage
          label={
            light
              ? "Light from two slits meeting on a screen"
              : "Sound from two speakers meeting at a listener"
          }
          note={(W, H) => {
            const s = scaleOf(W, H);
            return (
              (light
                ? "The slits, the paths and the screen are not to scale. "
                : s.ring >= 7
                  ? "Distances are to scale. Each ring is a crest leaving a speaker. "
                  : "Distances are to scale. The crests are too close together to draw. ") +
              "The graphs show the two waves arriving at your place and their sum."
            );
          }}
        >
          {(W, H) => {
            const s = scaleOf(W, H);
            const { split, mid, left, right, toY } = s;
            const sources = [mid + s.gap / 2, mid - s.gap / 2]; // lower, upper
            const target = toY(place);
            // The strip runs from one end of the calculated pattern to the other, upwards.
            const strip = [toY(side), 2 * side * s.perUnit] as const;
            const rows = [
              { name: "Wave 1", y: H * 0.2, of: (n: number) => wave(n - behind[1]!) },
              { name: "Wave 2", y: H * 0.45, of: (n: number) => wave(n - behind[0]!) },
              {
                name: "Together",
                y: H * 0.78,
                of: (n: number) => wave(n - behind[0]!) + wave(n - behind[1]!),
              },
            ];
            const [x0, x1] = [split + 12, W - 16];
            const tall = H * 0.075;
            const rings = [];
            if (!light && s.ring >= 7)
              for (let k = 0; k < 60; k++) {
                const radius = ((tau % 1) + k) * s.ring;
                if (radius > 2 && radius < Math.hypot(right - left, H))
                  rings.push(
                    ...sources.map((y, i) => (
                      <circle
                        key={`${k},${i}`}
                        cx={left}
                        cy={px(y)}
                        r={px(radius)}
                        fill="none"
                        stroke={i ? COLOURS.blue : COLOURS.orange}
                        strokeOpacity={0.45}
                        strokeWidth={1.5}
                      />
                    )),
                  );
              }
            return (
              <>
                <defs>
                  <clipPath id="between">
                    <rect x={left} y={0} width={right - left} height={H} />
                  </clipPath>
                  <linearGradient id="glow" x1="0" y1="1" x2="0" y2="0">
                    {pattern.y.map((glow, i) => (
                      <stop
                        key={i}
                        offset={i / (pattern.y.length - 1)}
                        stopColor={colour}
                        stopOpacity={px(glow)}
                      />
                    ))}
                  </linearGradient>
                </defs>
                <g clipPath="url(#between)" data-testid="crests">
                  {rings}
                </g>
                {light && (
                  <path
                    d={`M${left} 10V${sources[1]! - 5}M${left} ${sources[1]! + 5}V${sources[0]! - 5}M${left} ${sources[0]! + 5}V${H - 10}`}
                    stroke={INK}
                    strokeWidth={5}
                  />
                )}
                {["#10131a", "url(#glow)"].map((fill) => (
                  <rect
                    key={fill}
                    x={right}
                    y={px(strip[0])}
                    width={16}
                    height={px(strip[1])}
                    fill={fill}
                  />
                ))}
                {sources.map((y, i) => (
                  <g key={i}>
                    <path
                      d={`M${left} ${px(y)}L${right} ${px(target)}`}
                      stroke={i ? COLOURS.blue : COLOURS.orange}
                      strokeWidth={2.5}
                    />
                    {!light && <circle cx={left} cy={px(y)} r={8} fill={INK} />}
                  </g>
                ))}
                <circle
                  cx={right + 8}
                  cy={px(target)}
                  r={8}
                  fill="var(--field)"
                  stroke={INK}
                  strokeWidth={3}
                  data-testid="place"
                />
                {rows.map(({ name, y, of }, i) => (
                  <g key={name}>
                    <path d={`M${x0} ${y}H${x1}`} stroke={SOFT} strokeOpacity={0.5} />
                    <polyline
                      points={Array.from({ length: STEPS * SHOWN + 1 }, (_, j) => {
                        const n = tau - SHOWN + j / STEPS;
                        const x = x0 + (j / (STEPS * SHOWN)) * (x1 - x0);
                        return `${px(x)},${px(y - tall * of(n))}`;
                      }).join(" ")}
                      fill="none"
                      stroke={[COLOURS.blue, COLOURS.orange, colour][i]}
                      strokeWidth={i === 2 ? 4 : 2.5}
                      data-testid={i === 2 ? "sum" : undefined}
                    />
                    <Label x={x0} y={px(y - tall * (i === 2 ? 2 : 1) - 8)} anchor="start" size={12}>
                      {name}
                    </Label>
                  </g>
                ))}
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );

  /** Sound is drawn to scale. Light can't be: its slits would be a thousandth of a pixel apart. */
  function scaleOf(W: number, H: number) {
    const split = W * 0.6;
    const [left, right, mid] = [24, split - 30, H / 2];
    const upright = (H / 2 - 12) / side;
    const perUnit = light
      ? upright
      : Math.min(upright, (right - left) / p.line_distance!, (H - 40) / p.speaker_gap!);
    const from = light ? left : right - p.line_distance! * perUnit;
    return {
      split,
      mid,
      right,
      left: px(from),
      perUnit,
      gap: light ? H * 0.16 : p.speaker_gap! * perUnit,
      ring: light ? 0 : r.wavelength * perUnit,
      toY: (x: number) => mid - x * perUnit,
    };
  }
}
