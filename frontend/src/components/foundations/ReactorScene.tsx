/** P22: neutrons fly between nuclei, control rods and the edge, one generation after another. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.fission"];
const FRAMES = 40; // of one generation
const [COLUMNS, ROWS, RODS] = [12, 5, 5];
const MOST = 26; // splitting nuclei drawn at once

/** A fixed scatter of numbers from 0 to 1: the picture's places, not the model's luck. */
const mix = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function ReactorScene({ run: { parameters: p, result: r } }: { run: R }) {
  const turns = r.generations.slice(0, -1);
  const tracks = [{ t: evenTimes(turns.length * 1.5, turns.length * FRAMES) }];
  const most = Math.max(...turns.map((g) => g.fissions));
  const each = Math.max(1, Math.ceil(most / MOST)); // fissions that one drawn nucleus stands for
  const drawn = (n: number) => (n === 0 ? 0 : Math.max(1, Math.round(n / each)));
  /** Which nuclei of the grid split in generation g. */
  const splitting = (g: number) => {
    const wanted = drawn(r.generations[g]!.fissions);
    return Array.from({ length: COLUMNS * ROWS }, (_, k) => k)
      .sort((a, b) => mix(a, g + 1) - mix(b, g + 1))
      .slice(0, wanted);
  };
  return (
    <AnimationPlayer
      tracks={tracks}
      say={(i) => `generation ${Math.min(turns.length - 1, Math.floor(i / FRAMES))}`}
    >
      {({ index: i, read }) => {
        const g = Math.min(turns.length - 1, Math.floor(i / FRAMES));
        const u = i >= turns.length * FRAMES ? 1 : (i % FRAMES) / FRAMES;
        const told = Math.min(turns.length - 1, Math.floor(read.index / FRAMES));
        const { fissions, neutrons } = turns[told]!;
        return (
          <Stage
            label="A reactor core with control rods, nuclei and neutrons"
            live={`Generation ${told}: ${fissions.toLocaleString("en")} ${fissions === 1 ? "nucleus splits and sets" : "nuclei split and set"} ${neutrons.toLocaleString("en")} neutrons free.`}
            note={`${each > 1 ? `One bright nucleus stands for ${each} fissions. ` : ""}Neutrons end in another uranium-235 nucleus (orange), a control rod, some other nucleus (grey), or outside.${p.moderator === "water" ? " The water slows them down." : " Nothing slows them down here."}`}
          >
            {(W, H) => {
              const edge = Math.max(26, W * 0.08);
              const [x0, y0, x1, y1] = [edge, 30, W - edge, H - 24];
              const spot = (k: number) =>
                [
                  x0 + (((k % COLUMNS) + 0.5) * (x1 - x0)) / COLUMNS,
                  y0 + ((Math.floor(k / COLUMNS) + 0.5) * (y1 - y0)) / ROWS,
                ] as const;
              // Drawn deeper the more they absorb, and always in the core when they absorb anything.
              const deep = p.rods === 0 ? 0 : 40 + (y1 - y0 - 16) * (p.rods! / 100);
              // Rods hang between columns of nuclei.
              const rod = (k: number) => x0 + ((2 * k + 2) * (x1 - x0)) / COLUMNS;
              const now = splitting(g);
              const next = splitting(g + 1);
              const bright = new Set(now);
              const { escaped, absorbed, captured } = turns[g]!;
              const fates = [
                ...Array<string>(drawn(escaped)).fill("escaped"),
                ...Array<string>(drawn(absorbed)).fill("absorbed"),
                ...Array<string>(drawn(captured)).fill("captured"),
                ...next.map(() => "splits"),
              ];
              const size = Math.min(9, (x1 - x0) / COLUMNS / 3.4);
              const flight = Math.max(0, Math.min(1, (u - 0.15) / 0.8));
              return (
                <>
                  <rect
                    x={px(x0)}
                    y={y0}
                    width={px(x1 - x0)}
                    height={px(y1 - y0)}
                    rx={10}
                    fill={p.moderator === "water" ? "#38bdf8" : COLOURS.grey}
                    opacity={p.moderator === "water" ? 0.2 : 0.1}
                  />
                  <rect
                    x={px(x0)}
                    y={y0}
                    width={px(x1 - x0)}
                    height={px(y1 - y0)}
                    rx={10}
                    fill="none"
                    stroke={INK}
                    strokeWidth={2.5}
                  />
                  {Array.from({ length: COLUMNS * ROWS }, (_, k) => {
                    const [x, y] = spot(k);
                    return (
                      <circle
                        key={k}
                        cx={px(x)}
                        cy={px(y)}
                        r={px(size)}
                        fill={COLOURS.green}
                        opacity={0.55}
                      />
                    );
                  })}
                  {now.map((k) => {
                    const [x, y] = spot(k);
                    const apart = size * (0.4 + 0.9 * Math.min(1, u / 0.3));
                    const turn = mix(k, g) * Math.PI;
                    return (
                      <g key={k} data-testid="splitting">
                        <circle
                          cx={px(x)}
                          cy={px(y)}
                          r={px(size * (1.4 + 2.2 * u))}
                          fill={COLOURS.orange}
                          opacity={px(0.5 * (1 - u))}
                        />
                        {[-1, 1].map((s) => (
                          <circle
                            key={s}
                            cx={px(x + s * apart * Math.cos(turn))}
                            cy={px(y + s * apart * Math.sin(turn))}
                            r={px(size * 0.75)}
                            fill={COLOURS.orange}
                          />
                        ))}
                      </g>
                    );
                  })}
                  {Array.from({ length: RODS }, (_, k) => (
                    <rect
                      key={k}
                      x={px(rod(k) - 5)}
                      y={8}
                      width={10}
                      height={px(8 + deep)}
                      rx={3}
                      fill={INK}
                      data-testid="rod"
                    />
                  ))}
                  <Label x={px(x1)} y={H - 5} anchor="end" size={12}>
                    {`rods absorb ${num(p.rods!)}%`}
                  </Label>
                  {flight > 0 &&
                    bright.size > 0 &&
                    fates.map((fate, n) => {
                      const from = spot(now[n % now.length]!);
                      const luck = mix(n, g + 40);
                      const to =
                        fate === "splits"
                          ? spot(next[n - (fates.length - next.length)]!)
                          : fate === "captured"
                            ? spot(Math.floor(luck * COLUMNS * ROWS))
                            : fate === "absorbed"
                              ? ([
                                  rod(Math.floor(luck * RODS)),
                                  y0 + 4 + mix(n, g + 7) * Math.max(0, deep - 30),
                                ] as const)
                              : ([
                                  luck < 0.5 ? x0 - 16 : x1 + 16,
                                  y0 + mix(n, g + 3) * (y1 - y0),
                                ] as const);
                      if (flight >= 1 && fate !== "escaped") return null;
                      return (
                        <circle
                          key={n}
                          cx={px(from[0] + (to[0] - from[0]) * flight)}
                          cy={px(from[1] + (to[1] - from[1]) * flight)}
                          r={3}
                          fill={
                            fate === "splits"
                              ? COLOURS.orange
                              : fate === "captured"
                                ? SOFT
                                : COLOURS.blue
                          }
                        />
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
