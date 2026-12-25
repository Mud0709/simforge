/** P24: bodies roll down a slope together, or one is turned on an axle, seen from above. */
import { COLOURS } from "@/lib/foundations/kit/build";
import { shapeOf } from "@/lib/foundations/kit/rotation";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.rotation"];

/** The body with a spoke that shows its turning; hollow ones are drawn as rings. */
function Body({
  x,
  y,
  r,
  turn,
  shape,
}: {
  x: number;
  y: number;
  r: number;
  turn: number;
  shape: string;
}) {
  const ring = shape === "hoop" ? 0.2 : shape === "hollow_ball" ? 0.1 : 0;
  return (
    <g transform={`translate(${px(x)} ${px(y)}) rotate(${px((turn * 180) / Math.PI)})`}>
      <circle
        r={px(r * (1 - ring / 2))}
        fill={COLOURS.orange}
        fillOpacity={ring ? 0.12 : 0.85}
        stroke={COLOURS.orange}
        strokeWidth={px(Math.max(2, ring * r))}
        data-testid="body"
      />
      <path d={`M0 0V${px(-r)}M0 0V${px(r * 0.45)}`} stroke={INK} strokeWidth={2} />
      <circle r={2.5} fill={INK} />
    </g>
  );
}

function Slope({ run: { parameters: p, result, lines } }: { run: R }) {
  const s = result.slope!;
  const own = lines.find((l) => l.id === p.shape)!;
  const others = lines.filter((l) => !["slide", p.shape].includes(l.id));
  const slide = lines.find((l) => l.id === "slide")!;
  const angle = (p.angle! * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return (
    <AnimationPlayer tracks={[{ t: own.x }]} say={(i) => `${num(own.x[i]!)} s`}>
      {({ index: i, read }) => {
        const time = (k: number) => Math.min(own.x[k]!, s.time);
        const told = time(read.index);
        return (
          <Stage
            label="Bodies of different shapes on their way down a slope"
            live={`After ${num(told)} s the ${shapeOf({ parameters: p } as R)} moves at ${num(s.acceleration * told)} m/s and turns at ${num(s.angular_acceleration * told)} rad/s.`}
            note="Orange is your body. The grey circles are the other three shapes, and the grey box slides without friction."
          >
            {(W, H) => {
              const [side, foot] = [44, H - 26];
              const scale = Math.min(
                (W - 2 * side) / (p.length! * cos),
                (H - 100) / (p.length! * sin),
              );
              const r = Math.min(30, Math.max(11, p.radius! * scale));
              const wide = p.length! * cos * scale;
              const x0 = (W - wide) / 2;
              const tall = p.length! * sin * scale;
              /** The centre of something `d` metres down the slope and `up` pixels above it. */
              const at = (d: number, up: number) =>
                [
                  x0 + d * cos * scale + up * sin,
                  foot - tall + d * sin * scale - up * cos,
                ] as const;
              const [bx, by] = at(slide.y[i]!, 9);
              const [x, y] = at(own.y[i]!, r);
              return (
                <>
                  <path
                    d={`M0 ${foot}H${px(x0 + wide)}M${px(x0)} ${foot}V${px(foot - tall)}L${px(x0 + wide)} ${foot}H${W}`}
                    fill={COLOURS.soft}
                    stroke={INK}
                    strokeWidth={2}
                  />
                  <Label x={px(x0 + wide - Math.min(110, wide * 0.3))} y={foot + 18} size={12}>
                    {`${num(p.angle!)}°`}
                  </Label>
                  <rect
                    x={px(bx - 13)}
                    y={px(by - 9)}
                    width={26}
                    height={18}
                    transform={`rotate(${p.angle} ${px(bx)} ${px(by)})`}
                    fill={SOFT}
                    opacity={0.45}
                  />
                  {others.map((l) => {
                    const [ox, oy] = at(l.y[i]!, r);
                    return (
                      <circle
                        key={l.id}
                        cx={px(ox)}
                        cy={px(oy)}
                        r={px(r)}
                        fill="none"
                        stroke={SOFT}
                        strokeWidth={2}
                        opacity={0.6}
                      />
                    );
                  })}
                  <Body
                    x={x}
                    y={y}
                    r={r}
                    // At the drawn size it has to turn as often as it rolls over its own rim.
                    turn={((s.angular_acceleration * p.radius! * time(i) ** 2) / 2) * (scale / r)}
                    shape={p.shape!}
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

const STEPS = 480;

function Axle({ run: { parameters: p, result } }: { run: R }) {
  const a = result.axle!;
  const push = p.push_time!;
  const times = evenTimes(2 * push, STEPS);
  const lump = p.added_mass! > 0;
  const speed = (t: number) => (t < push ? a.angular_acceleration * t : a.angular_speed_after);
  const turned = (t: number) =>
    t < push ? (a.angular_acceleration * t * t) / 2 : a.turned + a.angular_speed_after * (t - push);
  const slant = (p.force_angle! * Math.PI) / 180;
  return (
    <AnimationPlayer tracks={[{ t: times }]} say={(i) => `${num(times[i]!)} s`}>
      {({ index: i, read }) => {
        const [now, told] = [times[i]!, times[read.index]!];
        const pushed = now < push;
        const bars = (t: number) =>
          [
            ["I", t < push ? result.inertia : a.inertia_after, a.inertia_after, "kg m²"],
            ["ω", speed(t), a.angular_speed, "rad/s"],
            ["L", a.torque * Math.min(t, push), a.angular_momentum, "kg m²/s"],
          ] as const;
        return (
          <Stage
            label="A body turning on an axle, seen from above, with bars for its numbers"
            live={
              told < push
                ? `The force pushes. After ${num(told)} s it turns at ${num(speed(told))} rad/s.`
                : `The push is over${lump ? " and the clay has landed" : ""}. It turns at ${num(speed(told))} rad/s.`
            }
            note="Seen from above. The bars show how hard it is to turn (I), how fast it turns (ω) and its angular momentum (L = Iω)."
          >
            {(W, H) => {
              const phone = W < 520;
              const [cx, cy] = [W * (phone ? 0.3 : 0.32), H / 2];
              const r = Math.min(H * 0.33, W * 0.2);
              const turn = turned(now);
              const [bx, wide] = [W * (phone ? 0.64 : 0.62), W * (phone ? 0.3 : 0.28)];
              const clay = [cx + r * Math.sin(turn), cy - r * Math.cos(turn)] as const;
              return (
                <>
                  <Body x={cx} y={cy} r={r} turn={turn} shape={p.shape!} />
                  {pushed && p.force! > 0 && (
                    <g data-testid="force">
                      <Arrow
                        from={[cx + r, cy]}
                        to={[cx + r + 58 * Math.cos(slant), cy + 58 * Math.sin(slant)]}
                        colour={COLOURS.green}
                        width={4}
                      />
                      <Label
                        x={px(cx + r + 72 * Math.cos(slant) + (phone ? 0 : 6))}
                        y={px(cy + 76 * Math.sin(slant) + 4)}
                        colour={COLOURS.green}
                      >
                        F
                      </Label>
                    </g>
                  )}
                  {!pushed && lump && (
                    <circle
                      cx={px(clay[0])}
                      cy={px(clay[1])}
                      r={11}
                      fill={COLOURS.brown}
                      data-testid="clay"
                    />
                  )}
                  {bars(now).map(([name, v, most], k) => {
                    const y = H * (0.24 + 0.27 * k);
                    const [, value, , unit] = bars(told)[k]!;
                    return (
                      <g key={name}>
                        <Label x={px(bx - 14)} y={px(y + 5)} size={16}>
                          {name}
                        </Label>
                        <rect
                          x={px(bx)}
                          y={px(y - 9)}
                          width={px(wide)}
                          height={18}
                          rx={3}
                          fill={COLOURS.soft}
                        />
                        <rect
                          x={px(bx)}
                          y={px(y - 9)}
                          width={px(most > 0 ? (wide * v) / most : 0)}
                          height={18}
                          rx={3}
                          fill={[COLOURS.brown, COLOURS.orange, COLOURS.blue][k]}
                        />
                        <Label x={px(bx)} y={px(y + 27)} anchor="start" size={12}>
                          {`${num(value)} ${unit}`}
                        </Label>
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

export const RotationScene = ({ run }: { run: R }) =>
  run.result.slope ? <Slope run={run} /> : <Axle run={run} />;
