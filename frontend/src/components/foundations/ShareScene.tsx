/** Q7: a hundred values from a normal distribution, and the edge that has the given share beside it. */
import { useMemo } from "react";

import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { COLOURS, whole } from "@/lib/foundations/kit/build";
import { share as percent } from "@/lib/foundations/kit/inverseNormal";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["quant.foundations.inverse_normal"];
const TIMES = evenTimes(4, 160);
const DOTS = 100;
const COLUMNS = 25;

/** The value with this share below it, read off the run's own curve. */
function valueAt(curve: { x: number[]; y: number[] }, below: number): number {
  const k = Math.min(
    curve.y.length - 1,
    Math.max(
      1,
      curve.y.findIndex((v) => v >= below),
    ),
  );
  const [a, b] = [curve.y[k - 1]!, curve.y[k]!];
  const f = b > a ? Math.min(1, Math.max(0, (below - a) / (b - a))) : 0;
  return curve.x[k - 1]! + (curve.x[k]! - curve.x[k - 1]!) * f;
}

export function ShareScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const curve = lines.find((l) => l.id === "below")!;
  // Every hundredth of the distribution gives one dot, stacked in the column it falls in.
  const dots = useMemo(() => {
    const [from, to] = [curve.x[0]!, curve.x.at(-1)!];
    const high = new Array<number>(COLUMNS).fill(0);
    return Array.from({ length: DOTS }, (_, i) => {
      const x = valueAt(curve, (i + 0.5) / DOTS);
      const column = Math.min(COLUMNS - 1, Math.floor(((x - from) / (to - from)) * COLUMNS));
      return { column, row: high[column]!++ };
    });
  }, [curve]);
  const both = p.find === "both";
  const side = both ? "below" : p.side!;
  const wanted = both ? p.probability_2! : p.probability!;
  const highest = Math.max(...dots.map((d) => d.row)) + 1;

  return (
    <AnimationPlayer
      tracks={[{ t: TIMES }]}
      say={(i) => `${percent((wanted * Math.min(i, 130)) / 130)}`}
    >
      {({ index: i, read }) => {
        const part = (n: number) => wanted * Math.min(1, n / 130);
        const arrived = i >= 130;
        const now = part(i);
        // The part of the distribution, by share, that is counted so far.
        const span =
          side === "below"
            ? [0, now]
            : side === "above"
              ? [1 - now, 1]
              : [(1 - now) / 2, (1 + now) / 2];
        const edges: number[] = arrived
          ? [r.low, r.high].filter((v): v is number => v !== null)
          : side === "below"
            ? [valueAt(curve, span[1]!)]
            : side === "above"
              ? [valueAt(curve, span[0]!)]
              : span.map((s) => valueAt(curve, s));
        const marks = both && arrived ? [p.value_1!, p.value_2!] : edges;
        return (
          <Stage
            label="A hundred values from the distribution, with the given share of them coloured"
            live={
              read.index >= 130
                ? `The edge stops at ${percent(wanted)}: x = ${[r.low, r.high]
                    .filter((v): v is number => v !== null)
                    .map((v) => whole(v))
                    .join(" and ")}.`
                : `${percent(part(read.index))} counted so far.`
            }
            note="Each dot stands for one in a hundred of the values. The edge moves until the coloured share is the given one."
          >
            {(W, H) => {
              const [left, right] = [28, W - 28];
              const [from, to] = [curve.x[0]!, curve.x.at(-1)!];
              const X = (v: number) =>
                Math.min(right, Math.max(left, left + ((right - left) * (v - from)) / (to - from)));
              const base = H - 44;
              const step = Math.min((right - left) / COLUMNS, (base - 40) / highest);
              return (
                <>
                  <path d={`M${left} ${base}H${right}`} stroke={SOFT} strokeWidth={1.5} />
                  {dots.map(({ column, row }, n) => {
                    const at = (n + 0.5) / DOTS;
                    const inside = at > span[0]! && at < span[1]!;
                    return (
                      <circle
                        key={n}
                        cx={px(left + ((column + 0.5) * (right - left)) / COLUMNS)}
                        cy={px(base - (row + 0.5) * step)}
                        r={px(step * 0.42)}
                        fill={inside ? COLOURS.blue : "#93a3b8"}
                        opacity={inside ? 1 : 0.55}
                        data-testid={inside ? "counted" : undefined}
                      />
                    );
                  })}
                  <path
                    d={`M${px(X(r.mean))} ${base}v10`}
                    stroke={COLOURS.orange}
                    strokeWidth={3}
                  />
                  <Label x={px(X(r.mean))} y={base + 26} colour={COLOURS.orange} size={12}>
                    {`μ = ${whole(r.mean)}`}
                  </Label>
                  {marks.map((v, k) => (
                    <g key={k} data-testid="edge">
                      <path d={`M${px(X(v))} 30V${base}`} stroke={INK} strokeWidth={2.5} />
                      <Label
                        x={px(Math.min(right - 24, Math.max(left + 24, X(v))))}
                        y={22}
                        size={13}
                      >
                        {whole(v)}
                      </Label>
                    </g>
                  ))}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
