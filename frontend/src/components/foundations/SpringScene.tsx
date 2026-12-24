/** P12: a load lowered onto a spring, or a trolley pushed away by one, with the energy as bars. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.springs"];

/** A zigzag of ten turns from (x0, y0) along x or y. */
export function coil(
  from: readonly [number, number],
  length: number,
  across: number,
  down: boolean,
) {
  const n = 20;
  const at = (i: number) => {
    const along = i === 0 ? 0 : i === n ? length : (length * (i - 0.5)) / (n - 1);
    const side = i === 0 || i === n ? 0 : i % 2 ? across : -across;
    return down ? [from[0] + side, from[1] + along] : [from[0] + along, from[1] + side];
  };
  return Array.from({ length: n + 1 }, (_, i) => at(i).map(px).join(",")).join(" ");
}

export function SpringScene({ run }: { run: R }) {
  return run.parameters.situation === "hang" ? <Hung run={run} /> : <Launched run={run} />;
}

/** Bars that share one scale: the largest energy of the run. */
function Bars({
  x,
  base,
  tall,
  bars,
}: {
  x: number;
  base: number;
  tall: number;
  bars: readonly { name: string; share: number; colour: string }[];
}) {
  return (
    <>
      {bars.map(({ name, share, colour }, i) => (
        <g key={name}>
          <rect
            x={x + i * 78}
            y={px(base - tall * share)}
            width={44}
            height={px(Math.max(0, tall * share))}
            fill={colour}
          />
          <path d={`M${x + i * 78 - 8} ${base}h60`} stroke={SOFT} strokeWidth={1.5} />
          <Label x={x + i * 78 + 22} y={base + 18} size={12}>
            {name}
          </Label>
        </g>
      ))}
    </>
  );
}

function Hung({ run: { result: r } }: { run: R }) {
  // Lowered by hand, evenly, in three seconds; then it hangs still for one.
  const tracks = useMemo(() => [{ t: evenTimes(4, 240) }], []);
  return (
    <AnimationPlayer tracks={tracks} say={(i) => (i < 180 ? "Lowering it" : "Hanging still")}>
      {({ tau }) => {
        const part = Math.min(1, tau / 3); // of the final stretch, and of the final pull
        return (
          <Stage
            label="A load lowered by hand until it hangs still on a spring"
            note="Your hand holds what the spring doesn't carry yet. The stretch is not to scale; the arrows and bars are, among themselves."
          >
            {(W, H) => {
              const x = W * 0.3;
              const [rest, most] = [H * 0.28, H * 0.27];
              const end = 14 + rest + most * part;
              const arrow = H * 0.24;
              const side = 46;
              return (
                <>
                  <path d={`M${x - 60} 14h120`} stroke={INK} strokeWidth={5} />
                  <polyline
                    points={coil([x, 14], end - 14, 14, true)}
                    fill="none"
                    stroke={COLOURS.blue}
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path d={`M${x + 40} ${px(14 + rest)}h50`} stroke={SOFT} strokeDasharray="4 5" />
                  {(W < 480 ? ["Natural", "length"] : ["Natural length"]).map((words, line) => (
                    <Label
                      key={words}
                      x={x + (W < 480 ? 44 : 96)}
                      y={px((W < 480 ? 30 : 18) + rest + 14 * line)}
                      anchor="start"
                      size={12}
                      colour={SOFT}
                    >
                      {words}
                    </Label>
                  ))}
                  <rect
                    x={x - side / 2}
                    y={px(end)}
                    width={side}
                    height={side * 0.8}
                    rx={4}
                    fill={COLOURS.orange}
                    data-testid="load"
                  />
                  <Arrow
                    from={[x - 44, end + 18]}
                    to={[x - 44, end + 18 - arrow * part]}
                    colour={COLOURS.blue}
                  />
                  <Arrow
                    from={[x, end + side * 0.8]}
                    to={[x, end + side * 0.8 + arrow]}
                    colour={COLOURS.purple}
                  />
                  <Label x={x - 54} y={px(end + 6)} anchor="end" size={12}>
                    Spring
                  </Label>
                  <Label x={x + 12} y={px(end + side * 0.8 + arrow - 4)} anchor="start" size={12}>
                    Weight
                  </Label>
                  <Bars
                    x={W * 0.62}
                    base={H - 34}
                    tall={H * 0.7}
                    bars={[
                      { name: "From load", share: part, colour: COLOURS.purple },
                      {
                        name: "In spring",
                        share: (r.stored_energy / r.lost_height_energy!) * part ** 2,
                        colour: COLOURS.green,
                      },
                    ]}
                  />
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}

function Launched({ run: { result: r, lines } }: { run: R }) {
  const place = lines.find((l) => l.id === "place")!;
  const speed = lines.find((l) => l.id === "speed")!;
  const still = r.launch_time === null;
  const tracks = useMemo(
    () => [{ t: still ? evenTimes(1, place.x.length - 1) : place.x }],
    [still, place.x],
  );
  const top = r.launch_speed || 1;
  return (
    <AnimationPlayer tracks={tracks}>
      {({ index: i }) => (
        <Stage
          label="A trolley pushed away by a squeezed spring"
          note="The trolley and its push are to scale with each other in time and distance. The spring's own length is not."
        >
          {(W, H) => {
            const y = H * 0.36;
            const natural = W * 0.4;
            // The furthest it goes is about one and a half times the squeeze.
            const squeezed = Math.max(r.extension * 100, 1e-12);
            const perCm = Math.min(
              (natural - 70) / squeezed,
              (W - natural - 100) / (1.65 * squeezed),
            );
            const at = place.y[i]!;
            const front = natural + at * perCm;
            const v = speed.y[i]! / top;
            return (
              <>
                <path d={`M14 ${y - 46}v78h${W - 28}`} stroke={INK} strokeWidth={4} fill="none" />
                <polyline
                  points={coil([16, y], Math.min(front, natural) - 16, 13, false)}
                  fill="none"
                  stroke={COLOURS.blue}
                  strokeWidth={3}
                  strokeLinejoin="round"
                />
                <path d={`M${px(natural)} ${y - 46}v78`} stroke={SOFT} strokeDasharray="4 5" />
                <Label x={px(natural)} y={y - 54} size={12} colour={SOFT}>
                  Natural length
                </Label>
                <g transform={`translate(${px(front)} 0)`} data-testid="trolley">
                  <rect y={y - 20} width={66} height={38} rx={4} fill={COLOURS.orange} />
                  <circle cx={16} cy={y + 23} r={8} fill={INK} />
                  <circle cx={50} cy={y + 23} r={8} fill={INK} />
                </g>
                {!still && (
                  <Bars
                    x={W * 0.36}
                    base={H - 26}
                    tall={H * 0.36}
                    bars={[
                      {
                        name: "In spring",
                        share: (Math.min(at, 0) / squeezed) ** 2,
                        colour: COLOURS.green,
                      },
                      { name: "Moving", share: v ** 2, colour: COLOURS.orange },
                    ]}
                  />
                )}
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
