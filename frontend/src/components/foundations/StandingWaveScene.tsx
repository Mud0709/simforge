/** P6: the string, or the air in the pipe, moving through a few cycles of the chosen harmonic. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.standing_waves"];
const CYCLES = 4;
const COLUMNS = 60;

export function StandingWaveScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const tracks = useMemo(() => [{ t: evenTimes(CYCLES * r.period, 320) }], [r.period]);
  const shape = run.lines.find((l) => l.id === "upper")!;
  const pipe = p.medium !== "string";
  const note = pipe
    ? "The dots are slices of the air. They move along the pipe, and at a node they stay still. Drawn larger than life."
    : "Every point of the string moves up and down, except the nodes. Drawn larger than life.";
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => {
        const swing = Math.cos((2 * Math.PI * tau) / r.period);
        return (
          <Stage
            label={pipe ? "Air moving in a pipe" : "String moving in a standing wave"}
            note={note}
          >
            {(W, H) => {
              const [left, wide, mid] = [40, W - 80, H / 2];
              const toX = (x: number) => px(left + (x / p.length!) * wide);
              const amp = pipe ? 34 : H * 0.3;
              const nodes = r.nodes.map((x, i) => (
                <g key={x}>
                  {pipe ? (
                    <path
                      d={`M${toX(x)} ${mid - amp - 22}v${2 * amp + 44}`}
                      stroke={INK}
                      strokeDasharray="4 5"
                    />
                  ) : (
                    <circle cx={toX(x)} cy={mid} r={6} fill={INK} />
                  )}
                  {(i === 0 || W / r.nodes.length > 60) && (
                    <Label x={toX(x)} y={pipe ? mid - amp - 30 : mid + 26} size={12}>
                      Node
                    </Label>
                  )}
                </g>
              ));
              if (!pipe)
                return (
                  <>
                    {[1, -1].map((s) => (
                      <polyline
                        key={s}
                        points={shape.x
                          .map((x, i) => `${toX(x)},${px(mid - s * amp * shape.y[i]!)}`)
                          .join(" ")}
                        fill="none"
                        stroke={SOFT}
                        strokeDasharray="3 5"
                      />
                    ))}
                    <polyline
                      points={shape.x
                        .map((x, i) => `${toX(x)},${px(mid - swing * amp * shape.y[i]!)}`)
                        .join(" ")}
                      fill="none"
                      stroke={COLOURS.blue}
                      strokeWidth={5}
                      strokeLinejoin="round"
                      data-testid="string"
                    />
                    {nodes}
                    <Label x={left} y={24} anchor="start">
                      Harmonic {p.harmonic}: {whole(r.frequency)} Hz
                    </Label>
                  </>
                );
              // A slice moves by at most a third of the way from a node to an antinode.
              const throwX = wide / (6 * Math.max(1, (4 * p.length!) / r.wavelength / 1.5));
              const wall = `M${left} ${mid - amp - 12}h${wide}M${left} ${mid + amp + 12}h${wide}`;
              return (
                <>
                  <path
                    d={
                      p.medium === "closed_pipe"
                        ? `${wall}M${left} ${mid - amp - 12}v${2 * amp + 24}`
                        : wall
                    }
                    stroke={INK}
                    strokeWidth={5}
                    strokeLinecap="round"
                  />
                  {nodes}
                  <g fill={COLOURS.blue} data-testid="air">
                    {Array.from({ length: COLUMNS + 1 }, (_, k) => {
                      const i = Math.round((k / COLUMNS) * (shape.x.length - 1));
                      const x = px(toX(shape.x[i]!) + swing * throwX * shape.y[i]!);
                      return [-2, -1, 0, 1, 2].map((row) => (
                        <circle key={`${k},${row}`} cx={x} cy={mid + (row * amp) / 2.2} r={2.6} />
                      ));
                    })}
                  </g>
                  <Label x={left} y={24} anchor="start">
                    Harmonic {p.harmonic}: {whole(r.frequency)} Hz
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
