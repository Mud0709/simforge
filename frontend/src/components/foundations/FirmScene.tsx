/** E14: a firm tries every output, one after the other, and goes back to the one that earns most. */
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { COLOURS, money, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["economy.foundations.market_power"];
/** Steps for trying every output, and for going back to the best one. */
const [TRY, BACK] = [160, 60];
const TIMES = evenTimes(9, TRY + BACK);

export function FirmScene({ run: { result: r, lines } }: { run: R }) {
  const line = (id: string) => lines.find((l) => l.id === id)!;
  const [income, cost, gain] = [line("revenues"), line("costs"), line("profits")];
  const last = income.x.length - 1;
  const end = income.x[last]!;
  /** Output tried at a step: up to the last one, then back to the firm's choice. */
  const tried = (i: number) =>
    i <= TRY ? (end * i) / TRY : end + ((r.quantity - end) * (i - TRY)) / BACK;
  const read = (l: { y: number[] }, q: number) => {
    const at = Math.min(last - 1e-9, (q / end) * last);
    const k = Math.floor(at);
    return l.y[k]! + (l.y[k + 1]! - l.y[k]!) * (at - k);
  };
  const top = Math.max(...income.y, ...cost.y);
  const [low, high] = [Math.min(...gain.y, 0), Math.max(...gain.y, 0)];
  return (
    <AnimationPlayer tracks={[{ t: TIMES }]} say={(i) => `${whole(tried(i))} units a day`}>
      {({ index: i, read: words }) => {
        const settled = (n: number) => n >= TRY + BACK;
        const numbers = (n: number) => {
          const q = tried(n);
          return settled(n)
            ? { q, earns: r.revenue, spends: r.total_cost, left: r.profit }
            : { q, earns: read(income, q), spends: read(cost, q), left: read(gain, q) };
        };
        const said = numbers(words.index);
        return (
          <Stage
            label="A firm trying every output, with its revenue, its cost and the profit that is left"
            live={
              settled(words.index)
                ? `${whole(r.quantity)} units a day is best: ${r.profit < 0 ? `a loss of ${money(-r.profit)}, the smallest there is` : `a profit of ${money(r.profit)}`}.`
                : `${whole(said.q)} units a day: ${said.left < 0 ? "a loss" : "a profit"} of ${money(Math.abs(said.left))}.`
            }
            note="The firm tries every output and goes back to the one that leaves the most. The bars and the hill have their own scales."
          >
            {(W, H) => {
              const { q, earns, spends, left } = numbers(i);
              const base = H - 34;
              const tall = H - 80;
              const bar = (v: number) => (tall * v) / top;
              const wide = Math.min(64, W * 0.1);
              const [x1, x2] = [W * 0.07, W * 0.07 + wide + 18];
              const from = W * 0.4;
              const X = (v: number) => from + ((W - 24 - from) * v) / end;
              const Y = (v: number) => base - (tall * (v - low)) / (high - low || 1);
              const upTo = i >= TRY ? last : Math.floor((q / end) * last);
              const hill = gain.x
                .slice(0, upTo + 1)
                .map((v, k) => `${px(X(v))} ${px(Y(gain.y[k]!))}`);
              if (i < TRY) hill.push(`${px(X(q))} ${px(Y(left))}`);
              return (
                <>
                  <path d={`M${px(x1 - 12)} ${base}H${px(x2 + wide + 12)}`} stroke={SOFT} />
                  <rect
                    x={px(x1)}
                    y={px(base - bar(earns))}
                    width={px(wide)}
                    height={px(bar(earns))}
                    fill={COLOURS.blue}
                    data-testid="revenue"
                  />
                  <rect
                    x={px(x2)}
                    y={px(base - bar(spends))}
                    width={px(wide)}
                    height={px(bar(spends))}
                    fill={COLOURS.orange}
                    data-testid="cost"
                  />
                  <rect
                    x={px(earns > spends ? x2 : x1)}
                    y={px(base - bar(Math.max(earns, spends)))}
                    width={px(wide)}
                    height={px(bar(Math.abs(earns - spends)))}
                    fill={earns > spends ? COLOURS.green : COLOURS.brown}
                    opacity={0.35}
                    stroke={earns > spends ? COLOURS.green : COLOURS.brown}
                    strokeDasharray="4 3"
                  />
                  <Label x={px(x1 + wide / 2)} y={H - 14} size={12} colour={COLOURS.blue}>
                    Revenue
                  </Label>
                  <Label x={px(x2 + wide / 2)} y={H - 14} size={12} colour={COLOURS.orange}>
                    Cost
                  </Label>
                  <path
                    d={`M${px(from)} ${px(Y(0))}H${px(W - 20)}`}
                    stroke={SOFT}
                    strokeDasharray="5 5"
                  />
                  <Label x={px(W - 22)} y={px(Y(0) - 6)} anchor="end" size={12} colour={SOFT}>
                    no profit, no loss
                  </Label>
                  {hill.length > 1 && (
                    <path
                      d={`M${hill.join("L")}`}
                      fill="none"
                      stroke={COLOURS.green}
                      strokeWidth={3}
                    />
                  )}
                  {i >= TRY && (
                    <path
                      d={`M${px(X(r.quantity))} ${px(Y(r.profit))}V${base}`}
                      stroke={INK}
                      strokeDasharray="3 4"
                    />
                  )}
                  <circle
                    cx={px(X(q))}
                    cy={px(Y(left))}
                    r={8}
                    fill={INK}
                    stroke="var(--field)"
                    strokeWidth={2}
                    data-testid="output"
                  />
                  <Label x={px((from + W - 24) / 2)} y={H - 14} size={12}>
                    Units a day
                  </Label>
                  <Label x={px(from)} y={24} anchor="start" size={12} colour={COLOURS.green}>
                    Profit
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
