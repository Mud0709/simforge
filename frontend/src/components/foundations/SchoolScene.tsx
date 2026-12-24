/** Q6: the 1000 students of the school, and the ones that this survey asks. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { px } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["quant.foundations.sampling"];
const SECONDS = 8;
/** Students of one year stand in columns of this many. */
const ROWS = 10;

export function SchoolScene({ run }: { run: R }) {
  const { result: r, parameters: p } = run;
  const n = r.picked.length;
  const times = useMemo(() => evenTimes(SECONDS, Math.max(100, n)), [n]);
  const tracks = useMemo(() => [{ t: times }], [times]);
  const asked = (i: number) => Math.round((n * times[i]!) / SECONDS);
  const starts = r.group_sizes.map((_, k) =>
    r.group_sizes.slice(0, k).reduce((sum, size) => sum + size, 0),
  );
  const chance = p.method !== "quota" && p.method !== "convenience";
  return (
    <AnimationPlayer tracks={tracks} say={(i) => `${asked(i)} asked`}>
      {({ index: i, read }) => (
        <Stage
          label="The students of the school in their four years, with those who are asked marked"
          live={`${asked(read.index)} of ${n} students asked.`}
          note={
            chance
              ? "Each dot is a student. The youngest year is on the left."
              : "Each dot is a student. The youngest year is on the left. In each year the easiest to find stand first."
          }
        >
          {(W, H) => {
            const [side, gap, top] = [14, 18, 34];
            const columns = r.group_sizes.map((size) => size / ROWS);
            const all = columns.reduce((a, b) => a + b, 0);
            const wide = W - 2 * side - 3 * gap;
            // On a narrow screen the years go below one another.
            const stacked = wide / all < 5.5;
            const step = stacked
              ? Math.min((W - 2 * side) / columns[0]!, (H - 4 * 20) / (4 * ROWS))
              : Math.min(wide / all, (H - top - 14) / ROWS);
            const spot = (place: number) => {
              const year = starts.findLastIndex((s) => place >= s);
              const inside = place - starts[year]!;
              const [column, row] = [Math.floor(inside / ROWS), inside % ROWS];
              return stacked
                ? [
                    side + (column + 0.5) * step,
                    18 + year * (ROWS * step + 20) + (row + 0.5) * step,
                  ]
                : [
                    side + (starts[year]! / ROWS + column + 0.5) * step + year * gap,
                    top + (row + 0.5) * step,
                  ];
            };
            const dots = (places: readonly number[]) =>
              places.map((k) => `M${spot(k).map(px).join(" ")}h0`).join("");
            const shown = r.picked.slice(0, asked(i));
            return (
              <>
                {r.group_sizes.map((size, year) => {
                  const [x, y] = spot(starts[year]!) as [number, number];
                  const mine = shown.filter(
                    (k) => k >= starts[year]! && k < starts[year]! + size,
                  ).length;
                  return (
                    <Label
                      key={year}
                      x={x - step / 2}
                      y={y - step / 2 - 6}
                      anchor="start"
                      size={12}
                    >
                      {year === 0 || stacked
                        ? `Year ${year + 1}: ${mine} of ${size}`
                        : `${year + 1}: ${mine} of ${size}`}
                    </Label>
                  );
                })}
                <path
                  d={dots(Array.from({ length: starts[3]! + r.group_sizes[3]! }, (_, k) => k))}
                  stroke={COLOURS.grey}
                  opacity={0.35}
                  strokeWidth={px(step * 0.6)}
                  strokeLinecap="round"
                />
                <path
                  d={dots(shown)}
                  stroke={COLOURS.blue}
                  strokeWidth={px(step * 0.95)}
                  strokeLinecap="round"
                  data-testid="asked"
                />
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
