/** P21: alpha particles fly at a nucleus together; the run's own one is drawn strongly. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { niceStep, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.gold_foil"];
const STEPS = 160; // one for every point of a path
const TRACKS = [{ t: evenTimes(5, STEPS) }];

export function FoilScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const own = lines.find((l) => l.id === "path")!;
  const others = lines.filter((l) => l.id.startsWith("other_"));
  // Across the picture, 10⁻²¹ s and longer: the path's length at the speed far away.
  const all = (14 * Math.max(r.head_on, p.offset!) * 1e-15) / (r.speed * 1e7);
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `${num((all * i * 1e21) / STEPS, 2)} × 10⁻²¹ s`}>
      {({ index: i, read }) => {
        const far = (k: number) => Math.hypot(own.x[k]!, own.y[k]!);
        return (
          <Stage
            label="Alpha particles flying at a nucleus and pushed aside"
            live={`This particle is ${num(far(read.index))} fm from the centre of the nucleus.`}
            note="Orange is your particle. The grey ones have the same energy and aim elsewhere. All of it is drawn to one scale, except the alpha particles, which are drawn larger than they are."
          >
            {(W, H) => {
              const tall = Math.max(3.1 * r.head_on, 1.35 * p.offset!, 1.6 * r.nuclear_radius);
              const wide = 4.5 * Math.max(r.head_on, p.offset!);
              const scale = Math.min(H / (2 * tall), W / (2 * wide));
              const [cx, cy] = [W / 2, H * 0.52];
              const at = (x: number, y: number) =>
                [px(cx + x * scale), px(cy - y * scale)] as const;
              const trail = (l: { x: number[]; y: number[] }) =>
                l.x
                  .slice(0, i + 1)
                  .map((v, k) => at(v, l.y[k]!).join(" "))
                  .join("L");
              const step = niceStep(W / scale, 7);
              return (
                <>
                  {others.map((l) => {
                    const [x, y] = at(l.x[i]!, l.y[i]!);
                    return (
                      <g key={l.id} opacity={0.6}>
                        <path d={`M${trail(l)}`} fill="none" stroke={SOFT} strokeWidth={1.5} />
                        <circle cx={x} cy={y} r={4} fill={SOFT} />
                      </g>
                    );
                  })}
                  <circle
                    cx={cx}
                    cy={px(cy)}
                    r={px(Math.max(3, r.nuclear_radius * scale))}
                    fill={COLOURS.purple}
                    data-testid="nucleus"
                  />
                  <path d={`M${trail(own)}`} fill="none" stroke={COLOURS.orange} strokeWidth={3} />
                  <circle
                    cx={at(own.x[i]!, 0)[0]}
                    cy={at(0, own.y[i]!)[1]}
                    r={7}
                    fill={COLOURS.orange}
                    data-testid="alpha"
                  />
                  <path
                    d={`M${px(W - 20 - step * scale)} ${H - 18}v-6h${px(step * scale)}v6`}
                    fill="none"
                    stroke={SOFT}
                    strokeWidth={1.5}
                  />
                  <Label x={px(W - 20 - (step * scale) / 2)} y={H - 30} size={12}>
                    {`${num(step)} fm`}
                  </Label>
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
