/** P17: a charged particle flying between two charged plates, slowed down a few hundred million times. */
import { COLOURS } from "@/lib/foundations/kit/build";
import { PARTICLE } from "@/lib/foundations/kit/deflection";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.deflection"];
const SECONDS = 4;
const TIMES = evenTimes(SECONDS, 240); // one for every point of the path

export function PlatesScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const flight = lines.find((l) => l.id === "path")!;
  const up = lines.find((l) => l.id === "up")!;
  const along = lines.find((l) => l.id === "along")!;
  const [length, gap] = [p.length!, p.gap!];
  // Both ways to the same scale, unless that would leave a sliver.
  const real = length / gap > 0.8 && length / gap < 8;
  const nano = (i: number) => (1e9 * r.time * i) / 240;
  const volts = p.voltage!;
  const name = PARTICLE[p.particle!].replace(/^./, (c) => c.toUpperCase());
  const sign = p.particle === "electron" ? -1 : 1;
  return (
    <AnimationPlayer tracks={[{ t: TIMES }]} say={(i) => `${Number(nano(i).toPrecision(3))} ns`}>
      {({ index: i }) => (
        <Stage
          label={`${name} flying between two plates`}
          note={
            (p.voltage === 0 && p.magnetic === 0
              ? "No force acts on it. "
              : "The arrows show the forces, to one scale. ") +
            (real
              ? ""
              : "The height and the length are drawn to different scales, so angles are not the real ones. ") +
            "The flight is shown far slower than it is."
          }
        >
          {(W, H) => {
            const plate = 12;
            const room = [W * 0.62, H - 150] as const;
            const same = Math.min(room[0] / length, room[1] / gap);
            const [sx, sy] = real ? [same, same] : [room[0] / length, room[1] / gap];
            const left = (W - length * sx) / 2 + W * 0.05;
            const at = (x: number, y: number) => [left + x * sx, H / 2 - y * sy] as const;
            const [x0, top] = at(0, gap / 2);
            const [x1, bottom] = at(length, -gap / 2);
            const [x, y] = at(flight.x[i]!, flight.y[i]!);
            const drawn = flight.x
              .slice(0, i + 1)
              .map((v, k) => at(v, flight.y[k]!).map(px).join(" "))
              .join("L");
            const n = Math.max(4, Math.floor((x1 - x0) / 42));
            const signs = (above: boolean) =>
              volts === 0
                ? ""
                : Array.from({ length: n }, (_, k) => {
                    const cx = px(x0 + ((k + 0.5) * (x1 - x0)) / n);
                    const cy = above ? top - plate / 2 : bottom + plate / 2;
                    const plus = volts > 0 === above;
                    return `M${cx - 4} ${px(cy)}h8${plus ? `M${cx} ${px(cy - 4)}v8` : ""}`;
                  }).join("");
            // The magnetic force turns with the motion: q v × B, with B into the page.
            const pull = (sign * p.magnetic!) as number;
            const speed = p.speed!;
            const magnetic = [(-pull * up.y[i]!) / speed, (pull * along.y[i]!) / speed] as const;
            const electric = r.electric_force;
            const first = Math.abs(r.magnetic_force);
            const largest = Math.max(Math.abs(electric), first);
            const arrow = (f: number) => (largest > 0 ? (54 * f) / largest : 0);
            const b = Math.abs(p.magnetic!) || 1;
            const field = Array.from({ length: n * 3 }, (_, k) => {
              const cx = px(x0 + (((k % n) + 0.5) * (x1 - x0)) / n);
              const cy = px(top + ((Math.floor(k / n) + 0.5) * (bottom - top)) / 3);
              return [cx, cy] as const;
            });
            return (
              <>
                <rect
                  x={px(x0)}
                  y={px(top)}
                  width={px(x1 - x0)}
                  height={px(bottom - top)}
                  fill={COLOURS.blue}
                  opacity={0.07}
                />
                {p.magnetic !== 0 &&
                  field.map(([cx, cy], k) =>
                    p.magnetic! > 0 ? (
                      <path
                        key={k}
                        d={`M${cx - 4} ${cy - 4}l8 8m0-8l-8 8`}
                        stroke={SOFT}
                        opacity={0.6}
                      />
                    ) : (
                      <circle key={k} cx={cx} cy={cy} r={2.5} fill={SOFT} opacity={0.6} />
                    ),
                  )}
                {[top - plate, bottom].map((py, k) => (
                  <rect
                    key={k}
                    x={px(x0)}
                    y={px(py)}
                    width={px(x1 - x0)}
                    height={plate}
                    rx={2}
                    fill={
                      volts === 0 ? COLOURS.grey : volts > 0 === (k === 0) ? "#dc2626" : "#1d4ed8"
                    }
                  />
                ))}
                <path d={signs(true) + signs(false)} stroke="#fff" strokeWidth={1.8} />
                <path
                  d={`M${px(x0 - W * 0.12)} ${H / 2}H${px(x0)}`}
                  stroke={SOFT}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                />
                <path d={`M${drawn}`} fill="none" stroke={COLOURS.orange} strokeWidth={2.5} />
                <g data-testid="electric" data-dy={-arrow(electric)}>
                  {" "}
                  <Arrow
                    from={[x, y]}
                    to={[x, y - arrow(electric)]}
                    colour={COLOURS.purple}
                    width={3.5}
                  />
                </g>
                <g data-testid="magnetic" data-dy={-arrow((first * magnetic[1]) / b)}>
                  <Arrow
                    from={[x, y]}
                    to={[
                      x + arrow((first * magnetic[0]) / b),
                      y - arrow((first * magnetic[1]) / b),
                    ]}
                    colour={COLOURS.green}
                    width={3.5}
                  />
                </g>
                <circle
                  data-testid="particle"
                  cx={px(x)}
                  cy={px(y)}
                  r={8}
                  fill={COLOURS.orange}
                  stroke={INK}
                  strokeWidth={1.5}
                />
                <g>
                  {[
                    [name, COLOURS.orange, true],
                    ["Electric force", COLOURS.purple, electric !== 0],
                    ["Magnetic force", COLOURS.green, first !== 0],
                  ]
                    .filter(([, , on]) => on)
                    .map(([text, colour], k) => (
                      <Label
                        key={String(text)}
                        x={14 + k * 112}
                        y={20}
                        anchor="start"
                        colour={String(colour)}
                      >
                        {text}
                      </Label>
                    ))}
                </g>
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
