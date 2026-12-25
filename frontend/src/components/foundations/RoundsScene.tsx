/** E13: one amount of spending, passed on from round to round while part of it leaks away. */
import { useMemo } from "react";

import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { billion } from "@/lib/foundations/kit/adAs";
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["economy.foundations.fiscal_policy"];
/** Seconds a round takes: money is earned, then passed on. */
const ROUND = 1.5;
const FRAMES = 36;

/** What the spending does to output, against what the economy makes at full employment. */
function OutputTrack({
  run: { parameters: p, result: r },
  grown,
  W,
  H,
}: {
  run: Pick<R, "parameters" | "result">;
  grown: number;
  W: number;
  H: number;
}) {
  const [before, after] = [r.before.output, r.after.output];
  const potential = p.potential_output!;
  const marks = [before, after, potential];
  const spread = Math.max(...marks) - Math.min(...marks) || 1;
  // A piece of the axis, not from 0: the changes are a few percent of output.
  const from = Math.min(...marks) - 0.45 * spread;
  const to = Math.max(...marks) + 0.25 * spread;
  const x = (v: number) => 16 + ((W - 32) * (v - from)) / (to - from);
  const now = before + (after - before) * grown;
  const [y, thick] = [H * 0.73, Math.min(46, H * 0.1)];
  const edge = (v: number) => Math.max(60, Math.min(W - 70, x(v)));
  return (
    <g data-testid="output-track">
      <Label x={16} y={px(y - 12)} size={12} anchor="start">
        Output
      </Label>
      <rect
        x={16}
        y={px(y)}
        width={px(x(Math.min(before, now)) - 16)}
        height={px(thick)}
        fill={COLOURS.grey}
        opacity={0.45}
      />
      <rect
        x={px(x(Math.min(before, now)))}
        y={px(y)}
        width={px(Math.abs(x(now) - x(before)))}
        height={px(thick)}
        fill={after < before ? COLOURS.orange : COLOURS.blue}
      />
      <path
        d={`M${px(x(potential))} ${px(y - 6)}V${px(y + thick + 6)}`}
        stroke={INK}
        strokeWidth={2}
        strokeDasharray="5 4"
      />
      <Label x={px(edge(potential))} y={px(y - 12)} size={12}>
        full employment
      </Label>
      <Label x={px(edge(now))} y={px(y + thick + 18)} size={12}>
        {billion(now)}
      </Label>
    </g>
  );
}

export function RoundsScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const each = lines.find((l) => l.id === "rounds")!.y;
  const total = lines.find((l) => l.id === "total")!.y;
  const tracks = useMemo(
    () => [{ t: evenTimes(each.length * ROUND, each.length * FRAMES) }],
    [each.length],
  );
  const every = p.rounds === "all";
  const first = Math.abs(r.first_round);
  const less = r.first_round < 0;
  const leaks = [
    { name: "Saved", share: p.saved! / 100, colour: COLOURS.purple },
    { name: "Tax", share: p.taxed! / 100, colour: COLOURS.brown },
    { name: "Imports", share: p.imported! / 100, colour: COLOURS.grey },
  ];
  const colour = less ? COLOURS.orange : COLOURS.blue;
  return (
    <AnimationPlayer
      tracks={tracks}
      say={(i) => `round ${Math.min(each.length, Math.floor(i / FRAMES) + 1)}`}
    >
      {({ index: i, read }) => {
        const done = Math.min(each.length - 1, Math.floor(read.index / FRAMES));
        return (
          <Stage
            label="Spending passed on from round to round, with part of it leaking away each time"
            live={
              first === 0
                ? "Nothing is added in the first round."
                : `After ${done + 1} ${done === 0 ? "round" : "rounds"}: ${billion(Math.abs(total[done]!))} ${less ? "less" : "more"} is spent.`
            }
            note={
              every
                ? `Each round is what people spend at home out of the last one. ${each.length} rounds are drawn; all of them together come to ${billion(Math.abs(r.spending_change))}.`
                : "Only the first round is counted: nobody spends the money again. The output bar doesn't start at 0."
            }
          >
            {(W, H) => {
              const [base, tall] = [H * (every ? 0.6 : 0.5), H * (every ? 0.44 : 0.36)];
              const side = Math.max(96, W * 0.16);
              const room = W - side - 24;
              const slot = Math.min(130, room / each.length);
              const wide = Math.min(56, slot * 0.68);
              const height = (v: number) => (first > 0 ? (Math.abs(v) / first) * tall : 0);
              const now = Math.min(each.length - 1, Math.floor(i / FRAMES));
              const u = i >= each.length * FRAMES ? 1 : (i % FRAMES) / FRAMES;
              const grown = Math.min(1, u / 0.45);
              const passed = Math.max(0, (u - 0.5) / 0.5);
              const middle = (n: number) => 16 + slot * (n + 0.5);
              // The total is drawn to its own scale, from 0 to all rounds together.
              const all = Math.abs(r.spending_change) || 1;
              const so = Math.abs((total[now - 1] ?? 0) + each[now]! * grown);
              const bin = (k: number) => [16 + (room / 3) * (k + 0.5), H - 34] as const;
              return (
                <>
                  <path d={`M10 ${px(base)}H${px(room + 16)}`} stroke={SOFT} strokeWidth={1.5} />
                  {each.map((v, n) => {
                    if (n > now) return null;
                    const h = height(v) * (n === now ? grown : 1);
                    return (
                      <g key={n} data-testid="round" data-amount={v}>
                        <rect
                          x={px(middle(n) - wide / 2)}
                          y={px(base - h)}
                          width={px(wide)}
                          height={px(h)}
                          rx={3}
                          fill={colour}
                          opacity={n === now ? 1 : 0.7}
                        />
                        {(n === 0 || slot > 54) && h > 0 && (
                          <Label x={px(middle(n))} y={px(base - h - 7)} size={12}>
                            {billion(Math.abs(v), 2).replace(" billion", "")}
                          </Label>
                        )}
                        <text
                          x={px(middle(n))}
                          y={px(base + 16)}
                          textAnchor="middle"
                          fontSize={12}
                          fill={SOFT}
                        >
                          {n + 1}
                        </text>
                      </g>
                    );
                  })}
                  {every &&
                    leaks.map(({ name, share, colour: c }, k) => {
                      const [x, y] = bin(k);
                      const from = [middle(now), base - height(each[now]!) / 2] as const;
                      const size = Math.sqrt((share * Math.abs(each[now]!)) / (first || 1));
                      return (
                        <g key={name}>
                          {passed > 0 && passed < 1 && size > 0.02 && (
                            <circle
                              cx={px(from[0] + (x - from[0]) * passed)}
                              cy={px(from[1] + (y - 10 - from[1]) * passed ** 1.6)}
                              r={px(Math.max(2.5, 20 * size))}
                              fill={c}
                              data-testid="leak"
                            />
                          )}
                          <path
                            d={`M${px(x - 34)} ${px(y - 14)}v20h68v-20`}
                            fill="none"
                            stroke={c}
                            strokeWidth={2.5}
                          />
                          <Label x={px(x)} y={px(y + 24)} size={12} colour={c}>
                            {`${name} ${Math.round(100 * share)}%`}
                          </Label>
                        </g>
                      );
                    })}
                  {!every && (
                    <OutputTrack
                      run={{ parameters: p, result: r }}
                      grown={i === 0 ? 0 : grown}
                      W={W}
                      H={H}
                    />
                  )}
                  {every && now + 1 < each.length && passed > 0 && passed < 1 && (
                    <circle
                      cx={px(middle(now) + slot * passed)}
                      cy={px(base - height(each[now]!) / 2 - 24 * Math.sin(Math.PI * passed))}
                      r={px(Math.max(3, 20 * Math.sqrt(Math.abs(each[now + 1]!) / (first || 1))))}
                      fill={colour}
                    />
                  )}
                  <g>
                    <rect
                      x={px(W - side + 14)}
                      y={px(base - tall)}
                      width={px(side - 40)}
                      height={px(tall)}
                      fill="none"
                      stroke={INK}
                      strokeDasharray="4 4"
                      opacity={0.6}
                    />
                    <rect
                      x={px(W - side + 14)}
                      y={px(base - (tall * so) / all)}
                      width={px(side - 40)}
                      height={px((tall * so) / all)}
                      fill={colour}
                      data-testid="so-far"
                    />
                    <Label x={px(W - side / 2 - 6)} y={px(base - tall - 8)} size={12}>
                      {billion(Math.abs(r.spending_change)).replace(" billion", "")}
                    </Label>
                    <Label x={px(W - side / 2 - 6)} y={px(base + 17)} size={12}>
                      In total
                    </Label>
                  </g>
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
