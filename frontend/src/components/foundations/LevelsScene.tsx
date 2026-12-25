/** P20: an electron jumps between Bohr's circles while its photon leaves or arrives. */
import { useId } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import { colourName } from "@/lib/foundations/kit/levels";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { lightColour } from "./InterferenceScene";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.levels"];
const SECONDS = 6;
const TRACKS = [{ t: evenTimes(SECONDS, 360) }];
/** The jump: when it begins and how long it takes. */
const [BEGIN, LASTS] = [2, 0.35];
const [RED, VIOLET] = [750, 380];

export function LevelsScene({ run: { parameters: p, result: r } }: { run: R }) {
  const id = useId();
  const [n1, n2] = [p.start_level!, p.end_level!];
  const gives = r.kind === "emission";
  const seen = r.region === "visible";
  const colour = seen ? lightColour(r.wavelength) : COLOURS.grey;
  const rings = Math.max(n1, n2, 3);
  return (
    <AnimationPlayer
      tracks={TRACKS}
      say={(i) => (TRACKS[0]!.t[i]! < BEGIN + LASTS / 2 ? `level ${n1}` : `level ${n2}`)}
    >
      {({ tau }) => (
        <Stage
          label={`An electron ${gives ? "falling" : "lifted"} from level ${n1} to level ${n2} of a hydrogen atom`}
          note="The circles are Bohr's picture: a real electron has no path, only an energy. They are drawn evenly spaced; the real ones grow as n². The strip below is all the light we can see."
        >
          {(W, H) => {
            const strip = { x: W * 0.06, y: H - 46, w: W * 0.88, h: 18 };
            const outer = Math.min(W * 0.24, (H - 84) / 2);
            const [cx, cy] = [W * 0.06 + outer + 8, 12 + outer];
            const ring = (n: number) => (outer * n) / rings;
            const jump = Math.max(0, Math.min(1, (tau - BEGIN) / LASTS));
            const radius = ring(n1) + (ring(n2) - ring(n1)) * jump;
            // Lower circles are faster, but not to scale: 1/n³ would be a blur.
            const turned = 1.6 * tau + 0.6;
            const [ex, ey] = [cx + radius * Math.cos(turned), cy - radius * Math.sin(turned)];
            const from = 1.6 * (BEGIN + LASTS / 2) + 0.6;
            const reach = ring(Math.max(n1, n2));
            const start = [cx + reach * Math.cos(from), cy - reach * Math.sin(from)] as const;
            // The packet of waves: it leaves after the jump or arrives just before it.
            const far = [W + 60, Math.min(cy, H * 0.3)] as const;
            const way = gives ? (tau - BEGIN - LASTS) / 2 : 1 - tau / BEGIN;
            const shown = gives ? tau > BEGIN + LASTS && way < 1 : tau < BEGIN;
            const [hx, hy] = [
              start[0] + (far[0] - start[0]) * way,
              start[1] + (far[1] - start[1]) * way,
            ];
            const lean = Math.atan2(far[1] - start[1], far[0] - start[0]);
            const between = seen
              ? 8 + ((r.wavelength - VIOLET) / (RED - VIOLET)) * 10
              : r.region === "ultraviolet"
                ? 6
                : 22;
            const wave = Array.from({ length: 81 }, (_, k) => {
              const s = k - 40;
              const h = 13 * Math.exp(-((s / 18) ** 2)) * Math.sin((2 * Math.PI * s) / between);
              return `${px(hx + s * Math.cos(lean) - h * Math.sin(lean))} ${px(hy + s * Math.sin(lean) + h * Math.cos(lean))}`;
            }).join("L");
            const place = strip.x + ((r.wavelength - VIOLET) / (RED - VIOLET)) * strip.w;
            const lit = gives ? tau > BEGIN + LASTS : true;
            const right = W * 0.94;
            const [bottom, top] = [H - 92, 34];
            // The energy ladder: 0 eV at the top, the ground state at the bottom.
            const rung = (n: number) => top + (bottom - top) / (n * n);
            const mid = W * 0.66;
            const dot = rung(n1) + (rung(n2) - rung(n1)) * jump;
            return (
              <>
                <defs>
                  <linearGradient id={`${id}rainbow`}>
                    {[380, 420, 460, 500, 540, 580, 610, 640, 750].map((nm, k) => (
                      <stop
                        key={nm}
                        offset={(nm - VIOLET) / (RED - VIOLET)}
                        stopColor={
                          [
                            "#3b0764",
                            "#6d28d9",
                            "#2563eb",
                            "#06b6d4",
                            "#22c55e",
                            "#eab308",
                            "#f97316",
                            "#dc2626",
                            "#450a0a",
                          ][k]
                        }
                      />
                    ))}
                  </linearGradient>
                </defs>
                {Array.from({ length: rings }, (_, k) => (
                  <circle
                    key={k}
                    cx={px(cx)}
                    cy={px(cy)}
                    r={px(ring(k + 1))}
                    fill="none"
                    stroke={k + 1 === n1 || k + 1 === n2 ? INK : SOFT}
                    strokeWidth={k + 1 === n1 || k + 1 === n2 ? 1.8 : 1}
                    opacity={k + 1 === n1 || k + 1 === n2 ? 0.9 : 0.4}
                  />
                ))}
                <circle cx={px(cx)} cy={px(cy)} r={7} fill={COLOURS.orange} />
                {shown && <path d={`M${wave}`} fill="none" stroke={colour} strokeWidth={2.5} />}
                <circle cx={px(ex)} cy={px(ey)} r={7} fill={COLOURS.blue} data-testid="electron" />
                {Array.from({ length: rings }, (_, k) => k + 1).map((n) => (
                  <g key={n}>
                    <path
                      d={`M${px(mid)} ${px(rung(n))}H${px(right)}`}
                      stroke={n === n1 || n === n2 ? INK : SOFT}
                      strokeWidth={n === n1 || n === n2 ? 2 : 1}
                    />
                    {(n <= 2 || n === n1 || n === n2) &&
                      !(n > 3 && Math.abs(n1 - n2) === 1 && n === Math.max(n1, n2)) && (
                        <Label x={px(mid - 8)} y={px(rung(n) + 4)} anchor="end" size={12}>
                          {`n = ${n}`}
                        </Label>
                      )}
                  </g>
                ))}
                <Label x={px(right)} y={px(rung(1) - 6)} anchor="end" size={12}>
                  −13.6 eV
                </Label>
                <path d={`M${px(mid)} ${top}H${px(right)}`} stroke={SOFT} strokeDasharray="4 4" />
                <Label x={px(right)} y={px(top - 8)} anchor="end" size={12}>
                  0 eV: free
                </Label>
                <path
                  d={`M${px((mid + right) / 2)} ${px(rung(n1))}V${px(dot)}`}
                  stroke={colour}
                  strokeWidth={3}
                />
                <circle cx={px((mid + right) / 2)} cy={px(dot)} r={6} fill={COLOURS.blue} />
                <rect
                  x={px(strip.x)}
                  y={px(strip.y)}
                  width={px(strip.w)}
                  height={strip.h}
                  rx={3}
                  fill={gives ? "#0b1020" : `url(#${id}rainbow)`}
                />
                {gives && (
                  <rect
                    x={px(strip.x)}
                    y={px(strip.y)}
                    width={px(strip.w)}
                    height={strip.h}
                    rx={3}
                    fill={`url(#${id}rainbow)`}
                    opacity={0.22}
                  />
                )}
                {seen && lit && (
                  <path
                    d={`M${px(place)} ${px(strip.y - 4)}v${strip.h + 8}`}
                    stroke={gives ? colour : "#0b1020"}
                    strokeWidth={4}
                    data-testid="line"
                  />
                )}
                <Label
                  x={px(seen ? Math.max(90, Math.min(W - 90, place)) : W / 2)}
                  y={px(strip.y + strip.h + 20)}
                  size={12}
                >
                  {seen
                    ? `${num(r.wavelength)} nm, ${colourName(r.wavelength)}`
                    : `${num(r.wavelength)} nm: ${r.region}, off this strip`}
                </Label>
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
