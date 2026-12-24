/** P7: how much of the sample is solid, liquid and gas at each moment, beside a thermometer. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { clockText, steady, widestClock } from "@/lib/animation/steady";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.heating"];
type Stages = R["result"]["stages"];

const PARTS = [
  { name: "Solid", colour: "#93c5fd" },
  { name: "Liquid", colour: COLOURS.blue },
  { name: "Gas", colour: "#cbd5e1" },
] as const;

/** Temperature and the shares of solid, liquid and gas at time t: exact, from the run's stages. */
export function sampleAt(run: R, t: number) {
  const { parameters: p } = run;
  const stages: Stages = run.result.stages;
  const s = stages.findLast((x) => x.starts <= t) ?? stages[0]!;
  const part =
    s.ends === null || s.ends <= s.starts ? 0 : Math.min(1, (t - s.starts) / (s.ends - s.starts));
  const start = (before: number) => (s === stages[0] ? p.start_temperature! : before);
  const warm = (from: number, capacity: number) =>
    from + (p.power! * (t - s.starts)) / (p.mass! * capacity);
  switch (s.phase) {
    case "solid":
      return {
        temperature: warm(start(p.start_temperature!), p.solid_capacity!),
        shares: [1, 0, 0],
      };
    case "melting":
      return { temperature: p.melting_point!, shares: [1 - part, part, 0] };
    case "liquid":
      return { temperature: warm(start(p.melting_point!), p.liquid_capacity!), shares: [0, 1, 0] };
    case "boiling":
      return { temperature: p.boiling_point!, shares: [0, 1 - part, part] };
    case "gas":
      return { temperature: warm(start(p.boiling_point!), p.gas_capacity!), shares: [0, 0, 1] };
  }
}

export function HeatingScene({ run }: { run: R }) {
  const { parameters: p } = run;
  const tracks = useMemo(() => [{ t: evenTimes(p.time! > 0 ? p.time! : 1) }], [p.time]);
  const curve = run.lines.find((l) => l.id === "curve")!;
  const [low, high] = [Math.min(...curve.y), Math.max(...curve.y)];
  const times = tracks[0]!.t;
  const heat = useMemo(
    () =>
      steady(
        times.map((s) => (p.power! * s) / 1000),
        " kJ",
      ),
    [times, p.power],
  );
  const degrees = useMemo(() => steady(curve.y, " °C", 4), [curve]);
  /** The picture at time t; its words at time `said`. */
  const draw = (t: number, said: number) => {
    const { temperature, shares } = sampleAt(run, t);
    const words = sampleAt(run, said);
    return (
      <Stage
        label="How much is solid, liquid and gas, and the temperature"
        live={
          <>
            After{" "}
            <Reading widest={widestClock(times)}>{clockText(said, times.at(-1) as number)}</Reading>
            : <Reading widest={heat.widest}>{heat.text((p.power! * said) / 1000)}</Reading>{" "}
            supplied.
          </>
        }
        note="Areas show the share of the mass, not the volume."
      >
        {(W, H) => {
          const [top, tall] = [30, H - 74];
          const wide = Math.min(420, W - 170);
          const left = (W - wide - 110) / 2;
          const tx = left + wide + 74;
          const level = px(top + tall * (1 - (temperature - low) / Math.max(high - low, 1e-9)));
          let y = top + tall;
          return (
            <>
              {PARTS.map((part, i) => {
                const h = shares[i]! * tall;
                y -= h;
                return (
                  h > 0 && (
                    <g key={part.name}>
                      <rect x={left} y={px(y)} width={wide} height={px(h)} fill={part.colour} />
                      {h > 20 && (
                        <text
                          x={left + wide / 2}
                          y={px(y + h / 2 + 5)}
                          textAnchor="middle"
                          fontSize={14}
                          fontWeight={600}
                          fill={part.name === "Liquid" ? "#fff" : "#0f172a"}
                        >
                          {part.name} {Math.round(words.shares[i]! * 100)}%
                        </text>
                      )}
                    </g>
                  )
                );
              })}
              <rect
                x={left}
                y={top}
                width={wide}
                height={tall}
                fill="none"
                stroke={INK}
                strokeWidth={3}
                rx={4}
              />
              <path
                d={`M${left + wide * 0.3} ${top + tall + 12}h${wide * 0.4}`}
                stroke="#e4570f"
                strokeWidth={7}
                strokeLinecap="round"
              />
              <Label x={left + wide / 2} y={top + tall + 34} size={12}>
                Heater {whole(p.power!)} W
              </Label>
              <rect
                x={tx - 7}
                y={top}
                width={14}
                height={tall}
                rx={7}
                fill="var(--surface)"
                stroke={SOFT}
              />
              <rect
                x={tx - 4}
                y={level}
                width={8}
                height={px(top + tall - level)}
                fill="#dc2626"
                rx={4}
              />
              <circle cx={tx} cy={top + tall + 6} r={11} fill="#dc2626" />
              <Label x={tx} y={top - 10}>
                {degrees.text(words.temperature)}
              </Label>
            </>
          );
        }}
      </Stage>
    );
  };
  return p.time! > 0 ? (
    <AnimationPlayer tracks={tracks}>{({ tau, read }) => draw(tau, read.tau)}</AnimationPlayer>
  ) : (
    draw(0, 0)
  );
}
