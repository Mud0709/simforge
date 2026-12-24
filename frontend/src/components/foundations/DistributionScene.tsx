/** Q3: the tries piling up in their bars, towards the shape the formula expects. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import { OUTSIDE } from "@/lib/foundations/kit/distributions";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { count } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { INK, SOFT, niceStep, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["quant.foundations.distributions"];
const SECONDS = 8;

export function DistributionScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const stops = r.film_tries.length;
  const tracks = useMemo(() => [{ t: evenTimes(SECONDS, stops - 1) }], [stops]);
  const edges = r.bar_edges;
  // Room for the tallest bar of the last part of the film; the first few tries can go off the top.
  const tallest = Math.max(
    ...r.exact_bars,
    ...r.film_bars.flatMap((bars, i) =>
      r.film_tries[i]! >= p.tries! / 5 ? bars.map((n) => n / r.film_tries[i]!) : [],
    ),
  );
  const normal = p.kind === "normal";
  return (
    <AnimationPlayer tracks={tracks}>
      {({ index, read }) => {
        const bars = r.film_bars[index]!;
        const n = r.film_tries[index]!;
        const said = count(r.film_tries[read.index]!, "try", "tries");
        return (
          <Stage
            label={`Results of the tries piling up: ${n} so far`}
            live={
              <>
                <Reading widest={count(r.film_tries.at(-1)!, "try", "tries")}>{said}</Reading> so
                far.
              </>
            }
            note={`The dark outline is what the formula expects.${Math.max(...bars) / n > tallest * 1.04 ? " With so few tries, some bars go off the top." : ""}`}
          >
            {(W, H) => {
              const [left, wide, floor] = [20, W - 40, H - 30];
              const [first, last] = [edges[0]!, edges.at(-1)!];
              const toX = (v: number) => px(left + ((v - first) / (last - first)) * wide);
              const toY = (share: number) =>
                px(floor - (Math.min(share, tallest * 1.04) / (tallest * 1.04)) * (floor - 34));
              const outline = r.exact_bars
                .map((e, i) => `L${toX(edges[i]!)} ${toY(e)}H${toX(edges[i + 1]!)}`)
                .join("");
              const gap = wide / bars.length > 5 ? 1 : 0;
              const step = Math.max(normal ? 0 : 1, niceStep(last - first, W / 90));
              const decimals = Math.max(0, -Math.floor(Math.log10(step)));
              const marks = [];
              for (let k = Math.ceil(first / step); k * step <= last; k++) marks.push(k * step);
              return (
                <>
                  {bars.map((b, i) => {
                    const middle = (edges[i]! + edges[i + 1]!) / 2;
                    const inside = r.in_range
                      ? r.in_range[i]
                      : middle >= p.low! && middle <= p.high!;
                    const top = toY(b / n);
                    return (
                      <rect
                        key={i}
                        x={px(toX(edges[i]!) + gap / 2)}
                        y={top}
                        width={px(toX(edges[i + 1]!) - toX(edges[i]!) - gap)}
                        height={px(floor - top)}
                        fill={inside ? COLOURS.blue : OUTSIDE}
                      />
                    );
                  })}
                  <path
                    d={`M${left} ${floor}${outline}V${floor}`}
                    fill="none"
                    stroke={INK}
                    strokeWidth={2}
                  />
                  <path d={`M${left} ${floor}h${wide}`} stroke={SOFT} />
                  {marks.map((m) => (
                    <text
                      key={m}
                      x={toX(m)}
                      y={H - 10}
                      textAnchor="middle"
                      fontSize={12}
                      fill={SOFT}
                    >
                      {m.toFixed(decimals).replace("-", "−")}
                    </text>
                  ))}
                  <Label x={left} y={22} anchor="start">
                    {said}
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
