/** Q4: a crowd split like the chances. The clue keeps some of them, and the rest fade away. */
import { useMemo } from "react";

import { COLOURS } from "@/lib/foundations/kit/build";
import { NAMES, things } from "@/lib/foundations/kit/probability";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["quant.foundations.probability"];
const PART = 2.5; // seconds for each of the four parts
const BRANCH = [COLOURS.orange, COLOURS.blue, COLOURS.green];
const PART_NAMES = ["Everyone", "Split in groups", "The clue", "Only those with the clue"];

export function PeopleScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const tracks = useMemo(() => [{ t: evenTimes(4 * PART, 200) }], []);
  const { branches, clue } = NAMES[p.kind!];
  const withClue = r.people.reduce((sum, [n]) => sum + n!, 0);
  // Branch by branch, those with the clue first in each.
  const groups = useMemo(() => {
    let [at, kept] = [0, 0];
    return r.people.flatMap(([yes, no], branch) =>
      [yes!, no!].map((n, i) => {
        const group = { branch, clue: i === 0, from: at, keptFrom: kept, n };
        at += n;
        if (i === 0) kept += n;
        return group;
      }),
    );
  }, [r.people]);
  const said = [
    `${things(run, r.crowd)}`,
    r.people.map(([a, b], i) => `${branches[i]!}: ${(a! + b!).toLocaleString("en")}`).join(" · "),
    `${withClue.toLocaleString("en")} ${clue}`,
    r.people.map(([a], i) => `${branches[i]!}: ${a!.toLocaleString("en")}`).join(" · ") +
      ` of ${withClue.toLocaleString("en")}`,
  ];

  return (
    <AnimationPlayer
      tracks={tracks}
      say={(k) => PART_NAMES[Math.min(3, Math.floor((k / 200) * 4))]!}
    >
      {({ tau }) => {
        const part = Math.min(3, Math.floor(tau / PART));
        // In the last part those who are left move together, and then stay.
        const u = Math.min(1, Math.max(0, tau / PART - 3) * 2);
        const move = (1 - Math.cos(Math.PI * u)) / 2;
        return (
          <Stage
            label={`${things(run, r.crowd)} as dots: ${withClue} ${clue}`}
            note={
              `Each dot is one ${p.kind === "three" ? "item" : "person"}` +
              (r.rounded ? ", so the shares are rounded to whole ones." : ".")
            }
          >
            {(W, H) => {
              const [left, top, wide, tall] = [16, 46, W - 32, H - 62];
              const size = Math.sqrt((wide * tall) / r.crowd);
              const columns = Math.max(1, Math.ceil(wide / size));
              const step = Math.min(wide / columns, tall / Math.ceil(r.crowd / columns));
              const spot = (k: number) =>
                [
                  left + (Math.floor(k % columns) + 0.5) * step,
                  top + (Math.floor(k / columns) + 0.5) * step,
                ] as const;
              const dots = (g: (typeof groups)[number]) =>
                Array.from({ length: g.n }, (_, i) => {
                  const [x0, y0] = spot(g.from + i);
                  const [x1, y1] = g.clue ? spot(g.keptFrom + i) : [x0, y0];
                  return `M${px(x0 + (x1 - x0) * move)} ${px(y0 + (y1 - y0) * move)}h0`;
                }).join("");
              const dot = Math.min(step * 0.72, 22);
              return (
                <>
                  {groups.map((g) => {
                    const faded = !g.clue && part >= 2;
                    return (
                      <path
                        key={`${g.branch},${g.clue}`}
                        d={dots(g)}
                        stroke={part === 0 ? SOFT : BRANCH[g.branch]}
                        strokeOpacity={!faded ? 1 : part === 2 ? 0.25 : 0.25 * (1 - move)}
                        strokeWidth={dot}
                        strokeLinecap="round"
                        data-testid={g.clue ? "with-clue" : "without-clue"}
                      />
                    );
                  })}
                  <Label x={left} y={28} anchor="start" size={W < 500 ? 12 : 15}>
                    {said[part]}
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
