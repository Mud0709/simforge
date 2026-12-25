/** P18: a beam of light meets a boundary; its crests are closer together where light is slower. */
import { useId } from "react";

import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, px, SOFT } from "../animation/stage";
import { num } from "@/lib/workspace/answers/words";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { lightColour } from "./InterferenceScene";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.refraction"];
const CRESTS = 16;
const TRACKS = [{ t: evenTimes(CRESTS / 2, 480) }];
/** Pixels between crests of 600 nm light in a vacuum. */
const SPACING = 40;
const rad = (d: number) => (d * Math.PI) / 180;

export function RefractionScene({ run: { parameters: p, result: r } }: { run: R }) {
  const id = useId();
  const colour = lightColour(p.wavelength!);
  const [n1, n2] = [p.index_1!, p.index_2!];
  const a1 = rad(p.angle!);
  const a2 = r.refracted_angle === null ? null : rad(r.refracted_angle);
  return (
    <AnimationPlayer
      tracks={TRACKS}
      unit="waves"
      say={(i) => `crest ${Math.min(CRESTS / 2, Math.floor(TRACKS[0]!.t[i]! + 1e-9) + 1)}`}
    >
      {({ tau }) => (
        <Stage
          label={
            r.total_reflection
              ? "A beam of light totally reflected at a boundary"
              : "A beam of light crossing a boundary and changing direction"
          }
          note={
            r.total_reflection
              ? "The stripes are crests of the light. They all go back: nothing travels on below the boundary."
              : `The stripes are crests of the light. ${n1 === n2 ? "They are equally far apart on both sides." : `They are closer together ${n2 > n1 ? "below" : "above"} the boundary, where light is slower.`} Angles are drawn as they are; the crests are hugely enlarged. A fainter beam is less light.`
          }
        >
          {(W, H) => {
            const [cx, cy] = [W / 2, H / 2];
            const reach = Math.hypot(W, H);
            const gap = (SPACING * p.wavelength!) / 600;
            // The beam's footprint on the boundary, and with it the beam's width on each side.
            const foot = Math.min(W * 0.2, 34 / Math.max(0.05, Math.cos(a1)));
            /** A beam along (dx, dy) with its crests; both sides count crests from the same point. */
            const beam = (dx: number, dy: number, index: number, half: number, name: string) => {
              const between = gap / index;
              const from = -reach;
              const lines: string[] = [];
              for (let k = Math.ceil(from / between - tau); (k + tau) * between < reach; k++) {
                const s = (k + tau) * between;
                lines.push(
                  `M${px(cx + s * dx - half * dy)} ${px(cy + s * dy + half * dx)}L${px(cx + s * dx + half * dy)} ${px(cy + s * dy - half * dx)}`,
                );
              }
              return (
                <g data-testid={name}>
                  <path
                    d={`M${px(cx - reach * dx)} ${px(cy - reach * dy)}L${px(cx + reach * dx)} ${px(cy + reach * dy)}`}
                    stroke={colour}
                    strokeWidth={px(2 * half)}
                    opacity={0.22}
                  />
                  <path d={lines.join("")} stroke={colour} strokeWidth={2.5} />
                </g>
              );
            };
            const inwards = [Math.sin(a1), Math.cos(a1)] as const;
            const onwards = a2 === null ? null : ([Math.sin(a2), Math.cos(a2)] as const);
            const arm = Math.min(H * 0.42, W * 0.3);
            /** An arc from the normal to a ray, and where its label goes. */
            const arc = (angle: number, up: boolean, left: boolean, size: number) => {
              const [sx, sy] = [left ? -1 : 1, up ? -1 : 1];
              const end = [cx + sx * size * Math.sin(angle), cy + sy * size * Math.cos(angle)];
              const sweep = up === left ? 0 : 1;
              return `M${px(cx)} ${px(cy + sy * size)}A${size} ${size} 0 0 ${sweep} ${px(end[0]!)} ${px(end[1]!)}`;
            };
            const at = (angle: number, up: boolean, left: boolean, size: number) =>
              [
                px(cx + (left ? -1 : 1) * size * Math.sin(angle / 2)),
                px(cy + (up ? -1 : 1) * size * Math.cos(angle / 2) + 4),
              ] as const;
            const [t1, t2] = [at(a1, true, true, 74), at(a2 ?? 0, false, false, 74)];
            const shade = (n: number) => Math.min(0.42, 0.24 * (n - 1) + (n > 1 ? 0.05 : 0));
            return (
              <>
                <defs>
                  <clipPath id={`${id}up`}>
                    <rect width={W} height={cy} />
                  </clipPath>
                  <clipPath id={`${id}down`}>
                    <rect y={cy} width={W} height={H - cy} />
                  </clipPath>
                </defs>
                <rect width={W} height={cy} fill="#38bdf8" opacity={shade(n1)} />
                <rect y={cy} width={W} height={H - cy} fill="#38bdf8" opacity={shade(n2)} />
                <g clipPath={`url(#${id}up)`}>
                  {beam(...inwards, n1, foot * Math.cos(a1), "incoming")}
                  {r.reflected_share > 0.001 && (
                    <g opacity={Math.max(0.12, r.reflected_share)}>
                      {beam(inwards[0], -inwards[1], n1, foot * Math.cos(a1), "reflected")}
                    </g>
                  )}
                </g>
                {onwards && (
                  <g clipPath={`url(#${id}down)`} opacity={Math.max(0.12, 1 - r.reflected_share)}>
                    {beam(...onwards, n2, foot * Math.cos(a2!), "refracted")}
                  </g>
                )}
                <path d={`M0 ${cy}H${W}`} stroke={INK} strokeWidth={2} />
                <path
                  d={`M${cx} 14V${H - 14}`}
                  stroke={SOFT}
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                />
                <Arrow
                  from={[cx - arm * inwards[0], cy - arm * inwards[1]]}
                  to={[cx - 0.35 * arm * inwards[0], cy - 0.35 * arm * inwards[1]]}
                  colour={INK}
                />
                {onwards && (
                  <Arrow
                    from={[cx + 0.35 * arm * onwards[0], cy + 0.35 * arm * onwards[1]]}
                    to={[cx + arm * onwards[0], cy + arm * onwards[1]]}
                    colour={INK}
                  />
                )}
                {r.total_reflection && (
                  <Arrow
                    from={[cx + 0.35 * arm * inwards[0], cy - 0.35 * arm * inwards[1]]}
                    to={[cx + arm * inwards[0], cy - arm * inwards[1]]}
                    colour={INK}
                  />
                )}
                {a1 > 0.03 && (
                  <>
                    <path d={arc(a1, true, true, 52)} fill="none" stroke={INK} strokeWidth={2} />
                    <Label x={t1[0]} y={t1[1]} anchor="end">
                      {`${num(p.angle!)}°`}
                    </Label>
                  </>
                )}
                {a2 !== null && a2 > 0.03 && (
                  <>
                    <path d={arc(a2, false, false, 52)} fill="none" stroke={INK} strokeWidth={2} />
                    <Label x={t2[0]} y={t2[1]} anchor="start">
                      {`${num(r.refracted_angle!)}°`}
                    </Label>
                  </>
                )}
                <Label x={14} y={24} anchor="start">
                  {`n₁ = ${num(n1, 4)}`}
                </Label>
                <Label x={14} y={H - 14} anchor="start">
                  {`n₂ = ${num(n2, 4)}`}
                </Label>
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
