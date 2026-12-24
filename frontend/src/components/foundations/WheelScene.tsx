/** Q5: the wheel of fortune, spun for the first games of the run. */
import { useMemo } from "react";

import { BODY_COLOURS, INK, px, SOFT } from "../animation/stage";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { money } from "@/lib/foundations/kit/build";
import { prizesOf } from "@/lib/foundations/kit/expectedValue";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["quant.foundations.expected_value"];
/** Seconds a game takes: the wheel turns, then rests on the prize. */
const [TURNING, GAME] = [1.6, 2.6];

/** Where each slice starts, as a share of the whole turn, and where the last one ends. */
const edgesOf = (chances: readonly number[]) =>
  chances.reduce<number[]>((e, c) => [...e, e.at(-1)! + c], [0]);

/** How far the wheel has turned (in whole turns) at a time, so that each game stops on its prize. */
export function turnAt(t: number, first: readonly number[], chances: readonly number[]): number {
  const edges = edgesOf(chances);
  // The pointer is at the top; the wheel turns until the middle of the prize's slice is there.
  // The place in the slice changes from game to game, but stays clear of its edges.
  const stop = (n: number) => {
    if (n < 0) return 0;
    const k = first[n]!;
    const place = 0.25 + 0.5 * ((n * 0.618034) % 1);
    return 2 * (n + 1) + 1 - (edges[k]! + place * chances[k]!);
  };
  const n = Math.min(first.length - 1, Math.floor(t / GAME));
  const u = Math.min(1, (t - n * GAME) / TURNING);
  return stop(n - 1) + (stop(n) - stop(n - 1)) * (1 - (1 - u) ** 3);
}

export function WheelScene({ run }: { run: R }) {
  const { result: r, parameters: p } = run;
  const prizes = prizesOf(run);
  const games = r.first.length;
  const times = useMemo(() => evenTimes(games * GAME, games * 78), [games]);
  const tracks = useMemo(() => [{ t: times }], [times]);
  /** Games whose wheel has stopped. */
  const finished = (i: number) =>
    Math.min(games, Math.floor((times[i]! + GAME - TURNING + 1e-9) / GAME));
  const edges = edgesOf(r.chances);
  return (
    <AnimationPlayer
      tracks={tracks}
      unit="games"
      say={(i) => `game ${Math.min(games, Math.floor(times[i]! / GAME) + 1)}`}
    >
      {({ index: i, read }) => {
        const played = finished(read.index);
        const balance = r.first.slice(0, played).reduce((sum, k) => sum + prizes[k]! - p.price!, 0);
        const so = Math.abs(balance) < 1e-9 ? "even" : money(Math.abs(balance));
        const word = so === "even" ? "" : balance > 0 ? " up" : " down";
        return (
          <Stage
            label="A wheel with a slice for every prize, spun once for each game"
            live={
              played === 0
                ? `Every game costs ${money(p.price!)}.`
                : `After ${played} ${played === 1 ? "game" : "games"} you are ${so}${word}.`
            }
            note={`The first ${games} of the ${p.games!.toLocaleString("en")} games. The size of a slice is the chance of its prize.`}
          >
            {(W, H) => {
              const radius = Math.min(H / 2 - 24, W / 4);
              const [cx, cy] = [Math.max(radius + 20, W * 0.3), H / 2 + 6];
              const turn = turnAt(times[i]!, r.first, r.chances);
              const at = (share: number, out: number) => {
                const a = 2 * Math.PI * share - Math.PI / 2;
                return [px(cx + out * Math.cos(a)), px(cy + out * Math.sin(a))] as const;
              };
              const done = finished(i);
              const left = cx + radius + 34;
              const column = Math.max(70, (W - left - 10) / 2);
              return (
                <>
                  {prizes.map((prize, k) => {
                    const share = r.chances[k]!;
                    if (share <= 0) return null;
                    const [from, to] = [edges[k]! + turn, edges[k + 1]! + turn];
                    const [x0, y0] = at(from, radius);
                    const [x1, y1] = at(to, radius);
                    const [tx, ty] = at((from + to) / 2, radius * (share > 0.12 ? 0.62 : 0.82));
                    return (
                      <g key={k}>
                        {share > 0.9999 ? (
                          <circle cx={cx} cy={cy} r={radius} fill={BODY_COLOURS[k]} />
                        ) : (
                          <path
                            d={`M${px(cx)} ${px(cy)}L${x0} ${y0}A${px(radius)} ${px(radius)} 0 ${share > 0.5 ? 1 : 0} 1 ${x1} ${y1}Z`}
                            fill={BODY_COLOURS[k]}
                            stroke="var(--field)"
                            strokeWidth={share > 0.01 ? 2 : 0}
                          />
                        )}
                        {share >= 0.04 && (
                          <text
                            x={tx}
                            y={ty + 5}
                            textAnchor="middle"
                            fontSize={14}
                            fontWeight={700}
                            fill="#fff"
                          >
                            {money(prize)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  <path
                    d={`M${px(cx - 9)} ${px(cy - radius - 14)}h18l-9 20Z`}
                    fill={INK}
                    stroke="var(--field)"
                    strokeWidth={2}
                  />
                  {r.first.map((k, n) => {
                    const [x, y] = [left + (n >= 6 ? column : 0), cy - 74 + (n % 6) * 30];
                    return (
                      <g key={n} data-testid={n < done ? "played" : undefined}>
                        <text x={x} y={y + 5} fontSize={12} fill={SOFT}>
                          {n + 1}
                        </text>
                        {n < done && (
                          <>
                            <circle cx={x + 27} cy={y} r={6} fill={BODY_COLOURS[k]} />
                            <Label x={x + 38} y={y + 5} anchor="start">
                              {money(prizes[k]!)}
                            </Label>
                          </>
                        )}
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
