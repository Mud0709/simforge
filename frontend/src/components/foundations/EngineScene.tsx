/** P26: a gas under a piston, the reservoir below it, and where the energy has gone so far. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.thermodynamics"];
const STEPS = 360;
/** Fixed starting places and directions of the drawn molecules. */
const MOLECULES = Array.from({ length: 34 }, (_, k) => ({
  x: (k * 0.618034) % 1,
  y: (k * 0.754878 + 0.31) % 1,
  dx: Math.cos(k * 2.4),
  dy: Math.sin(k * 2.4),
}));
/** Back and forth between 0 and 1. */
const bounce = (v: number) => {
  const w = ((v % 2) + 2) % 2;
  return w > 1 ? 2 - w : w;
};

export function EngineScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const path = lines.find((l) => l.id === "path")!;
  const warmth = lines.find((l) => l.id === "temperatures")!.y;
  const [carnot, free] = [p.process === "carnot", p.process === "free"];
  const last = path.x.length - 1;
  const spot = (i: number) => (free ? 0 : Math.round((i / STEPS) * last));
  // Energy so far: the work is added up under the curve, and 3/2 nRΔT is the rest of the heat.
  // Where no heat flows, the work is what the internal energy loses.
  const nr = (path.x[0]! * path.y[0]!) / warmth[0]!;
  const inner = warmth.map((t) => 1.5 * nr * (t - warmth[0]!));
  const sealed = (k: number) =>
    p.process === "adiabatic" || (carnot && Math.ceil((4 * k) / last) % 2 === 0);
  const work = path.x.reduce<number[]>(
    (sums, v, k) =>
      k === 0
        ? [0]
        : [
            ...sums,
            sums[k - 1]! +
              (sealed(k)
                ? inner[k - 1]! - inner[k]!
                : ((path.y[k]! + path.y[k - 1]!) / 2) * (v - path.x[k - 1]!)),
          ],
    [],
  );
  const totals = (i: number) => {
    const k = spot(i);
    // The end is the run's own result; on the way the sum is a close approximation.
    if (free) return [0, 0, 0];
    if (k === last) return [r.heat, r.energy, r.work];
    return [work[k]! + inner[k]!, inner[k]!, work[k]!];
  };
  const most = Math.max(
    1e-9,
    ...work.map((w, k) => Math.max(Math.abs(w), Math.abs(inner[k]!), Math.abs(w + inner[k]!))),
  );
  const [cold, hot] = [Math.min(...warmth), Math.max(...warmth)];
  const largest = Math.max(...path.x);
  const seconds = carnot ? 16 : 6;
  // How far a molecule has come: its speed goes with √T, added up over the frames.
  const flown = Array.from({ length: STEPS }, (_, i) => warmth[spot(i + 1)]!).reduce<number[]>(
    (sums, t) => [...sums, sums.at(-1)! + ((0.35 * seconds) / STEPS) * Math.sqrt(t / 300)],
    [0],
  );
  return (
    <AnimationPlayer
      tracks={[{ t: evenTimes(seconds, STEPS) }]}
      say={(i) =>
        carnot
          ? `step ${Math.min(4, 1 + Math.floor((4 * i) / STEPS))}`
          : `${num((100 * i) / STEPS, 2)}%`
      }
    >
      {({ index: i, read }) => {
        // A free expansion fills the space in the first half of the picture.
        const opens = free ? Math.min(1, i / (STEPS / 3)) : 0;
        const volume = (j: number) =>
          free
            ? path.x[0]! + (path.x[1]! - path.x[0]!) * Math.min(1, j / (STEPS / 3))
            : path.x[spot(j)]!;
        const step = carnot ? Math.min(3, Math.floor((4 * i) / STEPS)) : 0;
        const heat = i < STEPS ? r.steps[step]!.heat : 0;
        const t = warmth[spot(i)]!;
        const red = hot > cold ? (t - cold) / (hot - cold) : 0.5;
        const [q, u, w] = totals(read.index);
        const drawn = totals(i);
        return (
          <Stage
            label="A gas in a cylinder with a piston, and bars for heat, internal energy and work"
            live={
              free
                ? `The gas fills ${num(volume(read.index))} litres. No heat, no work, still ${num(t)} K.`
                : `${carnot ? `${r.steps[Math.min(3, Math.floor((4 * read.index) / STEPS))]!.name}. ` : ""}${num(volume(read.index))} litres at ${num(warmth[spot(read.index)]!)} K. So far: heat ${num(q!)} J, internal energy ${num(u!)} J, work ${num(w!)} J.`
            }
            note="Blue gas is cooler, red gas hotter, and its molecules are faster. An arrow below shows heat that goes in or out. Bars to the left are below 0."
          >
            {(W, H) => {
              const phone = W < 520;
              const [x, wide] = [W * (phone ? 0.08 : 0.12), W * (phone ? 0.34 : 0.28)];
              const [top, foot] = [34, H - 62];
              const level = foot - (foot - top - 16) * (volume(i) / largest);
              const wall = foot - (foot - top - 16) * (path.x[0]! / largest);
              const tint = `color-mix(in srgb, #dc2626 ${Math.round(100 * red)}%, #2563eb)`;
              const bx = W * (phone ? 0.74 : 0.7);
              const half = W * (phone ? 0.2 : 0.2);
              return (
                <>
                  <rect
                    x={px(x)}
                    y={px(level)}
                    width={px(wide)}
                    height={px(foot - level)}
                    fill={tint}
                    opacity={0.2}
                  />
                  {MOLECULES.map((m, k) => (
                    <circle
                      key={k}
                      cx={px(x + 6 + (wide - 12) * bounce(m.x + m.dx * flown[i]!))}
                      cy={px(foot - 6 - (foot - level - 12) * bounce(m.y + m.dy * flown[i]!))}
                      r={3}
                      fill={tint}
                    />
                  ))}
                  <path
                    d={`M${px(x)} ${top - 16}V${foot}H${px(x + wide)}V${top - 16}`}
                    fill="none"
                    stroke={INK}
                    strokeWidth={3}
                  />
                  {free ? (
                    <>
                      <path
                        d={`M${px(x)} ${px(wall)}H${px(x + wide * (1 - opens) * (opens > 0 ? 0.5 : 1))}`}
                        stroke={SOFT}
                        strokeWidth={4}
                      />
                      <path
                        d={`M${px(x)} ${px(level > wall ? wall : top)}H${px(x + wide)}`}
                        stroke={INK}
                        strokeWidth={3}
                      />
                    </>
                  ) : (
                    <g data-testid="piston">
                      <rect
                        x={px(x + 2)}
                        y={px(level - 12)}
                        width={px(wide - 4)}
                        height={12}
                        fill={SOFT}
                      />
                      <rect
                        x={px(x + wide / 2 - 4)}
                        y={4}
                        width={8}
                        height={px(level - 14)}
                        fill={SOFT}
                      />
                    </g>
                  )}
                  {heat !== 0 && (
                    <>
                      <Arrow
                        from={[x + wide / 2, heat > 0 ? H - 14 : foot + 8]}
                        to={[x + wide / 2, heat > 0 ? foot + 8 : H - 14]}
                        colour={heat > 0 ? "#dc2626" : COLOURS.blue}
                        width={6}
                      />
                      <Label x={px(x + wide / 2 + 16)} y={H - 28} anchor="start" size={12}>
                        {`heat ${heat > 0 ? "in" : "out"}`}
                      </Label>
                    </>
                  )}
                  {heat === 0 && i < STEPS && (
                    <Label x={px(x + wide / 2)} y={H - 28} size={12}>
                      no heat
                    </Label>
                  )}
                  {(["Heat", "Internal energy", "Work"] as const).map((name, k) => {
                    const v = drawn[k]!;
                    const size = (Math.abs(v) / most) * half;
                    const y = H * (0.24 + 0.26 * k);
                    return (
                      <g key={name}>
                        <Label x={px(bx)} y={px(y - 12)} size={12}>
                          {`${name} ${num([q!, u!, w!][k]!)} J`}
                        </Label>
                        <rect
                          x={px(v < 0 ? bx - size : bx)}
                          y={px(y - 5)}
                          width={px(size)}
                          height={20}
                          fill={[COLOURS.orange, COLOURS.purple, COLOURS.green][k]}
                        />
                        <path d={`M${px(bx)} ${px(y - 8)}v26`} stroke={SOFT} strokeWidth={1.5} />
                      </g>
                    );
                  })}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
